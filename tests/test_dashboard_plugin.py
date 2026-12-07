"""The dashboard half: manifest, bundle hygiene, the media route, and the node behaviour tests."""
from __future__ import annotations

import importlib.util
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
DASH = ROOT / "dashboard"
BUNDLE = DASH / "dist" / "index.js"
MAX_BLOB = 500 * 1024  # hermes-agent CI cap per added file


def test_manifest_is_a_slot_only_overlay_plugin():
    m = json.loads((DASH / "manifest.json").read_text())
    assert m["name"] == "update-video"
    assert m["tab"].get("hidden") is True, "slot-only: no nav tab"
    assert m["slots"] == ["overlay"]
    assert (DASH / m["entry"]).is_file()
    assert (DASH / m["api"]).is_file()
    assert "css" not in m


def test_manifest_version_matches_plugin_yaml():
    import yaml
    y = yaml.safe_load((ROOT / "plugin.yaml").read_text())
    assert json.loads((DASH / "manifest.json").read_text())["version"] == y["version"]
    assert y["requires_hermes"] == ">=0.23.0"
    assert y["provides_tools"] == [] and y["provides_hooks"] == []


def test_bundle_hygiene():
    src = BUNDLE.read_text()
    assert BUNDLE.stat().st_size < MAX_BLOB
    assert not re.search(r"https?://", src), "no absolute URLs: the session token must never leave this origin"
    for banned in ("eval(", "new Function", "import(", "localStorage", "sessionStorage", "__HERMES_SESSION_TOKEN__",
                   "window.fetch", "XMLHttpRequest", "WebSocket", "document.cookie", "innerHTML"):
        assert banned not in src, banned
    assert "fetch(" not in src.replace("SDK.fetchJSON(", "").replace("authedFetch(", "")
    assert not re.search(r"^\s*(import|export)\s", src, re.M), "plain IIFE, no module syntax"
    assert "unmuted" not in src and ".muted = false" not in src, "the clip is always silent"


def test_bundle_parses_and_behaves():
    node = shutil.which("node")
    if node is None:
        pytest.skip("node not installed")
    out = subprocess.run([node, "--test", str(ROOT / "tests" / "dashboard.test.mjs")], capture_output=True, text=True, cwd=ROOT)
    assert out.returncode == 0, out.stdout[-3000:] + out.stderr[-1000:]


def _api():
    spec = importlib.util.spec_from_file_location("update_video_plugin_api", DASH / "plugin_api.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _client():
    pytest.importorskip("fastapi")
    pytest.importorskip("httpx")
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    app = FastAPI()
    app.include_router(_api().router, prefix="/api/plugins/update-video")
    return TestClient(app)


@pytest.mark.parametrize("name, ctype", [("loop.webm", "video/webm"), ("loop.mp4", "video/mp4"), ("poster.jpg", "image/jpeg")])
def test_media_route_serves_the_three_files(name, ctype):
    r = _client().get(f"/api/plugins/update-video/media/{name}")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith(ctype)
    assert r.content == (ROOT / "updater-video" / name).read_bytes()


@pytest.mark.parametrize("name", ["..%2fplugin.yaml", "plugin.yaml", "%2e%2e%2f__init__.py", "loop.webm%00.png", "LOOP.WEBM", "nope"])
def test_media_route_is_an_exact_allowlist(name):
    assert _client().get(f"/api/plugins/update-video/media/{name}").status_code == 404


def test_media_route_refuses_symlinks_and_oversize(tmp_path, monkeypatch):
    mod = _api()
    (tmp_path / "secret").write_text("x")
    os.symlink(tmp_path / "secret", tmp_path / "loop.webm")
    (tmp_path / "loop.mp4").write_bytes(b"0" * (mod.MAX_BYTES + 1))
    monkeypatch.setattr(mod, "MEDIA_DIR", tmp_path)
    from fastapi import HTTPException
    for name in ("loop.webm", "loop.mp4", "poster.jpg"):
        with pytest.raises(HTTPException) as e:
            mod._read_media(name)
        assert e.value.status_code == 404


def test_backend_only_exposes_media_routes():
    paths = {getattr(r, "path", "") for r in _api().router.routes}
    assert paths == {"/media/{name}"}
