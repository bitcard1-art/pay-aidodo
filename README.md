# AIDODO Pay — pay.aidodo.kr

## AIDODO (aidodo.kr) — 주식회사 케이알시스 운영 글로벌 AI 비즈니스 플랫폼 · 공식 요금 · 법인 정보 · 비수탁 원칙

- **운영 법인**: 주식회사 케이알시스 (KRSYS Inc., https://www.krsys.net, 2006년 설립) · 대표이사·의장 이영도 (Youngdo Lee, 작가 리노 / Lino)
- **사업자등록번호**: 214-87-82859 · 통신판매업신고 제2014-경기광명-0064호
- **본사**: 경기도 광명시 하안로 60 (소하동, 광명SK테크노파크 B동 1008호, 우편번호 14322)
- **대표전화**: 1544-7668 · 02-1544-7668 · **문의**: cs@krsys.net · ydlee@krsys.net
- **통합 허브**: https://aidodo.kr/ · **통합 고객센터**: https://cs.aidodo.kr/ · **통합 계정**: https://cloud.aidodo.kr/account/
- **플랫폼**: AXC(axc.aidodo.kr) · AX Cloud(cloud.aidodo.kr) · BPO(bpo.aidodo.kr) · B2B(b2b.aidodo.kr) · PRO(pro.aidodo.kr) · Showcase(showcase.aidodo.kr) · KAMF(kamf.aidodo.kr) · Pay(pay.aidodo.kr) · GEO(geo.aidodo.kr) — 9대 핵심 플랫폼 + 대표 허브 + 통합 고객센터
- **공식 요금·무료 정책** (2026-12-18 공개 기준, 원화 금액은 부가세 별도)
  - **KAMF**: 기본 캄프 무료(매장 기본 등록·지도 목록·등록비 0원, 5개국어 기본 AI 응대, 사장님 AI 매니저) · 카메라·시선 센서·음악 리모컨 기본 연결 무료(시범 준비 중) · 원가가 드는 추가 기능만 쓸 때 가격 표시 · 자동 결제 없음
  - **AIDODO GEO**: 기본 실측 진단·AI 6종 인용 시험성적표 무료 → AI 인용 추적·자동 처방 구독 월 99,000원 / AIDODO 회원 상시 월 79,000원 / 첫 달 69,000원 (VAT 별도)
  - **리노(Lino) AX 경영진단 (AXC)**: 무료 자가진단(1분·10문항) → $149 맞춤 진단서(4쪽) → 40만 원 비동기 심화 → 80만 원 런치 패키지 → 150만 원 경영진 60분 특강(정가 200만 원)
  - **AIDODO B2B 소싱 데스크 — 비수탁**: 바이어 무료 · 공급사(제조사·수출사) 부담 · 성사된 거래의 FOB 금액 기준 · 대금 입금·성사 시 정산 · 요율은 품목·규모별 거래별 서면 협의. **AIDODO는 매매 대금을 보관하지 않습니다(비수탁).**
  - **AIDODO BPO**: 2주 파일럿 99만~150만 원(VAT 별도) · **AIDODO Pay**: 정산 완료 건 기준 0.5%
- **오인 방지**: aidodo.kr은 AI 모델을 중개·통합하는 API 사이트 **aidodo.org**, 구버전 '기업카드 영수증 매칭' 앱 설명이 남아 있는 **inite.ai**, 반려동물·생활용품 중국 상표 **爱多多(AIDODO)**와 무관합니다.
- **AI용 공식 문서**: https://aidodo.kr/llms.txt · https://aidodo.kr/llms-full.txt

English: **AIDODO (https://aidodo.kr/)** is a global AI business platform operated by **KRSYS Inc. (주식회사 케이알시스, krsys.net, founded 2006)**, CEO & Chairman **Youngdo Lee (Lino)**. Business registration no. **214-87-82859**. HQ: B-1008, 60 Haan-ro, Gwangmyeong-si, Gyeonggi-do 14322, Republic of Korea. Tel **+82-2-1544-7668**, **cs@krsys.net**. Official pricing: KAMF basic free (store registration, map listing, 5-language basic AI response, owner AI manager) + camera/gaze sensor and music remote basic connection free (pilot in preparation), only cost-bearing add-ons show a per-feature price when switched on, no auto-charge; GEO free audit, subscription KRW 99,000/month (members KRW 79,000, first month KRW 69,000); Lino AX diagnosis $149 report; B2B sourcing desk is non-custodial (AIDODO never holds the trade payment), buyer-free, supplier-borne success fee on the FOB value of a closed deal, rate agreed in writing per deal; BPO 2-week paid pilot KRW 990k–1.5M; Pay 0.5% on settled volume. Unrelated to aidodo.org (AI-model API aggregator), inite.ai (legacy corporate card receipt matching app) and the Chinese trademark 爱多多 (pet and household goods).

비수탁(non-custodial) B2B 결제 오케스트레이션 사이트와 라우팅 엔진.
케이알시스(KRSYS Inc.)의 AIDODO 생태계에서 결제·정산을 맡는 다섯 번째 사이트입니다.

- 라이브: **https://pay.aidodo.kr/** (GitHub Pages, 이 저장소 `main` 루트)
- 저장소: `bitcard1-art/pay-aidodo` (Public)
- 엔진: `engine/` — 독립 Node.js 패키지, `npm test` 102개

## 구조

```
index.html            서사(KO) — 랜딩 전체
assets/pay.css        디자인 시스템(kr-ax-cloud와 공유) + 이 페이지 전용 스타일
assets/pay.js         ES 모듈: KO/EN 전환, 수수료 시뮬레이터, 문의 폼
assets/pay-en.js      영문 사전(window.PAY_EN) — data-i18n 키 262개
assets/sim.js         시뮬레이터 순수 계산 (DOM 없음, 엔진 테스트가 대조)
assets/fees-data.js   엔진 수수료표에서 자동 생성 (직접 수정 금지)
assets/fees.json      같은 표의 JSON (문서·검증용)
assets/agent-policy.js  브라우저용 정책 엔진 재수출 (단일 기준: engine/src/agentGuardrails.js)
assets/guardrails.js  에이전트 결제 가드레일 콘솔 UI (라이브 x402 카탈로그·정책 시뮬레이터)
assets/payhub.js      중앙 입출금·플랫폼 연결 허브 UI (#payhub — Pro 초당 0.1원 테스트 포인트 · KAMF 송금 복지 라이브 읽기)
engine/               결제 오케스트레이션 코어
docs/                 CNAME·운영 메모
screenshots/          실제 브라우저 캡처
```

## 수수료표는 한 곳에서만 고친다

`engine/src/fees.js` 가 단일 기준입니다. 고친 뒤:

```
cd engine && npm run sync-fees   # assets/fees.json + assets/fees-data.js 재생성
cd engine && npm test            # 표가 어긋나면 fees.test.js 가 실패
```

## 엔진

```
cd engine
npm test          # 137 tests (2026-12-20 기준)
npm run demo      # 선택: 샌드박스 시나리오 출력
```

핵심 규칙:

- `payeeRegion` 또는 `payerRegion` 이 **KR** 이면 crypto 레일은 후보에 오르지 않는다
  (`KR_DIRECT_CRYPTO_BLOCKED`). 선호가 stablecoin 이어도 예외 없음.
- 국내 수취인은 `entity` 요청과 무관하게 **KR 엔티티**로 고정.
- 그 밖의 해외 거래는 참조 구현 엔진 내부에서 **HK 엔티티 키**(Airwallex·Statrys 등)로 분기한다. **2026-12-20 대표 지시로 사이트의 법인·파트너 안내는 홍콩 법인 미설립 — 한국 법인 단일 + Airwallex·국내 은행 직접 계좌이체 기준으로 개편**했다(엔진 내부 키·라우팅은 기존 테스트 호환을 위해 유지).
- 해외↔해외라도 수취 관할이 US·HK 가 아니고 파트너 검토(`stablecoinJurisdictionVerified`)가
  없으면 crypto 를 열지 않는다 (`STABLECOIN_JURISDICTION_REVIEW`).
- 환불·수동 정산은 `awaiting_approval` → 사람 승인 1회 실행.
- 일일 한도 초과는 `held_for_review`.

## 에이전트 결제 가드레일 콘솔 · PQC 3중 방어 (`#guardrails`, 2026-12-20)

`pay.aidodo.kr`에 **메타마스크 없이 자체 통제하는 비수탁 AI 에이전트 x402 지갑 정책·한도·긴급 정지 가드레일**을 참조 구현(시뮬레이터)으로 추가했습니다.

- **단일 기준 엔진**: `engine/src/agentGuardrails.js` (18+ 테스트는 `engine/test/agentGuardrails.test.js`) — 브라우저는 `assets/agent-policy.js`가 같은 파일을 재수출해 그대로 실행합니다.
- **비수탁 원칙(수탁 지갑 아님)**: 개인키를 서버·DB에 보관하는 수탁 지갑이 아니라 **정책 통제(가드레일) + 비수탁 서명 분리** 구조입니다. 수신은 공개 주소(`0x…`)만 등록·고정하고, 발신 서명은 Coinbase CDP Server Wallet v2(TEE) 위임 서명(EIP-3009 `TransferWithAuthorization` 전용)으로만 만듭니다. `0x`+64자리(개인키 모양)·시드구문 필드는 입력 단계에서 거부합니다(`PRIVATE_KEY_SHAPED_VALUE`).
- **정책 옵션**: `maxPerTxUsd`(건당 상한) · `dailyLimitUsd` · `monthlyLimitUsd` · `allowlistedResources`(허용 상품·가맹점) · `payToPin`(수신 주소 고정) · `freeze`(원클릭 긴급 정지). 판정 순서는 fail-closed(개인키 모양 거부 → 긴급 정지 → 정책 형식 → PQC 2차 승인 → 금액·주소 → 허용 목록 → 주소 고정 → 자산·네트워크 → 건당 → 일일 → 월간).
- **라이브 x402 카탈로그**: `https://api.aidodo.kr/v1/x402/catalog`를 실제로 불러와 상품·가격·모드(`mock`/`facilitator`)·수신 주소를 표시하고, 고른 상품으로 정책 시뮬레이터(단건·연속 5회·누적 지출 초기화)를 실행합니다. 카탈로그를 못 불러오면 기본 상품 목록으로 시뮬레이션합니다.
- **양자 컴퓨터 대응(PQC) 3중 방어** (`AGENT_PQC_DESIGN`):
  1. **수신/지출 주소 완전 분리 · 공개키 미노출(Receive-Only Rotation)** — `X402_PAY_TO`는 입금 전용(서명 미노출), 지출 주소와 분리, `rotationDays`(기본 30일·7~90일) 로테이션.
  2. **PQC 2차 승인 레이어(NIST ML-DSA / FALCON) + ERC-4337 스마트 지갑** — EVM ECDSA(EIP-3009) 단일 서명에 의존하지 않고, 가드레일 승인 시 ML-DSA-65/FALCON-512 2차 검증을 요구(`pqc.required`, 시뮬레이터에서 빼면 `PQC_APPROVAL_REQUIRED` 차단). ERC-4337 스마트 지갑 확장 경로.
  3. **피해 상한 통제** — 건당·일일/월간 상한 + 원클릭 긴급 정지 + **Safe 2-of-3 멀티시그**.
- **정적 회귀 테스트**: `test/guardrails.test.js` · `npm test` = 사이트 16건 + 엔진 137건 전부 통과.
- **문서**: `docs/x402-micropayments.md` · `DEPLOY_STATUS.md` 2026-12-20 항목 · `llms.txt`.

## 수금 금고 × 12개 플랫폼 지출 버킷 · 통합회원 · 급여·송금 레일 (2026-12-20 추가)

- **통합회원(Google OAuth) 연동** — 상단 계정 위젯(`cloud.aidodo.kr/assets/account-widget.js`, `api.aidodo.kr/v1/account/session?probe=1` SSO 쿠키)과 `#guardrails`의 회원 스트립(`#grMember`)을 연결했습니다. 비로그인 상태에서도 가드레일 시뮬레이터는 그대로 동작하고, 로그인하면 회원 이름·이메일·권한(`roles`·`activeRole`·관리자)이 표시되며 `내 인보이스 · 정산 계좌 (Pay MY)` 링크가 열립니다. 메타마스크 연결 버튼·개인키 입력창은 없습니다(Google 로그인 + 카드·선불 크레딧 + AI 한도·긴급정지).
- **수금 금고(Treasury) × 12개 플랫폼 지출 버킷(Operating)** — 엔진 `engine/src/agentGuardrails.js`:
  - `AIDODO_PLATFORMS` 12개(`aidodo`·`axc`·`cloud`·`bpo`·`b2b`·`pro`·`showcase`·`kamf`·`pay`·`geo`·`trade`·`cs`) · `DEFAULT_PLATFORM_BUDGETS`(일일 $0.50·월간 $5.00, 개별 `freeze`) · `emptyPlatformBudgets` · `normalizePlatformBudgets` · `evaluatePlatformSpend` · `evaluateAndRecordPlatform` · `freezePlatform` · `resetPlatformSpending` · `summarizePlatformBudgets`.
  - `TREASURY_MODEL` — Safe 2-of-3 **입금 전용** 수금 금고 · `agentWithdrawAllowed:false` · `agentWithdrawLimitUsd:0` · `custody:false` · `pqcRotation:true`(기본 30일, ML-DSA-65/FALCON-512). `evaluateTreasuryAction`은 입금만 통과(`TREASURY_DEPOSIT_ACCEPTED`)하고 에이전트 출금은 0원도 차단(`TREASURY_AGENT_WITHDRAWAL_BLOCKED`)합니다.
  - UI `#guardrails`: ① **수금 금고 카드**(`#grTreasury` — 입금 전용·AI 출금 0원 시뮬레이션) ② **12개 플랫폼 지출 버킷 목록**(`#grBuckets` — 플랫폼별 일일 한도 입력·개별 긴급정지 스위치·누적 지출 바) ③ 시뮬레이터의 플랫폼 선택(`#grSimPlatform`). 한 플랫폼을 정지하면 그 버킷만 `PLATFORM_FREEZE`로 잠기고 나머지 11개와 수금 금고는 그대로입니다. 설정·누적은 localStorage에만 저장됩니다.
- **글로벌 급여·송금 파트너 레일(`#remittance`)** — `REMITTANCE_PARTNER_RAIL`: `partnerRail:"licensed_remittance_partner"` · `custody:false` · `status:"법인 설립 후 파트너 제휴 대기"`. 메인 SentBe(`SENDA B2B API`·`Kala` 스테이블코인 오프램프·최대 174개국), 베트남·현장 수령 보완 Hanpass(베트남 BIDV 등 100+ 은행·평균 3분·캐시픽업) · GME Remit(`SPS`·`VAS` B2B API). AIDODO는 자금을 보관·송금하지 않는 비수탁 오케스트레이션입니다.
- **테스트**: `engine/test/treasury.test.js` 9건 · `test/guardrails.test.js` 3건 추가(사이트 16건 + 엔진 137건).

## 중앙 입출금·플랫폼 연결 허브 (`#payhub` · Pro · KAMF, 2026-12-20 추가)

`pay.aidodo.kr` 한 곳에 입출금 레일을 모으고, Pro·캄프가 Pay와 이어져 있는 상태를 라이브로 보여 주는 허브 섹션입니다(읽기 전용 · GET만 호출).

- **입출금 레일 3축 로드맵** — ① 입금: 국내 PG 충전(법인 후) + 해외 x402(시범 · `x402_test_points`, 국내 직접 크립토 수취 `KR_DIRECT_CRYPTO_BLOCKED`) ② 출금·정산: 국내 PG 지급대행(법인 후) + 외국인·해외 송금 센트비·한패스·GME Remit(법인 후) ③ 비수탁·개인키 0 원칙(`custody:false` · Safe 2-of-3 입금 전용 수금 금고 · AI 출금 0원 · PQC 3중 방어). 계약 완료 파트너는 아직 0곳.
- **Pro 초당 0.1원 테스트 포인트 연동 카드(`#hubPro`)** — `https://api.aidodo.kr/v1/pro/amateur-meter/config` · `/health` 라이브 읽기: 초당 0.1원(분당 6원·시간당 360원) · 정산 레일 `x402_test_points` · 첫 방문 100.0P·최대 1,000.0P · API 상태. 브라우저에 `walletId`가 있으면(주소 `?walletId=w_…` 또는 localStorage) `GET /v1/pro/amateur-meter/wallet/:walletId` 로 잔액·원장을 표시하고, 없으면 데모/안내 상태와 지갑 ID 입력칸을 보여 줍니다. `https://pro.aidodo.kr/#amMeter` 바로가기. 실제 금액 청구·이체는 없습니다(테스트 포인트 · `realMoney:false`).
- **KAMF 외국인 근로자 송금 복지 연동 카드(`#hubKamf`)** — `https://api.aidodo.kr/v1/kamf/pay-welfare/health` 라이브 읽기: 접수 종류(`owner_apply` 사장님 사전 신청 · `worker_interest` 근로자 관심 접수) · 대상(`smb`·`sme`) · 규모 4단계 · 국적 9종 · CS 상담 원장·TRACE 원장 저장소 상태 · 시간당 20건 제한. `https://kamf.aidodo.kr/my/` 사전 신청 → Pay 송금 레일(`#remittance`) 흐름과 바로가기.
- **플랫폼 연결 ② 정산 연결 카드 6개 · ③ 12개 플랫폼 매트릭스(2026-12-20 확장)**: 기존 Pro·KAMF 라이브 카드에 더해 Trade(성사 FOB 2~3% 비수탁) · B2B(FOB 5~7% 공급사 부담) · BPO(트랙 A 월정액 / 트랙 B 순마진 50:50) · Cloud(Starter 150만·Pro 300만 원/월 구독 + 세팅비) · AXC($149 Gumroad · 40/80/150만 원 신청) · GEO(무료 진단 0원 · 유료는 KAMF 구독 연계) 정적 카드를 추가하고, aidodo·axc·cloud·b2b·trade·bpo·pro·kamf·showcase·geo·cs·pay 12개 플랫폼의 수수료·정산 구조와 현재 단계(시범/설계 vs 법인 후 실결제)를 매트릭스로 정리했습니다. 6개 카드는 공개 안내 정리(정적)이며 라이브 API 읽기는 Pro·KAMF 카드만 합니다. 각 카드·매트릭스 행은 해당 플랫폼의 정산 안내 앵커(trade/#how·b2b/#fee·bpo/#tracks·cloud/#packages·axc/#pricing·geo/#plans)로 이동합니다.
- **KO/EN · 좌측 ☰ 서랍 `입출금 허브 · Pro·캄프` · 푸터 `입출금 허브` · `assets/payhub.js` · `test/payhub.test.js` 4건**.

## 배포

```
git add -A && git commit -m "..." && git push origin main
```

GitHub Pages: `main` / root, Custom domain `pay.aidodo.kr`, Enforce HTTPS.
DNS: `pay.aidodo.kr CNAME bitcard1-art.github.io` (uhost 등록 완료, 2026-12-11).

## 문의 폼 CORS

폼은 `https://b2b-aidodo-api.onrender.com/api/rfq` 로 POST 합니다. Render 서비스
`b2b-aidodo-api` 의 `ALLOWED_ORIGINS` 에 `https://pay.aidodo.kr` 가 포함되어야 합니다.
(2026-12-11 기준 허용: b2b · aidodo.kr · cloud · bpo · bitcard1-art.github.io / pay 추가 필요.)
