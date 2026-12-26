# Draft for personal review

Twiggy helps customers browse and search six city menus by dish, diet, price and estimated time, with a separate MCP walkthrough.
The backend enforces profile restrictions, validates cart updates and consumes a short-lived checkout confirmation once.
Local first-turn checks passed 36 of 40 sample intents. The next step is validating persistent storage and deployment under load.

## Résumé bullet after personal review and implementation

Built a FastAPI and MCP ordering sandbox over 3,000 dishes across 120 restaurants, with transactional checkout, SSE tracking and a 40-case evaluation suite measuring 90% local first-turn success.

## Before locking the links

1. Review the solo-work rules, make meaningful changes and preserve genuine dated commits in a fresh public repository. Do not backdate commits. Verify the dataset distribution terms.
2. Deploy with persistent storage and HTTPS. Test guest access from an incognito browser, mobile layout, sign-up, voice, order tracking and the public MCP endpoint. Keep it active through 31 January.
3. Verify the portal deadline with AccioJob. The rules say 26 December at 11:59 PM IST and the supplied dashboard shows 27 December. Aim for the earlier cutoff.
4. Verify the public repository contains no credentials, database, logs or private screenshots. Only make an authorship declaration that accurately reflects your work.

## Research notes

- https://acciojob.com/aiopen and https://acciojob.com/aiopen/rules for event timing, solo work and walkthrough.
- https://lobehub.com/mcp/neeraj0786-twiggy-genie documents lost dish IDs and spice parsing. These motivated selection and filter tests.
- https://mcpobservatory.com/servers/github%3Asrivagesh/twiggy-genie illustrates the importance of external client setup.
- https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt discusses MCP trust and confirmation. This project tests generic bearer-capable clients. No ChatGPT approval or compatibility claim.

Public listings do not establish selection, rejection or rank. No competitor source was imported.
