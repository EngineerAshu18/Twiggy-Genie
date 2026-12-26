# System design

~~~mermaid
flowchart TD
  S[Customer storefront] --> F
  S --> D
  A[Genie walkthrough] --> B[Bearer-authenticated MCP]
  C[External client] --> B
  A --> D[Read-only semantic fallback]
  B --> E[Typed commerce tools]
  F[Commerce REST] --> E
  E --> G[Catalog in memory]
  E --> H[SQLite or PostgreSQL]
  H --> I[Order event stream]
  I --> S
  I --> A
~~~

## Data and authority

The supplied JSON is indexed by original IDs at startup. Each dish references a restaurant. Only typed fields cross the tool boundary. Restaurant descriptions are omitted entirely. Search uses restaurant rating, per-dish price and preparation, with matches ranked by dish rating, ETA and price. The current user city bounds delivery. is_open is authoritative. Travel minutes are straight-line distance in km × 2.5 rounded up. Coordinates override the city centre. Address text is a delivery label. A bag uses its slowest dish and no added fees.

SQLite users(id, email unique, pw, state) store a single JSON aggregate with profile, dish ID to quantity map, active preview and historical order snapshots. Sessions(hash, uid, expires) map hashed opaque bearer credentials to users for seven days. Passwords use scrypt with a random salt. Browser credentials use local storage, which requires strong XSS protection. Never run untrusted scripts on this origin. For a production service use separate browser sessions, rotation, account verification and audited retention controls.

The middleware authenticates each request and places the principal in request-local context. Tools cannot specify a user ID. Each mutation obtains a SQLite write lock before reading state. Exceptions roll back the whole mutation, including a failed swap. Profile changes invalidate preview and clear incompatible carts. Session and order lookups are scoped. SQLite serialization is appropriate for this demo. At scale normalize users, cart lines, order snapshots and previews in PostgreSQL and use row locks with a one-time conditional update.

## Approval boundary

The preview returns a random capability whose hash, total and five-minute deadline live inside the current user's state. Any bag/profile mutation invalidates it. Place revalidates catalog, budget and availability and consumes the capability in the same transaction that creates the order. Two concurrent placements produce one success. Above ₹2,000 the server also requires a boolean and the web agent waits for a second yes. External clients can assert that flag themselves. Proof of a real human click would require a separate trusted approval channel.

The status simulator derives progress from elapsed time, so restarts do not reset orders. GET /api/events/{order_id} pushes changes with SSE using authenticated fetch. Cancel is allowed only while placed or accepted.

## Walkthrough prompts

- Trace D0001 from data/dishes.json through detail, cart, preview_order and place_order. Show the rollback path and verify.sh.
- Explain why an instruction inside R007 cannot change price or cause tool execution. Show regression.mjs.
- Compare intent 15 in both evaluation files. Explain why refusing a mismatch is still scored as a miss.
- Explain where AI helped and which properties are verified by tests. Demonstrate a limitation you personally investigated.


## Storefront

GET /api/discover builds the complete profile-compatible catalog with the same search function as MCP. The supplied catalog has at most 500 raw dishes per city. For a larger catalog introduce pagination and server-side filtering before expanding the coverage. web/search.mjs normalizes common Hindi phrases, prices, exclusions and ETAs. Local filtering never grants access to a dish excluded by the server. A free-text search is a discovery filter. The profile budget and allergens are the authoritative rules, and ingredient knowledge is limited by the dataset.

PUT /api/bag accepts ID-to-quantity maps named expected and items. An unexpected prior bag returns 409. Price, diet, allergens, city, opening status and quantity are checked inside the transaction. A new restaurant requires an explicit switch in the UI. Order preview and placement use POST /api/commerce/preview_order and POST /api/commerce/place_order. A timeout prompts the customer to check orders. No automatic retry is made on placement.

storage.py opens short transactions. PostgreSQL uses SELECT FOR UPDATE for a single user's write. SQLite uses BEGIN IMMEDIATE. Read-only requests avoid rewriting state. The per-process IP limiter is a basic sandbox guard. For multiple replicas use a coordinated gateway, configure trusted proxy headers, externalize identity and migrate local storage credentials to hardened browser sessions. Current SQLite integration tests exercise concurrency and a simulated clock. The Postgres driver path requires separate integration testing.
