// Dependency-free harness: runs dashboard/dist/index.js in a vm with a fake SDK and a tiny hooks runtime.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const BUNDLE = path.join(ROOT, "dashboard", "dist", "index.js");

export const tick = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

export function createEnv({ status, reduced = false, hidden = false, mediaOk = true, webm = true } = {}) {
  const env = {
    statusCalls: [], fetched: [], created: [], revoked: [], timers: [], slots: [],
    reduced, hidden, status, mediaOk, webm, mqListeners: [],
  };
  const React = { createElement: (type, props, ...children) => ({ type, props: props || {}, children }) };
  let current = null;
  const hooks = {
    useState(initial) {
      const inst = current;
      const i = inst.i++;
      if (!(i in inst.state)) inst.state[i] = typeof initial === "function" ? initial() : initial;
      const set = (v) => {
        const nv = typeof v === "function" ? v(inst.state[i]) : v;
        if (inst.state[i] !== nv) { inst.state[i] = nv; inst.schedule(); }
      };
      return [inst.state[i], set];
    },
    useEffect(fn, deps) {
      const i = current.i++;
      const prev = current.effects[i];
      const changed = !prev || !deps || deps.length !== prev.deps.length || deps.some((d, k) => d !== prev.deps[k]);
      if (changed) current.pending.push({ i, fn, deps });
    },
  };
  const SDK = {
    React, hooks,
    api: { getActionStatus: (...a) => { env.statusCalls.push(a); const s = env.status; return typeof s === "function" ? s() : Promise.resolve(s); } },
    authedFetch: async (url) => {
      env.fetched.push(url);
      if (!env.mediaOk) return { ok: false };
      return { ok: true, blob: async () => ({ url }) };
    },
  };
  const mq = {
    get matches() { return env.reduced; },
    addEventListener: (_t, fn) => env.mqListeners.push(fn),
    removeEventListener: (_t, fn) => { env.mqListeners = env.mqListeners.filter((x) => x !== fn); },
  };
  let id = 0;
  const sandbox = {
    window: {
      __HERMES_PLUGIN_SDK__: SDK,
      __HERMES_PLUGINS__: { registerSlot: (plugin, slot, comp) => env.slots.push({ plugin, slot, comp }) },
      matchMedia: () => mq,
    },
    document: {
      get hidden() { return env.hidden; },
      createElement: () => ({ canPlayType: () => (env.webm ? "probably" : "") }),
    },
    URL: { createObjectURL: (b) => { const u = "blob:" + b.url + "#" + (++id); env.created.push(u); return u; }, revokeObjectURL: (u) => env.revoked.push(u) },
    setTimeout: (fn, ms) => { const t = { fn, ms, live: true }; env.timers.push(t); return t; },
    clearTimeout: (t) => { if (t) t.live = false; },
    Promise, Date, Error,
  };
  env.run = () => vm.runInNewContext(fs.readFileSync(BUNDLE, "utf8"), sandbox, { filename: "index.js" });
  env.runTimers = async () => {
    const due = env.timers.filter((t) => t.live); env.timers = [];
    for (const t of due) { t.live = false; t.fn(); }
    await tick();
  };
  env.liveTimers = () => env.timers.filter((t) => t.live);
  env.mount = (Component) => {
    const inst = { state: {}, effects: {}, pending: [], i: 0, tree: null, dead: false, queued: false };
    const render = () => {
      current = inst; inst.i = 0; inst.pending = [];
      inst.tree = Component({});
      const todo = inst.pending; current = null;
      for (const e of todo) { const old = inst.effects[e.i]; if (old && old.cleanup) old.cleanup(); inst.effects[e.i] = { deps: e.deps, cleanup: e.fn() || null }; }
    };
    inst.schedule = () => { if (inst.dead || inst.queued) return; inst.queued = true; Promise.resolve().then(() => { inst.queued = false; if (!inst.dead) render(); }); };
    render();
    return {
      tree: () => inst.tree,
      unmount() { inst.dead = true; Object.values(inst.effects).forEach((e) => e.cleanup && e.cleanup()); },
    };
  };
  return env;
}

export function find(node, pred, out = []) {
  if (!node || typeof node !== "object") return out;
  if (pred(node)) out.push(node);
  for (const c of node.children || []) find(c, pred, out);
  return out;
}
