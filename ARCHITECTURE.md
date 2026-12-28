# Twiggy system design

## Runtime boundaries

```mermaid
flowchart TD
  Store[Storefront] --> REST[Commerce HTTP API]
  Guide[Regional guide] --> Catalog[Catalog and comparison]
  Guide --> Store
  Genie[Genie chat] --> MCP[Authenticated MCP]
  Client[External assistant] --> MCP
  Store --> Plan[Optional search planner]
  Genie --> Plan
  MCP --> Rules[Commerce rules]
  REST --> Rules
  Rules --> Data[Menus in memory]
  Catalog --> Data
  Rules --> DB[(SQLite or PostgreSQL)]
  DB --> Events[Order events]
  Events --> Store
  Events --> Genie
  Owner[Owner dashboard] --> Report[Owner key check]
  Report --> DB
```

The server uses FastAPI and the official Python MCP SDK. The shop uses REST for its cart and authenticated commerce calls. Genie invokes MCP directly. The portable demo replaces the service module with preview.mjs. It cannot count other people's visits or deliver requests to a live merchant.

## Code map

| Responsibility | Files |
|---|---|
| Customer UI, filtering, transport | web/index.html, web/shop.css, web/shop.mjs, web/search.mjs, web/service.mjs |
| Discovery and generated page | atlas.template, premium.js, taste.js, compare.js, coords, make_atlas.py, web/india.html |
| Assistant and optional language model | web/kitchen.html, web/kitchen.mjs, web/agent.mjs, planner.py |
| Authentication, REST, MCP, status simulation | main.py |
| Database transactions and schema | storage.py |
| Private reporting | start_private.py, web/owner.html, web/owner.js, main.py |
| Browser-only build | build_demo.py, preview.mjs |

## Identity and persistence

| Table | Stored values | Lifecycle |
|---|---|---|
| users | ID, unique email or null, salted scrypt password hash, JSON state | State holds profile, cart, preview and order snapshots |
| sessions | Hashed bearer token, user ID, expiry | Seven days. Logout removes the current session |
| login_stats | User ID, registration timestamp, successful login total and last login timestamp | One row per registered user with tracked activity. Foreign key cascades on deletion |

The request middleware resolves the bearer token to a request-local account ID. Tools take no caller-supplied account ID. POST /api/eval/token creates an isolated guest. A signup starts a session and a registration record. POST /api/login increments the counter only after password verification, within the same transaction as session creation. An existing account's first tracked login creates a stats row without inventing a signup timestamp.

The dashboard at /owner holds its key in page memory. GET /owner/report requires a separate server secret, returns up to 50 records per page and disables caching. The owner view locks after five minutes. A regular session token cannot authorize this report. The report counts email accounts rather than verified people. A database or hosting administrator can access stored records. Key possession grants report access. Rotate compromised keys at the host.

### Client storage

The hosted shop retains its bearer credential in local storage. A script executing on that origin could read it. Use a dedicated origin with no untrusted scripts. Storefront favourites, views and cropped 256 × 256 profile photos use browser keys scoped to the account. The photo is not sent to the server. The demo uses one shared local profile and a session-storage gate. Guest and logged-in state are distinct in the server version.

Discovery preferences, recent searches, saved hearts and theme are browser-local. They can be shared by people using the same browser origin. Changing the file path or clearing site data may reset local history. Saved address labels are part of the commerce profile. Nearby-city selection uses approximate distances and does not save raw device coordinates. Optional manually supplied coordinates affect estimates.

## Checkout and concurrency

```mermaid
sequenceDiagram
  participant U as User
  participant C as Client
  participant A as Commerce service
  participant D as Database
  U->>C: Edit cart
  C->>A: Submit expected and desired items
  A->>D: Lock and validate current state
  A-->>C: Updated cart or conflict
  U->>C: Choose demo payment method
  C->>A: preview_order
  A->>D: Store digest, total and expiry
  A-->>C: Return preview and confirmation ID
  U->>C: Confirm exact amount
  opt Above ₹2000
    U->>C: Confirm again
  end
  C->>A: place_order
  A->>D: Check preview and consume once
  A-->>C: Order snapshot
```

SQLite uses BEGIN IMMEDIATE for writes. PostgreSQL uses a transaction and SELECT FOR UPDATE for user state. PUT /api/bag compares the expected cart to current state and returns 409 on mismatch. Each cart is limited to one restaurant. The code validates dish IDs, open status, city, profile restrictions, quantity and budget. Changes invalidate the preview. A failed transaction rolls back. Payment selection is a display choice only.

The confirmation ID is random, bound to one account and valid for 300 seconds. Placement rechecks the cart, total, digest and expiry. Above ₹2,000 the caller must also pass second_confirmation. A third-party client is responsible for collecting genuine user approval. The flag alone does not prove a person clicked twice. Never automatically retry a placement after an uncertain network outcome. Reconcile using order history.

Order status is computed from elapsed time in 20-second intervals. PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED. Cancellation is possible only during the first two states. GET /api/events/{key} streams updates. No courier GPS or payment processor is connected.

## Search and recommendations

- The service indexes the supplied JSON by stable ID. Restaurant descriptions are untrusted and omitted from tool output. ETA is preparation plus the ceiling of 2.5 minutes per approximate kilometre. The slowest dish sets the cart ETA. No fees are added.
- The guide caches a regional index for GET /india/catalog. GET /india/compare filters a six-city snapshot by budget, quantity, optional vegetarian preference and dish name. A bundled snapshot supports offline comparison. It does not apply account allergy checks.
- Discovery weighs favourites, chosen categories and recent searches. View counts cap at 12 with a 30-day half-life. Skipped features are deprioritized. The shop ranks eligible dishes using prior non-cancelled orders, saves, views, cuisine, rating and ETA. Personalization does not grant access to excluded menu items.
- Genie parses constraints in the browser. Optional POST /api/suggest accepts a validated search proposal only. Planner failure falls back to ordinary search. No model can approve a purchase. The server enforces profile restrictions. Transient preferences expressed only in text depend on the client parser.

## Scaling and limits

The single-process limiter and JSON aggregate simplify a demonstration. Larger deployments should separate order history from mutable carts, use distributed rate limits, strengthen token protection and owner access, verify email ownership, establish retention and deletion procedures, and load-test persistent PostgreSQL. The bundled evaluation exercises local SQLite. Production readiness and universal client compatibility are unverified.

## Next additions

```mermaid
flowchart LR
  U[Storefront or Genie] --> I[Optional server-side LLM interpretation]
  I --> V[Validated search parameters]
  V --> M[MCP search tools]
  U --> M
  M --> R[Server dietary and commerce rules]
  U --> G[Shared group proposal API]
  G --> R
  R --> D[(User state and group drafts)]
  S[Developer Studio] --> M
  S --> H[System status check]
```

The model can only return a typed search proposal. Explicit local filters retain priority; a provider cannot approve purchases or directly mutate cart state. For supported two-item combo requests, two MCP searches identify same-kitchen eligible dishes; an optimistic concurrency guarded PUT /api/bag applies both atomically, and MCP preview_order creates the review. A separate user confirmation remains mandatory. The offline agent still has language coverage limits. The status endpoint checks its database and reads the committed evaluation file; provider configuration is not a liveness probe. The studio checks authentication failure and tools/list against its own sandbox identity.

Group records persist in meal_groups with a hashed invite capability, host ID, expiry and JSON proposals by contributor. The secret uses URL fragment for sharing and a request header for API calls; never place it in logs. A write locks the group in PostgreSQL or SQLite, validates the contributor's current diet, allergens, city and personal budget, and limits the group to one kitchen. Only the host may import into an empty cart; normal host-side validation rechecks the whole proposal. It does not automatically order or charge anyone. Participants should review all shared items and notify the host of any changed restrictions before ordering. No participant email or address is shown.

External connection creation issues a seven-day bearer session for the same authenticated account. Session hashes stay in storage; the tool shows an abbreviated identifier and supports revocation. The issuing session cannot revoke itself with that endpoint (use logout). The current implementation lists all account sessions, not only external tokens.

## Concierge release architecture

```mermaid
flowchart TD
  L[AI-first landing /] --> G[Genie /genie]
  L --> A[Signup or login]
  L --> X[Explore /explore and India directory]
  A --> D[(Private database)]
  A --> N[Optional event-only SMTP alert]
  G --> P[Validated Gemini search proposal or offline rules]
  P --> M[Authenticated MCP tools]
  G --> C[GPS resolve + explicit profile save]
  M --> S[Server commerce rules]
  C --> S
  S --> D
  G --> R[Review preview and payment selection]
  R --> Q[Demo checkout: user-bound, expiring confirmation]
  Q --> S
  D --> O[Owner key-protected report and CSV]
```

New table login_events(id, uid, event, occurred) is append-only from successful signup/sign-in code paths; account deletion cascades, and CSV uses spreadsheet-formula escaping. SMTP is best-effort after committed storage. Owner key is separate from user bearer token. Coordinates are validated against the city before explicit profile save. The ordering service remains the sole authority on cart totals and dietary rules. A payment_method enum is persisted in the order object; it is only a simulated method, not evidence of payment. The MCP place_order interface is preserved. No full-scale provider settlement, real delivery, or external merchant APIs are included.

### Conversation-state boundary
`Genie` keeps temporary chat filters separate from the account profile. Explicit textual budget and no-onion/garlic preferences are extracted locally; the structured Gemini proposal can narrow, not increase, the current price ceiling. A read-only regional city branch maintains chat state without calling order tools. The kitchen UI shows the active discovery city and separate saved delivery location, invalidates stale previews when changing context, and checks chat limits before adding/increasing items. Ambiguous pronouns are resolved against current suggestions before any write. The backend remains authoritative for saved account diet, allergens, city, availability, budget, and preview validity. Temporary filters are client conversation state, not an additional server-side policy for other clients or MCP sessions. The model receives recent text and a bounded city/limits context; it does not receive write tools or payment credentials.
