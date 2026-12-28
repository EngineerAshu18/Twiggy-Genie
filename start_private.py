"""Mac/local launcher. Run from the extracted Twiggy directory."""
import os
import secrets
from pathlib import Path
import uvicorn
os.chdir(Path(__file__).resolve().parent)
os.umask(0o077)

# Load private local configuration without overriding exported variables.
env_file = Path('.env')
if env_file.is_file():
    for line in env_file.read_text().splitlines():
        name, sep, value = line.partition('=')
        name = name.strip()
        if sep and name in {
            'GEMINI_API_KEY',
            'GEMINI_MODEL',
            'GEMINI_FALLBACK_MODEL'
        }:
            os.environ.setdefault(name, value.strip())

if not os.getenv('TWIGGY_OWNER_KEY'):
    private=Path('.private')
    private.mkdir(mode=0o700,exist_ok=True)
    key=private/'owner.key'
    if not key.exists():
        with key.open('x') as f:
            f.write(secrets.token_urlsafe(40)+'\n')
    os.environ['TWIGGY_OWNER_KEY']=key.read_text().strip()
    print('Your private key is in Twiggy/.private/owner.key. Do not share it.')
if len(os.environ['TWIGGY_OWNER_KEY'].strip())<32:
    raise SystemExit('Set a new random owner key of at least 32 characters.')
if Path('genie.db').exists():
    Path('genie.db').chmod(0o600)
print('Local dashboard: http://127.0.0.1:8011/owner')
uvicorn.run('main:app',host='127.0.0.1',port=8011,access_log=False)
