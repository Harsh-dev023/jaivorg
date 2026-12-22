#!/bin/sh
# Waits for MySQL, applies migrations and first-run setup, then starts the given command.
set -e
python - <<'PY'
import os, time, MySQLdb
for i in range(60):
    try:
        MySQLdb.connect(host=os.environ.get("DB_HOST", "mysql"), user=os.environ["DB_USER"], passwd=os.environ["DB_PASSWORD"], db=os.environ["DB_NAME"], port=int(os.environ.get("DB_PORT", 3306))).close()
        break
    except Exception as exc:
        print("waiting for mysql...", exc); time.sleep(2)
PY
if [ "${RUN_MIGRATIONS:-0}" = "1" ]; then
  python manage.py migrate --noinput
  python manage.py bootstrap
fi
exec "$@"
