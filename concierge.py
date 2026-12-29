"""Owner notifications and location helpers; no credentials or GPS in email."""
import os, math, smtplib, ssl, logging
from email.message import EmailMessage

def notify(event):
    target=os.getenv('OWNER_NOTIFICATION_EMAIL','').strip()
    send_mail(target,'Twiggy account activity: '+event,
              'A successful '+event+' was recorded. Sign in to your private /owner dashboard to see the details. No password, location or account email is sent.')

def send_mail(target,subject,body):
    host=os.getenv('SMTP_HOST','').strip()
    sender=os.getenv('SMTP_FROM','').strip()
    if not all((target,host,sender)): return
    try:
        msg=EmailMessage()
        msg['From']=sender; msg['To']=target
        msg['Subject']=subject
        msg.set_content(body)
        port=int(os.getenv('SMTP_PORT','465'))
        context=ssl.create_default_context()
        client=smtplib.SMTP_SSL(host,port,timeout=8,context=context) if port==465 else smtplib.SMTP(host,port,timeout=8)
        with client:
            if port!=465: client.starttls(context=context)
            if os.getenv('SMTP_USER'): client.login(os.environ['SMTP_USER'],os.environ['SMTP_PASSWORD'])
            client.send_message(msg)
    except Exception as err:
        logging.getLogger(__name__).warning('Twiggy email failed (%s)',type(err).__name__)

def nearest(lat,lng,centers):
    def distance(p):
        a,b=p; q=math.sin(math.radians(a-lat)/2)**2+math.cos(math.radians(lat))*math.cos(math.radians(a))*math.sin(math.radians(b-lng)/2)**2
        return 6371*2*math.asin(min(1,math.sqrt(q)))
    city=min(centers,key=lambda c:distance(centers[c]))
    km=distance(centers[city])
    return {'city':city if km<=45 else None,'distance_km':round(km,1),'supported':km<=45}
