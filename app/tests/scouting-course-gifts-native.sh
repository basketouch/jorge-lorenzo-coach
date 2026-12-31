#!/usr/bin/env bash
# Requires a predownloaded and verified native PostgreSQL 17 distribution (no production access).
# Example: @embedded-postgres/linux-x64@17.12.0-beta.19, after hydrate-symlinks.js.
# Set GIFT_PG_NATIVE_ROOT to package/native. No network downloads are performed by this script.
set -euo pipefail
: "${GIFT_PG_NATIVE_ROOT:?Supply the absolute directory for an isolated PostgreSQL 17 distribution}"
NATIVE="$(realpath "$GIFT_PG_NATIVE_ROOT")"
export GIFT_PG_NATIVE_ROOT="$NATIVE"
export LD_LIBRARY_PATH="$NATIVE/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
WORK="$(mktemp -d -t scouting-gift-pg.XXXXXXXX)"
chmod 700 "$WORK"
export GIFT_PG_TEST_ROLE="gift_test_$(python -c 'import secrets; print(secrets.token_hex(12))')"
export GIFT_PG_TEST_PORT="$(python - <<'PY'
import socket
with socket.socket() as s:
 s.bind(('127.0.0.1',0))
 print(s.getsockname()[1])
PY
)"
STARTED=0
cleanup() {
  if [ "$STARTED" = 1 ]; then
    "$NATIVE/bin/pg_ctl" -D "$WORK/data" -m immediate -w stop >/dev/null
  fi
  rm -rf -- "$WORK"
}
trap cleanup EXIT
"$NATIVE/bin/initdb" -D "$WORK/data" -U "$GIFT_PG_TEST_ROLE" --auth=trust --no-locale --encoding=UTF8 >"$WORK/init.log" 2>&1 || { cat "$WORK/init.log"; exit 1; }
"$NATIVE/bin/pg_ctl" -D "$WORK/data" -l "$WORK/server.log" -o "-c unix_socket_directories='' -h 127.0.0.1 -p $GIFT_PG_TEST_PORT -c fsync=off -c synchronous_commit=off -c full_page_writes=off" -w start || { cat "$WORK/server.log"; exit 1; }
STARTED=1
python "$(dirname "$0")/scouting-course-gifts-native.py"
