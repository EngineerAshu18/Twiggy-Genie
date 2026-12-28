# Twiggy Concierge — new AI-first release

## Start on Mac
Open this folder in VS Code (the folder containing main.py). Do not overwrite the old working project until you've tested this candidate locally.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python start_private.py
```

Open http://127.0.0.1:8011/ — this is the Gemini-ready AI-first landing page.
The old storefront remains on /explore. /genie is the conversation application;
 /studio provides MCP playground, status and guardrail demos; /group shares proposed cart items.
The standalone Twiggy.html remains a separate offline storefront demo, not the AI application.

## Reference review
The supplied screenshots of reference A (twiggy-genie.onrender.com) demonstrate visible assistant interactions, an optional developer view, MCP schemas, example safety tests, live cart, and metrics. Reference B (twiggygenie.online) shows voice-first onboarding, multilingual positioning and an illustrated delivery map. Your original site (twiggy-genie.helpothers.space) emphasizes a traditional meal catalogue. This release uses an original lavender, coral, mint and cream AI-first design; it does not copy those websites or claim their evaluation results. The reference pages did not provide readable full live content through the public search reader, so their feature comparison is based on the provided screenshots rather than a verified backend audit.

## Configure real Gemini (never paste your key into ChatGPT, source, or GitHub)
In Google AI Studio, create a private API key and identify an available model that supports function calling.
On the hosting platform, set GEMINI_API_KEY and GEMINI_MODEL. Locally use terminal environment variables (values entered privately):
```sh
read -s "GEMINI_API_KEY?Gemini API key: "
export GEMINI_API_KEY
export GEMINI_MODEL='YOUR_AVAILABLE_MODEL_ID'
python start_private.py
```
The first line is for macOS zsh. No credentials are supplied with the release. The status badge says "AI configured" only if configured. Each search turn says whether a validated function call was actually used or offline fallback occurred. Search context (current text and prior input) may be sent to the provider; not the account token or entire account record. The model can narrow search, never issue an order. Profile limits and confirmation are enforced in the server. Natural multilingual understanding depends on the configured model; browser voice input support and speech language coverage vary. The chat UI is mostly English.

## Account records and alerts
Registration and successful sign-in events for real accounts are recorded in the private server database; demo users and failed passwords do not create successful-sign-in events. The owner sees the registered email, counts and timestamps at /owner; Download activity CSV exports up to 10,000 newest events. Pre-upgrade events were not individually recorded and cannot be reconstructed. Sign-up clearly discloses these analytics; passwords are salted and hashed, not exported. Email addresses are self-reported, not verified. Use only authorized owner access and don't commit customer databases or exported CSV files. For production, add account verification, reset/recovery, data retention and deletion controls, audit monitoring, and stronger admin authentication.

Generate TWIGGY_OWNER_KEY (at least 32 characters) with python3 -c 'import secrets; print(secrets.token_urlsafe(40))'.
For locally generated key use pbcopy < .private/owner.key. For deployment set owner key in secret environment configuration.
To enable optional notifications after each signup or login, set OWNER_NOTIFICATION_EMAIL to your official inbox, SMTP_HOST, SMTP_PORT (465 or STARTTLS), SMTP_FROM, SMTP_USER, SMTP_PASSWORD. Example: your mail provider's transactional SMTP credentials.
Notifications contain only event type, not email/password/location. The private dashboard contains details. SMTP alerts are best-effort and not a durable delivery queue; database records are stored first. No email was sent in local tests, and no owner inbox is preconfigured.

## Location and payments
Use the location button on the homepage or chat profile. Browser GPS asks permission; a server checks distance to the six supported ordering cities, and you explicitly save the address. Chat recognizes city names after words such as "in" or "near", requests permission to change ordering city (and clear cart if necessary), or links to nationwide regional discovery. Regional discovery has no contract with local restaurants and cannot fulfil orders. No real road routing is used. ETA is approximate, not rider tracking.
Payment selector offers simulated UPI, card, and COD; backend validates user-owned expiring preview, budget and repeated confirmation over ₹2,000. A reused confirmation is rejected. No card number, UPI PIN or funds are collected. Real payment gateway, refunds, reconciliation and signed provider webhooks are not implemented. Integrating a payment provider requires your merchant account and sandbox credentials, then independent security review before any live payment.

## Deployment
Use the same existing repository after local testing; make a backup branch before replacing files. Copy the new source including hidden .env.example and .github; preserve the Git history, .git, and existing private hosting environment. For Docker, the included Dockerfile starts the service. For native hosting, use pip install -r requirements.txt, and start command uvicorn main:app --host 0.0.0.0 --port $PORT. Configure a persistent database (DATABASE_URL) or persistent disk for SQLite; hosting without persistence can lose account activity on restart. Do not store user data in a public repo.
Verify /, /genie, /explore, /healthz, /studio, /owner after deployment. The public domain is unchanged until you push and redeploy. No code here modifies that domain automatically.

## New tests
python test_concierge.py checks homepage, directory routes, city coverage, GPS auth, private account CSV, demo checkout validation, cross-user preview rejection, replay prevention and saved payment type.
Run sh verify.sh; then python test_owner.py; python test_concierge.py; python build_demo.py dist Twiggy.html; node test_portable.mjs.
