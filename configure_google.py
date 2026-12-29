"""Configure local Google OAuth without exposing secrets or overwriting other settings."""
import getpass
import os
from pathlib import Path
import re
import subprocess
import tempfile

path=Path(__file__).resolve().parent
os.chdir(path)
if subprocess.run(['git','check-ignore','-q','.env']).returncode != 0 or subprocess.check_output(['git','ls-files','--','.env'],text=True).strip():
    raise SystemExit('STOP: .env must be ignored and untracked.')
url=input('Supabase Project URL (https://...supabase.co): ').strip().rstrip('/')
key=getpass.getpass('Supabase Publishable key: ').strip()
if not re.fullmatch(r'https://[a-z0-9]+\.supabase\.co',url) or not re.fullmatch(r'sb_publishable_[A-Za-z0-9_-]+',key):
    raise SystemExit('Invalid Project URL or publishable key. Do not use a secret/service-role key.')
values={'SUPABASE_URL':url,'SUPABASE_PUBLISHABLE_KEY':key,'APP_PUBLIC_URL':'http://127.0.0.1:8011'}
env=Path('.env')
if env.is_symlink(): raise SystemExit('STOP: .env is a symlink.')
lines=env.read_text().splitlines() if env.exists() else []
lines=[line for line in lines if line.partition('=')[0].strip() not in values]
lines.extend(k+'='+v for k,v in values.items())
os.umask(0o077)
with tempfile.NamedTemporaryFile(mode='w',dir='.',prefix='.env.',delete=False) as f:
    f.write('\n'.join(lines)+'\n')
    temp=f.name
os.replace(temp,env)
env.chmod(0o600)
print('SUCCESS: local Google configuration saved privately. Restart with python start_private.py --supabase')
