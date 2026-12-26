from fastapi.testclient import TestClient
from main import app
c=TestClient(app)
for order in ['eta','rating','price']:
    data=c.get('/india/compare',params=dict(city='Delhi',people=2,budget=600,veg=True,sort=order)).json()
    items=data['items']
    assert items and all(x['veg'] and x['total']==2*x['price']<=600 for x in items)
    keys=[x[order] for x in items]
    assert keys==sorted(keys,reverse=order=='rating')
assert c.get('/india/compare?city=Delhi&people=0&budget=500').status_code==422
assert c.get('/india/compare?city=Delhi&budget=1').json()['total']==0
assert c.get('/india/catalog?q=litti%20patna').json()['total']>0
assert c.get('/india/catalog?limit=200').json()['items'].__len__()==100
print('comparison and catalog OK')
