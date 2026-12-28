# Twiggy Next — upgrade guide

This is a new candidate release, separate from the submitted repository. It retains the original eight MCP tool names, /api/eval/token, /mcp, catalogue, storefront, India discovery, saved items, profiles, themes and simulated ordering.

## Start locally on macOS
Open the extracted folder in VS Code, then:
```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python start_private.py
```
Browse http://127.0.0.1:8011/ and click Ask Genie. Studio and group meal are visible in the footer and in the assistant. The standalone HTML is an offline shop demo, not the AI application.

## Enable actual Gemini
In your hosting dashboard's private environment settings configure GEMINI_API_KEY and GEMINI_MODEL (select a model that your own AI Studio project supports). For local testing use terminal environment variables before launching FastAPI. Never commit the key or paste it into the chat. No API key is shipped. If configured but a request fails or returns no valid search proposal, Genie uses offline rules, and reports the actual mode of the turn. The app does not send profile records, bearer tokens or order data to the model; the text you enter may include personal info, so avoid including addresses or passwords.

## Try these
- Show a vegetarian meal under ₹300 in 45 minutes, no peanuts.
- Show dosa, then which is cheapest? / cheaper / show more.
- Set a ₹1,000 budget and ask “2 masala dosa and a medu vada”. A matching same-kitchen combo is added atomically and previewed, never placed automatically. If unavailable no changes are made.
- Open /studio. Run the eight tools using a separate sandbox. Try fake confirmation, peanut, closed restaurant and diet constraints.
- Open /group. Create and share private invitation. Another user can make a proposal, then the host imports and reviews. All participants must use the same city and kitchen; host budget and restrictions apply at import.
- Open the storefront, use saved dishes, repeat orders, map discovery and the private owner dashboard as previously documented.

## Deployment
The supplied ZIP contains sources and an offline preview. Use a **new branch** of your own existing GitHub repo to stage the candidate; do not modify the competition submission if rules forbid post-submission edits. Copy code into that working tree, keeping the original .git directory and host secrets. Inspect git status and git diff. Run sh verify.sh and other tests in RELEASE.md. Push the candidate branch, deploy a staging instance first, and verify Gemini and MCP in real clients. Only merge/redeploy when satisfied and permitted. For Docker, the Dockerfile carries the recorded results snapshot into the image. An existing database is migrated with CREATE TABLE IF NOT EXISTS; use a backup before updating a persistent deployment.

## Boundaries
This is not live nationwide delivery. The 120-restaurant, 3,000-dish competition dataset covers six ordering cities; regional discovery spans 36 states/UTs and is a separate directory. Food art is illustrative. No verified live Gemini credentials, cross-browser render pass, real weather, payment or courier integration is included. The first-turn evaluation is 36/40, zero recorded violations; the four missing-menu cases remain recorded honestly. AI planning is hybrid, not a general autonomous agent. The provider only proposes read-only search criteria. New group ordering is a shared draft, not group payments. User history is browser-local, and group participants' preferences may change after proposals are added. The final host must review.
