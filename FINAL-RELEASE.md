# Twiggy Genie — final demo release

This release adds optional Razorpay **Test Mode** to the existing demo project. No real funds, restaurant fulfillment, card collection, or live payment support. Demo UPI/card/COD remain available. Existing Gemini, Supabase, Google sign-in, profile, saved chats, and owner dashboard are unchanged.

## Local acceptance (Mac)

Use the existing project folder and development branch, not a new clone. Your existing .env, .env.supabase and .env.razorpay are private and must remain git-ignored.

1. Apply the supplied patch once, then run `python test_payments.py` and `python test_oauth.py`.
2. Stop the old local server with Ctrl+C in its terminal. Run `python start_private.py --supabase`.
3. Sign in to the website. Add a menu item to your bag, review it, choose **Online payment · Razorpay TEST**, and open checkout. Use Razorpay's [official test payment instructions](https://razorpay.com/docs/payments/payments/test-card-details/), never a real card or UPI credential.
4. Confirm the test payment is captured in Razorpay Test Mode and appears in Twiggy's Test payment history and My orders. Repeat status checking: it must not add another order. If closed/interrupted, use Test payment history → Check status / Resume checkout.
5. Optional owner email: run `python configure_email.py` in a separate terminal. Enter your Gmail address, receiving address and [Google App Password](https://support.google.com/accounts/answer/185833). The script sends one test email only after confirmation and saves a private .env.email only upon success. App passwords require eligible Google accounts with 2-Step Verification; if unavailable simply skip SMTP. The owner dashboard still works. Restart server after configuration.

## GitHub release

Commit the patch files on development only. Do not stage config secrets, owner keys or databases. Check the complete GitHub Actions run is green, open a PR from development to main and merge only when ready for release. No new repository is required. Real test gateway credentials are not needed in CI; payment tests mock the gateway.

## Oracle handoff (friend only, after approval)

The existing Oracle hosting setup is intentionally not changed. Before updating, back up the current application directory, persistent database and private environment configuration; preserve the existing database/volume and owner key. Inspect the existing deployment mechanism and do not start a second service on the same port.

Set environment variables in the **existing private runtime configuration** (not GitHub source, not frontend). The Dockerfile uses runtime environment variables; it does not read the Mac launcher files.

- `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`
- `DATABASE_URL` and `TWIGGY_PRIVATE_SCHEMA=1` if deliberately using the configured Supabase private database. Do not switch a live SQLite database without a separate migration plan and backup. If SQLite is retained, preserve its existing DATABASE path and persistent volume.
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_PUBLIC_URL` (actual approved HTTPS origin; oauth.py currently permits https://twiggy-genie.helpothers.space and local development only). Ensure the production origin matches and its /auth/callback is allowlisted in Supabase Auth.
- `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (test keys only), or omit both for simulation-only checkout.
- `TWIGGY_OWNER_KEY` (existing private random key of at least 32 characters).
- Optional SMTP variables from .env.example.

In the existing checkout, confirm `git status --short` is clean and the remote/branch are correct. Once the PR is merged, use `git switch main` and `git pull --ff-only origin main`. Then rebuild/restart using the **existing** deployment method. If it already uses Docker Compose, this is usually `docker compose up -d --build` from its existing compose directory; otherwise follow the current service instructions. Never discard volumes or run destructive cleanup. Confirm `curl -fsS http://127.0.0.1:8011/healthz` (adjust to existing port if needed) and open the actual public HTTPS website. Verify sign-in, Genie, profile, demo checkout, and owner dashboard. Roll back using the existing deployment procedure if necessary.

Existing OAuth tests verify mocked authorization and identity; live OAuth needs the correct production redirect setting. The owner notification integration and actual Razorpay capture require user-side acceptance. Payments are demo-only, with no webhook automation, live KYC, refunds, real restaurant integration or real-money settlement.
