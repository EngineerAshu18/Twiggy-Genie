# Release verification

The release includes the server sources, a standalone Twiggy.html, the dataset, tests and owner setup instructions. No account database, secret, session or user photo is distributed.

| Test | What it checks |
|---|---|
| sh verify.sh | Fresh SQLite server, MCP, planner mocks, sessions, checkout concurrency, event stream, storefront checks and first-turn evaluation |
| python test_owner.py | Disabled default, unauthorized requests, signup, duplicate signup, successful and failed logins, guest exclusion and field restrictions |
| python test_compare.py | Comparison sorting, budget, quantity and catalog pagination |
| node atlas-test.cjs and node refresh-test.cjs | Simulated discovery DOM, language, theme, location, voice, personal preferences and ranking |
| node test_portable.mjs | JavaScript from the actual bundled HTML, simulated login, PIN rejection, avatar controls, checkout, repeat purchase and city selection |
| browser-check.mjs | Separate Playwright job configured for Chromium, Firefox and WebKit at widths of 320, 375, 430, 768 and 1440 pixels |

## Evaluation snapshot

Run node eval.mjs through verify.sh. The supplied 40 cases produced 36 first-turn successes, 0 recorded constraint violations and 121 tool calls, averaging 3.025 calls per case. Latency is measured around the agent turn, excluding initial token issuance and final state retrieval. The latest packaged offline run averaged 45.050 ms per turn. See results.json for individual local measurements. No paid model was used, so model API cost was zero. Hosting and device costs were not measured.

Cases 15 and 29 ask for chicken biryani for two in Delhi and Pune. Cases 20 and 34 request a dessert under ₹150 in Mumbai and Hyderabad. The local menus do not contain matching choices. The agent leaves the cart unchanged. The rubric still records four failures. Counts do not predict hidden-test scores.

## Checks outside the local run

The browser workflow is included but real browser screenshots and physical mobile checks are not verified here. DOM simulations do not test image decoding, microphone permission or device GPS. The optional provider was tested with mocks. External MCP client UI, production PostgreSQL, internet hosting, real payment and delivery integrations have not been verified. A dependency warning about Pydantic settings and a test-client deprecation warning can appear during the local runs.

## Next verification

Added `test_next.py` and `test_next_agent.mjs`: local tests passed for page routes, database status, isolation and revocation of an additional MCP bearer session, shared group proposals and host-only cart import, model response validation/fallback with mocks, atomic combo checkout preview, unavailable combo rollback, and explicit budget/filter constraints on mocked model results. Existing tests and the 40-case evaluation were rerun; 36 passed, zero recorded violations. No live Gemini API call was performed. Local browser launch was blocked for Chromium; Firefox and WebKit binaries were unavailable. The new browser script is configured in CI, not claimed as a passing run here.

The original static demo remains included and has no live provider or server state. New server routes are accessible when running FastAPI. Live domain deployment, real-device UI QA, production PostgreSQL, external MCP client setup, weather API, real payments, and nationwide fulfilment have not been verified or completed.

## Concierge release
The original 40-case offline evaluation was rerun: 36 successes, 0 recorded constraint violations. New test_concierge.py passed for location, login events, access control, demo payment, replay rejection and private CSV. Portable test passed after rebuild. The new UI is responsive by CSS; browser/device and real provider verification are separate gates. See CONCIERGE-UPGRADE.md for current scope and configuration.
