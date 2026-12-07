# hermes-update-video

A [Hermes Agent](https://github.com/NousResearch/hermes-agent) plugin that plays a short, silent, looping clip while Hermes updates. **It works on released Hermes (v0.23.6 and later) with no core changes.**

![The clip in the Updating Hermes window, dark mode](docs/screenshots/updater-window-dark.png)

## Where the clip shows up

| Where | Shows the clip? |
|---|---|
| **Web dashboard** (`hermes dashboard`), while its **Update Hermes** action runs | **Yes**, in a small card in the bottom-right corner |
| Desktop app's in-app update dialog | No. Plugins have no slot or update state there |
| The standalone "Updating Hermes" window the desktop app opens after it quits (including "Packaging the desktop app") | No. Hermes and every plugin are stopped by then, and no plugin code runs in that window |
| `hermes update` in a terminal | No |

The screenshot above is a mock-up of the standalone window from the optional core support in [NousResearch/hermes-agent#165662](https://github.com/NousResearch/hermes-agent/pull/165662). That support is not required and not merged; it is the only way to reach that window.

## How it works

`dashboard/dist/index.js` registers one component in the dashboard's `overlay` slot. Every few seconds (every 2 s while updating, every 5 s otherwise, paused in a hidden tab) it asks this dashboard's own `/api/actions/hermes-update/status` whether the update action is running, through the dashboard's SDK client. While it is, the card plays the clip muted and looping, with no controls and no sound, and a close button for that update. The clip is fetched only once an update starts, through the plugin's own route `/api/plugins/update-video/media/<file>`, and played from a Blob URL (the dashboard's static file route doesn't serve video, and a `<video>` tag can't send the session header).

- **Reduced motion:** the still poster shows instead of the video, and the video is never fetched.
- **Failure is silent:** a status error, a missing clip, or a video that can't play shows nothing. If the dashboard restarts itself mid-update, the card stays up through the gap (up to 10 minutes).
- It only sees updates started from the dashboard it is loaded in.

`register(ctx)` registers nothing, so the plugin adds no tools, hooks or skills, and nothing is sent to the model.

The same clip files sit under `updater-video/` (`loop.webm`, `loop.mp4`, `poster.jpg`); that is also the fixed path the optional core support looks for.

## Install

```bash
hermes plugins install mojomast/hermes-update-video
```

Enable it with `hermes plugins enable update-video`, then restart `hermes dashboard`. Disable or remove the plugin to turn the clip off.

## Files

| File | Format | Size |
|---|---|---|
| `updater-video/loop.webm` | VP9, 384x216, 20 fps, 90 s, no audio | 497 KiB |
| `updater-video/loop.mp4` | H.264 Main, 384x216, 20 fps, 90 s, no audio | 486 KiB |
| `updater-video/poster.jpg` | JPEG, 384x216 | 6 KiB |

The clip fades in from black and out to black, so the loop seam is clean.

## License and credits

The MIT License in [`LICENSE`](LICENSE) covers this repository, including the clip files in `updater-video/` and the images in `docs/`.

The clip is an AI-generated animation made by the author with:

- motion transfer: Wan2.2-Animate-14B (Apache-2.0)
- camera shots: MiniMax H3

Those tools are named as credit only. Their own terms are set by their providers and are not restated here. The on-screen credit caption from the original render was cropped out of the shipped clip and moved here.

## Tests

```bash
python -m pytest tests        # also runs the node tests when node is installed
node --test tests/dashboard.test.mjs
```

The media-route tests need `fastapi` and `httpx`; they skip without them.

## Disclosure

- It registers **no tools, hooks, middleware, skills or settings**, and sends nothing to the model.
- Dashboard code runs in the browser only while the dashboard is open. It makes same-origin requests only: the update-status poll and its own three clip files. No absolute URLs, no cookies or storage, no token handling of its own (the SDK client authenticates).
- The backend route serves exactly three fixed file names from the plugin folder, read-only, and refuses symlinks and oversized files.
- No outbound network, no subprocesses, no background threads, no credentials, no telemetry, no self-update, no files written, no core files modified.
- Requires Hermes `>=0.23.0`. The code was checked against the v0.23.6 source and not yet run against a live dashboard.

License: MIT (see `LICENSE`).
