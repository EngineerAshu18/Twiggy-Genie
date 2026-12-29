"""Optional: verify Gmail SMTP and save credentials to a git-ignored local file."""
from email.message import EmailMessage
from getpass import getpass
from pathlib import Path
import os
import re
import smtplib
import ssl

sender=input('Gmail sender address: ').strip()
recipient=input('Owner notification email (Enter for same address): ').strip() or sender
valid=lambda s: re.fullmatch(r'[^\s@=]+@[^\s@=]+\.[^\s@=]+',s)
if not valid(sender) or not valid(recipient):
    raise SystemExit('Invalid email address.')
password=getpass('Google App Password (not your normal password): ').replace(' ','').strip()
if not re.fullmatch(r'[A-Za-z0-9]{16}',password):
    raise SystemExit('Expected a 16-character app password.')
if input('Send one test email and save this private configuration? [y/N] ').lower()!='y':
    raise SystemExit('No changes made.')
msg=EmailMessage()
msg['From']=sender;msg['To']=recipient;msg['Subject']='Twiggy Genie notification test'
msg.set_content('Owner email notifications are configured. No account details are included.')
try:
    with smtplib.SMTP_SSL('smtp.gmail.com',465,timeout=15,context=ssl.create_default_context()) as smtp:
        smtp.login(sender,password)
        smtp.send_message(msg)
except (OSError,smtplib.SMTPException):
    raise SystemExit('Email test failed. Check Google App Password and connection. Configuration unchanged.') from None
os.umask(0o077)
target=Path(__file__).resolve().parent/'.env.email'
# Atomic replacement; never follow existing secret-file symlinks.
import tempfile
with tempfile.NamedTemporaryFile(mode='w',dir=target.parent,prefix='.env.email.',delete=False) as f:
    f.write(f'OWNER_NOTIFICATION_EMAIL={recipient}\nSMTP_HOST=smtp.gmail.com\nSMTP_PORT=465\nSMTP_FROM={sender}\nSMTP_USER={sender}\nSMTP_PASSWORD={password}\n')
    tmp=Path(f.name)
tmp.chmod(0o600)
tmp.replace(target)
print('SUCCESS: test email sent; private configuration saved. Restart Twiggy.')
