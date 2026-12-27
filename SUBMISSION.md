# Submission and interview notes

## Three-line project summary

Twiggy supports regional food discovery and simulated ordering across six cities through a web app and eight MCP tools.

The backend checks profile restrictions, rejects stale carts and requires an expiring, single-use order confirmation.

Local evaluation passed 36 of 40 first-turn tasks with zero recorded constraint violations. Next I would test wider menu coverage and persistent deployment under load.

## What to demonstrate

1. Open the hosted storefront in a fresh browser. Show the saved address, profile filters and cart. Show the difference between a regional listing and an eligible menu item.
2. In /web/kitchen.html show a search, a quantity edit, a preview and explicit approval. Explain what happens after expiry or concurrent cart edits.
3. Show a failed case in results.json. Explain why a wrong dish must not be silently added. Show the tests for account isolation and duplicate placement.
4. Explain AI assistance with implementation, test design, illustrations and documentation. Describe the optional search-only model separately from the deterministic checkout code.
5. Before submitting, verify the public repository and live link, review the challenge's individual-work rules, and disclose assistance accurately. Never publish the owner secret or database. Keep the real commit history.
