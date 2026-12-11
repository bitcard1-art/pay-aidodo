import { randomUUID } from "node:crypto";

/** 접두사가 붙은 ID. 테스트에서는 결정적 팩토리를 주입한다. */
export function makeId(prefix, factory) {
  if (typeof factory === "function") {
    const v = factory(prefix);
    if (typeof v === "string" && v.length > 0) return v;
  }
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 24)}`;
}

/** 테스트·데모용 결정적 팩토리: pay_1, pay_2 … */
export function sequentialIdFactory(start = 1) {
  let n = start;
  return (prefix) => `${prefix}_${String(n++).padStart(6, "0")}`;
}
