"""The plugin registers nothing and ships a clip the update hand-off accepts."""
from __future__ import annotations

import importlib.util
import os
import stat
from pathlib import Path

import pytest
from hermes_sdk.testing import FakeServices, TestHost

ROOT = Path(__file__).resolve().parents[1]
CLIP = ROOT / "updater-video"
MAX_BYTES = 4 * 1024 * 1024  # the hand-off's per-file cap


def _load():
    spec = importlib.util.spec_from_file_location(
        "update_video_plugin", ROOT / "__init__.py",
        submodule_search_locations=[str(ROOT)],
    )
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_register_touches_no_host_api():
    mod = _load()
    with TestHost(mod.plugin, services=FakeServices()):
        declared = mod.plugin.declarations()
    assert all(not value for value in declared.values())


@pytest.mark.parametrize("name, magic", [
    ("loop.webm", b"\x1a\x45\xdf\xa3"),  # EBML / WebM
    ("loop.mp4", b"ftyp"),              # at offset 4
    ("poster.jpg", b"\xff\xd8\xff"),
])
def test_clip_files_meet_the_handoff_contract(name, magic):
    path = CLIP / name
    st = os.lstat(path)
    assert stat.S_ISREG(st.st_mode), f"{name} must be a regular file, not a symlink"
    assert 0 < st.st_size <= MAX_BYTES
    head = path.read_bytes()[:12]
    assert magic in head


def test_updater_video_dir_is_real():
    assert CLIP.is_dir() and not CLIP.is_symlink()
