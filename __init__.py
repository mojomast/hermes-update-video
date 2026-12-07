"""update-video: a dashboard-and-media Hermes plugin.

The behaviour lives in ``dashboard/`` (an overlay-slot bundle plus a route that serves the
bundled clip files), which Hermes loads on its own, so there is nothing to register here.
The clip files under ``updater-video/`` are also what the optional core updater support
(NousResearch/hermes-agent#165662) finds by path.
"""
from __future__ import annotations


def register(ctx) -> None:  # noqa: ARG001 - Hermes calls this; the dashboard half needs no host API
    """Register nothing: no tools, hooks or skills."""
    return None
