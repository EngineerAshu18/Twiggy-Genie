import os, tempfile
from unittest.mock import patch, Mock
from urllib.parse import urlparse,parse_qs
from fastapi.testclient import TestClient
with tempfile.TemporaryDirectory() as tmp:
    os.environ['DATABASE']=tmp+'/auth.db'
    os.environ.pop('DATABASE_URL',None)
    os.environ.update(SUPABASE_URL='https://exampleproject.supabase.co',SUPABASE_PUBLISHABLE_KEY='sb_publishable_mock',APP_PUBLIC_URL='http://127.0.0.1:8011')
    from main import app
    from oauth import identity
    import oauth
    c=TestClient(app,base_url='http://127.0.0.1:8011',follow_redirects=False)
    origin={'Origin':'http://127.0.0.1:8011'}
    subject='12345678-1234-1234-1234-123456789012'
    user={'id':subject,'email':'google@example.org','email_confirmed_at':'2026-12-29T00:00:00Z','identities':[{'provider':'google'}],'user_metadata':{'full_name':'Demo Customer'}}
    token_resp=Mock();token_resp.json.return_value={'access_token':'mock-access'}
    user_resp=Mock();user_resp.json.return_value=user
    client=Mock();client.post.return_value=token_resp;client.get.return_value=user_resp
    with patch('oauth.httpx.Client') as factory:
        factory.return_value.__enter__.return_value=client
        assert identity(oauth.settings(),'code','verifier')==(subject,'google@example.org','Demo Customer')
        user_resp.json.return_value={**user,'email_confirmed_at':None}
        try:identity(oauth.settings(),'code','verifier')
        except ValueError:pass
        else:raise AssertionError('Unverified identity accepted')
    assert c.get('/auth/config').json()['google']
    assert c.get('/auth/callback?code=forged').headers['location']=='/?oauth=failed'
    r=c.get('/auth/google');assert r.status_code==307
    params=parse_qs(urlparse(r.headers['location']).query)
    assert params['provider']==['google'] and params['code_challenge_method']==['s256']
    assert 'HttpOnly' in r.headers['set-cookie']
    with patch('oauth.identity',return_value=(subject,'google@example.org','Demo Customer')):
        r=c.get('/auth/callback?code=mock')
        assert r.headers['location']=='/?oauth=ready'
        assert c.post('/auth/session',headers={'Origin':'https://evil.example'}).status_code==403
        r=c.post('/auth/session',headers=origin);assert r.status_code==200,r.text
        auth={'Authorization':'Bearer '+r.json()['token']}
        assert c.get('/api/me',headers=auth).json()['profile']['display_name']=='Demo Customer'
        assert c.post('/auth/session',headers=origin).status_code==401
        assert c.post('/api/login',json={'email':'google@example.org','password':'wrong-password'}).status_code==401
        c.get('/auth/google');assert c.get('/auth/callback?code=mock').headers['location']=='/?oauth=ready'
        r=c.post('/auth/session',headers=origin);assert r.status_code==200
        assert c.get('/api/me',headers={'Authorization':'Bearer '+r.json()['token']}).json()['taste_id']==c.get('/api/me',headers=auth).json()['taste_id']
    assert c.post('/api/signup',json={'email':'existing@example.org','password':'strong-password'}).status_code==200
    c.get('/auth/google')
    with patch('oauth.identity',return_value=('another-subject','existing@example.org','Other')):
        assert c.get('/auth/callback?code=mock').headers['location']=='/?oauth=existing'
    assert c.post('/auth/session',headers=origin).status_code==401
    # Chat history is account-scoped; no guest or different account may read it.
    turn={'question':'Show dosa','answer':'Here are the matches'}
    assert c.post('/api/chat-history',headers=auth,json=turn).status_code==200
    assert c.get('/api/chat-history',headers=auth).json()['turns'][0]['question']=='Show dosa'
    guest=c.post('/api/eval/token',json={}).json()['token']
    assert c.get('/api/chat-history',headers={'Authorization':'Bearer '+guest}).status_code==403
    other=c.post('/api/login',json={'email':'existing@example.org','password':'strong-password'}).json()['token']
    assert c.get('/api/chat-history',headers={'Authorization':'Bearer '+other}).json()['turns']==[]
    assert c.get('/profile').status_code==200
    assert c.get('/api/account').status_code==401
    assert c.get('/api/account',headers={'Authorization':'Bearer '+guest}).status_code==403
    assert c.patch('/api/account',headers={'Authorization':'Bearer '+guest},json={'display_name':'Guest'}).status_code==403
    a=c.get('/api/account',headers=auth).json()
    assert a['email']=='google@example.org' and a['provider']=='Google'
    assert a['profile']['display_name']=='Demo Customer'
    assert 'pw' not in a and 'token' not in a
    assert c.patch('/api/account',headers=auth,json={'display_name':'  Updated Customer  '}).status_code==200
    assert c.get('/api/me',headers=auth).json()['profile']['display_name']=='Updated Customer'
    assert c.get('/api/account',headers=auth).json()['profile']['budget']==a['profile']['budget']
    assert c.patch('/api/account',headers=auth,json={'display_name':'   '}).status_code==422
    other_details=c.get('/api/account',headers={'Authorization':'Bearer '+other}).json()
    assert other_details['email']=='existing@example.org' and other_details['provider']=='Email and password'
    assert other_details['profile']['display_name']!='Updated Customer'
    print('PASS: profile identity, display-name persistence, guest isolation and account separation')
    assert c.delete('/api/chat-history',headers=auth).status_code==200
    assert c.get('/api/chat-history',headers=auth).json()['turns']==[]
    print('PASS: account-scoped saved chat, guest isolation, deletion')
    print('PASS: OAuth PKCE, verified identity, one-time exchange, origin enforcement, returning identity, password-account collision')
