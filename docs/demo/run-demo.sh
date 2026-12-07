#!/usr/bin/env bash
# Demo recording driver for #165662. Real pieces: the branch's ui.html + serve-ui.py, started with the
# exact argv posix.sh's start_ui uses, and posix.sh's own find_update_video/update_video_file_ok
# (extracted verbatim) resolving the clip from a scratch HERMES_HOME with the plugin installed.
# Simulated: the stage messages are written to the status file by this script (same printf format and
# atomic mv as posix.sh's write_status), on a compressed timeline; no real `hermes update` runs.
set -euo pipefail
REPO=/workspace/hermes-agent-updater-video
SD="$REPO/scripts/desktop-update"
WORK="$(mktemp -d /tmp/hermes-demo-XXXXXX)"
export HERMES_HOME="$WORK/home"
mkdir -p "$HERMES_HOME/plugins"
git -C /workspace/hermes-update-video archive e2938d220502bd3b3a72ae8d414f290047542018 | (mkdir -p "$HERMES_HOME/plugins/update-video" && tar -x -C "$HERMES_HOME/plugins/update-video")
log() { echo "log: $*" >&2; }
eval "$(sed -n '/^UPDATE_VIDEO_DIR=""$/,/^find_browser() {$/p' "$SD/posix.sh" | sed '$d')"
find_update_video
echo "UPDATE_VIDEO_DIR=$UPDATE_VIDEO_DIR" >&2
STATUS="$WORK/status.json"
json_escape() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }
write_status() { printf '{"status":"%s","message":"%s"}' "$(json_escape "$1")" "$(json_escape "$2")" > "$STATUS.tmp" && mv -f "$STATUS.tmp" "$STATUS"; }
write_status running ""
STARTED_AT=$(( $(date +%s) - 92 ))   # pretend the hand-off began 92 s ago so the timer reads like a real run
python3 "$SD/serve-ui.py" "$SD/ui.html" "$STATUS" "$STARTED_AT" "$$" "$UPDATE_VIDEO_DIR" > "$WORK/port" 2>"$WORK/serve.err" &
SRV=$!
for i in $(seq 1 20); do PORT="$(tr -cd '0-9' < "$WORK/port")"; [ -n "$PORT" ] && break; sleep 0.2; done
node "$(dirname "$0")/record.mjs" "http://127.0.0.1:$PORT/" "$WORK/frames" &
REC=$!
sleep 3;  write_status running "Updating code and dependencies"
sleep 5;  write_status running "Packaging the desktop app"
sleep 9;  write_status running "Installing the new app"
sleep 4;  write_status done ""
wait $REC
kill -9 $SRV 2>/dev/null || true
echo "$WORK"
