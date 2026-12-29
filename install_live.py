"""First install only. Run as the account managing Twiggy under PM2."""
import os, json, subprocess, stat
from pathlib import Path
os.umask(0o077)
root=Path(__file__).resolve().parent
apps=json.loads(subprocess.check_output(['pm2','jlist']))
matches=[a for a in apps if a.get('pm2_env',{}).get('pm_cwd') and
         Path(a['pm2_env']['pm_cwd']).resolve()==root and a['pm2_env'].get('status')=='online']
if len(matches)!=1: raise SystemExit('Expected exactly one online PM2 app in this directory. No restart.')
app=matches[0]
env=app['pm2_env']
if 'python' not in str(env.get('exec_interpreter','')) and not any(
        word in str(env.get('pm_exec_path',''))+' '+str(env.get('args','')) for word in ('uvicorn','main:app','start_private.py','gunicorn')):
    raise SystemExit('Check Twiggy PM2 launch command manually.')
src=Path.home()/'twiggy-live.json'
info=src.lstat()
if not stat.S_ISREG(info.st_mode) or info.st_uid!=os.getuid(): raise SystemExit('Use your own regular file.')
src.chmod(0o600)
data=json.loads(src.read_text())
required=set('TWIGGY_OWNER_SHA256 GEMINI_API_KEY SUPABASE_URL SUPABASE_PUBLISHABLE_KEY APP_PUBLIC_URL SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASSWORD SMTP_FROM OWNER_NOTIFICATION_EMAIL RAZORPAY_KEY_ID RAZORPAY_KEY_SECRET'.split())
if (not required<=set(data) or set(data)-required-{'GEMINI_MODEL','GEMINI_FALLBACK_MODEL'} or
    not all(isinstance(v,str) for v in data.values()) or not all(data[k] for k in required)
    or data['APP_PUBLIC_URL']!='https://twiggy-genie.helpothers.space' or not data['RAZORPAY_KEY_ID'].startswith('rzp_test_')):
    raise SystemExit('Unexpected private file. No restart.')
conflicts=[k for k in data if env.get(k) and env[k]!=data[k]]
if conflicts: raise SystemExit('Review conflicting PM2 settings: '+', '.join(conflicts))
if env.get('TWIGGY_OWNER_KEY'): print('Existing PM2 owner key takes precedence.')
folder=Path.home()/'.config/twiggy-genie'
folder.mkdir(mode=0o700,parents=True,exist_ok=True)
if folder.is_symlink() or folder.stat().st_uid!=os.getuid(): raise SystemExit('Check config directory.')
folder.chmod(0o700)
dst=folder/'live.json'
if dst.exists(): raise SystemExit('Live configuration already exists. Nothing replaced.')
os.link(src,dst)
src.unlink()
subprocess.run(['pm2','restart',str(int(app['pm_id']))],check=True)
print('Restart requested for',app['name'],'Check startup logs and test the live site.')
