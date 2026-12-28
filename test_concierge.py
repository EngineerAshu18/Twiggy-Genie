import os, secrets, tempfile, csv, io
from pathlib import Path
from fastapi.testclient import TestClient
db=Path('concierge-test-'+secrets.token_hex(6)+'.db')
os.environ['DATABASE']=str(db)
os.environ.pop('DATABASE_URL',None)
owner=secrets.token_urlsafe(40)
os.environ['TWIGGY_OWNER_KEY']=owner
os.environ.pop('OWNER_NOTIFICATION_EMAIL',None)
try:
    from main import app
    with TestClient(app) as c:
        assert 'One conversation' in c.get('/').text
        assert c.get('/explore').status_code==200
        assert len(c.get('/system/locations').json()['discovery'])>=100
        acc={'email':'test@example.org','password':'long-test-password'}
        t=c.post('/api/signup',json=acc).json()['token']
        h={'Authorization':'Bearer '+t}
        assert c.post('/api/login',json=acc).status_code==200
        assert c.post('/api/login',json={**acc,'password':'bad-password'}).status_code==401
        assert c.get('/owner/events.csv',headers=h).status_code==401
        rows=list(csv.DictReader(io.StringIO(c.get('/owner/events.csv',headers={'Authorization':'Bearer '+owner}).text)))
        assert [r['event'] for r in rows]==['login','signup']
        assert c.post('/api/location/resolve',json={'lat':28.614,'lng':77.209},headers=h).json()['city']=='Delhi'
        assert not c.post('/api/location/resolve',json={'lat':26.8467,'lng':80.9462},headers=h).json()['supported']
        assert c.post('/api/location/resolve',json={'lat':22,'lng':180},headers={}).status_code==401
        def tool(name,args={}): return c.post('/api/commerce/'+name,json=args,headers=h).json()
        items=tool('search_restaurants',{'max_price':250})['dishes']
        assert items
        tool('add_to_cart',{'dish_id':items[0]['id']})
        preview=tool('preview_order')
        args={'confirmation_id':preview['confirmation_id'],'method':'demo_upi'}
        other=c.post('/api/eval/token',json={}).json()['token']
        assert c.post('/api/checkout/demo',json=args,headers={'Authorization':'Bearer '+other}).status_code==409
        assert c.post('/api/checkout/demo',json={**args,'method':'live_card'},headers=h).status_code==422
        r=c.post('/api/checkout/demo',json=args,headers=h)
        assert r.status_code==200 and r.json()['payment_method']=='demo_upi'
        assert c.post('/api/checkout/demo',json=args,headers=h).status_code==409
        assert c.get('/api/me',headers=h).json()['orders'][0]['payment_method']=='demo_upi'
        print('PASS: AI landing, catalogue routes, GPS coverage and auth, persistent owner export, payment validation, token isolation, replay prevention')
finally:
    db.unlink(missing_ok=True)
