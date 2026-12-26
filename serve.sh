#!/usr/bin/env bash
# Start (or report) the PolarNet static marketing website.
set -euo pipefail

ROOT="/home/admin/PolarNet"
WEBSITE_DIR="$ROOT/website"
PORT="${WEBSITE_PORT:-8081}"
PIDFILE="$ROOT/website.pid"
LOGFILE="$ROOT/logs/website.log"

mkdir -p "$ROOT/logs"

if [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  echo "PolarNet website already running (PID $(cat "$PIDFILE")) on port $PORT"
  exit 0
fi

nohup python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$WEBSITE_DIR" >> "$LOGFILE" 2>&1 < /dev/null &
echo $! > "$PIDFILE"
sleep 1

if kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  echo "PolarNet website started (PID $(cat "$PIDFILE")) on port $PORT"
else
  echo "PolarNet website failed to start; see $LOGFILE" >&2
  exit 1
fi
