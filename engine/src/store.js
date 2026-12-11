// 인메모리 저장소.
//
// 운영에서는 이 인터페이스를 Supabase(또는 다른 DB) 구현으로 바꿔 끼운다.
// 엔진 코어는 store 를 주입받으므로 DB 없이도 `npm test` 로 전부 검증된다.

export class MemoryStore {
  constructor() {
    /** @type {Map<string, object>} */
    this.intents = new Map();
    /** @type {Map<string, object>} */
    this.actions = new Map();
    /** @type {Map<string, object>} 수신한 웹훅 이벤트(멱등) */
    this.webhookEvents = new Map();
    /** @type {Map<string, object>} Idempotency-Key → 결과 */
    this.idempotency = new Map();
    /** @type {object[]} 파트너 어댑터 호출 기록(테스트·감사용) */
    this.partnerCalls = [];
  }

  saveIntent(intent) {
    this.intents.set(intent.id, intent);
    return intent;
  }

  getIntent(id) {
    return this.intents.get(id) || null;
  }

  saveAction(action) {
    this.actions.set(action.id, action);
    return action;
  }

  getAction(id) {
    return this.actions.get(id) || null;
  }

  rememberWebhookEvent(event) {
    this.webhookEvents.set(event.id, event);
  }

  hasWebhookEvent(id) {
    return this.webhookEvents.has(id);
  }

  rememberIdempotent(key, value) {
    this.idempotency.set(key, value);
  }

  getIdempotent(key) {
    return this.idempotency.get(key) || null;
  }

  recordPartnerCall(call) {
    this.partnerCalls.push(call);
    return call;
  }

  /**
   * 같은 UTC 날짜에 만든, 실제로 살아있는 결제 인텐트의 금액 합계.
   * 차단(blocked)된 인텐트는 돈이 움직이지 않으므로 세지 않는다.
   */
  usedTodayMinor(tenantId, currency, now = new Date()) {
    const day = now.toISOString().slice(0, 10);
    let sum = 0;
    for (const intent of this.intents.values()) {
      if (intent.tenantId !== tenantId) continue;
      if (intent.currency !== currency) continue;
      if (intent.status === "blocked") continue;
      if (String(intent.createdAt || "").slice(0, 10) !== day) continue;
      sum += intent.amountMinor;
    }
    return sum;
  }

  /** @param {string} subject */
  listIntentsByTenant(tenantId) {
    return [...this.intents.values()].filter((i) => i.tenantId === tenantId);
  }
}

export function createMemoryStore() {
  return new MemoryStore();
}
