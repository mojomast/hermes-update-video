import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { BUNDLE, createEnv, find, tick } from "./dashboard_harness.mjs";

async function start(opts) {
  const env = createEnv(opts);
  env.run();
  const slot = env.slots[0];
  const view = env.mount(slot.comp);
  await tick();
  return { env, view, slot };
}
const video = (v) => find(v.tree(), (n) => n.type === "video")[0];
const img = (v) => find(v.tree(), (n) => n.type === "img")[0];

test("registers exactly one overlay slot for this plugin", () => {
  const env = createEnv({ status: { running: false } });
  env.run();
  assert.equal(env.slots.length, 1);
  assert.deepEqual([env.slots[0].plugin, env.slots[0].slot], ["update-video", "overlay"]);
});

test("does nothing, and throws nothing, when the SDK is missing", () => {
  const registered = [];
  vm.runInNewContext(fs.readFileSync(BUNDLE, "utf8"), { window: {}, document: {}, registered });
  assert.deepEqual(registered, []);
});

test("renders nothing while no update runs, and never fetches the clip", async () => {
  const { env, view } = await start({ status: { running: false } });
  assert.equal(view.tree(), null);
  assert.deepEqual(env.fetched, []);
  assert.deepEqual(env.statusCalls[0], ["hermes-update", 1]);
  assert.equal(env.liveTimers()[0].ms, 5000);
  view.unmount();
});

test("plays a muted, looping, inline clip while the update runs", async () => {
  const { env, view } = await start({ status: { running: true } });
  assert.deepEqual(env.fetched.sort(), ["/api/plugins/update-video/media/loop.webm", "/api/plugins/update-video/media/poster.jpg"]);
  const v = video(view);
  assert.ok(v, "video element rendered");
  assert.equal(v.props.muted, true);
  assert.equal(v.props.loop, true);
  assert.equal(v.props.playsInline, true);
  assert.equal(v.props.controls, false);
  assert.ok(v.props.src.startsWith("blob:"), "plays from a Blob URL, not a network URL");
  assert.equal(env.liveTimers()[0].ms, 2000, "polls faster while active");
  view.unmount();
});

test("falls back to mp4 where webm is unsupported", async () => {
  const { env, view } = await start({ status: { running: true }, webm: false });
  assert.ok(env.fetched.includes("/api/plugins/update-video/media/loop.mp4"));
  assert.ok(!env.fetched.includes("/api/plugins/update-video/media/loop.webm"));
  view.unmount();
});

test("hides again when the update ends", async () => {
  const { env, view } = await start({ status: { running: true } });
  assert.ok(video(view));
  env.status = { running: false };
  await env.runTimers();
  assert.equal(view.tree(), null);
  view.unmount();
});

test("reduced motion shows only the still poster and never fetches the video", async () => {
  const { env, view } = await start({ status: { running: true }, reduced: true });
  assert.equal(video(view), undefined);
  assert.ok(img(view));
  assert.deepEqual(env.fetched, ["/api/plugins/update-video/media/poster.jpg"]);
  view.unmount();
});

test("silent fallback: media route failing renders nothing and throws nothing", async () => {
  const { env, view } = await start({ status: { running: true }, mediaOk: false });
  assert.equal(view.tree(), null);
  view.unmount();
});

test("silent fallback: a video decode error removes the overlay", async () => {
  const { view } = await start({ status: { running: true } });
  video(view).props.onError();
  await tick();
  assert.equal(view.tree(), null);
  view.unmount();
});

test("status errors while idle render nothing and back off", async () => {
  const { env, view } = await start({ status: () => Promise.reject(new Error("401")) });
  assert.equal(view.tree(), null);
  for (let i = 0; i < 3; i++) await env.runTimers();
  assert.equal(env.liveTimers()[0].ms, 30000);
  view.unmount();
});

test("keeps the clip through a dashboard restart gap", async () => {
  const { env, view } = await start({ status: { running: true } });
  env.status = () => Promise.reject(new Error("restarting"));
  await env.runTimers();
  assert.ok(video(view), "still showing while the server is away");
  env.status = { running: false };
  await env.runTimers();
  assert.equal(view.tree(), null);
  view.unmount();
});

test("does not poll in a hidden tab", async () => {
  const { env, view } = await start({ status: { running: true }, hidden: true });
  assert.equal(env.statusCalls.length, 0);
  view.unmount();
});

test("dismiss hides it for this update, and a new update shows it again", async () => {
  const { env, view } = await start({ status: { running: true } });
  const btn = find(view.tree(), (n) => n.type === "button")[0];
  btn.props.onClick();
  await tick();
  assert.equal(view.tree(), null);
  env.status = { running: false }; await env.runTimers();
  env.status = { running: true }; await env.runTimers();
  assert.ok(video(view));
  view.unmount();
});

test("unmount stops polling and revokes Blob URLs", async () => {
  const { env, view } = await start({ status: { running: true } });
  const made = env.created.length;
  assert.ok(made >= 1);
  view.unmount();
  assert.equal(env.revoked.length, made);
  assert.equal(env.liveTimers().length, 0);
});
