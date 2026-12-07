# Updater window demo

`updater-window.mp4` (23 s, 560x740, H.264, no audio) shows the "Updating Hermes" window from
[NousResearch/hermes-agent#165662](https://github.com/NousResearch/hermes-agent/pull/165662)
(branch head `893b732a`) on Linux, with this plugin's clip playing.

What is real and what is simulated:

- **Real:** the PR's own `scripts/desktop-update/ui.html` and `serve-ui.py`, started with the same arguments
  `posix.sh`'s `start_ui` passes. The clip directory was found by `posix.sh`'s own `find_update_video`
  (extracted verbatim from the script) in a scratch `HERMES_HOME` with this plugin (commit `e2938d2`)
  installed under `plugins/update-video/`.
- **Simulated:** no real `hermes update` ran. `run-demo.sh` writes the stage messages into the status file
  (same JSON format and atomic replace as `posix.sh`'s `write_status`) on a compressed timeline:
  "Updating code and dependencies", "Packaging the desktop app", "Installing the new app", then `done`.
  The start time was set 92 s in the past so the elapsed timer reads like a real run; the timer itself
  is computed live by `serve-ui.py`.
- **Recording:** headless Chrome via CDP (`record.mjs`), viewport 280x370 CSS px (the 280x400 window minus
  the title bar) at 2x device scale, dark color scheme, screenshots at about 17 fps, encoded to 20 fps
  with ffmpeg. Headless Chrome draws no window frame.

`updater-window-poster.jpg` is the frame at 12 s; `updater-window.gif` is a 6 s excerpt at 280 px.
