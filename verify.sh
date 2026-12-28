#!/bin/sh
set -eu
export DATABASE="verify-$$.db"
export BASE=http://127.0.0.1:8011
unset PLANNER_URL DATABASE_URL GEMINI_API_KEY
python -m uvicorn main:app --port 8011 --log-level error &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -f "$DATABASE"' EXIT
sleep 3
kill -0 "$pid"
python check.py
python test_planner.py
python integration.py
node regression.mjs
node test_next_agent.mjs
node test_conversation.mjs
node test_chat_context.mjs
python test_next.py
python test_concierge.py
node storefront.mjs
node eval.mjs
