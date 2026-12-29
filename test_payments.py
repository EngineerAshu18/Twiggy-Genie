"""No live network, secrets or charges: mocked gateway, real app and isolated SQLite."""
import hashlib, hmac, os, tempfile
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient

with tempfile.TemporaryDirectory() as temp:
    os.environ['DATABASE']=str(Path(temp)/'test.db')
    os.environ.pop('DATABASE_URL',None)
    os.environ.pop('OWNER_NOTIFICATION_EMAIL',None)
    os.environ['RAZORPAY_KEY_ID']='rzp_test_MockOnly'
    os.environ['RAZORPAY_KEY_SECRET']='mock-secret-not-real'
    from main import app
    import payments
    with TestClient(app) as c:
        def account(email):
            return {'Authorization':'Bearer '+c.post('/api/signup',json={'email':email,'password':'test-password-long'}).json()['token']}
        h=account('first@example.org')
        other=account('second@example.org')
        guest={'Authorization':'Bearer '+c.post('/api/eval/token',json={}).json()['token']}
        def post(path,data,headers=h): return c.post('/api/'+path,json=data,headers=headers)
        def tool(name,args={}):
            r=post('commerce/'+name,args);assert r.status_code==200,r.text;return r.json()
        def me(): return c.get('/api/me',headers=h).json()
        def prepare():
            dish=tool('search_restaurants',{'max_price':250})['dishes'][0]
            tool('add_to_cart',{'dish_id':dish['id']})
            return tool('preview_order')
        assert c.get('/payment').status_code==200
        assert c.get('/api/payments').status_code==401
        assert c.get('/api/payments',headers=guest).status_code==403
        with patch.dict(os.environ,{'RAZORPAY_KEY_ID':'rzp_live_Disallowed'}):
            assert not payments.config()
            assert not c.get('/api/payments',headers=h).json()['enabled']
            assert post('payments/start',{'confirmation_id':'x'*24}).status_code==503
        p=prepare()
        proof={'confirmation_id':p['confirmation_id']}
        with patch('payments.create_order',side_effect=['order_MockFirst','order_MockSecond']) as create:
            assert post('payments/start',{'confirmation_id':'x'*24}).status_code==409
            assert post('payments/start',proof,guest).status_code==403
            r=post('payments/start',{**proof,'amount':1});assert r.status_code==200,r.text
            a=r.json()
            assert a['amount']==p['total']*100
            assert create.call_args.args[0]==a['amount']
            assert not me()['orders']
            assert post('payments/start',proof).json()==a
            # A new preview for the same pending basket also reuses its order.
            p2=tool('preview_order')
            assert post('payments/start',{'confirmation_id':p2['confirmation_id']}).json()==a
            assert create.call_count==1
            sig=hmac.new(b'mock-secret-not-real',(a['gateway_order_id']+'|pay_MockFirst').encode(),hashlib.sha256).hexdigest()
            data={'attempt_id':a['attempt_id'],'razorpay_order_id':a['gateway_order_id'],'razorpay_payment_id':'pay_MockFirst','razorpay_signature':sig}
            assert post('payments/verify',data,other).status_code==404
            assert post('payments/verify',{**data,'razorpay_signature':'0'*64}).status_code==400
            pay={'id':'pay_MockFirst','order_id':a['gateway_order_id'],'amount':a['amount'],'currency':'INR','status':'authorized','captured':False}
            with patch('payments.fetch_payment',return_value={**pay,'amount':1}):
                assert post('payments/verify',data).status_code==409
            with patch('payments.fetch_payment',return_value=pay):
                assert post('payments/verify',data).json()['status']=='pending'
            assert not me()['orders']
            with patch('payments.fetch_payment',return_value={**pay,'status':'captured','captured':True}) as fetch:
                assert post('payments/verify',data).json()['status']=='test_captured'
                assert post('payments/verify',data).json()['status']=='test_captured'
                assert fetch.call_count==1
            assert len(me()['orders'])==1 and me()['orders'][0]['payment_status']=='test_captured'
            assert not me()['cart']['items']
            p=prepare(); b=post('payments/start',{'confirmation_id':p['confirmation_id']}).json()
            pay2={**pay,'id':'pay_MockSecond','order_id':b['gateway_order_id'],'amount':b['amount'],'status':'captured','captured':True}
            # Preserve cart changes made after payment started.
            tool('add_to_cart',{'dish_id':p['items'][0]['id']})
            with patch('payments.fetch_order_payments',return_value=[pay2]):
                assert post('payments/reconcile',{'attempt_id':b['attempt_id']}).json()['status']=='test_captured'
            assert len(me()['orders'])==2 and me()['cart']['items']
            assert c.get('/api/payments',headers=other).json()['attempts']==[]
        print('PASS: test-only credentials, account isolation, server total, invalid signature, capture, replay prevention, reconciliation and cart preservation')
