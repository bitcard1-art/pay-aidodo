import test from "node:test";
import assert from "node:assert/strict";

import { TraceChain } from "../src/trace.js";

test("이벤트를 붙이면 해시 체인이 이어진다", () => {
  const t = new TraceChain({ now: () => new Date("2026-12-11T15:00:00Z") });
  t.append({ type: "a", subject: "pi_1", data: { x: 1 } });
  t.append({ type: "b", subject: "pi_1", data: { x: 2 } });
  const v = t.verify();
  assert.equal(v.ok, true);
  assert.equal(v.length, 2);
  assert.equal(t.events[1].prevHash, t.events[0].hash);
});

test("중간 이벤트를 고치면 검증이 깨진다", () => {
  const t = new TraceChain();
  t.append({ type: "a", subject: "pi_1", data: { amount: 100 } });
  t.append({ type: "b", subject: "pi_1", data: { amount: 200 } });
  t.events[0].data.amount = 999;
  const v = t.verify();
  assert.equal(v.ok, false);
  assert.equal(v.brokenAt, 1);
});

test("이벤트를 지우면 체인 링크가 깨진다", () => {
  const t = new TraceChain();
  t.append({ type: "a", subject: "x" });
  t.append({ type: "b", subject: "x" });
  t.append({ type: "c", subject: "x" });
  t.events.splice(1, 1);
  const v = t.verify();
  assert.equal(v.ok, false);
  assert.equal(v.reason, "CHAIN_LINK");
});

test("subject 로 필터링한다", () => {
  const t = new TraceChain();
  t.append({ type: "a", subject: "pi_1" });
  t.append({ type: "b", subject: "pi_2" });
  assert.equal(t.list("pi_1").length, 1);
  assert.equal(t.list().length, 2);
});

test("타입 없는 이벤트는 거부한다", () => {
  const t = new TraceChain();
  assert.throws(() => t.append({}), (err) => err.code === "INVALID_TRACE_EVENT");
});
