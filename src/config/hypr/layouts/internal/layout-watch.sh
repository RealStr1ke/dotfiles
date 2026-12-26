#!/usr/bin/env sh
# Keeps layout-watch.ts running. Started at login from hyprland.lua.
# Output and exit reasons go to ~/.local/state/hypr/layout-watch.log, so a silent
# exit leaves a trace. The watcher is restarted after 5 seconds, and this script
# stops once Hyprland is gone.

STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/hypr"
LOG="$STATE_DIR/layout-watch.log"
PID_FILE="${XDG_RUNTIME_DIR:-/tmp}/layout-watch.pid"
WATCH="$HOME/.config/hypr/layouts/internal/layout-watch.ts"
RESTART_DELAY=5

mkdir -p "$STATE_DIR"

# Keep the log small: last 1000 lines once it passes about 1 MB
if [ -f "$LOG" ] && [ "$(wc -c < "$LOG")" -gt 1048576 ]; then
	tail -n 1000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
fi

# Only one copy of this loop: if the watcher is already running, leave it alone
if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
	echo "$(date -Is) already running (pid $(cat "$PID_FILE")), not starting" >> "$LOG"
	exit 0
fi

# Hyprland's event socket. If Hyprland is gone, there's nothing to watch.
HYPR_SOCKET=""
if [ -n "${HYPRLAND_INSTANCE_SIGNATURE:-}" ]; then
	HYPR_SOCKET="${XDG_RUNTIME_DIR:-/tmp}/hypr/$HYPRLAND_INSTANCE_SIGNATURE/.socket2.sock"
fi

while true; do
	if [ -n "$HYPR_SOCKET" ] && [ ! -S "$HYPR_SOCKET" ]; then
		echo "$(date -Is) Hyprland is gone, stopping" >> "$LOG"
		exit 0
	fi

	echo "$(date -Is) starting layout-watch.ts" >> "$LOG"
	"$WATCH" >> "$LOG" 2>&1
	code=$?
	echo "$(date -Is) layout-watch.ts exited with code $code, restarting in ${RESTART_DELAY}s" >> "$LOG"
	sleep "$RESTART_DELAY"
done
