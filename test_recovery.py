import tempfile, os, secrets
from pathlib import Path
from fastapi.testclient import TestClient
with tempfile.TemporaryDirectory() as tmp:
    for k in ('DATABASE_URL','TWIGGY_OWNER_KEY','pm_id','SMTP_USER'):
        os.environ.pop(k,None)
    os.environ.update(DATABASE=str(Path(tmp)/'reset.db'),APP_PUBLIC_URL='https://twiggy-genie.helpothers.space',
                      SMTP_HOST='smtp.invalid',SMTP_FROM='sender@example.org')
    import main
    main.notify=lambda *_:None
    sent=[]
    main.send_mail=lambda *args:sent.append(args)
    c=TestClient(main.app)
    key=secrets.token_urlsafe(40)
    os.environ['TWIGGY_OWNER_SHA256']=main.digest(key)
    for page in ('/owner/report','/owner/events.csv'):
        assert c.get(page,headers={'Authorization':'Bearer '+key}).status_code==200
        assert c.get(page,headers={'Authorization':'Bearer bad'}).status_code==401
    account=dict(email='tester@example.org',password='old-password')
    token=c.post('/api/signup',json=account).json()['token']
    auth={'Authorization':'Bearer '+token}
    def forgot(email):
        return c.post('/auth/forgot',json={'email':email},headers={'Host':'untrusted.invalid'}).json()
    with main.db() as db:
        db.execute("INSERT INTO users(email,pw,state) VALUES(?,NULL,?)",('google@example.org','{}'))
    assert forgot('missing@example.org')==forgot('google@example.org')=={'ok':True} and not sent
    assert forgot(account['email'])==forgot(account['email'])=={'ok':True} and len(sent)==1
    assert sent[0][0]==account['email'] and 'https://twiggy-genie.helpothers.space/#reset=' in sent[0][2]
    code=sent[0][2].split('#reset=')[1].split()[0]
    def reset(value):
        return c.post('/auth/reset',json={'token':value,'password':'new-password'}).status_code
    assert reset('Z'*43)==400 and reset(code)==200 and reset(code)==400
    assert c.get('/api/me',headers=auth).status_code==401
    assert c.post('/api/login',json=account).status_code==401
    account['password']='new-password'
    assert c.post('/api/login',json=account).status_code==200
    forgot(account['email'])
    with main.db() as db: db.execute('UPDATE password_resets SET expires=0')
    assert reset(sent[-1][2].split('#reset=')[1].split()[0])==400
    print('PASS: owner hash, recipient isolation, Google-only, cooldown, expiry, one-time reset, session logout and login')
