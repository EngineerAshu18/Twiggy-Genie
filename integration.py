"""Use an isolated local DB. This test advances order timestamps to exercise the simulator."""
import time,sqlite3,os,secrets
from concurrent.futures import ThreadPoolExecutor
import httpx
h=httpx.Client(base_url='http://127.0.0.1:8011',trust_env=False)
account={'email':secrets.token_hex(8)+'@example.org','password':secrets.token_hex(10)}
assert h.post('/api/signup',json=account).status_code==200
assert h.post('/api/signup',json=account).status_code==409
assert h.post('/api/login',json=dict(account,password='wrongpass')).status_code==401
token=h.post('/api/login',json=account).json()['token']
h.headers['Authorization']='Bearer '+token
assert h.get('/api/me').json()['profile']['city']=='Bengaluru'
def call(name,**args):return h.post('/api/commerce/'+name,json=args)
assert call('add_to_cart',dish_id='D0001').status_code==200
assert call('add_to_cart',dish_id='D0001').status_code==400
def preview():return call('preview_order').json()['confirmation_id']
def place(key):return call('place_order',confirmation_id=key)
key=preview()
db=sqlite3.connect(os.getenv('DATABASE','test.db'))
def change(path,value):
    with db:
        db.execute("UPDATE users SET state=json_set(state,?,?) WHERE email=?",(path,value,account['email']))
change('$.preview[1]',0)
assert place(key).status_code==400
key=preview()
with ThreadPoolExecutor(2) as pool: responses=list(pool.map(place,[key,key]))
assert sorted(r.status_code for r in responses)==[200,400]
order_id=next(r.json()['order_id'] for r in responses if r.is_success)
for i,name in enumerate(['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED']):
    change('$.orders[0].created',time.time()-20*i)
    assert call('track_order',order_id=order_id).json()['status']==name
assert 'DELIVERED' in h.get('/api/events/'+order_id).text
assert call('cancel_order',order_id=order_id).status_code==400
h.post('/api/logout')
assert h.get('/api/me').status_code==401
print('Accounts, budget, expiry, concurrent checkout, 5 states, SSE and logout passed')
