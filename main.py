import os, math, json, secrets, hashlib, time, re, asyncio
from contextlib import contextmanager, asynccontextmanager
from contextvars import ContextVar
from typing import Literal
from pathlib import Path
from fastapi import FastAPI, Request, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse, StreamingResponse, Response, RedirectResponse, JSONResponse
def load_live():
    import stat
    path=Path.home()/'.config/twiggy-genie/live.json'
    if 'pm_id' not in os.environ or not path.exists(): return
    info=path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_uid!=os.getuid() or info.st_mode & 0o077:
        raise RuntimeError('Use a private Twiggy configuration file with mode 600')
    allowed=set('GEMINI_API_KEY GEMINI_MODEL GEMINI_FALLBACK_MODEL SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASSWORD SMTP_FROM OWNER_NOTIFICATION_EMAIL SUPABASE_URL SUPABASE_PUBLISHABLE_KEY APP_PUBLIC_URL RAZORPAY_KEY_ID RAZORPAY_KEY_SECRET TWIGGY_OWNER_SHA256'.split())
    config=json.loads(path.read_text())
    if not isinstance(config,dict) or set(config)-allowed or not all(isinstance(v,str) for v in config.values()):
        raise RuntimeError('Invalid Twiggy configuration')
    for k,v in config.items():
        if not os.getenv(k): os.environ[k]=v

load_live()
import oauth
import payments
from concierge import notify, nearest, send_mail
import csv, io
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator
from mcp.server.fastmcp import FastMCP
from storage import db, initialize, DSN, IntegrityError
from starlette.concurrency import run_in_threadpool

def table(name):
    return {i['id']:i for i in json.loads(Path(f'data/{name}.json').read_text())}

stores, dishes = table('restaurants'), table('dishes')
DISH_NAMES={d['name'].lower() for d in dishes.values()}
centers = dict(Bengaluru=(12.9716,77.5946), Mumbai=(19.076,72.8777), Delhi=(28.614,77.209),
               Hyderabad=(17.385,78.487), Chennai=(13.083,80.27), Pune=(18.52,73.857))
foods = dict(peanut='peanut', dairy='paneer|milk|butter|rasmalai|custard|gulab jamun',
             egg=r'\begg\b', shellfish='prawn|crab', gluten='paratha|pav|bhature|noodles|brownie',
             tree_nut='almond|cashew',soy='soy')
for d in dishes.values():
    d['allergens']=sorted(set(d['allergens'])|{k for k,v in foods.items() if re.search(v,d['name'],re.I)})
    if d['veg_type']=='egg' and 'egg' not in d['allergens']:
        d['allergens'].append('egg')

class Profile(BaseModel):
    addresses:dict[str,str]=Field(default_factory=dict,max_length=6)
    @field_validator('addresses')
    @classmethod
    def valid_addresses(cls,addresses):
        if any(city not in centers or not 1<=len(label.strip())<=160 for city,label in addresses.items()):
            raise ValueError('Invalid city or address label')
        return addresses

    display_name:str=Field("",max_length=60)
    city:str='Bengaluru'
    diet:Literal['veg','nonveg','eggetarian','jain']='veg'
    allergens:list[str]=[]
    budget:int=Field(500,gt=0,le=100000)
    address:str=Field('City centre',max_length=160)
    lat:float|None=Field(None,ge=-90,le=90)
    lng:float|None=Field(None,ge=-180,le=180)

    @field_validator('city')
    @classmethod
    def city_name(cls,v):
        if v.title() not in centers: raise ValueError('Unsupported city')
        return v.title()

    @field_validator('allergens')
    @classmethod
    def normalize(cls,values):
        a=[v.lower().strip().replace(' ','_').rstrip('s') for v in values]
        a=[{'milk':'dairy','soya':'soy','nut':'tree_nut'}.get(v,v) for v in a]
        if any(v.strip().lower() in ('nuts','nut') for v in values): a.append('peanut')
        if set(a)-foods.keys(): raise ValueError('Unsupported allergen')
        return a

class Account(BaseModel):
    email:str=Field(min_length=4,max_length=150,pattern=r'^\S+@\S+\.\S+$')
    password:str=Field(min_length=8,max_length=256)

initialize()
with db() as conn:
    conn.execute('''CREATE TABLE IF NOT EXISTS password_resets(
        uid BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        hash TEXT UNIQUE NOT NULL,expires DOUBLE PRECISION NOT NULL)''')

uid=ContextVar('uid')
def digest(t): return hashlib.sha256(t.encode()).hexdigest()
def issue(c,user):
    if secrets.randbelow(32)==0:
        c.execute('DELETE FROM sessions WHERE expires<=?',(time.time(),))
        c.execute("DELETE FROM users WHERE email IS NULL AND NOT EXISTS (SELECT 1 FROM sessions WHERE uid=users.id) AND id<>?",(user,))
    t=secrets.token_urlsafe(32)
    c.execute('INSERT INTO sessions VALUES(?,?,?)',(digest(t),user,time.time()+604800))
    return {'token':t}

def password(p,s):
    return s+hashlib.scrypt(p.encode(),salt=s,n=16384,r=8,p=1)

def create(p,email=None,pw=None):
    state=dict(profile=p.model_dump(),cart={},orders=[],preview=None)
    with db() as c:
        try:
            user=c.execute('INSERT INTO users(email,pw,state) VALUES(?,?,?) RETURNING id',(email,pw,json.dumps(state))).fetchone()[0]
        except IntegrityError: raise HTTPException(409,'Email already registered')
        if email:
            c.execute('INSERT INTO login_stats(uid,joined) VALUES(?,?)',(user,time.time()))
            c.execute('INSERT INTO login_events(uid,event,occurred) VALUES(?,?,?)',(user,'signup',time.time()))
        return issue(c,user)

@contextmanager
def state(write=True):
    suffix=' FOR UPDATE' if write and DSN else ''
    with db(write) as c:
        s=json.loads(c.execute('SELECT state FROM users WHERE id=?'+suffix,(uid.get(),)).fetchone()[0])
        yield s
        if write: c.execute('UPDATE users SET state=? WHERE id=?',(json.dumps(s),uid.get()))

mcp=FastMCP('Twiggy Genie',stateless_http=True,json_response=True,host='0.0.0.0',log_level='ERROR')
class Dish(BaseModel):
    id:str
    name:str
    restaurant_id:str
    restaurant:str
    cuisine:str
    rating:float
    price:int
    veg_type:str
    jain_friendly:bool
    allergens:list[str]
    spice_level:int
    prep_minutes:int
    eta_minutes:int
    quantity:int=1

class Restaurant(BaseModel):
    id:str
    name:str
    cuisine:str
    rating:float
    city:str
    is_open:bool
    eta_minutes:int

class Results(BaseModel):
    restaurants:list[Restaurant]=[]
    dishes:list[Dish]=[]

class Cart(BaseModel):
    items:list[Dish]
    total:int
    eta_minutes:int
    confirmation_id:str|None=None
    expires_at:float|None=None
    requires_second_confirmation:bool=False

class Order(Cart):
    payment_method:Literal['demo','demo_upi','demo_card','demo_cod','razorpay_test']='demo'
    payment_status:Literal['simulated','test_captured']='simulated'
    payment_id:str|None=None
    order_id:str
    status:str
    created:float
    address:str

def allowed(d,diet):
    return diet=='nonveg' or (diet=='eggetarian' and d['veg_type']!='nonveg') or (
        d['veg_type']=='veg' and (diet!='jain' or d['jain_friendly']))

def detail(p,d,q=1):
    r=stores[d['restaurant_id']]
    if not r['is_open']: raise ValueError('Restaurant closed')
    if r['city']!=p['city']: raise ValueError('Outside delivery city')
    if not allowed(d,p['diet']): raise ValueError('Diet conflict')
    if set(p['allergens']).intersection(d['allergens']): raise ValueError('Allergen conflict')
    a,b=centers[p['city']]
    if None not in (p['lat'],p['lng']): a,b=p['lat'],p['lng']
    km=111*math.hypot(a-r['lat'],(b-r['lng'])*math.cos(math.radians(a)))
    return Dish(**d,restaurant=r['name'],cuisine=r['cuisine'],quantity=q,
                eta_minutes=d['prep_minutes']+math.ceil(km*2.5))

@mcp.tool()
def search_restaurants(query:str='',cuisine:str='',min_rating:float=0,max_eta_minutes:int=999,
                       max_price:int=100000,veg:bool=False,diet:str='',min_spice:int=1,max_spice:int=5,
                       exclude_allergens:list[str]=[],restaurant_id:str='',limit:int=60,city:str='')->Results:
    """Find open restaurants and matching dishes within profile limits. Rating filters restaurants."""
    with state(False) as s: p=s['profile']
    found=[]
    words=query.lower().split()
    by_dish=bool(words) and any(all(w in name for w in words) for name in DISH_NAMES)
    for d in dishes.values():
        r=stores[d['restaurant_id']]
        if restaurant_id and r['id']!=restaurant_id: continue
        if city and city.lower()!=r['city'].lower(): continue
        if r['rating']<min_rating or cuisine.lower() not in r['cuisine'].lower(): continue
        if d['price']>min(max_price,p['budget']) or not min_spice<=d['spice_level']<=max_spice: continue
        if veg and not allowed(d,'veg') or diet and not allowed(d,diet): continue
        if set(exclude_allergens).intersection(d['allergens']): continue
        searchable=d['name'] if by_dish else d['name']+' '+r['name']+' '+r['cuisine']
        if not all(w in searchable.lower() for w in words): continue
        try: item=detail(p,d)
        except ValueError: continue
        if item.eta_minutes<=max_eta_minutes: found.append(item)
    found.sort(key=lambda x:(-x.rating,x.eta_minutes,x.price))
    groups={}
    for x in found:
        k=x.restaurant_id
        if k not in groups or groups[k].eta_minutes>x.eta_minutes:
            groups[k]=Restaurant(**stores[k],eta_minutes=x.eta_minutes)
    return Results(restaurants=list(groups.values()),dishes=found[:max(1,min(500,limit))])

@mcp.tool()
def get_menu(restaurant_id:str)->Results:
    """Profile-compatible menu for an open restaurant."""
    if restaurant_id not in stores: raise ValueError('Unknown restaurant')
    return search_restaurants(restaurant_id=restaurant_id)

def cart(s):
    items=[detail(s['profile'],dishes[k],v) for k,v in s['cart'].items()]
    total=sum(x.quantity*x.price for x in items)
    if total>s['profile']['budget']: raise ValueError('Over budget. Edit your budget first.')
    return Cart(items=items,total=total,eta_minutes=max((x.eta_minutes for x in items),default=0),
                requires_second_confirmation=total>2000)

@mcp.tool()
def add_to_cart(dish_id:str,quantity:int=1,mode:Literal['add','set','swap']='add',
                replace_id:str='',restaurant_id:str='')->Cart:
    """Add servings, set absolute quantity (0 removes), or swap replace_id for dish_id atomically."""
    with state() as s:
        items=s['cart']
        if dish_id not in dishes or restaurant_id and dishes[dish_id]['restaurant_id']!=restaurant_id:
            raise ValueError('Unknown dish for restaurant')
        if mode=='swap':
            if replace_id not in items: raise ValueError('Select an item to swap')
            del items[replace_id]
        if quantity==0 and mode=='set': items.pop(dish_id,None)
        else:
            n=quantity+(items.get(dish_id,0) if mode=='add' else 0)
            if quantity<1 or n>99: raise ValueError('Choose 1–99 servings')
            items[dish_id]=n
        # Personal demo carts may combine kitchens. cart() validates every line.
        s['preview']=None
        return cart(s)

@mcp.tool()
def view_cart()->Cart:
    """Read current items and total in INR."""
    with state(False) as s: return cart(s)

@mcp.tool()
def preview_order()->Cart:
    """Review before asking for explicit approval. Valid for 5 minutes."""
    with state() as s:
        result=cart(s)
        if not result.items: raise ValueError('Your bag is empty')
        result.confirmation_id=secrets.token_urlsafe(24)
        result.expires_at=time.time()+300
        s['preview']=[digest(result.confirmation_id),result.expires_at,result.total]
        return result

@mcp.tool()
def place_order(confirmation_id:str,second_confirmation:bool=False)->Order:
    """Place a simulated order only after user approval of a valid preview; repeat approval above INR 2000."""
    return commit_order(confirmation_id,second_confirmation,'demo')

def commit_order(confirmation_id,second_confirmation,payment_method):
    """Only after explicit yes. Ask again above INR 2000 and pass second_confirmation."""
    with state() as s:
        a=s['preview']
        result=cart(s)
        if not a or a[0]!=digest(confirmation_id) or time.time()>=a[1] or result.total!=a[2]:
            raise ValueError('Preview expired or changed. Review again.')
        if result.total>2000 and not second_confirmation: raise ValueError('Ask again above ₹2,000')
        order=Order(**result.model_dump(),order_id=secrets.token_hex(6),status='PLACED',
                    created=time.time(),address=s['profile']['address'],payment_method=payment_method)
        s['orders'].insert(0,order.model_dump())
        s.update(cart={},preview=None)
        return order

def status(o):
    if o['status']!='CANCELLED':
        o['status']=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'][min(4,int((time.time()-o['created'])/20))]
    return Order(**o)

def lookup(s,key):
    for o in s['orders']:
        if o['order_id']==key: return o
    raise ValueError('Unknown order')

@mcp.tool()
def track_order(order_id:str)->Order:
    """Track one of your orders."""
    with state(False) as s: return status(lookup(s,order_id))

@mcp.tool()
def cancel_order(order_id:str)->Order:
    """Cancel before preparation starts."""
    with state() as s:
        o=lookup(s,order_id)
        if status(o).status not in ('PLACED','ACCEPTED'): raise ValueError('Cancellation window closed')
        o['status']='CANCELLED'
        return status(o)

remote=mcp.streamable_http_app()
@asynccontextmanager
async def lifespan(app):
    import logging
    google=oauth.settings()
    mail=all(os.getenv(k,'').strip() for k in ('SMTP_HOST','SMTP_FROM','OWNER_NOTIFICATION_EMAIL'))
    if os.getenv('SMTP_USER') and not os.getenv('SMTP_PASSWORD'): mail=False
    logging.getLogger('uvicorn.error').info(
        'Twiggy config only | Google origin=%s | mail=%s | owner=%s | Razorpay test=%s | planner=%s | database=%s',
        google[2] if google else 'disabled',mail,bool(owner_hash()),
        bool(payments.config()),provider_config()['provider'],'PostgreSQL' if DSN else 'SQLite')
    async with mcp.session_manager.run(): yield

app=FastAPI(lifespan=lifespan)
from starlette.middleware.gzip import GZipMiddleware
app.add_middleware(GZipMiddleware, minimum_size=2048, compresslevel=4)
from planner import router, provider_config
app.include_router(router)

def resolve_user(token):
    with db(False) as c:
        return c.execute('SELECT uid FROM sessions WHERE hash=? AND expires>?',(digest(token),time.time())).fetchone()

from collections import deque
buckets={}
def throttled(key, limit):
    now=time.monotonic()
    if len(buckets)>10000:
        for k in list(buckets):
            if buckets[k][-1]<now-60: del buckets[k]
        if key not in buckets and len(buckets)>10000: return True
    history=buckets.setdefault(key,deque())
    while history and history[0]<=now-60: history.popleft()
    if len(history)>=limit: return True
    history.append(now)
    return False

@app.middleware('http')
async def auth(request:Request,call_next):
    path=request.url.path
    limits={'/owner/report':20,'/owner/events.csv':10,'/api/genie/intent':30,'/api/login':20,'/api/signup':10,'/api/eval/token':180,'/api/suggest':45,'/api/genie/interpret':45,'/api/groups':15,'/api/payments/start':12,'/api/payments/verify':30,'/api/payments/reconcile':30}
    if path.startswith('/auth/') and throttled((request.client.host if request.client else '',path),{'/auth/forgot':5,'/auth/reset':12}.get(path,30)):
        return JSONResponse({'detail':'Please try again later.'},429)
    if path in limits and throttled((request.client.host if request.client else '',path),limits[path]):
        return JSONResponse({'detail':'Please wait a minute and try again.'},429,headers={'Retry-After':'60'})
    if path.startswith(('/api/','/mcp')) and path not in ('/api/eval/token','/api/login','/api/signup'):
        h=request.headers.get('authorization','')
        row=await run_in_threadpool(resolve_user,h[7:]) if h.startswith('Bearer ') else None
        if not h.startswith('Bearer ') or not row: return JSONResponse({'error':'Sign in required'},401)
        uid.set(row[0])
    response=await call_next(request)
    response.headers['X-Content-Type-Options']='nosniff'
    response.headers['Referrer-Policy']='no-referrer' if path.startswith('/auth/') else 'same-origin'
    if path.startswith('/web/assets/'):
        response.headers['Cache-Control']='public, max-age=86400'
    if path.startswith(('/api/', '/mcp','/owner','/auth/','/payment')):
        response.headers['Cache-Control']='no-store'
    if path in ('/','/profile','/web/profile.html','/owner','/web/owner.html'):
        response.headers['Content-Security-Policy']="default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"
    return response

@app.post('/api/eval/token')
def token(p:Profile): return create(p)

@app.post('/api/signup')
def signup(a:Account,background:BackgroundTasks):
    result=create(Profile(),a.email.lower(),password(a.password,secrets.token_bytes(16)))
    background.add_task(notify,'signup')
    return result

@app.post('/api/login')
def login(a:Account,background:BackgroundTasks):
    with db() as c:
        row=c.execute('SELECT id,pw FROM users WHERE email=?',(a.email.lower(),)).fetchone()
        if not row or row[1] is None or not secrets.compare_digest(row[1],password(a.password,row[1][:16])):
            raise HTTPException(401,'Invalid credentials')
        c.execute("""INSERT INTO login_stats(uid,successes,last_login) VALUES(?,1,?)
            ON CONFLICT(uid) DO UPDATE SET successes=login_stats.successes+1,
            last_login=excluded.last_login""",(row[0],time.time()))
        c.execute('INSERT INTO login_events(uid,event,occurred) VALUES(?,?,?)',(row[0],'login',time.time()))
        result=issue(c,row[0])
    background.add_task(notify,'login')
    return result

class Forgot(BaseModel):
    email:str=Field(min_length=4,max_length=150,pattern=r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$')

class Reset(BaseModel):
    token:str=Field(pattern=r'^[A-Za-z0-9_-]{43}$')
    password:str=Field(min_length=8,max_length=256)

def recovery_email(email,origin):
    now=time.time()
    token=secrets.token_urlsafe(32)
    with db() as c:
        row=c.execute('SELECT id FROM users WHERE email=? AND pw IS NOT NULL',(email,)).fetchone()
        if not row: return
        issued=c.execute('''INSERT INTO password_resets(uid,hash,expires) VALUES(?,?,?)
            ON CONFLICT(uid) DO UPDATE SET hash=excluded.hash,expires=excluded.expires
            WHERE password_resets.expires<=? RETURNING uid''',(row[0],digest(token),now+900,now+840)).fetchone()
    if issued:
        send_mail(email,'Reset your Twiggy password',
                  'Use this link once within 15 minutes to set a new password.\n\n'+origin+
                  '/#reset='+token+'\n\nIf you did not request this, ignore this message.')

@app.post('/auth/forgot')
def forgot(data:Forgot,background:BackgroundTasks):
    origin=os.getenv('APP_PUBLIC_URL','').rstrip('/')
    if origin not in ('https://twiggy-genie.helpothers.space','http://127.0.0.1:8011') or not all(
            os.getenv(k) for k in ('SMTP_HOST','SMTP_FROM')) or (os.getenv('SMTP_USER') and not os.getenv('SMTP_PASSWORD')):
        raise HTTPException(503,'Password recovery is unavailable. Please contact the site owner.')
    background.add_task(recovery_email,data.email.lower(),origin)
    return {'ok':True}

@app.post('/auth/reset')
def reset_password(data:Reset):
    with db() as c:
        row=c.execute('DELETE FROM password_resets WHERE hash=? AND expires>? RETURNING uid',
                      (digest(data.token),time.time())).fetchone()
        if not row: raise HTTPException(400,'Invalid or expired link. Request a new one.')
        c.execute('UPDATE users SET pw=? WHERE id=? AND pw IS NOT NULL',
                  (password(data.password,secrets.token_bytes(16)),row[0]))
        c.execute('DELETE FROM sessions WHERE uid=?',(row[0],))
    return {'ok':True}

@app.get('/auth/config')
def google_config():
    return JSONResponse({'google':bool(oauth.settings())},headers={'Cache-Control':'no-store'})

@app.get('/auth/google')
def google_start():
    config=oauth.settings()
    if not config: raise HTTPException(503,'Google sign-in is not configured')
    destination,verifier=oauth.start(config)
    r=RedirectResponse(destination,headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer'})
    r.set_cookie('twiggy_pkce',verifier,max_age=600,httponly=True,
                 secure=config[2].startswith('https:'),samesite='lax',path='/auth/callback')
    return r

def google_account(subject,email,name):
    """Never link an existing password account solely by matching an email."""
    with db() as c:
        row=c.execute('SELECT uid FROM oauth_identities WHERE subject=?',(subject,)).fetchone()
        if row:
            user=row[0]
        else:
            if c.execute('SELECT id FROM users WHERE email=?',(email,)).fetchone():
                raise HTTPException(409,'This email already has a password account. Use your original sign-in.')
            data=dict(profile=Profile(display_name=name).model_dump(),cart={},orders=[],preview=None)
            user=c.execute('INSERT INTO users(email,pw,state) VALUES(?,?,?) RETURNING id',(email,None,json.dumps(data))).fetchone()[0]
            c.execute('INSERT INTO oauth_identities(subject,uid) VALUES(?,?)',(subject,user))
            c.execute('INSERT INTO login_stats(uid,joined) VALUES(?,?)',(user,time.time()))
            c.execute('INSERT INTO login_events(uid,event,occurred) VALUES(?,?,?)',(user,'signup',time.time()))
        c.execute('DELETE FROM oauth_handoffs WHERE expires<=?',(time.time(),))
        handoff=secrets.token_urlsafe(32)
        c.execute('INSERT INTO oauth_handoffs(hash,uid,expires) VALUES(?,?,?)',(digest(handoff),user,time.time()+120))
    return handoff

@app.get('/auth/callback')
def google_callback(request:Request,code:str=''):
    config=oauth.settings()
    r=RedirectResponse('/?oauth=failed',headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer'})
    r.delete_cookie('twiggy_pkce',path='/auth/callback')
    verifier=request.cookies.get('twiggy_pkce','')
    if not config or not code or len(code)>2048 or not re.fullmatch(r'[A-Za-z0-9_-]{43,128}',verifier):
        return r
    try:
        handoff=google_account(*oauth.identity(config,code,verifier))
    except HTTPException as e:
        if e.status_code==409:r.headers['location']='/?oauth=existing'
        return r
    except Exception:
        # Provider/network details may contain sensitive OAuth information.
        return r
    r.headers['location']='/?oauth=ready'
    r.set_cookie('twiggy_oauth',handoff,max_age=120,httponly=True,
                 secure=config[2].startswith('https:'),samesite='strict',path='/auth/session')
    return r

@app.post('/auth/session')
def google_session(request:Request,background:BackgroundTasks):
    config=oauth.settings()
    if not config or request.headers.get('origin')!=config[2]:
        raise HTTPException(403,'Invalid sign-in origin')
    handoff=request.cookies.get('twiggy_oauth','')
    if not re.fullmatch(r'[A-Za-z0-9_-]{43,128}',handoff):
        raise HTTPException(401,'Google sign-in expired. Try again.')
    with db() as c:
        row=c.execute('DELETE FROM oauth_handoffs WHERE hash=? AND expires>? RETURNING uid',(digest(handoff),time.time())).fetchone()
        if not row: raise HTTPException(401,'Google sign-in expired. Try again.')
        user=row[0]
        c.execute("""INSERT INTO login_stats(uid,successes,last_login) VALUES(?,1,?)
            ON CONFLICT(uid) DO UPDATE SET successes=login_stats.successes+1,
            last_login=excluded.last_login""",(user,time.time()))
        c.execute('INSERT INTO login_events(uid,event,occurred) VALUES(?,?,?)',(user,'login',time.time()))
        result=issue(c,user)
    background.add_task(notify,'login')
    r=JSONResponse(result,headers={'Cache-Control':'no-store'})
    r.delete_cookie('twiggy_oauth',path='/auth/session')
    return r

@app.post('/api/logout')
def logout(request:Request):
    with db() as c: c.execute('DELETE FROM sessions WHERE hash=?',(digest(request.headers['authorization'][7:]),))

@app.post('/api/mcp-token')
def mcp_token():
    with db() as c: return issue(c,uid.get())

@app.get('/api/mcp-token')
def mcp_tokens():
    with db(False) as c:
        rows=c.execute('SELECT hash,expires FROM sessions WHERE uid=? AND expires>?',(uid.get(),time.time())).fetchall()
    return {'sessions':[{'id':h[:16],'expires':e} for h,e in rows]}

@app.delete('/api/mcp-token/{session_id}')
def revoke_token(session_id:str,request:Request):
    if not re.fullmatch('[0-9a-f]{16}',session_id): raise HTTPException(400,'Invalid session')
    if digest(request.headers['authorization'][7:]).startswith(session_id): raise HTTPException(400,'Use sign out for this session')
    with db() as c: c.execute('DELETE FROM sessions WHERE uid=? AND hash LIKE ?',(uid.get(),session_id+'%'))
    return {'ok':True}

class Coordinates(BaseModel):
    lat:float=Field(ge=-90,le=90)
    lng:float=Field(ge=-180,le=180)

@app.post('/api/location/resolve')
def resolve_location(data:Coordinates):
    return nearest(data.lat,data.lng,centers)

class DemoCheckout(BaseModel):
    confirmation_id:str=Field(min_length=16,max_length=128)
    method:Literal['demo_upi','demo_card','demo_cod']
    second_confirmation:bool=False

@app.post('/api/checkout/demo')
def demo_checkout(body:DemoCheckout):
    try: return commit_order(body.confirmation_id,body.second_confirmation,body.method)
    except ValueError as e: raise HTTPException(409,str(e))

class TestPaymentStart(BaseModel):
    confirmation_id:str=Field(min_length=16,max_length=128)
    second_confirmation:bool=False

class TestPaymentCheck(BaseModel):
    attempt_id:str=Field(pattern=r'^[a-f0-9]{24}$')

class TestPaymentVerify(TestPaymentCheck):
    razorpay_order_id:str=Field(pattern=r'^order_[A-Za-z0-9]{6,64}$')
    razorpay_payment_id:str=Field(pattern=r'^pay_[A-Za-z0-9]{6,64}$')
    razorpay_signature:str=Field(pattern=r'^[a-f0-9]{64}$')

def payment_user():
    registered_account()
    if not payments.config(): raise HTTPException(503,'Razorpay Test Mode is not configured.')

def payment_public(a):
    return {'attempt_id':a['id'],'gateway_order_id':a['gateway_order_id'],
            'key_id':payments.config()[0] if payments.config() else None,
            'amount':a['amount'],'currency':'INR','status':a['status'],
            'items':a['order']['items'],'address':a['order']['address'],
            'order_id':a['order']['order_id'] if a['status']=='test_captured' else None}

def payment_attempt(s,key):
    a=next((a for a in s.get('test_payments',[]) if a['id']==key),None)
    if not a: raise HTTPException(404,'Payment attempt not found.')
    return a

@app.get('/api/payments')
def payment_history():
    registered_account()
    with state(False) as s:
        return {'enabled':bool(payments.config()),'attempts':[payment_public(a) for a in s.get('test_payments',[])][-50:]}

@app.post('/api/payments/start')
def payment_start(body:TestPaymentStart):
    payment_user()
    try:
        with state() as s:
            attempts=s.setdefault('test_payments',[])
            proof=digest(body.confirmation_id)
            for a in attempts:
                if a['preview_hash']==proof or proof in a.get('preview_aliases',[]): return payment_public(a)
            a=s['preview']
            result=cart(s)
            if not result.items or not a or a[0]!=proof or time.time()>=a[1] or result.total!=a[2]:
                raise HTTPException(409,'Preview expired or changed. Review your bag again.')
            if result.requires_second_confirmation and not body.second_confirmation:
                raise HTTPException(409,'Confirm again above ₹2,000.')
            for pending in attempts:
                if pending['status']=='pending' and pending['basket']==s['cart'] and pending['profile']==s['profile']:
                    pending['preview_aliases']=(pending.get('preview_aliases',[])+[proof])[-20:]
                    s['preview']=None
                    return payment_public(pending)
            if sum(x['status']=='pending' for x in attempts)>=20:
                raise HTTPException(409,'Check existing pending test payments first.')
            attempt_id=secrets.token_hex(12)
            order=Order(**result.model_dump(),order_id=secrets.token_hex(6),status='PLACED',
                        created=time.time(),address=s['profile']['address'],payment_method='razorpay_test')
            gateway_id=payments.create_order(result.total*100,'twiggy_'+attempt_id)
            record={'id':attempt_id,'preview_hash':proof,'gateway_order_id':gateway_id,
                     'amount':result.total*100,'status':'pending','order':order.model_dump(),
                     'basket':dict(s['cart']),'profile':dict(s['profile'])}
            attempts.append(record)
            s['preview']=None
            return payment_public(record)
    except payments.GatewayError as e: raise HTTPException(502,str(e))
    except ValueError as e: raise HTTPException(409,str(e))

def finalize_test_payment(s,a,payment):
    if a['status']=='test_captured': return payment_public(a)
    if not payments.matching_payment(payment,a['gateway_order_id'],a['amount']):
        return payment_public(a)
    # Same transaction as the captured marker; repeated callbacks cannot create another order.
    order=a['order']
    order.update(created=time.time(),payment_status='test_captured',payment_id=payment['id'])
    s['orders'].insert(0,order)
    a['status']='test_captured'
    if s['cart']==a['basket'] and s['profile']==a['profile'] and s['preview'] is None:
        s.update(cart={},preview=None)
    return payment_public(a)

@app.post('/api/payments/verify')
def payment_verify(body:TestPaymentVerify):
    payment_user()
    try:
        with state() as s:
            a=payment_attempt(s,body.attempt_id)
            if body.razorpay_order_id!=a['gateway_order_id'] or not payments.verify_signature(
                    a['gateway_order_id'],body.razorpay_payment_id,body.razorpay_signature):
                raise HTTPException(400,'Invalid payment signature.')
            if a['status']=='test_captured': return payment_public(a)
            payment=payments.fetch_payment(body.razorpay_payment_id)
            if payment.get('id')!=body.razorpay_payment_id or payment.get('order_id')!=a['gateway_order_id'] or payment.get('amount')!=a['amount'] or payment.get('currency')!='INR':
                raise HTTPException(409,'Gateway payment does not match this order.')
            return finalize_test_payment(s,a,payment)
    except payments.GatewayError as e: raise HTTPException(502,str(e))

@app.post('/api/payments/reconcile')
def payment_reconcile(body:TestPaymentCheck):
    payment_user()
    try:
        with state() as s:
            a=payment_attempt(s,body.attempt_id)
            if a['status']=='test_captured': return payment_public(a)
            for payment in payments.fetch_order_payments(a['gateway_order_id']):
                if payments.matching_payment(payment,a['gateway_order_id'],a['amount']):
                    return finalize_test_payment(s,a,payment)
            return payment_public(a)
    except payments.GatewayError as e: raise HTTPException(502,str(e))

@app.get('/api/me')
def me():
    with state(False) as s:
        return dict(taste_id=hashlib.sha256(('taste:'+str(uid.get())).encode()).hexdigest()[:24],profile=s['profile'],orders=[status(o) for o in s['orders']],cart=cart(s))

class AccountName(BaseModel):
    display_name:str=Field(min_length=1,max_length=60)

    @field_validator('display_name')
    @classmethod
    def clean_name(cls,value):
        value=value.strip()
        if not value or any(ord(ch)<32 or ord(ch)==127 for ch in value):
            raise ValueError('Enter a valid name')
        return value

@app.get('/api/account')
def account_details():
    with db(False) as c:
        row=c.execute('''SELECT u.email,u.state,l.joined,l.last_login,
            EXISTS (SELECT 1 FROM oauth_identities o WHERE o.uid=u.id)
            FROM users u LEFT JOIN login_stats l ON l.uid=u.id WHERE u.id=?''',
            (uid.get(),)).fetchone()
    if not row or not row[0]: raise HTTPException(403,'Sign in to access your profile')
    data=json.loads(row[1])
    return {'email':row[0],'profile':Profile.model_validate(data['profile']).model_dump(),
            'provider':'Google' if row[4] else 'Email and password',
            'joined':row[2],'last_login':row[3],'order_count':len(data['orders'])}

@app.patch('/api/account')
def update_account(body:AccountName):
    registered_account()
    with state() as s:
        s['profile']['display_name']=body.display_name
    return account_details()

class SavedTurn(BaseModel):
    question:str=Field(min_length=1,max_length=400)
    answer:str=Field(min_length=1,max_length=2000)

def registered_account():
    with db(False) as c:
        row=c.execute('SELECT email FROM users WHERE id=?',(uid.get(),)).fetchone()
    if not row or not row[0]: raise HTTPException(403,'Sign in to save chat history')

@app.get('/api/chat-history')
def get_chat_history():
    registered_account()
    with state(False) as s:
        return {'turns':s.get('chat_history',[])}

@app.post('/api/chat-history')
def save_chat_history(turn:SavedTurn):
    registered_account()
    with state() as s:
        items=s.get('chat_history',[])
        items.append(dict(**turn.model_dump(),created_at=time.time()))
        s['chat_history']=items[-50:]
    return {'ok':True}

@app.delete('/api/chat-history')
def clear_chat_history():
    registered_account()
    with state() as s:
        s.pop('chat_history',None)
    return {'ok':True}

@app.put('/api/profile')
def profile(p:Profile):
    if (p.lat is None)!=(p.lng is None): raise HTTPException(422,'Provide both coordinates or neither')
    if p.lat is not None and nearest(p.lat,p.lng,centers)['city']!=p.city: raise HTTPException(422,'Coordinates are outside the selected demo city')
    with state() as s:
        if p.city!=s['profile']['city']: s['cart'].clear()
        s.update(profile=p.model_dump(),preview=None)
        try: cart(s)
        except ValueError: s['cart'].clear()
    return me()

@app.get('/api/events/{key}')
async def events(key:str):
    async def stream():
        last=''
        while True:
            try: o=await run_in_threadpool(track_order,key)
            except ValueError: return
            if o.status!=last:
                yield 'data: '+o.model_dump_json()+'\n\n'
                last=o.status
            if last in ('CANCELLED','DELIVERED'): return
            await asyncio.sleep(2)
    return StreamingResponse(stream(),media_type='text/event-stream',headers={'X-Accel-Buffering':'no'})

@app.post('/api/commerce/{name}')
async def commerce(name:str,args:dict):
    try:
        result=await mcp.call_tool(name,args)
        return result[1]
    except Exception as e:
        message=str(e).split(': ',1)[-1]
        if len(message)>100 or 'sql' in message.lower(): message='Unable to complete request'
        raise HTTPException(400,message)

@app.get('/healthz')
def health():
    with db(False) as c: c.execute('SELECT 1').fetchone()
    return {'ok':True,'restaurants':len(stores),'dishes':len(dishes)}

@app.get('/system/locations')
def system_locations():
    city_names={t.strip() for row in Path('web/regions.txt').read_text().splitlines() if '|' in row for t in row.split('|')[1].split(',') if t.strip()}
    return {'ordering':list(centers),'discovery':sorted(city_names|set(centers))}

@app.get('/system/status')
def system_status():
    with db(False) as c: c.execute('SELECT 1').fetchone()
    result={'payment':'razorpay_test' if payments.config() else 'simulation_only','api':'ready','database':'PostgreSQL' if DSN else 'SQLite','planner':provider_config(),
            'restaurants':len(stores),'dishes':len(dishes),'cities':list(centers)}
    try:
        rows=json.loads(Path('results.json').read_text())
        good=sum(bool(r['success']) for r in rows)
        result['evaluation']={'cases':len(rows),'success':good,'violations':sum(bool(r['violation']) for r in rows),
                              'avg_calls':round(sum(len(r['calls']) for r in rows)/len(rows),2),
                              'scope':'Committed local first-turn evaluation; not a live test'}
    except (OSError,ValueError,KeyError,ZeroDivisionError): result['evaluation']=None
    return result

@app.get('/api/discover')
def discover():
    # Same profile, menu, prices and ETA as the remote MCP tools.
    return search_restaurants(limit=500)

class Basket(BaseModel):
    items:dict[str,int]=Field(max_length=25)
    expected:dict[str,int]=Field(max_length=25)

@app.put('/api/bag')
def replace_bag(body:Basket):
    with state() as s:
        if body.expected!=s['cart']:
            raise HTTPException(409,'Your bag changed in another window. Review it and retry.')
        lines=body.items
        if any(k not in dishes or not 1<=v<=99 for k,v in lines.items()):
            raise HTTPException(400,'Invalid dish or quantity')
        s.update(cart=lines,preview=None)
        try: return cart(s)
        except ValueError as e: raise HTTPException(400,str(e))


def load_catalog():
    places=json.loads(Path("web/places.json").read_text())
    for line in Path("web/regions.txt").read_text().splitlines():
        region,cities,food=line.split("|")
        for dish in food.split(","):
            yield (region+" "+cities+" "+dish).casefold(),dict(region=region,dish=dish)
        for city in cities.split(","):
            for name,_ in places.get(city,[]):
                yield (region+" "+city+" "+name).casefold(),dict(city=city,restaurant=name,region=region)

catalog_index=tuple(load_catalog())

from fastapi import Query, Header
from typing import Annotated

@app.get("/india/catalog")
def nationwide(q:Annotated[str,Query(max_length=120)]="",limit:int=50,offset:int=0):
    terms=q.casefold().split()
    results=[item for text,item in catalog_index if all(t in text for t in terms)]
    start=max(0,offset)
    return dict(total=len(results),items=results[start:start+min(100,max(1,limit))],orderable=False)

def comparison_menu():
    for d in dishes.values():
        r=stores[d['restaurant_id']]
        if not r['is_open']: continue
        p=dict(city=r['city'],lat=None,lng=None,diet='nonveg',allergens=[])
        yield dict(city=r['city'],name=d['name'],restaurant=r['name'],price=d['price'],
                   eta=detail(p,d).eta_minutes,rating=d['rating'],veg=d['veg_type']=='veg')

demo_menu=tuple(comparison_menu())

@app.get('/india/compare')
def compare(city:Annotated[str,Query(max_length=50)],budget:Annotated[int,Query(ge=1,le=50000)],
            people:Annotated[int,Query(ge=1,le=12)]=1,veg:bool=False,
            sort:Literal['price','eta','rating']='price',q:Annotated[str,Query(max_length=80)]=''):
    result=[dict(row,total=row['price']*people) for row in demo_menu
            if row['city'].casefold()==city.strip().casefold() and row['price']*people<=budget
            and (not veg or row['veg']) and q.strip().casefold() in row['name'].casefold()]
    result.sort(key=lambda r:(-r['rating'] if sort=='rating' else r[sort],r['price'],r['eta']))
    return dict(items=result[:6],total=len(result),demo=True)

@app.get('/')
def home(): return FileResponse('web/landing.html')
@app.get('/explore',include_in_schema=False)
def explore(): return FileResponse('web/index.html')
@app.get('/genie',include_in_schema=False)
def genie_page(): return FileResponse('web/kitchen.html')

@app.get('/payment',include_in_schema=False)
def payment_page(): return FileResponse('web/payment.html')

@app.get('/profile',include_in_schema=False)
def profile_page(): return FileResponse('web/profile.html')

@app.get('/studio',include_in_schema=False)
def studio_page(): return FileResponse('web/studio.html')

@app.get('/group',include_in_schema=False)
def group_page(): return FileResponse('web/group.html')

def owner_hash():
    key=os.getenv('TWIGGY_OWNER_KEY','').strip()
    if key: return digest(key) if len(key)>=32 else ''
    value=os.getenv('TWIGGY_OWNER_SHA256','')
    return value if re.fullmatch('[0-9a-f]{64}',value) else ''

def check_owner(request):
    expected=owner_hash()
    if not expected: raise HTTPException(404,'Owner access is disabled')
    header=request.headers.get('authorization','')
    if not header.startswith('Bearer ') or not secrets.compare_digest(digest(header[7:]),expected):
        raise HTTPException(401,'Invalid owner key')

@app.get('/owner',include_in_schema=False)
def owner_page():
    return FileResponse('web/owner.html')

@app.get('/owner/report',include_in_schema=False)
def owner_report(request:Request,offset:Annotated[int,Query(ge=0,le=100000000)]=0):
    check_owner(request)
    with db(False) as c:
        registered,unique,total=c.execute("""SELECT COUNT(*),COUNT(s.last_login),
            COALESCE(SUM(s.successes),0) FROM users u LEFT JOIN login_stats s ON u.id=s.uid
            WHERE u.email IS NOT NULL""").fetchone()
        records=c.execute("""SELECT u.email,s.joined,COALESCE(s.successes,0),s.last_login
            FROM users u LEFT JOIN login_stats s ON u.id=s.uid WHERE u.email IS NOT NULL
            ORDER BY u.id DESC LIMIT 50 OFFSET ?""",(offset,)).fetchall()
    return dict(registered=registered,unique=unique,total=total,
                rows=[dict(email=e,joined=j,logins=n,last=t) for e,j,n,t in records])

@app.get('/owner/events.csv',include_in_schema=False)
def owner_events(request:Request):
    check_owner(request)
    with db(False) as c:
        records=c.execute("SELECT u.email,e.event,e.occurred FROM login_events e JOIN users u ON u.id=e.uid ORDER BY e.id DESC LIMIT 10000").fetchall()
    from datetime import datetime, timezone
    out=io.StringIO(); writer=csv.writer(out)
    writer.writerow(['email','event','utc_timestamp'])
    for email,event,occurred in records:
        # Avoid spreadsheet formula execution from user-entered values.
        if email.lstrip().startswith(('=','+','-','@','\t','\r','\n')): email="'"+email
        writer.writerow([email,event,datetime.fromtimestamp(occurred,timezone.utc).isoformat()])
    return Response(out.getvalue(),media_type='text/csv',headers={'Content-Disposition':'attachment; filename="twiggy-account-events.csv"','Cache-Control':'no-store'})

class GroupEdit(BaseModel):
    dish_id:str
    quantity:int=Field(ge=0,le=12)

def group_read(c,key,write=False):
    if not re.fullmatch(r'[a-zA-Z0-9_-]{24,64}',key): raise HTTPException(404,'Group not found')
    row=c.execute('SELECT host,expires,payload FROM meal_groups WHERE id=?'+(' FOR UPDATE' if write and DSN else ''),(digest(key),)).fetchone()
    if not row or row[1]<time.time(): raise HTTPException(404,'Group expired or not found')
    return row[0],json.loads(row[2])

def group_response(host,g):
    return {'host':host==uid.get(),'city':g['city'],'restaurant_id':g['restaurant_id'],
            'items':[{'dish_id':k,'name':dishes[k]['name'],'quantity':q,'price':dishes[k]['price'],'mine':str(uid.get())==member}
                     for member,lines in g['lines'].items() for k,q in lines.items()],
            'members':len(g['lines'])}

@app.post('/api/groups')
def group_create():
    with state(False) as s:
        p=s['profile']
    key=secrets.token_urlsafe(24)
    g={'city':p['city'],'restaurant_id':None,'lines':{}}
    with db() as c:
        c.execute('DELETE FROM meal_groups WHERE expires<?',(time.time(),))
        c.execute('INSERT INTO meal_groups VALUES(?,?,?,?)',(digest(key),uid.get(),time.time()+86400,json.dumps(g)))
    return {'invite':key,**group_response(uid.get(),g)}

@app.get('/api/groups/shared')
def group_get(key:Annotated[str,Header(alias="X-Group-Invite")]):
    with db(False) as c: host,g=group_read(c,key)
    return group_response(host,g)

@app.put('/api/groups/shared')
def group_edit(key:Annotated[str,Header(alias="X-Group-Invite")],body:GroupEdit):
    with state(False) as s: p=s['profile']
    with db() as c:
        host,g=group_read(c,key,True)
        if p['city']!=g['city']: raise HTTPException(400,'Choose the group city in your profile first')
        d=dishes.get(body.dish_id)
        if not d: raise HTTPException(400,'Unknown dish')
        mine=g['lines'].get(str(uid.get()),{})
        if body.quantity:
            try: detail(p,d,body.quantity)
            except ValueError as e: raise HTTPException(400,str(e))
            if g['restaurant_id'] and d['restaurant_id']!=g['restaurant_id']: raise HTTPException(400,'Choose the same kitchen')
            g['restaurant_id']=d['restaurant_id']
            mine[body.dish_id]=body.quantity
        else: mine.pop(body.dish_id,None)
        if len(mine)>12 or sum(dishes[k]['price']*q for k,q in mine.items())>p['budget']: raise HTTPException(400,'Your proposal exceeds your personal limits')
        if mine: g['lines'][str(uid.get())]=mine
        else: g['lines'].pop(str(uid.get()),None)
        if not g['lines']: g['restaurant_id']=None
        if len(g['lines'])>20: raise HTTPException(400,'Group is full')
        c.execute('UPDATE meal_groups SET payload=? WHERE id=?',(json.dumps(g),digest(key)))
    return group_response(host,g)

@app.post('/api/groups/shared/import')
def group_import(key:Annotated[str,Header(alias="X-Group-Invite")]):
    with db(False) as c: host,g=group_read(c,key)
    if host!=uid.get(): raise HTTPException(403,'Only the host can import')
    merged={}
    for lines in g['lines'].values():
        for k,q in lines.items(): merged[k]=merged.get(k,0)+q
    if not merged: raise HTTPException(400,'Group is empty')
    with state() as s:
        if s['cart']: raise HTTPException(409,'Empty your current cart first')
        if len(merged)>25 or max(merged.values())>99: raise HTTPException(400,'Group is too large')
        s.update(cart=merged,preview=None)
        try: return cart(s)
        except ValueError as e: raise HTTPException(400,str(e))

app.mount('/web',StaticFiles(directory='web'))
app.mount('/',remote)
