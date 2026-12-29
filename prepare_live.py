"""Run on the Mac. Produces a private handoff outside the repository."""
import os, json, re, hashlib
from pathlib import Path

os.umask(0o077)
root=Path(__file__).resolve().parent
cfg={}
for file,keys in [
    ('.env','GEMINI_API_KEY GEMINI_MODEL GEMINI_FALLBACK_MODEL SUPABASE_URL SUPABASE_PUBLISHABLE_KEY'),
    ('.env.razorpay','RAZORPAY_KEY_ID RAZORPAY_KEY_SECRET'),
    ('.env.email','SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASSWORD SMTP_FROM OWNER_NOTIFICATION_EMAIL')]:
    for line in (root/file).read_text().splitlines():
        k,sep,v=line.partition('=')
        if sep and k.strip() in keys.split():
            cfg[k.strip()]=v.strip().strip('"').strip("'")
    missing=[k for k in keys.split() if not cfg.get(k) and not k.endswith('_MODEL')]
    if missing: raise SystemExit('Missing settings: '+', '.join(missing))
if not re.fullmatch(r'https://[a-z0-9]+\.supabase\.co/?',cfg['SUPABASE_URL']) or not re.fullmatch(r'sb_publishable_[\w-]+',cfg['SUPABASE_PUBLISHABLE_KEY']):
    raise SystemExit('Check Supabase URL and publishable key.')
if not re.fullmatch('rzp_test_[A-Za-z0-9]+',cfg['RAZORPAY_KEY_ID']):
    raise SystemExit('Only Razorpay TEST keys are allowed.')
owner=(root/'.private/owner.key').read_text().strip()
if len(owner)<32: raise SystemExit('Check owner key.')
cfg['TWIGGY_OWNER_SHA256']=hashlib.sha256(owner.encode()).hexdigest()
cfg['APP_PUBLIC_URL']='https://twiggy-genie.helpothers.space'
folder=root.parent/'Twiggy-Private'
folder.mkdir(mode=0o700,exist_ok=True)
out=folder/'twiggy-live.json'
with out.open('x') as f:
    json.dump(cfg,f)
print('PRIVATE — contains service credentials. Never commit or post this file.',out)
