# Twiggy Genie — Natural conversation update

This patch is for the existing Twiggy-Concierge project, after the Beginner Experience update. It is not a new project. It replaces only the chat-related source files and includes new regression tests. Existing database, .env, authentication, owner settings, payment simulator and UI pages are retained.

## Install on macOS
In VS Code, open the project folder containing start_private.py and main.py. Stop the currently running server in its terminal with Control+C.
 
    unzip -o "$HOME/Downloads/Twiggy-Natural-Chat-Patch.zip" -d .
    source .venv/bin/activate
    python start_private.py

Open http://127.0.0.1:8011/genie and hard-refresh (Command+Shift+R). If ZIP is not in Downloads, use its actual location. If port 8011 is occupied, stop the earlier Twiggy server in its original terminal.

## Test prompts
- Kaise ho bhai?
- fuck you
- litti chokha khana haiu
- लिट्टी चोखा क्या होता है?
- Haan (after that food-information question)
- Mujhe paneer chahiye 300 ke andar
- aur dikhao
- pehla wala
- mujhe paneer nahi chahiye
- Review

The local assistant handles these patterns without an external model. The exact food name is used to search the orderable demo catalogue. Regional guide entries not found in eligible menus are labelled discovery only; the regional page and Maps search are links, not a live availability guarantee. Cart changes and checkout still use existing commerce tools and explicit confirmation. Everyday conversation does not mutate the cart. The new module derives its 446 distinct regional dish names from existing regions.txt.

## Enable actual Gemini conversation
The screenshot showed Offline planner because a provider is not configured or not responding. The code supports a server-side Gemini API configuration, but no key is included and no live provider request was tested. In the same macOS zsh terminal, before starting the server:

    read -s "GEMINI_API_KEY?Paste Gemini API key: "; echo
    export GEMINI_API_KEY
    read "GEMINI_MODEL?Enter your enabled Gemini model ID: "
    export GEMINI_MODEL
    python start_private.py

Use a model identifier supported by your own Google AI Studio account. Do not put the secret in JavaScript, public GitHub, or chat. These exports last only for that terminal session. For deployed servers, set private environment variables in the hosting dashboard. No payment credentials should be entered into demo checkout.

The provider can return either a validated read-only search proposal or a conversational reply. Only existing commerce code can edit carts and place orders. The browser labels provider responses and local fallbacks rather than claiming AI is online when not verified. The chat may send a bounded prior user message and reply to the configured provider.

## Validation
- New conversation test: passed, against a local FastAPI instance using a temporary SQLite file.
- Existing multi-turn, allergy, closure, budget and prompt-injection regression: passed.
- Multi-item ordering / model budget bound test: passed.
- Mock provider tests: passed, including conversation and rejecting an unsupported tool.
- Original 40-intent offline evaluation: 36 successes, 0 recorded constraint violations (same as the previous baseline). Four unsuccessful tasks remain; limited catalogue and expected-result mismatches are not hidden.
- Live Gemini calls, real fulfilment and browser rendering were not tested in this environment.

Run the tests against your local server using `node test_conversation.mjs`, `node regression.mjs`, `node test_next_agent.mjs`, and `python test_planner.py`. Testing creates demo users in the selected test database; avoid running evaluation against a production database.
