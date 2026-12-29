import os, secrets
from pathlib import Path
from fastapi.testclient import TestClient
path=Path('check-'+secrets.token_hex(8)+'.db')
os.environ['DATABASE']=str(path)
os.environ.pop('DATABASE_URL',None)
os.environ.pop('TWIGGY_OWNER_KEY',None)
try:
    from main import app
    c=TestClient(app)
    def report(token=''):
        return c.get('/owner/report',headers={'Authorization':'Bearer '+token} if token else {})
    assert report().status_code==404
    key=secrets.token_urlsafe(40)
    os.environ['TWIGGY_OWNER_KEY']=key
    assert report().status_code==401
    page=c.get('/owner')
    assert page.status_code==200
    assert 'lang="en"' in page.text and 'Owner Access Only' in page.text
    assert not any('\u0900' <= ch <= '\u097f' for ch in page.text)
    assert not any('\u0900' <= ch <= '\u097f' for ch in c.get('/web/owner.js').text)
    guest=c.post('/api/eval/token',json={}).json()['token']
    assert report(guest).status_code==401
    assert report(key).json()['registered']==0
    user={'email':'One@EXAMPLE.org','password':secrets.token_urlsafe(18)}
    account=c.post('/api/signup',json=user).json()['token']
    assert report(account).status_code==401
    assert c.post('/api/signup',json=user).status_code==409
    assert c.post('/api/login',json={**user,'password':'wrong-password'}).status_code==401
    assert report(key).json()['total']==0
    for _ in range(2):
        assert c.post('/api/login',json=user).status_code==200
    assert c.post('/api/signup',json={**user,'email':'two@example.org'}).status_code==200
    r=report(key)
    result=r.json()
    assert r.headers['cache-control']=='no-store'
    assert (result['registered'],result['unique'],result['total'])==(2,1,2)
    assert result['rows'][1]['email']=='one@example.org'
    assert result['rows'][1]['logins']==2 and result['rows'][1]['last']
    assert set(result['rows'][0])=={'email','joined','last','logins'}
    assert c.get('/web/genie.db').status_code==404
    assert c.get('/web/.private/owner.key').status_code==404
    print('PASS: owner access, disabled default, counts, duplicate, failed login, guest, privacy')
finally:
    path.unlink(missing_ok=True)
