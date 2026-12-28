# Twiggy — beginner experience update

Apply this ZIP inside the existing Twiggy-Concierge project root (the folder containing main.py, start_private.py, web/). It is a patch, not a standalone website or a database migration. It includes the previous selective sidebar layout. Do not delete your current project or virtual environment.

## macOS
1. Download the ZIP. In Finder confirm it is in Downloads (or use its actual path).
2. In VS Code open the existing project and its terminal. Stop the running server using Control+C in its original terminal.
3. Ensure pwd and ls show the project root and main.py.
4. Run:
   unzip -o "$HOME/Downloads/Twiggy-Beginner-Experience-Patch.zip" -d .
5. Run:
   source .venv/bin/activate
   python start_private.py
6. Open http://127.0.0.1:8011/ in Chrome or Brave. Hard refresh with Command+Shift+R. If an old tab shows cached content, open a new private window.
7. If port 8011 is occupied, use lsof -nP -iTCP:8011 -sTCP:LISTEN to locate the old server; stop it in its original terminal rather than terminating unrelated processes.

## What to check
- Home: three-step guide, feature shortcuts, sign in/create account.
- Explore: horizontal primary navigation, grouped discovery sidebar, labelled search, cart, profile, saved, orders.
- Explore India, Compare meals, Your tastes: all use the same palette; comparison and taste sections open from the shortcuts. Regional listings are discovery only; demo commerce remains available in six supported cities.
- Chat: preferences, sample requests, cart guide, existing AI status indicator.
- Group and Studio: matching light/dark palettes; group ordering guide.
- Toggle appearance on any main page, switch pages and confirm the theme is retained.

No API keys or actual user data in this ZIP. Your existing .env, database, credentials and Python backend are not replaced. Orders and payments remain simulated. Actual Gemini activation requires your existing valid provider configuration. Offline portable builds are generated separately: python build_demo.py dist Twiggy.html, if required.

## Verification
Node syntax, atlas catalogue/search/saved/compare/theme and recommendation regression tests, portable storefront regression and FastAPI page checks passed during development. Real-browser rendering was not verified in this environment; please perform the checks above before deploying.
