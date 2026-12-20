# AI 에이전트 초소액 결제(x402 · Circle Nanopayments) 반영 기록

2026-12-12 · `pay.aidodo.kr` · 저장소 `bitcard1-art/pay-aidodo`

## 한 줄 요약

B2B 월말 인보이스(0.5%) 정산 옆에 **AI 에이전트 전용 초소액 레일(x402 · Circle Nanopayments)**을 두 번째 정산 레일로 추가하고, 수수료 계산기에 **탭**을 붙여 같은 화면에서 시뮬레이션할 수 있게 했습니다. 기존 0.5% 계산기·FAQ·문의 폼·생태계 밴드 구조는 그대로 두었습니다.

## 용도 구분 — 사람 결제와 AI 결제 (2026-12-12 사용자 지시 반영)

사용자가 "x402는 매장에서 사람이 밥값·마사지비를 내는 현장 결제가 아니라, AI가 몇 초 단위로 데이터를 조회하거나 API를 호출할 때 쓰는 AI 전용 마이크로 결제"라고 명확히 짚어, 아래 두 가지를 사이트에서 분리해 표기했습니다.

| 구분 | 사용 주체 | 쓰이는 곳 | 수수료 | x402 사용 |
|---|---|---|---|---|
| 사람 결제 | 사람 | 매장 카드(밥값·마사지비), 온라인 카드, 계좌이체 | 카드 2.9% + $0.30 · 국내 PG 2.2% · 파트너 원화 정산(D+1) | **안 함** |
| AI 결제 | AI 에이전트 (사람 없음) | 예약 가능 여부·재고·신용 실시간 조회, B2B API 호출, 문서 분류 마이크로 태스크 | 건당 $0.001~$0.07 (USDC) | **이 레일** |

반영 위치: `#x402` 섹션 리드 문구 + 「사람 결제 / AI 결제」 2카드, 비교표 **「사용 주체」 열**, 6개 접점 카드(KAMF 문구에 "방문객이 매장에서 내는 결제 금액이 아닙니다" 명시), 계산기 레일 라벨(`x402 · AI 호출` / `Nanopayments · AI 호출` / `카드 — 사람 결제`), FAQ 6번, JSON-LD, `llms.txt`.

## 사이트 구성 (추가분)

| 위치 | 내용 |
|---|---|
| `#x402` 섹션(신설, `#fee` 다음) | 두 번째 정산 레일 소개 → 사람/AI 결제 구분 카드 2장 → 4단계 흐름(요청 → `402 Payment Required` → 서명·재요청 → 즉시 응답·배치 정산) → 카드·x402·Nanopayments 비교표(6열) → 출처·요율 고지 → 가드레일 콜아웃 → 6개 접점 카드 → 계산기 열기 버튼 |
| `#fee` 수수료 섹션 | 계산기 위에 탭 `B2B 정산 (월말 0.5%)` / `AI 초소액 (x402)` 추가. 두 탭은 각각 독립 패널(`#panelB2B`, `#panelMicro`)이고 기존 B2B 입력·출력 ID는 그대로 |
| AI 초소액 계산기 | 건당 단가 `$0.001~$1.00`(0.001 단위), 월 호출 `1,000~1,000,000`건(1,000 단위), 레일(x402 / Nanopayments / 카드), 수취 주체(해외 수취 레일(시범·USDC) / 국내 사업자) → 월 매출·레일 비용·AIDODO 0.5%(최소 월 $1)·월 정산액·카드 비용·x402 비용·Nanopayments 비용·카드 대비 절감·카드 최소 성립 단가 |
| FAQ | 「AI 에이전트가 1센트 미만을 결제하려면 어떻게 하나요?」 추가(6번째), 제목 「먼저 확인하는 여섯 가지」 |
| 문의 폼 | 관심 정산 경로에 `AI 초소액 결제 (x402 · 호출당 과금)` 옵션 추가 |
| 내비·푸터 | `초소액`(`#x402`) 링크 추가 |
| `llms.txt` | x402·Nanopayments 스펙, 최소 금액, 해외 수취 레일 분기, 용도 구분, 적용 접점, 계산기 범위, 테스트 수 갱신 |

## 요율과 근거 (2026-12 확인)

| 레일 | 최소 단위 | 건당 비용 | 가스비 | 정산 | 국내 수취 |
|---|---|---|---|---|---|
| 카드 (Visa·Master·PG) | 약 $0.31 (건당 $0.30 고정수수료) | 2.9% + $0.30 | 없음 | D+2 ~ D+7 | 가능 (국내 PG 2.2%) |
| x402 (CDP Facilitator · Base/Solana) | $0.001 | 월 1,000건 온체인 정산 무료, 이후 $0.001 (배치 바우처 $0.0001) | 구매자 0원 — facilitator 부담 | 건별 온체인, 수분 내 | 불가 — 국내 수취인 직접 USDC 수취 차단 |
| Circle Nanopayments (Gateway) | $0.000001 | 건당 $0 | 0원 | 배치 정산(하루 여러 차례 확정) | 불가 — 국내 수취인 직접 USDC 수취 차단 |

출처:

- x402 — HTTP 402 표준. Coinbase가 개발해 2026-04 Linux Foundation 산하 x402 Foundation으로 이관. CDP Facilitator 가격: 첫 1,000건/월 무료, 이후 건당 $0.001, facilitator-managed batch-settlement 바우처당 $0.0001, 가스비 facilitator 부담 — <https://docs.cdp.coinbase.com/x402/seller/facilitator>
- Circle Gateway Nanopayments — 가스비 0, 최소 $0.000001, 배치 정산, 2026-04 메인넷 가동(11개 체인) — <https://developers.circle.com/gateway-nanopayments>

두 값 모두 **제안·추정치**이며 실제 비용은 계약 조건으로 확정된다는 문구를 표·계산기 하단에 함께 두었습니다.

## 법적 가드레일

- `KR_DIRECT_CRYPTO_BLOCKED` 유지: 초소액 USDC 직접 수취는 국내 수취인·국내 사업자에게 제공하지 않으며, 사이트에서는 시범(`x402_test_points`)으로만 표시합니다. 국내 사업자는 카드·국내 PG·**선불 충전 크레딧**으로 분기하고 월말 0.5% 인보이스로 정산.
- AIDODO는 여전히 비수탁(VASP·PG·외국환업자 아님). 수취·정산은 x402 facilitator·Circle Gateway가 자기 명의로 수행.
- 계산기에서 수취 주체를 `국내 사업자`로 바꾸면 차단 안내(`KR_DIRECT_CRYPTO_BLOCKED`)가 뜨고 레일 비용 $0·0.5%(최소 $1) 정산으로 계산됩니다. 국내에서 카드를 고르면 국내 PG 2.2%로 계산합니다.

## 엔진·테스트

| 파일 | 역할 |
|---|---|
| `engine/src/fees.js` | `MICROPAYMENT` 표 추가(단일 기준) — card, x402, gateway, orchestration, simulator 범위, entitySplit. `exportFeeTable().micropayments`로 내보냄 |
| `engine/scripts/export-fees.mjs` | 실행 결과 `assets/fees.json`·`assets/fees-data.js` 재생성(`npm run sync-fees`) |
| `assets/micro.js` | DOM 없는 계산 모듈. `microQuote({unitUsd, callsPerMonth, rail, payeeEntity})` |
| `assets/pay.js` | 탭 전환, 계산기 렌더, 프리셋(에이전트 API 호출 / 나노 결제), `#openMicro` 버튼(탭 전환 + `#fee`로 스크롤), KO/EN 재렌더 |
| `engine/test/micro.test.js` | 8개 — 상수 단일 기준, x402 무료 구간·과금, 카드 손익분기($0.309), 절감, 0.5% 최소 $1, 국내 차단·선불 분기, 입력 클램프, 최소 단위 |

`npm test` 결과: **102개 통과 / 0 실패** (기존 94 + 신규 8).

계산 예 (기본값: $0.02 × 200,000건, 해외 수취 레일(시범), x402):

| 항목 | 값 |
|---|---|
| 월 매출 | $4,000 |
| 레일 비용 | $199 (무료 1,000건 + 199,000건 × $0.001) |
| AIDODO 0.5% (최소 월 $1) | $20 |
| 월 정산 예상액 | $3,781 |
| 카드 비용 | $60,116 (건당 $0.30058 — 이 단가에서는 성립하지 않음) |
| 카드 대비 절감 | $59,897 (−99.6%) |
| 카드로 성립하는 최소 단가 | $0.309 |

## 배포·검증 (2026-12-12, ICT)

| 항목 | 결과 |
|---|---|
| 저장소 | `bitcard1-art/pay-aidodo` main — `61c3b00`(레일·계산기) → `4612c4b`(문구·QA 하네스) → `bb5c895`(390px 헤더) → `1907ebc`(사람/AI 구분) → `7a1cc9d`(레일 라벨 축약) |
| GitHub Pages | 각 커밋 후 `pages build and deployment` success, 라이브 200 |
| 자산 | `/assets/micro.js`, `pay.js`, `pay.css`, `pay-en.js`, `fees-data.js` 모두 200 |
| KO/EN | `data-i18n` 키 376개 전부 영문 사전 존재(누락 0), 전환 시 새 섹션·계산기 문구 모두 교체 |
| 계산기 | 데스크톱·모바일에서 탭 전환·단가/건수 입력·레일·수취 주체 변경 시 숫자 재계산 확인(위 표 값과 일치) |
| 레이아웃 | 데스크톱 2400px 뷰포트에서 내비 8개 항목 넘침 없음. 390×844 iframe 하네스에서 `scrollWidth == clientWidth`(가로 넘침 0), 계산기 단일 열, 비교표는 표 내부 가로 스크롤 |
| 390px 헤더 | 기존 `도입 문의` 버튼이 13px 잘리던 문제를 수정(`max-width:430px` 축소 규칙) — 수정 후 CTA 우측 299px/371px |
| 스크린샷 | `screenshots/18~26` (아래) |

## 스크린샷

| 파일 | 내용 |
|---|---|
| `18-desktop-ko-x402-fee-micro.png` | 데스크톱 KO · 수수료 섹션 · `AI 초소액 (x402)` 탭 |
| `19-desktop-ko-x402-section.png` | 데스크톱 KO · `#x402` 섹션 상단(사람/AI 구분 카드) |
| `20-desktop-ko-x402-table.png` | 데스크톱 KO · 비교표(사용 주체 열)와 가드레일 |
| `21-desktop-ko-x402-platforms.png` | 데스크톱 KO · 6개 접점 카드 + 계산기 열기 버튼 |
| `22-desktop-en-x402-section.png` | 데스크톱 EN · 같은 섹션 영문 |
| `23-mobile-390-ko-hero.png` | 모바일 390×844 · 히어로(헤더 수정 확인) |
| `24-mobile-390-ko-x402-tab.png` | 모바일 · 계산기 탭·입력 |
| `25-mobile-390-ko-x402-results.png` | 모바일 · 계산 결과(단일 열) |
| `26-mobile-390-ko-x402-section.png` | 모바일 · 사람/AI 구분 카드 |

## 남은 일·주의

- 초소액 레일의 **실계약·실정산은 아직 없습니다**. x402 facilitator·Circle Gateway 계정과 자격증명을 연결해야 가동되며, 현재는 요금표·계산기·안내만 반영된 상태입니다(표·계산기 하단에 추정치 고지).
- 적용 접점 단가($0.001~$0.07 등)는 **설계 예시**입니다. 실제 과금은 각 서비스의 호출 단가표로 확정해야 합니다.
- 390px 확인용 임시 하네스(`qa-mobile390.html`)는 검증 후 삭제했습니다(라이브 404 확인).
- 문의 폼 CORS(`ALLOWED_ORIGINS`에 `https://pay.aidodo.kr` 누락)는 이번 작업 전부터 있던 사항으로, 그대로입니다(`DEPLOY_STATUS.md` 참고).

## 에이전트 결제 가드레일 콘솔 · PQC 3중 방어 (2026-12-20 추가)

2026-12-20 대표 지시("그럼 만들자. 더 안전하게." + "지갑을 만드는 거지? 정말 안전하게 만들어야 하는데. 그리고 양자 컴퓨터 대응해 갖고 만들어야 돼")에 따라 `#guardrails` 섹션(에이전트 결제 가드레일 콘솔)을 추가했다.

### 비수탁 원칙 — 수탁 지갑이 아니라 정책 통제 + 비수탁 서명 분리

- 서버·브라우저에 개인키·시드구문을 두지 않는다. **수탁 지갑(개인키를 서버·DB에 보관)이 아니라** 정책 통제(가드레일)와 비수탁 서명을 분리한 구조다.
- 수신 측: 공개 수신 주소(`0x…`, Coinbase CDP Server Wallet v2 수신 주소 / Safe 멀티시그 / 콜드 월렛 공개 주소)만 등록·표시·고정(`payToPin`).
- 발신(에이전트 결제) 측: Coinbase CDP Server Wallet v2(TEE) 위임 서명 — `EIP-3009 TransferWithAuthorization` 전용 정책(최대 300초 유효기간·1회용 nonce·정확한 금액·고정 수신 주소).
- `0x`+64자리(개인키 모양)·시드구문 필드는 정책·요청 입력 단계에서 거부한다(`PRIVATE_KEY_SHAPED_VALUE`). 메타마스크 등 어떤 지갑 연결도 요구하지 않는다.
- 국내 직접 크립토 수취 차단(`KR_DIRECT_CRYPTO_BLOCKED`)·x402 시범(`x402_test_points`)·비수탁(VASP·PG·외국환업자 아님)·참조 구현(시범·Mock) 고지는 그대로 유지.

### 정책 엔진 (`engine/src/agentGuardrails.js`, 브라우저는 `assets/agent-policy.js` 재수출)

| 옵션 | 의미 |
|---|---|
| `maxPerTxUsd` | 건당 최대 결제 상한 (예: `$0.50` / `$2.00`, 프리셋 칩 제공) |
| `dailyLimitUsd` / `monthlyLimitUsd` | 일일·월간 누적 지출 한도 (UTC 날짜·월 경계에서 초기화) |
| `allowlistedResources` | 허용된 상품·가맹점 경로 (`/v1/x402/audit`, `/v1/x402/verify-entity` — 라이브 카탈로그에서 생성) |
| `payToPin` | 수신 주소 고정 (비우면 미고정, 고정 시 다른 주소는 전부 차단) |
| `freeze` | 원클릭 긴급 정지(Emergency Freeze) — 모든 에이전트 서명·x402 결제 즉시 차단 |
| `pqc.required` | PQC 2차 승인 필수 (기본 켜짐) |
| `receive.rotationDays` | 수신 전용 주소 로테이션 주기 (기본 30일, 7~90일) |
| `multisig` | Safe 2-of-3 멀티시그 (고정) |

판정은 fail-closed이며 순서는 `PRIVATE_KEY_SHAPED_VALUE → EMERGENCY_FREEZE → INVALID_POLICY → PQC_APPROVAL_REQUIRED → INVALID_AMOUNT → INVALID_PAYTO → RESOURCE_NOT_ALLOWLISTED → PAYTO_MISMATCH → ASSET_MISMATCH → NETWORK_MISMATCH → MAX_PER_TX_EXCEEDED → DAILY_LIMIT_EXCEEDED → MONTHLY_LIMIT_EXCEEDED → ALLOWED`. 차단된 결제는 서명 요청을 만들지 않고 누적 지출 원장에도 넣지 않는다.

### 양자 컴퓨터 대응(PQC) 3중 방어 (`AGENT_PQC_DESIGN`)

1. **수신/지출 주소 완전 분리 · 공개키 미노출(Receive-Only Rotation)** — `X402_PAY_TO`는 입금 전용으로만 쓰고 서명에 쓰지 않아(개인키 미보관) 공개키가 노출되지 않는다. 지출 주소와 완전히 분리하고 `rotationDays`(기본 30일) 주기로 로테이션한다.
2. **PQC 2차 승인 레이어(NIST ML-DSA / FALCON) + ERC-4337 스마트 지갑** — EVM ECDSA(EIP-3009) 단일 서명에 의존하지 않는다. 가드레일 정책을 통과한 결제만 양자내성 서명(`ML-DSA-65` / `FALCON-512`, 허용: `ML-DSA-65`·`ML-DSA-87`·`FALCON-512`·`FALCON-1024`) 2차 승인을 붙여 서명 요청을 만든다. 시뮬레이터에서 PQC 2차 승인을 빼면 `PQC_APPROVAL_REQUIRED`로 차단된다. `ERC-4337` 스마트 지갑으로 검증자 교체·멀티시그·세션 키 정책 확장 경로를 둔다.
3. **피해 상한 통제** — 건당 상한 + 일일/월간 누적 한도 + 원클릭 긴급 정지 + **Safe 2-of-3 멀티시그**. 최악의 키 노출 시나리오에서도 1건·1일·1개월 피해 상한이 정책으로 묶인다.

### 라이브 카탈로그 연동 · 정책 시뮬레이터

- `https://api.aidodo.kr/v1/x402/catalog`를 실제로 불러와 상품·가격·모드(`mock`/`facilitator`)·네트워크·수신 주소(`pay_to_configured`)·`settle_before_serve`를 표시한다. 실패 시 기본 상품 목록으로 시뮬레이션하고 "카탈로그 다시 불러오기"로 재시도한다.
- 상품을 고른 뒤 **결제 시도(단건) · 연속 5회 시도 · 누적 지출 초기화**로 정책 통과/차단을 검증한다. 통과한 결제에 한해 CDP TEE 위임 서명 요청(EIP-3009) 구조(금액 atomic·수신 주소·유효기간·nonce·pqc·receive·multisig)를 보여 준다.
- 설정·누적 지출·최근 기록은 브라우저 `localStorage`(`aidodo-pay-guardrails-v1`)에만 저장한다. 서버로 보내지 않는다.

### 검증 (2026-12-20)

- 엔진 `engine/test/agentGuardrails.test.js` 21건 + 사이트 `test/guardrails.test.js` 7건 포함 `npm test` → 사이트 13건 · 엔진 128건 전부 통과.
- 로컬 Playwright QA 60/60 통과: 라이브 카탈로그 모양 응답으로 1440·390 × KO/EN — 통과·건당 상한·일일/월간 한도·허용목록·수신주소 고정·개인키 모양 거부·PQC 2차 승인 차단·긴급 정지·연속 5회·드로어 링크·언어 전환, 가로 넘침 0, 오류 2종(로컬 CORS 차단분) 제외 콘솔 오류 0.
- 라이브 `https://pay.aidodo.kr/` QA 17/17 통과 (1440·390 × KO/EN): 실제 카탈로그 `LIVE · MOCK` 2상품 로드·통과/긴급정지/PQC 차단·드로어 링크·가로 넘침 0·콘솔·페이지 에러 0. 커밋 `03a34fb` → GitHub Pages 반영. 도도 광장 TRACE-382.
- 스크린샷: `screenshots/guardrails-20261220/`.
