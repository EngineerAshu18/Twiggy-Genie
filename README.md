# Twiggy Concierge | AI-first food ordering over MCP

**Latest:** [Concierge upgrade setup, limitations and deployment](CONCIERGE-UPGRADE.md).

The homepage is now an AI-first concierge with typed and voice prompts, front-facing account actions and links to the preserved storefront. The new Developer Studio runs real MCP calls in an isolated guest sandbox, reports service status and exposes tests. Group meals share a restaurant draft; the host imports it into an empty cart and checks out separately. All orders remain simulated.

## Next upgrade — quick links

| Page | Path |
|---|---|
| AI-first homepage | / |
| Food storefront | /explore |
| AI assistant | /genie |
| Developer Studio | /studio |
| Group meal | /group |
| API documentation | /docs |
| Remote MCP | /mcp |

Set `GEMINI_API_KEY` and `GEMINI_MODEL` as private host environment variables to activate model interpretation. Use a model ID available to your own Google AI Studio account; no model key is included. Without them, offline rules continue to work. Genie reports **per-turn** interpretation source; the status dashboard distinguishes configured provider from verified model call. A live model call is not verified by these local tests. The model is used only to propose validated read-only search parameters; code controls cart edits and order confirmation. The provider receives submitted search text, not authentication tokens. Recent searches are browser-local, scoped by account, and clearable from Genie.

**Demo commands:** “Show something spicy under ₹300 in 45 minutes”, “Which is cheapest?”, “Cheaper”, “Surprise me”, “2 masala dosa and a medu vada” (may require a larger budget), “Checkout”. The exact catalogue may not have a matching combination. No item is substituted silently.

See [NEXT-UPGRADE.md](NEXT-UPGRADE.md) for full upgrade notes, deployment and limitations.

Explore regional dishes, compare meals within a budget and review a simulated order before confirming it. The customer storefront and Genie assistant share the server's commerce rules.

**Start here** · [System design](ARCHITECTURE.md) · [Owner dashboard in Hindi](OWNER.md) · [Mac and deployment](UPGRADE.md) · [Test evidence](RELEASE.md) · [Walkthrough](SUBMISSION.md)

| Goal | Where to start | Storage |
|---|---|---|
| Preview immediately | Open the extracted `Twiggy.html` from the ZIP | Browser demo only |
| Use real accounts and the owner dashboard | Run the server below | SQLite by default or PostgreSQL |
| Test Genie | Open [/web/kitchen.html](http://127.0.0.1:8011/web/kitchen.html) on the running server | Authenticated MCP and order events |
| Connect an external assistant | Streamable HTTP at `/mcp` | One bearer token per user |

## Quick start on macOS

Use Python 3.12 and Node.js 22 or newer for the test scripts. In VS Code open the extracted Twiggy folder containing main.py. Run these commands in its terminal.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python start_private.py
```

Open [the AI homepage](http://127.0.0.1:8011/) or [the store](http://127.0.0.1:8011/explore/), [regional guide](http://127.0.0.1:8011/web/india.html), [API docs](http://127.0.0.1:8011/docs) or [owner dashboard](http://127.0.0.1:8011/owner). The local launcher creates a private owner key on first run. In a second terminal in the same directory use `pbcopy < .private/owner.key` and paste it into the dashboard. Never share this file. Stop with Control+C. For subsequent runs activate the virtual environment and repeat the last command.

For a server without the local key generator use `python -m uvicorn main:app --port 8011`. The report is disabled unless a server secret is configured. The landing page needs the server. Opening web/index.html directly skips the API.

## What to try

1. In the portable demo click the profile icon, then **Sign in to demo**. The prefilled sample account is `demo@twiggy.example` with PIN `1234`. Anyone using this local demo can use the same details. Use sample data. The server instead offers registration and password login. Existing guest orders remain separate.
2. Add a JPG, PNG or WebP profile photo up to 5 MB. Edit the name, diet, allergens, budget and address label. Switching cities restores the saved label for that city and clears an existing cart after confirmation. Nearby city detection requires browser permission.
3. Browse with light or dark appearance, voice search where supported, saved items and order history. Order again rechecks eligibility. Cart → Payment → Confirm simulates UPI, card or cash on delivery. No real money or delivery is involved.
4. Explore India opens a multilingual guide with English, Hindi, Bengali and Marathi controls. Menu names and the main checkout remain largely English. Choose preferred foods, view dishes, save hearts or skip the current feature. Comparison uses one identical item per person, city-centre ETA and no fees. It is separate from the profile-filtered ordering menu.
5. In Genie, try “something spicy under ₹300 in 30 minutes, no peanuts, vegetarian”, followed by “make it two”. Check the total, expand tool activity, then decline or explicitly confirm. Cancel before preparation starts.

## Coverage

| Data | Scope |
|---|---|
| Simulated commerce | 120 restaurants and 3,000 dish records across Bengaluru, Chennai, Delhi, Hyderabad, Mumbai and Pune |
| Regional exploration | 478 dish listings, 446 distinct names, 345 restaurant listings and 36 states and union territories |
| Location | 142 city or area entries. The guide can open Maps searches. Only eligible menu matches can enter a cart. |

Restaurant listings are independent. Illustrative images, generated estimates and regional suggestions are not evidence of availability. Check ingredients and cross-contact directly with a restaurant. The initial guest is vegetarian with a ₹500 cap in Bengaluru.

## Verify and rebuild

Stop any local process using port 8011 before verification. Run from the project root with the virtual environment active.

```sh
sh verify.sh
python test_owner.py
python test_compare.py
python build_demo.py dist Twiggy.html
node atlas-test.cjs
node refresh-test.cjs
node test_portable.mjs
```

The build regenerates web/india.html from atlas.template, taste.js, premium.js, compare.js, regional data and assets. It also creates a static demo in dist and embeds discovery inside the portable HTML. The release ZIP includes this large file for convenience. Git ignores it so a fresh clone should rebuild. The static demo uses browser state and has no server-side login statistics.

The 40 supplied first-turn evaluations scored **36/40** with **0 recorded constraint violations**. See [results.json](results.json) for per-case tool traces and [RELEASE.md](RELEASE.md) for test boundaries. These are local results. No competition score, production deployment or real-device testing is implied.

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

## Configuration and AI assistance

See [.env.example](.env.example). Set environment variables in the process or hosting service. The example is not loaded automatically. No provider key is required for the default rule-based Genie. Optional Gemini or compatible planning accepts a read-only search tool. Enabling this sends the submitted search prompt to the configured provider. The browser handles progressive text and tool activity. Server-sent events deliver order updates.

AI tools assisted implementation, tests, food illustrations and documentation. Review their output and the supplied [dataset](data/README.md) before publishing. Check distribution rights and submission rules. Keep actual credentials, database files, private keys and personal information out of version control.

### Current conversation context
Genie remembers the active city's discovery scope, price ceiling, dietary preference, allergen exclusions and delivery-time limit across turns in the current chat, including after empty searches. Use **New chat** to clear these temporary limits; saved account preferences remain in force. A named discovery-only city never changes the saved delivery city or adds items. The UI labels this scope and links to external discovery, with no verified price/availability claims. Select a suggestion by number (or tap its card); ambiguous references such as “isko order karna hai” ask which item. Ordering still requires a valid preview and explicit demo confirmation. A no-onion/garlic request conservatively uses the catalogue's Jain label; verify actual ingredients with the kitchen. Chat context is session-in-memory, not durable cross-device or refresh memory. No payment is charged.

Run `sh verify.sh` for the first-turn and multi-turn regression suites; the latter includes `test_chat_context.mjs` with mock model responses as well as real local MCP calls. Browser checks are in `next-browser.mjs`.
