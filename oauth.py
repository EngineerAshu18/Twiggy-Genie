"""Google OAuth via Supabase Auth, with PKCE and local account isolation."""
import base64
import hashlib
import os
import re
import secrets
import uuid
from urllib.parse import urlencode
import httpx

def settings():
    url = os.getenv('SUPABASE_URL', '').rstrip('/')
    key = os.getenv('SUPABASE_PUBLISHABLE_KEY', '')
    origin = os.getenv('APP_PUBLIC_URL', 'http://127.0.0.1:8011').rstrip('/')
    # Only fixed, trusted Supabase hosts and configured app origins.
    if not re.fullmatch(r'https://[a-z0-9]+\.supabase\.co', url) or not key.startswith('sb_publishable_'):
        return None
    if origin not in ('http://127.0.0.1:8011', 'https://twiggy-genie.helpothers.space'):
        return None
    return url, key, origin

def start(config):
    url, _, origin = config
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
    query = urlencode(dict(provider='google', redirect_to=origin+'/auth/callback',
                           code_challenge=challenge, code_challenge_method='s256'))
    return url+'/auth/v1/authorize?'+query, verifier

def identity(config, code, verifier):
    """Exchange once; verify identity against Supabase, not browser claims."""
    url, key, _ = config
    with httpx.Client(timeout=12, follow_redirects=False) as client:
        response = client.post(url+'/auth/v1/token?grant_type=pkce',
                               headers={'apikey':key},
                               json={'auth_code':code,'code_verifier':verifier})
        response.raise_for_status()
        token = response.json()['access_token']
        response = client.get(url+'/auth/v1/user', headers={'apikey':key,'Authorization':'Bearer '+token})
        response.raise_for_status()
        user = response.json()
    subject = str(uuid.UUID(user['id']))
    email = user.get('email', '').strip().lower()
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email) or len(email)>150:
        raise ValueError('Email required')
    if not user.get('email_confirmed_at') or not any(i.get('provider')=='google' for i in (user.get('identities') or [])):
        raise ValueError('Verified Google identity required')
    name = str((user.get('user_metadata') or {}).get('full_name') or '')[:60]
    return subject, email, name
