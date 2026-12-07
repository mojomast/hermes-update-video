"""update-video dashboard backend: serves the plugin's own clip files, nothing else.

Mounted by Hermes at ``/api/plugins/update-video/``. The dashboard serves static plugin
assets only for a fixed suffix list that excludes video, and a ``<video src>`` cannot send
the session header, so the bundle fetches these bytes with ``SDK.authedFetch`` and plays
them from a Blob URL. Three fixed file names, read-only, no user input reaches a path.
"""
from __future__ import annotations

import os
import stat
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

router = APIRouter()

MEDIA_DIR = Path(__file__).resolve().parent.parent / "updater-video"
MAX_BYTES = 4 * 1024 * 1024
MEDIA_TYPES = {
    "loop.webm": "video/webm",
    "loop.mp4": "video/mp4",
    "poster.jpg": "image/jpeg",
}


def _read_media(name: str) -> tuple[bytes, str]:
    media_type = MEDIA_TYPES.get(name)
    if media_type is None:  # exact-match allowlist: no traversal, no other files
        raise HTTPException(status_code=404, detail="Unknown media")
    path = MEDIA_DIR / name
    try:
        st = os.lstat(path)
    except OSError:
        raise HTTPException(status_code=404, detail="Media not found") from None
    if not stat.S_ISREG(st.st_mode) or st.st_size > MAX_BYTES:  # no symlinks, no oversized files
        raise HTTPException(status_code=404, detail="Media not found")
    return path.read_bytes(), media_type


@router.get("/media/{name}")
def media(name: str) -> Response:
    data, media_type = _read_media(name)
    return Response(content=data, media_type=media_type, headers={"Cache-Control": "no-store"})
