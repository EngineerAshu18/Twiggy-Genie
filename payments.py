"""Razorpay Test Mode only. No live keys, no card details, no client-supplied totals."""
import hashlib
import hmac
import os
import re
import httpx

def config():
    key=os.getenv('RAZORPAY_KEY_ID','').strip()
    secret=os.getenv('RAZORPAY_KEY_SECRET','').strip()
    return (key,secret) if re.fullmatch(r'rzp_test_[A-Za-z0-9]+',key) and secret else None

class GatewayError(Exception):
    pass

def request(method,path,body=None):
    auth=config()
    if not auth:
        raise GatewayError('Razorpay Test Mode is not configured.')
    try:
        res=httpx.request(method,'https://api.razorpay.com/v1/'+path,auth=auth,
                          json=body,timeout=12,follow_redirects=False)
        res.raise_for_status()
        data=res.json()
        if not isinstance(data,dict): raise ValueError()
        return data
    except (httpx.HTTPError,ValueError):
        raise GatewayError('Razorpay could not confirm the request. Check payment status before retrying.') from None

def valid_id(value,prefix):
    return isinstance(value,str) and re.fullmatch(prefix+r'_[A-Za-z0-9]{6,64}',value) is not None

def verify_signature(order_id,payment_id,signature):
    auth=config()
    if not auth: return False
    expected=hmac.new(auth[1].encode(),(order_id+'|'+payment_id).encode(),hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected,signature)

def create_order(amount,receipt):
    order=request('POST','orders',{'amount':amount,'currency':'INR','receipt':receipt,'partial_payment':False})
    if not valid_id(order.get('id'),'order') or order.get('amount')!=amount or order.get('currency')!='INR':
        raise GatewayError('Unexpected gateway order response.')
    return order['id']

def matching_payment(payment,order_id,amount):
    return (valid_id(payment.get('id'),'pay') and payment.get('order_id')==order_id
            and payment.get('amount')==amount and payment.get('currency')=='INR'
            and payment.get('status')=='captured' and payment.get('captured') is True
            and payment.get('amount_refunded',0)==0)

def fetch_payment(payment_id):
    return request('GET','payments/'+payment_id)

def fetch_order_payments(order_id):
    items=request('GET','orders/'+order_id+'/payments').get('items',[])
    if not isinstance(items,list) or any(not isinstance(x,dict) for x in items):
        raise GatewayError('Unexpected gateway payment list.')
    return items
