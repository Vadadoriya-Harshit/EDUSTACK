#!/bin/sh
# Starts API (:4000) and client (:5173) for local development. Requires server/.env (see server/.env.example).
set -e
[ -f server/.env ] || { echo "Create server/.env from server/.env.example first"; exit 1; }
(cd server && npm install --no-audit --no-fund && npm run dev) &
(cd client && npm install --no-audit --no-fund && npm run dev) &
wait
