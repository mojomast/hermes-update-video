# hermes-update-video

A media-only [Hermes Agent](https://github.com/NousResearch/hermes-agent) plugin. It plays a short, silent, looping clip in the Hermes desktop **"Updating Hermes"** window while an update runs.

![The Updating Hermes window with the clip, dark mode](docs/screenshots/updater-window-dark.png)

> **Needs core support that hasn't merged yet:** [NousResearch/hermes-agent#165662](https://github.com/NousResearch/hermes-agent/pull/165662). Without it, Hermes ignores this plugin and nothing changes.

## How it works

The desktop update hand-off runs outside Hermes, with no plugin loader and no config. So instead of a hook, the core change looks for a clip at a fixed path inside each installed plugin:

```text
$HERMES_HOME/plugins/<this plugin>/updater-video/
├── loop.webm    # browser window (Windows / Linux / macOS with a Chromium default browser)
├── loop.mp4     # Windows fallback card and macOS native panel (H.264)
└── poster.jpg   # still frame used under reduced motion
```

The clip plays muted and loops, with no controls. If reduced motion is on, the window shows the poster instead; in the browser window a click plays it. If the clip can't play, the window falls back to the normal card. `register(ctx)` registers nothing, so the plugin adds no tools, hooks or skills, and nothing is sent to the model.

## Install

```bash
hermes plugins install mojomast/hermes-update-video
```

To turn it off, remove the plugin. The updater can't read `config.yaml`, so being installed is what turns the clip on.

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
python -m pytest tests
```

## Disclosure

- It registers **no tools, hooks, middleware, skills or settings**, and sends nothing to the model.
- It has **no code that runs at update time.** It ships three media files that the Hermes core desktop updater reads from disk.
- No network, no subprocesses, no background threads, no credentials, no telemetry, no self-update.
- **Needs [NousResearch/hermes-agent#165662](https://github.com/NousResearch/hermes-agent/pull/165662).** Until that core change is merged and released, installing this plugin has no effect.

License: MIT (see `LICENSE`).
