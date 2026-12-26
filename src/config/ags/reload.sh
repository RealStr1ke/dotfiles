#!/usr/bin/env bash
# Dev helper: restart AGS whenever a file in this folder changes.
# Start it by hand while tweaking styles or the bar, then Ctrl+C when done.

cd "$(dirname "$0")" || exit 1

restart_ags() {
    ags -q 2>/dev/null || true
    sleep 0.3
    nohup ags >/dev/null 2>&1 &
}

restart_ags

while inotifywait -qq --recursive \
    --event create,delete,modify,move \
    .; do
    restart_ags
done
