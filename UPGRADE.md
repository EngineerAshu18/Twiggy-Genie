# Twiggy on macOS

This upgrade is based on the original Twiggy Genie package supplied in this conversation. It has no access to later GitHub-only edits. Start with a clean working tree in the VS Code terminal at the repository root. Keep your existing .git directory and private .env. Never paste a database URL or API key into a public commit.

## Apply the optional patch

Download Twiggy-Upgrade.patch into Downloads. Run each command separately. If status shows edits, finish or safely save that work before switching. Stop if a command fails.

    git status --short
    git switch -c feature/twiggy-storefront
    git apply --check "$HOME/Downloads/Twiggy-Upgrade.patch"
    git apply "$HOME/Downloads/Twiggy-Upgrade.patch"
    git status --short

A failed check means the old source and your checkout differ. Do not force the patch. Use the complete Twiggy folder in the ZIP as a separate runnable copy and compare the differing files in VS Code. You can also use the ZIP alone to run locally. The patch does not change deployment settings or push any code.

## Run

    python3.12 -m venv .venv
    source .venv/bin/activate
    python -m pip install -r requirements.txt
    sh verify.sh
    python -m uvicorn main:app --port 8011

Use Node 22 or newer for verification. Open http://localhost:8011 for the customer interface. Test the search “spicy veg under ₹300 in 30 minutes, no peanuts” in Bengaluru. Try Mumbai for biryani. Use Orders to track or cancel a simulated order. Change city via the pin and diet via Preferences. Test the separate walkthrough at http://localhost:8011/web/kitchen.html. Press Control+C to stop the server.

## Review and deploy

    git add -A
    git diff --cached --stat
    git diff --cached --check

Inspect the staged content for credentials, private data and unwanted edits. If verified, commit and push the feature branch.

    git commit -m "Build search-first Twiggy storefront and protect cart updates"
    git push -u origin feature/twiggy-storefront

Open a pull request against main. Check the diff, automation and phone layout before merging. Confirm that the Render service watches main, uses Dockerfile at the root and has automatic deployment enabled. Use /healthz as the health endpoint. Preconfigure durable storage before using real accounts. After deployment test the public root and /healthz in a fresh browser and the MCP flow from an independent client. Only use a fully working public deployment for competition submission. The private static demo has no API.

## Configuration

* Run as-is for the SQLite sandbox. Render's temporary filesystem may lose SQLite data during idle shutdowns or redeployment. Use a persistent writable mount at /state for the Docker user or supply a managed PostgreSQL DATABASE_URL with TLS. Set only one active store. A new database starts empty. Changing this variable does not migrate existing records. Back up any previous store before changing it. Verify account persistence across a restart on staging.
* PostgreSQL mode uses psycopg 3, locks a single account row during mutations, and keeps the same JSON state representation. It was not tested with a remote database. Require a staging run, backups, a tested restore and schema migration plan before depending on this in production.
* For optional semantic suggestions, configure GEMINI_API_KEY and GEMINI_MODEL as secrets/settings on the backend. Choose a model available to your own project with function calling. Alternatively use PLANNER_URL, PLANNER_MODEL and PLANNER_KEY. An unmatched submitted query can leave your server when this is enabled. The model receives query text only, never a session token or a checkout capability. Set provider quota and disclose data sharing to users before enabling it. Without keys ordinary search remains local.
* For rollback revert the merged PR and redeploy the last known-good build. Retain the previous database backup and settings. Never rely on an ephemeral instance for old data.

## India rollout

The supplied menu supports Bengaluru, Mumbai, Hyderabad, Delhi, Chennai and Pune. Use the complete six-city sandbox for evaluation. This is a simulated ordering product. Before taking paid orders in any city, onboard real kitchens, verify menus and allergen procedures, implement address validation and serviceable areas, inventory and opening hours, payment reconciliation, cancellation/refunds, real courier tracking and customer support. Validate capacity and recovery under load. Add cities only with verified live inventory and dispatch coverage.
