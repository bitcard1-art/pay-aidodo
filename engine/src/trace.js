// TRACE 감사 로그 — 이벤트 해시 체인.
//
// 각 이벤트는 직전 이벤트의 해시를 prevHash 로 물고 있어, 중간 이벤트를 지우거나
// 고치면 verify() 가 깨진 지점을 찾아낸다. 결제·환불·보류·승인 같은
// "누가 무엇을 확정했는가"를 남기는 것이 목적이다.

import { createHash } from "node:crypto";

const GENESIS = "0".repeat(64);

export function sha256Hex(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

export class TraceChain {
  constructor({ now = () => new Date() } = {}) {
    this.now = now;
    /** @type {object[]} */
    this.events = [];
  }

  static digest(event) {
    return sha256Hex(
      JSON.stringify({
        seq: event.seq,
        at: event.at,
        type: event.type,
        actor: event.actor,
        subject: event.subject,
        data: event.data,
        prevHash: event.prevHash,
      })
    );
  }

  append({ type, actor = "system", subject = null, data = {} } = {}) {
    if (!type || typeof type !== "string") {
      const err = new Error("TRACE event needs a type");
      err.code = "INVALID_TRACE_EVENT";
      throw err;
    }
    const prev = this.events[this.events.length - 1];
    const event = {
      seq: this.events.length + 1,
      at: this.now().toISOString(),
      type,
      actor,
      subject,
      data,
      prevHash: prev ? prev.hash : GENESIS,
    };
    event.hash = TraceChain.digest(event);
    this.events.push(event);
    return event;
  }

  list(subject) {
    return subject ? this.events.filter((e) => e.subject === subject) : this.events.slice();
  }

  /** 체인이 유효하면 true. 깨졌으면 {ok:false, brokenAt} 을 돌려준다. */
  verify() {
    let prevHash = GENESIS;
    for (let i = 0; i < this.events.length; i += 1) {
      const e = this.events[i];
      if (e.seq !== i + 1 || e.prevHash !== prevHash) {
        return { ok: false, brokenAt: e.seq, reason: "CHAIN_LINK" };
      }
      if (TraceChain.digest(e) !== e.hash) {
        return { ok: false, brokenAt: e.seq, reason: "CONTENT_TAMPERED" };
      }
      prevHash = e.hash;
    }
    return { ok: true, length: this.events.length, head: prevHash };
  }
}
