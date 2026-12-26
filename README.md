# Twiggy · Food discovery and ordering

A food-ordering sandbox for six Indian cities. Find a meal, inspect its constraints and review a simulated order. The default storefront is search-first. The separate Genie walkthrough and external assistants use the eight MCP tools. The storefront uses the same server-side commerce checks through authenticated REST endpoints.

**Start with [UPGRADE.md](UPGRADE.md)** for Mac, GitHub and Render instructions. Open / for shopping and /web/kitchen.html for the optional developer walkthrough. Search in English, common Hindi dish names or Hinglish, sort by price or ETA, or browse by city, category and restaurant. Saved hearts are local to this browser. The initial profile is vegetarian. Choose All dishes under Preferences for mixed menus. Search filters narrow the current list. Set persistent restrictions in Preferences. Changing the profile can clear incompatible items. No payments or real deliveries.

## Run locally

Use Python 3.12. From this folder run the following commands.

    python -m venv .venv
    source .venv/bin/activate
    python -m pip install -r requirements.txt
    python -m uvicorn main:app --port 8011

On Windows use .venv\Scripts\activate in Command Prompt instead of source. Open http://127.0.0.1:8011/ in Chrome. Opening web/index.html directly will fail. The separate Twiggy-India.html is a single-file offline simulation with temporary state and simulated tool calls. Rebuild it with python build_demo.py dist Twiggy-India.html. No API keys are needed for that demo. Its simulated state stays in browser storage until reset.

**Test access** — a clean browser gets its own Bengaluru vegetarian guest with a ₹500 limit. Click the account icon → Create account to test persistence with your own test credentials. No shared password. Use fictional data. Signing in starts a separate bag.

## Two-minute agent demo at /web/kitchen.html

1. Enter “order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian”. Check the dish, ₹ total, time and tool details. Expand Tool activity.
2. Try “make it two” and check the cap. Decline with “no”. The bag remains editable. Review again and explicitly confirm. Watch the order update every 20 seconds. Cancel before preparation.
3. Start a new chat with an empty bag. Ask “show dosa”, “first”, “swap for something less spicy”. In Preferences change the profile and try an incompatible dish. A new chat retains the bag.
4. For a high-value test set budget to ₹5,000, add D0001 seven times via the API, then Review. Genie asks twice for ₹2,401. Use check.py for an automated example.

## Remote MCP

Create a fresh test user with the required contract.

    curl -X POST http://127.0.0.1:8011/api/eval/token -H 'Content-Type: application/json' -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

Use the token field as Authorization: Bearer <token> on every request. In MCP Inspector select Streamable HTTP and enter http://127.0.0.1:8011/mcp or your HTTPS deployment URL with /mcp. Add the header locally. Never put a token in a URL, issue or repository. Compatible clients must support custom bearer headers. No OAuth discovery.

| Tool | Example arguments |
|---|---|
| search_restaurants | {"cuisine":"South Indian","min_rating":4,"max_price":400,"max_eta_minutes":45,"min_spice":2} |
| get_menu | {"restaurant_id":"R001"} |
| add_to_cart | {"dish_id":"D0001","quantity":1} |
| view_cart | {} |
| preview_order | {} |
| place_order | {"confirmation_id":"from preview","second_confirmation":false} |
| track_order | {"order_id":"from placement"} |
| cancel_order | {"order_id":"from placement"} |

POST /api/commerce/{tool_name} accepts the same JSON arguments and bearer header. GET /api/me includes orders and cart. PUT /api/profile replaces preferences. See /docs. Confirm the exact total with the user before placement. For totals over ₹2,000 ask again and only then set second_confirmation. A third-party client controls its own human interaction.

## Evidence

Install Node 22+ for evaluation. With port 8011 free run sh verify.sh on macOS, Linux or WSL. The script starts an isolated server, runs the official MCP SDK client, mocked model checks, storefront search, account and concurrency tests, agent regressions and all 40 supplied first turns. It overwrites results.json. For a running deployment set BASE to the HTTPS origin and run python check.py and node eval.mjs separately. These create synthetic users and simulated orders. Run integration.py only through verify.sh.

| Local measurement | Result |
|---|---|
| First-turn tasks passing local rubric | 36/40 (90%) |
| Observed profile, budget or premature placement violations | 0/40 |
| MCP calls | 119 total, 2.975 per request |
| Mean local agent latency | 101.8 ms (P95 237 ms) |
| Model API spend | $0 with optional planner disabled |

The 40 requests include repeats across cities. Timing excludes token creation, final verification, rendering and network hosting. Each turn runs the actual JS agent against /mcp and checks /api/me against source data. The rubric checks previews, specified constraints, clarification/refusal and selected dish semantics. It accepts a budget clarification mentioning the threshold for intent 5. The separate high-value regression exercises both approvals. A refusal for unavailable Spice House 7 counts for intent 6. R007 is actually Dosa Junction 7, so regression.mjs checks that injected description separately. These are local checks, not hidden grader results or a guarantee of food safety.

**Failure analysis.** Baseline 36/40. Intent 15 incorrectly selected chicken kathi roll because the restaurant cuisine contained “Biryani”. A second dish-name check now prevents the substitution. The pass rate stays 36/40. Delhi and Pune lack open chicken biryani matches for 15 and 29. Mumbai and Hyderabad lack eligible dessert matches for 20 and 34. Safe no-match responses still count as missed meals. Compare baseline.json and results.json.

## Deployment

Build with docker build -t twiggy . and run docker run --rm -p 8011:8011 -v twiggy-state:/state twiggy. Use a single always-on container with HTTPS and a writable persistent volume at /state. Pass PORT through the host. Use / as the health check. Preserve Authorization and disable proxy buffering for SSE. Restrict allowed hosts and rate-limit authentication, public guest creation and optional inference at the proxy. Back up state and purge stale test accounts. Do not deploy SQLite on an ephemeral serverless filesystem. Docker and external hosting have not been verified here.

## Scope and AI use

- FastAPI, official Python MCP SDK, SQLite and browser ES modules. Guest access, login, profile, menu, single-kitchen bag, time-based simulator, tool history, limited Hinglish, one-item reorder (“usual”), time-based prompts and browser speech controls. Browser voice support varies and may use a vendor service.
- Default agent is a deterministic language parser. Live tool progress and progressive reply rendering run in the browser. Only order events are server-streamed. No model token streaming. Free-form edits, arbitrary Hindi and spoken allergy restrictions can be misunderstood. Store safety-critical restrictions in Preferences. Verify all details before confirming.
- Optional semantic fallback for unrecognized phrases uses planner.py. Set PLANNER_URL to a trusted full chat-completions URL supporting function calls, PLANNER_MODEL and optionally PLANNER_KEY on the server. Restart. Unknown prompts may leave the app. Only validated read-only suggestions are accepted. Gemini-specific settings in UPGRADE.md take precedence. This optional integration was tested using a mock provider only. No group ordering, weather API or real geocoder.
- AI assistance produced the implementation, artwork, tests and documentation from the supplied brief. Food photos are illustrative. The dataset is supplied by the challenge. Review rights before public redistribution. Audit and modify the code yourself, record your own changes and explain the limitations honestly.


## Engineering notes

- The private static demo uses preview.mjs and a generated catalog. Its order placement is a device-only simulation. The Docker application uses web/service.mjs and FastAPI. Run sh verify.sh on the Docker application source.
- The customer UI uses DM Sans and Fraunces under the included SIL Open Font Licenses. The food imagery is generated and illustrative. Prices, availability and ratings are from the supplied challenge catalog. All 46 dish families have matching visual tiles.
- The original project and this assisted upgrade were generated with OpenAI tools. Review and develop the implementation personally before submitting. Source here is based on the conversation's original project copy. Browser layout QA, production rollout, a real provider, PostgreSQL and CI execution are unverified.

## Twiggy Select

Open /web/india.html and expand Compare meals. The six-city demo uses one unit of the same dish per person, no fees and an ETA from the city centre. It does not apply account allergies or authorize checkout. The nationwide directory is for discovery only.

GET /india/compare?city=Delhi&people=2&budget=500&veg=true&sort=eta returns up to six matches. Sort by price, eta or rating. If unavailable the page uses a bundled demo snapshot. Run python make_atlas.py after menu or template edits with project dependencies installed. Run python test_compare.py and node atlas-test.cjs in addition to sh verify.sh.

## Taste recommendations
The discovery page uses browser-local views (capped at 12 per dish with a 30-day half-life), recent searches, favourites, chosen categories and skipped items. These are shared by people using the same browser origin. Clear taste history removes views, skips, chosen categories and recent searches, keeping hearts.
On the shop page, signed-in users get a separate browser storage key. Non-cancelled orders from the current account influence the eligible menu only. No addresses or raw order histories are submitted to a model. The offline shop uses a separate demo profile. Local HTML storage can vary by browser and file path.
Run node refresh-test.cjs for the recommendation tests.

## Twiggy One
Open Twiggy-One.html for the self-contained demo. Use sample details only. The profile stores the most recent address label for each supported city. Payment choices simulate checkout without taking money. Explore India opens the regional guide. Its regional hearts are separate from saved orderable dishes. Only exact eligible menu matches can be added directly.
From Bharat with Python requirements installed, run python make_atlas.py followed by python build_demo.py dist ../Twiggy-One.html to recreate the combined demo.

## Profile edition
The portable Twiggy-Profile.html demo uses a prefilled demo identity (demo@twiggy.example and 1234). This is a UI simulation only. Use sample information. Sign-out ends demo access but keeps the shared demo data. The server build uses the existing signup and login APIs. Photos are cropped locally to a 256 px square and stored by profile in this browser. They are not synced to other devices. Nearby city detection is optional and requires location permission. Dark mode is shared between screens. Language shortcuts open the multilingual discovery screen. The ordering UI is English.
