# Google sign-in and account chat history

## Development setup

Use the existing Supabase project with Google enabled and the exact redirect URL
`http://127.0.0.1:8011/auth/callback`. From the project directory run
`python configure_google.py` and supply the project URL + **publishable** key
from the Supabase dashboard (not the database password or service-role key).
Stop the old server and run `python start_private.py --supabase`. Open the
homepage and click Sign in → Continue with Google. Test with an allowed Google
test user, and a different email from your existing password account.

The server uses PKCE, exchanges the one-time authorization code with Supabase,
then verifies the user through Supabase Auth. A two-minute single-use handoff
creates the existing Twiggy session. Existing password accounts are preserved:
automatic email-only linking is deliberately refused because those accounts
were not verified. An authenticated linking/migration flow is still required
for a user who wants both sign-in methods on the same existing account.

The normal sign-in route, user ID, cart, profile, saved addresses, and orders
are unchanged. No data is copied from SQLite to PostgreSQL automatically.

## Chat history

Signed-in accounts save the last 50 successful conversation turns on the
server. The sidebar includes Saved chat history and a clear action. Guests
retain the existing local recent-search experience. Saved transcripts are
read-only and never replay order actions or replace fresh safety checks.
Chat history is not automatically re-injected into the AI prompt.

## Testing

`python test_oauth.py` mocks provider responses and verifies PKCE, identity
validation, one-time handoff, origin validation, returning identity,
password-account collision, chat isolation and deletion. A live OAuth test is
still necessary. The existing test suite is retained.

## Production

Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, APP_PUBLIC_URL (the existing HTTPS
domain), DATABASE_URL, and TWIGGY_PRIVATE_SCHEMA=1 using private server
configuration. Do not commit credentials or deploy from development until
checks pass. The current app bearer-session mechanism is retained; OAuth
provider tokens are not stored in the browser or passed to the AI.

Email verification for password accounts, password recovery, SMTP, Razorpay,
and deploy are not implemented by this patch.
