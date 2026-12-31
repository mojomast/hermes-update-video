"""update-video: a media-only Hermes plugin.

The desktop update hand-off runs outside Hermes and finds this plugin's clip
by path (``updater-video/loop.webm``, ``loop.mp4``, ``poster.jpg``), so there
is nothing to register at load time.
"""
from __future__ import annotations


from hermes_sdk import Plugin

plugin = Plugin()
