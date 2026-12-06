#!/bin/sh
set -e

echo "Applying database migrations..."
node dist/src/db/migrate.js

if [ "$SEED_DEMO" = "true" ]; then
  echo "SEED_DEMO=true: loading the demo family if the database is empty..."
  node dist/src/scripts/seed.js --if-empty
fi

exec "$@"
