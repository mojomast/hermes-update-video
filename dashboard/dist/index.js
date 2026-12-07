/*
 * update-video dashboard bundle (hand-written IIFE, no build step, no dependencies).
 * Registers one component into the dashboard's `overlay` slot. While Hermes reports that
 * the `hermes-update` action is running, it plays a silent looping clip in a corner of the
 * window. It falls back to nothing at all if anything fails, and to a still poster when the
 * user prefers reduced motion. Same-origin only: it reads the update status through the
 * documented SDK client and its own clip through its own /api/plugins/update-video/ route.
 */
(function () {
  "use strict";

  var NAME = "update-video";
  var ACTION = "hermes-update";
  var ACTIVE_POLL_MS = 2000;
  var IDLE_POLL_MS = 5000;
  var FAILING_POLL_MS = 30000;
  var RESTART_GRACE_MS = 10 * 60 * 1000;

  var SDK = window.__HERMES_PLUGIN_SDK__;
  var PLUGINS = window.__HERMES_PLUGINS__;
  if (!SDK || !SDK.React || !SDK.hooks || !PLUGINS || typeof PLUGINS.registerSlot !== "function") {
    return;
  }

  var h = SDK.React.createElement;
  var useState = SDK.hooks.useState;
  var useEffect = SDK.hooks.useEffect;

  function readStatus() {
    var api = SDK.api;
    if (api && typeof api.getActionStatus === "function") return api.getActionStatus(ACTION, 1);
    return SDK.fetchJSON("/api/actions/" + ACTION + "/status?lines=1");
  }

  function prefersReducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      return false;
    }
  }

  function canPlayWebm() {
    try {
      var v = document.createElement("video");
      return !!(v.canPlayType && v.canPlayType('video/webm; codecs="vp9"'));
    } catch (e) {
      return false;
    }
  }

  function fetchBlobUrl(name) {
    return SDK.authedFetch("/api/plugins/update-video/media/" + name).then(function (res) {
      if (!res || !res.ok) throw new Error("media " + name + " unavailable");
      return res.blob();
    }).then(function (blob) {
      return URL.createObjectURL(blob);
    });
  }

  // Blob URLs live for the page session (a few hundred KB) and are revoked on unmount.
  var cache = { video: null, poster: null, pending: null };

  function loadMedia(reduced) {
    var wanted = reduced ? ["poster"] : ["video", "poster"];
    if (cache.pending) return cache.pending;
    var jobs = wanted.filter(function (k) { return !cache[k]; }).map(function (k) {
      var file = k === "poster" ? "poster.jpg" : (canPlayWebm() ? "loop.webm" : "loop.mp4");
      return fetchBlobUrl(file).then(function (url) { cache[k] = url; }, function () { /* silent */ });
    });
    cache.pending = Promise.all(jobs).then(function () { cache.pending = null; return cache; });
    return cache.pending;
  }

  function revokeMedia() {
    ["video", "poster"].forEach(function (k) {
      if (cache[k]) { try { URL.revokeObjectURL(cache[k]); } catch (e) { /* ignore */ } cache[k] = null; }
    });
  }

  function UpdateVideo() {
    var s = useState(false); var active = s[0], setActive = s[1];
    var d = useState(false); var dismissed = d[0], setDismissed = d[1];
    var r = useState(prefersReducedMotion()); var reduced = r[0], setReduced = r[1];
    var m = useState(0); var mediaTick = m[0], setMediaTick = m[1];
    var f = useState(false); var videoFailed = f[0], setVideoFailed = f[1];

    // Follow the reduced-motion preference live.
    useEffect(function () {
      var mq;
      try { mq = window.matchMedia("(prefers-reduced-motion: reduce)"); } catch (e) { return undefined; }
      if (!mq) return undefined;
      var on = function () { setReduced(!!mq.matches); };
      if (mq.addEventListener) mq.addEventListener("change", on); else if (mq.addListener) mq.addListener(on);
      return function () {
        if (mq.removeEventListener) mq.removeEventListener("change", on); else if (mq.removeListener) mq.removeListener(on);
      };
    }, []);

    // Poll the update status: fast while an update runs, slow otherwise, paused in a hidden tab.
    useEffect(function () {
      var stopped = false;
      var timer = null;
      var isActive = false;
      var lastGood = 0;
      var idleFailures = 0;

      function next(ms) { if (!stopped) timer = setTimeout(tick, ms); }
      function set(value) {
        if (value === isActive) return;
        isActive = value;
        setActive(value);
        if (!value) setDismissed(false);
      }

      function tick() {
        if (stopped) return;
        if (document.hidden) { next(IDLE_POLL_MS); return; }
        var p;
        try { p = Promise.resolve(readStatus()); } catch (e) { p = Promise.reject(e); }
        p.then(function (status) {
          if (stopped) return;
          idleFailures = 0;
          lastGood = Date.now();
          set(!!(status && status.running === true));
          next(isActive ? ACTIVE_POLL_MS : IDLE_POLL_MS);
        }, function () {
          if (stopped) return;
          // The dashboard can restart itself mid-update: keep the clip up through the gap.
          if (isActive) {
            if (Date.now() - lastGood > RESTART_GRACE_MS) set(false);
            next(ACTIVE_POLL_MS);
          } else {
            idleFailures += 1;
            next(idleFailures >= 3 ? FAILING_POLL_MS : IDLE_POLL_MS);
          }
        });
      }

      tick();
      return function () { stopped = true; if (timer) clearTimeout(timer); };
    }, []);

    // Fetch the clip only once an update is actually running.
    useEffect(function () {
      if (!active) return undefined;
      var cancelled = false;
      loadMedia(reduced).then(function () { if (!cancelled) setMediaTick(function (n) { return n + 1; }); });
      return function () { cancelled = true; };
    }, [active, reduced]);

    useEffect(function () { return revokeMedia; }, []);

    if (!active || dismissed) return null;
    var useVideo = !reduced && !videoFailed && cache.video;
    var still = cache.poster;
    if (!useVideo && !(reduced && still)) return null;

    var media = useVideo
      ? h("video", {
          src: cache.video, poster: still || undefined, autoPlay: true, loop: true, muted: true,
          playsInline: true, controls: false, preload: "auto",
          disablePictureInPicture: true, "aria-hidden": "true", tabIndex: -1,
          onError: function () { setVideoFailed(true); },
          ref: function (el) { if (el) { el.muted = true; var p = el.play && el.play(); if (p && p.catch) p.catch(function () {}); } },
          style: { display: "block", width: "100%", height: "auto" },
        })
      : h("img", { src: still, alt: "", "aria-hidden": "true", style: { display: "block", width: "100%", height: "auto" } });

    return h("div", {
      "data-update-video": mediaTick, role: "status", "aria-label": "Hermes is updating",
      style: {
        position: "fixed", right: 16, bottom: 16, zIndex: 60, width: 320, maxWidth: "calc(100vw - 32px)",
        overflow: "hidden", borderRadius: 8, background: "#0b0b0f", color: "#e8e8ee",
        boxShadow: "0 8px 30px rgba(0,0,0,0.45)", border: "1px solid rgba(255,255,255,0.12)",
        fontFamily: "inherit",
      },
    },
      media,
      h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 10px", fontSize: 12 } },
        h("span", null, "Updating Hermes\u2026"),
        h("button", {
          type: "button", "aria-label": "Hide update video", onClick: function () { setDismissed(true); },
          style: { background: "transparent", border: 0, color: "inherit", cursor: "pointer", fontSize: 14, lineHeight: 1 },
        }, "\u00d7")));
  }

  PLUGINS.registerSlot(NAME, "overlay", UpdateVideo);
})();
