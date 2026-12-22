# AIDODO Pay — pay.aidodo.kr 구축·배포 기록 (2026-12-11)


## 2026-12-22 (1) — 📘 `/non-custodial-guide/` 비수탁 B2B 정산 가이드 신설·배포 (커밋 `e77a126`)

`work/agents/shared/pay-improvements-20261222.md` 정본을 바탕으로 경량 정적 페이지 **`https://pay.aidodo.kr/non-custodial-guide/`**(실행 JS 0개 · `<script>`는 `application/ld+json` WebPage+FAQPage만 · **33,821 bytes**)를 신설하고 홈 히어로·☰ 서랍·#plain·푸터, `sitemap.xml`, `llms.txt`, `llms-full.txt`에 연결해 라이브 배포·검증했다.

- **① 비수탁 B2B 정산**: 플랫폼은 인보이스·지급지시·증빙·정산 상태 기록만, 자금은 인가 사업자·은행 계좌 간 직접 이동(다중통화 계좌 보관형과 비교표). 0.5% = 정산 완료 건 기준 월말 별도 청구 설계된 SaaS 이용료(파트너 비용·환전 비용 별도). **시범·설계 단계 · 계약 완료 파트너 0곳**(Airwallex 계약 대기, 센트비·한패스·GME Remit 제휴 협의 예정 후보). **직접 송금·환전·판매·대금 보관 절대 없음** — "이번 달 실제 송금은 거래 외국환은행 또는 인가 송금사 이용".
- **② 외국인 근로자 급여·정산 사전 신청(KAMF MY + AIDODO Pay)**: 기업·소상공인 사전 신청·근로자 관심 접수 → https://kamf.aidodo.kr/my/. **근로기준법 본인 직접 전액 지급 원칙**(급여=회사→본인 국내 계좌 + 임금명세서, 본국 송금=근로자 본인 분리, 가족 직접 송금·수수료 일괄 공제 금지) + 증빙 정합 체크리스트(근로계약서→급여대장→명세서→이체확인증→원천징수).
- **③ USD·JPY·VND·EUR 다통화 정산 전 체크리스트**: 누가/누구에게/왜, 청구 통화 vs 도착 통화, 같은 시각·같은 실수령액 견적 질문 예시 "수취 계좌에 1억 VND가 입금되려면 한국에서 총 몇 원을 내야 하는가?", OUR/SHA/BEN, 제3자 지급 주의, 수취 계좌 변경 시 기존 전화번호 재확인, 인보이스 번호 기준 월말 대조.
- **④ 에스크로 없이 대금 흐름 관리 & Airwallex 한국 법인 연동 기준**: L/C·D/P·D/A·T/T 분할·한국무역보험공사 수출보험 비교(**D/P는 지급 보증 아님**). 자사 수취 vs 멀티고객 플랫폼 계약 구분, **임베디드 금융 글로벌 자금 관리 페이지상 한국 법인 제한 여부 사전 확인 필요**. 인보이스 번호 기반 상태 기록(요청→처리 중→입금 확인·멱등성·실패/반환/부분입금 분리·환불/계좌 변경 사람 승인·TRACE).
- **⑤ 법률·세무 안전선**: "지급지시 중계만으로도 전자금융업·외국환 등록 대상이 될 수 있어 법률 검토 선행." 외환·세무 판단은 거래 외국환은행·세무사 확인 필요. 운영 주체: 주식회사 케이알시스(KRSYS Inc.).
- **i18n·연결**: 홈 `btnGuide`(히어로)·`railGuide/railGuideS`(☰ 서랍)·`guideCta`(#plain)·`navGuide`(푸터) 4개 키를 ko/en/ja/zh/vi 5개국어에 추가, 사전 스크립트 버전 `?v=20261222guide` 갱신. `sitemap.xml`에 URL(lastmod 2026-12-22, priority 0.8) 추가.
- **테스트**: `test/non-custodial-guide.test.js` 신설(6건) + 기존 `test/payhub.test.js`의 pay.css 버전 정규식 stale 수정 → 사이트 **34/34** · 엔진 **137/137** 통과.
- **라이브 검증**: `https://pay.aidodo.kr/non-custodial-guide/` HTTP 200 · 33,821 bytes · 실행 JS 0개 · canonical · `dateModified: 2026-12-22` · 필수 키워드 8종 검출. AI 4봇(`GPTBot`·`ClaudeBot`·`PerplexityBot`·`OAI-SearchBot`) 모두 HTTP 200 + 키워드 8종 검출. Playwright 라이브 390×844·1280×800: 콘솔·페이지 오류 0, 가로 넘침 0px, 8개 FAQ·이미지 로드 확인. 홈 히어로 가이드 버튼·서랍·푸터 링크 노출(ko/en/ja/zh/vi, 넘침 0).
- **스크린샷**: `downloads/pay-non-custodial-guide-390.png`(필수) · `downloads/pay-non-custodial-guide-1280.png` · `qa/guide-live-result.json` · `qa/guide-live-390-full.png`.
- **남은 일(정직한 한계)**: 파트너 실계약·Airwallex 한국 법인 연동은 기존 일정(한국 법인 설립·12월 30일 세무사 미팅) 후. 가이드 페이지는 한국어 단일 정적 페이지이며, 본문 3개 표는 모바일에서 표 내부 가로 스크롤(페이지 가로 넘침 0px).

## 2026-12-20 (5) — 🇰🇷 Pay 한국 법인 단일 + Airwallex·국내 은행 직접 계좌이체 중심 개편 (커밋 `94a4292`)

대표님 지시(홍콩 법인 미설립 — 국내에서 지금 할 수 있는 한국 법인 단일 + Airwallex 사용)에 따라 `pay.aidodo.kr`(`work/pay-aidodo`)의 법인·파트너 안내를 **한국 법인 단일 체제**로 개편해 라이브 배포·검증했다. 다른 repo는 수정하지 않았다.

- **① 「한국 법인과 홍콩 법인」 섹션 개편(`#entities`) — 「한국 법인 단일 정산 체계」**:
  - 홍콩 법인(HK) 카드·Stripe Hong Kong·Statrys·USD/HKD 언급을 제거하고 **"홍콩 법인은 설립하지 않고 한국 법인 단일 체제로 운영"·"홍콩 법인 설립 안 함 — 한국 법인 단일 운영"**을 명시했다.
  - **국내 원화 거래·세금계산서**: 국내 은행 법인계좌(**직접 계좌이체 · 가상계좌 · 펌뱅킹**) + **전자세금계산서**(홈택스 또는 연동 API). 국내 카드 PG는 **카드 자동결제가 필요한 경로에만 선택 적용**.
  - **해외 수취·글로벌 정산**: **Airwallex**(한국 법인 또는 글로벌 수취 레일 연동 예정 · 계약 대기) + **외국환은행 T/T**(파트너 0.9% + $30) + 인허가 파트너(Triple-A, 검토) 법정화폐 정산 → 원화 입금(D+1).
  - KR 카드 + GL(해외 수취) 카드 2장 구성, 엔티티 기록 콜아웃도 "정산 주체는 한국 법인 단일로 기록"으로 수정.
- **② 파트너 상태 표(`#partners`) 정리 — 한국 법인 기준 8행**:
  - 국내 은행 계좌이체·세금계산서 / 국내 카드 PG(선택) / Airwallex / Triple-A(검토) / 외국환은행 T/T / 센트비(SentBe) / 한패스(Hanpass) / GME Remit.
  - Stripe Hong Kong·Statrys·x402 행 제거. **계약 완료 0곳 · 예정·연동 대기 8곳** 투명 고지와 "실자금 결제 불가(계약 전)" 표기 유지, 기준일 2026-12-20으로 갱신.
- **③ 전 사이트 일관 수정**: 히어로·쉬운 설명·구조·수수료 계산기·x402·Pay Hub·가드레일·라우팅 표·컴플라이언스·FAQ·개인정보/문의 선택지·생태계 카드·푸터·JSON-LD·OG 메타·`llms.txt`/`llms-full.txt`·`README.md`·`docs/x402-micropayments.md`·`make_og.py`/`og-pay.jpg`에서 홍콩 법인·Stripe HK·HKD 문구를 제거하고 한국 법인 단일·Airwallex·국내 은행 기준으로 통일. 라우팅 표 3행을 국내 은행/전자세금계산서(직접 계좌이체) · Airwallex/Triple-A/T/T · Airwallex 글로벌 수취/T/T로 갱신(정산 주체 KR).
- **④ 5개국어 완역·요금표**: ko/en/ja/zh/vi 사전 **986키**(신규 `ptR4c1`·`ptR5c1`·`ptR6c1`·`ptR7c1`·`ptR8c1`·`partnerGlobalReview` 포함) 전부 갱신. `engine/src/fees.js`의 Stripe Hong Kong 라벨을 "USDC/USDT → USD 정산(글로벌 레일 · 검토)"·"글로벌 카드 결제 → USD 정산(검토)"로 정리 후 `npm run sync-fees`로 `assets/fees.json`·`fees-data.js` 동기화. 시뮬레이터 해외 정산 주체 표시는 "AIDODO 한국 법인(해외 수취 레일)".
- **⑤ 테스트**: `test/site-copy.test.js`를 새 기준(한국 법인 단일·홍콩 법인 미설립·Airwallex·국내 은행 계좌이체·파트너 8행 / 5개국어 Stripe HK·HKD 잔존 0)으로 갱신, `test/guardrails.test.js`의 홍콩 법인 단언을 `x402_test_points`·시범 고지로 정합 → **사이트 28/28 · 엔진 137/137 통과**(Node 22).
- **배포·라이브 검증**: 커밋 `94a4292` → `origin/main` 푸시 → GitHub Pages 라이브 반영 확인(`한국 법인 단일 체제`·`pay-en.js` 15:48 GMT 갱신). 라이브 Playwright **1440×900 · 390×844 × ko/en/ja/zh/vi = 10/10 통과**: 가로 넘침 **0px**, 콘솔·페이지 오류 **0**, 비한국어 한글 잔존 **0**, 엔티티 카드 2장(KR/GL)·파트너 표 8행, 본문 금지 문구(Stripe Hong Kong·Stripe HK·HKD 등) **0**, 시뮬레이터 해외 경로/초소액 누출 **0**.
- **스크린샷**: `downloads/pay-kr-airwallex-1440.png`(필수) · `downloads/pay-kr-airwallex-390.png` · `downloads/pay-kr-airwallex-partners-1440.png` · `screenshots/airwallex-20261220/`(라이브 10케이스 + `live-qa-result.json`).
- **도도 광장 TRACE**: **`TRACE-443`** · 담당 `d10:오태훈` · kind `dev` · 협업 `d7`(결제·정산) · internal.
- **남은 일(정직한 한계)**: 파트너 실계약·Airwallex 연동·국내 은행 가상계좌/펌뱅킹 연동은 한국 법인 설립(12월 30일 세무사 미팅) 후. 엔진 내부 라우팅 키(HK 등)는 기존 엔진 테스트 호환을 위해 유지하고 화면 표시만 한국 법인 단일 기준으로 정리했다.


## 2026-12-20 (4) — 🔗 전 플랫폼 Pay 연결 전수 점검·보강 — `#payhub` 정산 카드 6개 · 12개 플랫폼 매트릭스 (커밋 `b7eafac`)

대표 지시(전 플랫폼 Pay·Trade 연결 전수 점검·보강)에 따라 12개 플랫폼(aidodo.kr·axc·cloud·b2b·trade·bpo·pro·kamf·showcase·geo·cs·pay)의 Pay 연결 상태를 전수 확인하고 양방향 연결을 보강했다. `work/b2b-aidodo-api`는 수정하지 않았다.

- **전수 조사 결과** — 모든 플랫폼의 `href="https://pay.aidodo.kr/"`가 루트만 가리켜 `#payhub` 앵커와 미연결이었고, 프로/캄프 외 플랫폼에는 정산 연결 안내가 없거나 푸터 카드만 있었다. 결제·정산·수수료·가드레일 안내가 있는 6개 플랫폼(Trade·B2B·BPO·Cloud·AXC·GEO)과 나머지(Pro·KAMF·Showcase·CS·aidodo 허브)를 구분해 보강했다.
- **각 플랫폼 → Pay (`#payhub`)** — HTML/JS의 모든 payable `href`를 `https://pay.aidodo.kr/#payhub`로 일괄 치환하고 결제·정산·수수료 안내 영역에 Pay Hub 링크/안내를 추가:
  - `trade.aidodo.kr` — `#how` paybox `payLink` href → `#payhub` + `payHubLink` 문단(5개국어 I18N 591키), MY `myPayLink` → `#payhub`.
  - `b2b.aidodo.kr` — `#fee` `feeBoundary`에 Pay Hub 링크(EN/KO) + 7개 업종 전용관 `feePayHub` 문단(KO/EN) + safety·푸터 → `#payhub`, `build_pages.py` 템플릿 반영.
  - `bpo.aidodo.kr` — 위탁 정산 안내 `mkGlobal` 링크 → `#payhub` + `payHubNote` callout(EN `oss-en.js`).
  - `cloud.aidodo.kr` — `#packages` `pkGlobal` 링크 → `#payhub` + `pkPayHub` callout(EN `ax-en.js`), 계정/관리 페이지 링크 → `#payhub`.
  - `axc.aidodo.kr` — Pay 실행 카드 rc-foot 링크 → `#payhub` + `AIDODO Pay Hub` 링크(ko/en).
  - `geo.aidodo.kr` — `#plans` 요금 안내에 Pay Hub 링크 + 연결/푸터 → `#payhub`.
  - `pro.aidodo.kr` — 정산 비교표·약관·실행 링크 → `#payhub` + 약관 `AIDODO Pay Hub` 링크(5개국어 사전 4종).
  - `kamf.aidodo.kr` — `#pricing` `payHubNote`(월 29,000원 구독 정산 안내, EN/VI/JA/ZH i18n), `#remittance`·`#guardrails` 앵커는 유지.
  - `showcase.aidodo.kr` — 포인트 정산 `pp-acts` Pay Hub 링크, 푸터 → `#payhub`.
  - `cs.aidodo.kr` — 요금 FAQ 답변에 Pay Hub 링크, 레일·샘플 → `#payhub`.
  - `aidodo.kr` — `#fees` Pay 요금 항목 아래 `hsec.payHub` 링크(5개국어), 플랫폼·푸터 링크 → `#payhub`.
- **Pay `#payhub` → 12개 플랫폼** — 기존 Pro·KAMF 라이브 카드 아래에 **② 정산 연결 카드 6개**(`#hubTrade`·`#hubB2b`·`#hubBpo`·`#hubCloud`·`#hubAxc`·`#hubGeo`)와 **③ 12개 플랫폼 매트릭스**(`.hub-mrow` 12행)를 추가. 각 카드는 요금 구조·정산 시점·현재 단계·해당 정산 앵커(trade/#how·b2b/#fee·bpo/#tracks·cloud/#packages·axc/#pricing·geo/#plans)로 연결되며, **시범/설계 vs 법인 후 실결제** 경계를 정직하게 표기했다. 6개 카드는 공개 안내 요약(정적 카드, 라이브 API 읽기 아님)이고 Pro·KAMF만 라이브 응답을 읽는다고 명시.
- **i18n·UI** — `pay-en.js` EN 키 86개 추가, `pay.css` `.hub-banner`·`.hub-matrix`·`.hub-mrow`·모바일 배지 줄바꿈 스타일 추가(390 EN 넘침 65px → 0px 수정).
- **테스트** — `test/payhub.test.js`에 카드 6개·매트릭스 12행·경계 표기 회귀 테스트 추가 → 사이트 **21건** + 엔진 **137건** 전부 통과.
- **라이브 검증 (2026-12-20)** — 13개 플랫폼 페이지(14개 URL) × 1440×900·390×844 **26/26 OK**: 가로 넘침 0px · 콘솔 오류 0 · 페이지 오류 0 · HTTP 4xx/5xx 0 · Pay Hub 링크 존재(모두 `https://pay.aidodo.kr/#payhub`) · 도착지 `#payhub` 존재(top 80). `pay.aidodo.kr/#payhub` 1440·390 × KO/EN: hub-card 8개·hub-mrow 12개·링크 32개 · Pro `LIVE 0.1원/초`·KAMF `LIVE` · 넘침 0px · 오류 0 · HTTP 4xx/5xx 0.
- **배포 커밋** — trade `b68111a` · b2b `b037439` · bpo `bbae2a0` · cloud `4043ad4` · axc `686fd6c` · geo `a1add80` · pro `0e881b7` · kamf `322ec4a` · showcase `64a5711` · cs `63a0dc3` · aidodo.kr `56d64de` · pay `b7eafac` → 각 `origin/main` push · GitHub Pages 반영 확인.
- **스크린샷** — `screenshots/paylinks-20261220/` 40장(플랫폼별 1440/390 × 13 + `#payhub` 1440/390 × KO/EN cards·matrix·view + `live-qa-result.json`·`payhub-live-qa-result.json`).
- **도도 광장 TRACE** — `POST /v1/dodo/worklog` 201 · **`trace_log_id 393` (TRACE-393)** · 담당 `d10:오태훈` · kind `dev` · 협업 `d7`(결제·정산) · internal.
- **남은 일(정직한 한계)** — 각 플랫폼 실결제·PG 연동은 법인 후. kamf `payHubNote`는 `#view-about`(요금·도입 뷰) 안에 있어 기본 첫 화면에는 메뉴로 그 뷰를 열면 보인다.

## 2026-12-20 (3) — 💳 Pay 중앙 입출금 허브 · Pro 초당 0.1원 테스트 포인트 · KAMF 외국인 근로자 송금 복지 연결 (`#payhub` · 커밋 `a059197`)

대표 지시(“페이에 입출금에 대한 그건 거기에 넣어 놓고, 페이가 왔다 갔다 하면서 연결하는 게 좋겠네.” → “그래.”)에 따라 `pay.aidodo.kr`에 **중앙 입출금·플랫폼 연결 허브**를 추가하고 라이브 배포·검증했다. `work/b2b-aidodo-api`는 수정하지 않고 이미 라이브 배포된 API만 읽는다.

- **입출금 레일 3축 로드맵** — ① 입금: 국내 PG 충전(법인 후) + 해외 x402(시범 · `x402_test_points` · 국내 직접 크립토 수취 `KR_DIRECT_CRYPTO_BLOCKED`) ② 출금·정산: 국내 PG 지급대행(법인 후) + 외국인·해외 송금 센트비(SentBe)·한패스(Hanpass)·GME Remit(법인 후) ③ 비수탁·개인키 0 원칙(`custody:false` · Safe 2-of-3 입금 전용 수금 금고 · AI 출금 0원 · PQC 3중 방어). 계약 완료 파트너 0곳·시범/법인 후 경계 그대로 표기.
- **Pro 초당 0.1원 테스트 포인트 연동 카드(`#hubPro`)** — `https://api.aidodo.kr/v1/pro/amateur-meter/config`·`/health` 라이브 GET: 초당 0.1원(분당 6원·시간당 360원) · 정산 레일 `x402_test_points` · 첫 방문 100.0P·최대 1,000.0P · API 상태(v1.0.0 · 저장 file · 지갑 5 · 세션 4). 브라우저에 `walletId`가 있으면(주소 `?walletId=w_…` · 해시 쿼리 · `localStorage` `aidodo.pro.meter.wallet.v1`/`aidodo-pay-pro-wallet-v1`) `GET /v1/pro/amateur-meter/wallet/:walletId`로 잔액·원장 표시, 없으면 데모/안내 상태 + 지갑 ID 입력칸. `https://pro.aidodo.kr/#amMeter` 바로가기. 테스트 포인트 전용(realMoney:false).
- **KAMF 외국인 근로자 송금 복지 연동 카드(`#hubKamf`)** — `https://api.aidodo.kr/v1/kamf/pay-welfare/health` 라이브 GET: 접수 종류(owner_apply 사장님 사전 신청 · worker_interest 근로자 관심 접수) · 대상(smb·sme) · 규모 4단계 · 국적 9종 · CS 상담 원장·TRACE 원장 연결 · 시간당 20건 제한. `https://kamf.aidodo.kr/my/` 사전 신청 → Pay 송금 레일(`#remittance`) 흐름과 바로가기.
- **UI·i18n** — `assets/payhub.js`(읽기 전용 GET만 · POST 없음 · 개인키/토큰 입력 없음) · `assets/pay.css` 허브 스타일 · `assets/pay-en.js` EN 키 추가 · 좌측 ☰ 서랍 `입출금 허브 · Pro·캄프` · 푸터 `입출금 허브` · 자산 지문 `?v=20261220hub`. KO/EN·언어 전환 시 동적 텍스트 MutationObserver 재렌더, 390/1440 반응형.
- **문서·테스트** — `README.md` · `llms.txt` · `llms-full.txt` 갱신, `test/payhub.test.js` 4건 추가 → `npm test` 사이트 20건 + 엔진 137건 전부 통과.
- **로컬 QA(모의 API)** — Playwright 1440·390 × KO/EN: LIVE 표시·요금·정산 레일·KAMF 필드, 지갑 있음(모의 200: 94.6P·원장 2건)·없음(데모)·없음(404)·형식 오류 메시지, KO↔EN 동적 전환, 오프라인(503)→다시 불러오기→LIVE, ☰ 서랍 링크 → `#payhub`(top 80), 가로 넘침 0px, 페이지 오류 0.
- **배포·라이브 검증 (2026-12-20)** — 커밋 `a059197` → `origin/main` → GitHub Pages 반영 확인. 라이브 `https://pay.aidodo.kr/` **1440·390 × KO/EN**: `api.aidodo.kr` 실제 응답 LIVE(요금 0.1원/초·6원/분·360원/시간 · 지갑 5·세션 4 · KAMF 접수 종류·규모 4단계·국적 9종), 지갑 없음 데모 상태, Playwright 라우트 모의로 지갑 있음 상태(94.6P), `?walletId=w_missing999` 실제 404 `wallet_not_found` 상태 확인. 정상 페이지 콘솔 오류 0 · HTTP 4xx/5xx 0 · 가로 넘침 0px. ☰ 서랍 → `#payhub` 이동 확인(top 80).
- **스크린샷** — `screenshots/payhub-20261220/` (로컬 `local-*`, 라이브 `live-*` — 허브 1440/390 KO/EN · 지갑 있음/404 · 오프라인 · 서랍).
- **도도 광장 TRACE** — `POST /v1/dodo/worklog` 201 · **`trace_log_id 391` (TRACE-391)** · 담당 `d10:오태훈` · kind `dev` · 협업 `d7`(결제·정산) · internal.
- **남은 일(정직한 한계)** — 지갑 있음 상태는 라이브 실지갑이 아니라 모의 200으로 표시 경로만 검증(라이브 저장소에 테스트 지갑 미생성). PG 충전·지급대행·송금 파트너 실연동은 법인 설립·계약 후.

## 2026-12-20 (2) — 🏦 수금 금고 × 12개 플랫폼 지출 버킷 분리 · 통합회원 스트립 · 글로벌 급여·송금 파트너 레일 (커밋 `6c26ca1`·`6e7fab4`)

대표 지시(“12개 플랫폼 수금·지출 분리 및 통합회원 연결”, 급여·송금은 “권장 안으로” — SentBe `SENDA`·`Kala` 메인 + 한패스·GME Remit 보완)에 따라 `#guardrails`를 확장하고 `#remittance` 섹션을 추가했다.

- **① AIDODO 통합회원(Google OAuth) 연결** — 상단 계정 위젯(`cloud.aidodo.kr/assets/account-widget.js` → `api.aidodo.kr/v1/account/session?probe=1` SSO 쿠키)과 `#guardrails`의 회원 스트립(`#grMember` · `#grMemberAv/Name/Sub/Roles/Login`)을 연결. `window.aidodoAccount`(getSession/refresh) · `aidodo:account` 이벤트 · 쿠키 세션 폴백을 읽어 비로그인 시 Google 로그인 안내, 로그인 시 회원 이름·이메일·권한(`roles`·`activeRole`·관리자)과 `내 인보이스 · 정산 계좌 (Pay MY)` 링크를 표시한다. 비로그인에서도 시뮬레이터는 그대로 동작하고, 메타마스크 연결·개인키 입력창은 없다(Google 로그인 + 카드·선불 크레딧 + AI 한도·긴급정지). 모바일 430px 이하에서 회원 위젯의 `Pay MY` 배지가 헤더 넘침을 만들던 문제도 함께 고쳤다.
- **② 수금 금고(Treasury) × 12개 플랫폼 지출 버킷(Operating)** — `engine/src/agentGuardrails.js` + `engine/src/index.js`:
  - `AIDODO_PLATFORMS` 12개(`aidodo`·`axc`·`cloud`·`bpo`·`b2b`·`pro`·`showcase`·`kamf`·`pay`·`geo`·`trade`·`cs`) · `DEFAULT_PLATFORM_BUDGETS`(일일 $0.50·월간 $5.00·`freeze:false`) · `emptyPlatformBudgets` · `normalizePlatformBudgets`(UTC 일·월 롤) · `evaluatePlatformSpend`(`PLATFORM_UNKNOWN`→`INVALID_AMOUNT`→`PLATFORM_FREEZE`→`PLATFORM_DAILY_LIMIT_EXCEEDED`→`PLATFORM_MONTHLY_LIMIT_EXCEEDED`→`ALLOWED`) · `evaluateAndRecordPlatform` · `freezePlatform` · `resetPlatformSpending` · `summarizePlatformBudgets`.
  - `TREASURY_MODEL`/`normalizeTreasury`/`evaluateTreasuryAction` — Safe 2-of-3 **입금 전용**(`depositOnly:true`) · `agentWithdrawAllowed:false` · `agentWithdrawLimitUsd:0` · `custody:false` · `pqcRotation:true`(기본 30일, ML-DSA-65/FALCON-512). 입금은 `TREASURY_DEPOSIT_ACCEPTED`, 에이전트 출금은 0원도 `TREASURY_AGENT_WITHDRAWAL_BLOCKED`, 사람 출금은 `TREASURY_MULTISIG_REQUIRED`.
  - UI `#guardrails`: ① 수금 금고 카드(`#grTreasury` — 입금 전용·AI 출금 0원 시뮬레이션 `#grTreasuryTry`) ② 12개 플랫폼 지출 버킷(`#grBuckets` — 플랫폼별 일일 한도 입력·개별 긴급정지 스위치·누적 지출 바·`#grBucketsSummary`) ③ 시뮬레이터 플랫폼 선택(`#grSimPlatform`) ④ `#grBudgetJson` JSON 미리보기. 한 플랫폼(pay)을 정지하면 그 버킷만 `PLATFORM_FREEZE`로 잠기고 나머지 11개와 수금 금고는 그대로다. localStorage(`aidodo-pay-guardrails-v1`)에만 저장.
- **③ 글로벌 급여·송금 파트너 레일(`#remittance`)** — `REMITTANCE_PARTNER_RAIL`: `partnerRail:"licensed_remittance_partner"` · `custody:false` · `status:"법인 설립 후 파트너 제휴 대기"`. 메인 **SentBe**(`SENDA B2B API`·`Kala` 스테이블코인 오프램프·최대 174개국·31개 통화), 베트남·현장 수령 보완 **Hanpass**(베트남 BIDV 등 100+ 은행·평균 3분·캐시픽업) · **GME Remit**(`SPS`·`VAS` B2B API). AIDODO는 자금을 보관·송금하지 않는 비수탁 오케스트레이션. 좌측 `☰` 서랍·푸터에 `글로벌 급여·송금 레일` 링크 추가, KO/EN.
- **테스트** — `npm test`: 사이트 **16건** + 엔진 **137건** 전부 통과 (`engine/test/treasury.test.js` 9건 · `test/guardrails.test.js` 3건 추가).
- **로컬 QA** — Playwright **53/53**: 1440·390 × KO/EN에서 비로그인/회원 세션, 수금 금고 에이전트 출금 차단, pay 버킷 정지→`PLATFORM_FREEZE`→다른 11개 정상 유지→axc 통과, kamf 일일 한도 0.05→`PLATFORM_DAILY_LIMIT_EXCEEDED`, 새로고침 후 정지 유지, 인페이지 KO↔EN 동적 텍스트, 송금 레일 문구·파라미터. 콘솔·페이지 에러 **0**, 가로 넘침 **0px**.
- **배포·라이브 검증 (2026-12-20)** — 커밋 `6c26ca1` → `6e7fab4` → `origin/main` → GitHub Pages 반영 확인. 라이브 `https://pay.aidodo.kr/` **42/42 통과**, **콘솔·페이지 에러 0**, 가로 넘침 **0px** (1440/390 × KO/EN, 비로그인 + 회원 세션 모의). 라이브 `/assets/guardrails.js`·`/assets/pay-en.js`·`/assets/pay.css` 200.
- **스크린샷** — `screenshots/split-20261220/` (로컬 `local-*`, 라이브 `live-*` — member·split·remittance 1440/390 KO/EN).
- **도도 광장 TRACE** — `POST /v1/dodo/worklog` 201 · **`trace_log_id 386` (TRACE-386)** · 담당 `d10:오태훈` · kind `dev` · 협업 `d7`(결제·정산) · internal.

## 2026-12-20 — 🛡️ 에이전트 결제 가드레일 콘솔 · PQC 3중 방어 (`#guardrails` · 커밋 `03a34fb`)

대표 지시(“그럼 만들자. 더 안전하게.” + “지갑을 만드는 거지? 정말 안전하게 만들어야 하는데. 그리고 양자 컴퓨터 대응해 갖고 만들어야 돼”)에 따라 **메타마스크 없이 자체 통제하는 비수탁 AI 에이전트 x402 지갑·한도·긴급정지 가드레일**을 참조 구현(시뮬레이터)으로 구축하고 라이브 반영했다.

- **정책 엔진(단일 기준)** — `engine/src/agentGuardrails.js` (fail-closed, 브라우저는 `assets/agent-policy.js` 재수출): `maxPerTxUsd`·`dailyLimitUsd`·`monthlyLimitUsd`·`allowlistedResources`·`payToPin`·원클릭 긴급 정지(`freeze`)·개인키 모양(0x+64hex)/시드구문 거부(`PRIVATE_KEY_SHAPED_VALUE`)·CDP TEE 위임 서명(`EIP-3009 TransferWithAuthorization` 전용·최대 300초·1회용 nonce). 판정 순서: 개인키 모양 → 긴급 정지 → 정책 형식 → PQC 2차 승인 → 금액·주소 → 허용 목록 → 주소 고정 → 자산·네트워크 → 건당 → 일일 → 월간.
- **비수탁 원칙** — 개인키를 서버·DB에 보관하는 **수탁 지갑이 아니라** 정책 통제(가드레일) + 비수탁 서명 분리 구조. 수신은 공개 주소(`0x…`)만 등록·고정, 발신 서명은 CDP TEE 위임 서명으로만. 메타마스크·지갑 연결·개인키 입력 필드 없음.
- **양자 컴퓨터 대응(PQC) 3중 방어** (`AGENT_PQC_DESIGN`):
  1. **수신/지출 주소 완전 분리 · 공개키 미노출(Receive-Only Rotation)** — `X402_PAY_TO` 입금 전용(서명 미노출), 지출 주소와 분리, `rotationDays`(기본 30일·7~90일).
  2. **PQC 2차 승인 레이어(NIST ML-DSA / FALCON) + ERC-4337 스마트 지갑** — `pqc.required` 기본 켜짐, 허용 알고리즘 `ML-DSA-65/87`·`FALCON-512/1024`, 시뮬레이터에서 빼면 `PQC_APPROVAL_REQUIRED` 차단.
  3. **피해 상한 통제** — 건당·일일/월간 상한 + 원클릭 긴급 정지 + **Safe 2-of-3 멀티시그**.
- **UI (`#guardrails`, `assets/guardrails.js`)** — 좌측 ☰ 서랍에 `에이전트 결제 가드레일` 추가, 보안 배지·PQC 3층 카드·정책 설정(긴급 정지 토글·프리셋 $0.50/$2.00·PQC 필수·로테이션 주기·정책 JSON 미리보기) · **라이브 x402 카탈로그**(`https://api.aidodo.kr/v1/x402/catalog` 실제 fetch — 상품·가격·`mock`/`facilitator`·payTo·`settle_before_serve`) · **정책 시뮬레이터**(단건·연속 5회·누적 초기화·통과 시 EIP-3009 위임 서명 요청 미리보기·실패 시 차단 코드/체크리스트) · KO/EN·390/1440.
- **문서** — `README.md`·`docs/x402-micropayments.md`·`llms.txt`·`llms-full.txt`·`DEPLOY_STATUS.md`.
- **테스트** — `npm test`: 사이트 13건(`test/guardrails.test.js` 7건 포함) + 엔진 128건(`engine/test/agentGuardrails.test.js` 21건 포함) **전부 통과**.
- **로컬 QA** — Playwright 60/60: 1440·390 × KO/EN에서 통과·건당 상한·일일/월간 한도·허용목록·수신주소 고정·개인키 모양 거부·PQC 2차 승인 차단·긴급 정지·연속 5회·드로어 링크·언어 전환·오프라인 폴백, 가로 넘침 **0px**, 자체 코드 콘솔 오류 **0**(로컬 CORS 차단 2종 제외).
- **배포·라이브 검증 (2026-12-20)** — 커밋 `03a34fb` → `origin/main` → GitHub Pages 반영 확인. 라이브 `https://pay.aidodo.kr/` 1440·390 × KO/EN **17/17 통과**, **콘솔·페이지 에러 0**, 가로 넘침 **0px**. 라이브 카탈로그 `LIVE · MOCK` 2상품(`audit $0.10`·`verify-entity $0.05`) 로드, 통과 시 위임 서명 요청에 `ML-DSA-65`·`ERC-4337`·`Safe 2-of-3`·`receiveOnly`·`X402_PAY_TO`·`TransferWithAuthorization` 포함, 긴급 정지 → `EMERGENCY_FREEZE`, PQC 2차 승인 해제 → `PQC_APPROVAL_REQUIRED` 확인. `/assets/guardrails.js`·`/assets/agent-policy.js`·`/engine/src/agentGuardrails.js` 모두 200 `application/javascript`.
- **스크린샷** — `screenshots/guardrails-20261220/` (로컬 `1440-ko-*`·`390-ko-*`·`1440-en-*`·`390-en-*`·오프라인 폴백 + 라이브 `live-1440-ko-*`·`live-1440-en-*`·`live-390-ko-*`·`live-390-en-*`).
- **도도 광장 TRACE** — `POST /v1/dodo/worklog` 201 · **`trace_log_id 382` (TRACE-382)** · 담당 `d10:오태훈` · kind `dev` · 협업 `d7`(결제·정산) · internal.
- **남은 일(정직한 한계)** — 실제 자금·온체인 서명은 없음(카탈로그 `mock`, `pay_to_configured:false`). PQC 2차 승인은 정책 게이트·구조 시뮬레이션이며 실제 ML-DSA/FALCON 검증 연동과 ERC-4337 스마트 지갑 배포는 후속. `work/b2b-aidodo-api`는 수정하지 않음.

## 2026-12-19 (foot1) — 🦶 공용 푸터 정리(운영 법인 + Pay 한 줄 · ko/en)

- 공용 푸터(aidodo-official)의 전 플랫폼 요금표 벽·실증·브랜드 구분 문단 제거 → 운영 법인 + Pay 한 줄 안내(ko/en), 모바일 잘림 방지 스타일.

## 2026-12-18 — 🧭 GEO 보강 — hreflang · `?lang=` 열기 · FAQ 절 · llms-full.txt · AI 크롤러 규칙

- **요청**: 핸드오프 `🚀 aidodo.kr 1단계 GEO 보강 실행`(패밀리 하위 도메인 감점 해소).
- **hreflang**: `ko` · `ko-KR` · `en` · `en-US` · `x-default` 5개 링크 추가(KO/EN 두 언어만).
- **`?lang=` 지원**: `assets/pay.js` 부팅 시 `?lang=en|ko`를 읽어 그 언어로 열리게 추가(기존엔 localStorage만 — hreflang 대체 URL이 실제로 동작하도록). `index.html` script 쿼리 버전 `v=20261217ref` → `v=20261218lang`.
- **llms.txt**: 기존 FAQPage 7문항을 `## 자주 묻는 질문 (FAQ)` 절로 추가 + `최종 갱신: 2026-12-18`.
- **llms-full.txt 신규** + `robots.txt`에 GPTBot · OAI-SearchBot · PerplexityBot · ClaudeBot · Google-Extended 명시 허용.
- **검증(라이브)**: `scripts/geo-monitor.mjs` **86 → 100/100 A** · 미통과 0 · 제안 0.
- **커밋**: `cd119c2 feat(geo): …` → main push · Pages built.

## 2026-12-17 (3) — 좌측 ☰ 서랍 레일 · 판크×피클 3줄 가이드 · 🥒 피클 연동

대표 지시(사용자 추가 지시 포함): ① aidodo.kr·b2b·bpo·geo와 통일된 좌측 테마 레일을 **전 화면 기본 접힘(☰ 서랍)** 으로 넣고, ② 정산·수수료·계약 조건은 **결제·정산 본부 판크 AI 명함(최유진 본부장)** 에 먼저 묻고 **내 피클(위임 토큰·도도 MCP)** 로 정산·결제 내역을 연동하는 3줄 가이드와 진입점을 놓고, ③ 라이브에서 검증한다.

- **좌측 레일(☰ 서랍, 전 화면 공통 기본 접힘)** — `aside.pay-rail` + `body.rail-open`. 폭 `min(320px,86vw)`, `left:-380px` → 열면 `left:0`(0.22s). 헤더 좌측에 **☰**(`data-rail-open`, `aria-expanded` 동기화) 상시 노출, 레일 안 ✕ · 바깥 veil 클릭 · ESC · 메뉴 클릭으로 닫힘. **데스크톱(1440px)에서도 본문에 좌측 여백을 주지 않아 전체 폭을 쓴다**(직전 시안의 264px 고정 레일 → 지시에 따라 철회). 레일 안에서만 스크롤되고, 하단 `도입 문의` CTA는 `rail-foot`(sticky bottom)로 항상 보인다.
- **상단 메뉴 9개 → 레일 4개 테마 그룹** — 결제 구조(쉬운 설명·인보이스→경로·라우팅 3+2·정산 엔티티), 수수료·정산(수수료 비교·AI 초소액·정산 TRACE·파트너 상태), 컴플라이언스·엔진(할 수 있는 일·엔진·FAQ), 판크·피클(3줄 가이드·도입 문의) + AIDODO 플랫폼 칩(B2B·PRO·Pay·AX Cloud·BPO·CS·KAMF·GEO·Showcase·AXC, 현재 사이트 Pay 표시). 레일 라벨은 다른 사이트와 같이 `한국어 + English` 병기.
- **헤더 단순화** — `☰ · 로고 · 🥒 피클 연동 · 🌐 KO · 통합 계정 · 도입 문의`. 9개 링크는 푸터에 그대로 남기고 `판크 · 피클` 링크를 추가했다.
- **활성 메뉴** — `assets/pay-rail.js`가 스크롤 위치로 `aria-current="true"`를 옮긴다(언어 전환·리사이즈 시 재계산).
- **판크 × 피클 섹션(`#panc-pickle`, `정산·TRACE`와 `연동` 사이)** — 3줄 가이드 ① 담당 판크 AI 명함에게 먼저 질문(`panc.krsys.net`) ② 내 피클에 위임 토큰·도도 MCP(`https://api.aidodo.kr/mcp`) 연결로 정산 명세서·수익 배분·인보이스 진행 조회 ③ 지급 확정·환불·계약은 내 승인(PPR)으로만. 아래에 **최유진 본부장 판크 카드**(사진 `assets/choeyujin-panc.webp`, `panc.krsys.net/c/cmxohywnm00tdds6zr58ni600`)와 **🥒 피클 연결 카드**(시트 열기 버튼 + MCP 주소 + 할 수 있는 일/없는 일).
- **피클 연동 시트(`assets/pay-pickle.js`)** — B2B·PRO와 같은 문법. SSO 로그인 시 `POST /v1/delegation/tokens`(scopes `*`, unlimited, approval_channel `pay.aidodo.kr`)로 만료 없는 통합 키를 조용히 발급하고, 큰 버튼 하나로 **연결 한 줄**을 클립보드에 복사(clipboard 실패 시 legacyCopy 폴백). 고급 접이식에서 재발급·폐기·**연동 테스트**를 제공하며, 테스트는 읽기만 한다 — `GET /v1/account/settlements`로 내 정산 명세서 건수·공급가액·수수료·수취 몫·적용 요율·정산 계좌 상태를 실제 응답에서 읽어 보여 준다. 지급 확정(`POST /v1/platform/settlements/:id/pay`)·환불·계약은 이 키로 실행되지 않는다(서버가 finance·contract 스코프를 발급 단계에서 거부).
- **판크 담당 정정** — pay의 판크 명함이 GEO 본부(문서아)로 걸려 있던 것을 `aidodo.kr/#organization` 기준 **결제·정산 본부(최유진 본부장, 26년 차)** 로 바꿨다: 히어로 `판크 명함으로 문의`, 문의 패널 판크 카드·바로 연결 행, 푸터 운영 책임, JSON-LD `identifier`, `llms.txt` 운영 주체·문의. (`munseoa-panc.jpg` 자산은 geo 사이트용이라 파일만 남겨 둔다.)
- **EN(`assets/pay-en.js`)** — `navPancPickle`·`pp*`(18키) 추가, `ct1v`·`ct3s`·`pcName`·`pcRole`·`pcD`·`pcAlt`·`footOps`를 최유진 기준으로 갱신.
- **정적 회귀 테스트** — `node --test test/*.test.js` 6건 + `engine` 107건 전부 통과.
- **로컬 검증(2026-12-17)** — 390·768·1024·1119·1120·1280·1440·1680 × KO/EN 넘침 **0px**, 기본 상태 `left:-380·visibility:hidden·body padding 0`, ☰ 열기 → `left:0·veil 표시·헤더 가림 확인`, veil/ESC/✕/메뉴 클릭 각각 닫힘 확인, 메뉴 클릭 시 `#fee` 이동(`feeTop 80`), 콘솔·페이지 에러 0(로컬 CORS 차단분 제외).


## 2026-12-17 (2) — 참조 구현 명시 · 0.5% 범위 · 파트너 상태 분리

라이브 점검 지적(2026-12-17 “pay — 오픈 불가: 참조 구현인데 제목·본문이 현재 서비스처럼 말하고, 0.5%가 총비용이 아니며, 계약 완료/예정 파트너 구분이 없다”)을 반영했다.

- **첫 화면 상태 띠(`.ref-band`, `<main>` 맨 위)** — 「참조 구현 · 시범(Mock)」 배지 + **「참조 구현 · 파트너 계약 완료 후 실자금 결제 가동 (현재 실자금 결제 불가)」** + “계약을 마친 결제·정산 파트너가 없어 지금은 실제 자금이 오가지 않습니다” + `파트너 상태 보기 →`(#partners).
- **히어로 톤 조정** — `heroH` 「돈은 우리가 보관하지 않습니다. / 인보이스 하나로 / 맞는 결제 경로로 보냅니다」 → **「돈은 우리가 보관하지 않습니다. / 맞는 결제 경로를 / 설계합니다」**. `heroEyebrow`에 `· 참조 구현`, `heroLead`에 “지금 공개된 것은 참조 구현이며, 파트너 계약을 마친 곳이 없어 현재는 실제 결제·정산이 일어나지 않습니다. 0.5%는 자사 오케스트레이션 수수료일 뿐 총비용이 아니고 파트너 실비는 별도”를 넣었다. 히어로 카드에 `가동 상태 — 참조 구현 · 계약 완료 파트너 0곳 → 파트너 상태` 줄 추가.
- **가동 조건 띠(`.live-notice`)** — 「지금 상태 — 참조 구현 · 파트너 계약 완료 후 실자금 결제 가동 (현재 실자금 결제 불가)」로 바꾸고 CTA를 `#partners`로 연결.
- **0.5% 범위 명시** — ① 수수료 섹션 제목 아래 `.fee-scope` 고지: “0.5%는 **AIDODO 자사 오케스트레이션 수수료**일 뿐이며 **총비용이 아닙니다**. PG·카드사·해외송금·수취계좌 등 **파트너 실비 수수료가 별도로 발생**” ② 정산 요율표 국내 행 보조문구 `AIDODO 자사 수수료 · 총비용 아님 / 정산 완료 건 기준` ③ `stRateNote`·`routesNote`·`ent2fee`·플레인 섹션 `pl4p`(‘유일한 수수료’ → ‘직접 받는 수수료, 총비용은 아님’)·FAQ `a5` 동기화.
- **파트너 상태 섹션(`#partners`, 라우팅·엔티티 사이)** — 카드 2장(`계약 완료 0` / `예정 · 연동 대기 8`) + 표 8행(국내 카드 PG · 국내 원화 계좌이체·세금계산서 · 외국환은행 T/T · Triple-A · Stripe Hong Kong · Airwallex · Statrys · x402·Circle Nanopayments) 전부 `예정 · 연동 대기` / `불가(계약 전)`. 정산 엔티티 카드에도 `연동 대기 · 계약 전` 배지.
- **FAQ·구조화 데이터** — FAQ 첫 항목(열린 상태) 「지금 실제로 결제할 수 있나요?」 → “아니요, 참조 구현(시범·Mock) 단계…” 추가, 제목 `여섯 → 일곱 가지`, JSON-LD `FAQPage`에 같은 문항 추가. `llms.txt` 상단과 요금 절에 상태·0.5% 범위·계약 완료 0곳 명시.
- **EN(`assets/pay-en.js`)** — `refBadge`·`refTx`·`refCta`·`hcStatus`·`feeScope`·`pt*`(16키)·`q0`/`a0` 추가, `heroH`·`heroLead`·`liveB`·`liveTx`·`liveCta`·`pl4h`·`pl4p`·`feeLead`(변경 없음)·`routesNote`·`stR1s`·`stRateNote`·`ent1r`·`ent2r`·`ent2fee`·`engLead`·`pfLead`·`a5` 동기화.
- **정적 회귀 테스트** — `test/site-copy.test.js` 6건(상태 띠·0.5% 범위·파트너 표·FAQ·llms.txt·EN 키), `npm test` = `node --test test/*.test.js && cd engine && npm test` → **6 + 107건 전부 통과**.
- **헤더** — EN 1280px에서 CTA가 16px 넘치던 것을 `@media (max-width:1340px)` 보정으로 해결(1440·1366·1280·1024·390 넘침 0px). 자산 버전 `pay.css`·`pay-en.js`·`pay.js` `?v=20261217ref`.

## 2026-12-17 — B2B 중개 성사 수수료 부담 주체·기준·발생 시점 명시 (커밋 `8d82e51`)

- **요율표 B2B 행** — 「B2B 중개 성사 수수료 (제조사 부담)」 / `5~7%` 보조 문구 **`FOB 계약금액 기준 · 품목·규모별 협의 / 제조사(수출사) 부담 · 바이어 무료 / 대금 입금·성사 시 발생`**, 청구 방식 `성사(대금 입금) 시 제조사(수출사)에 별도 청구(건별 계약)`, 정산 예정액 `성사 금액 그대로 (FOB 계약금액)`.
- **고지문(`stRateNote`)** — 계약으로 정하는 값 `B2B 중개 성사 수수료는 FOB 계약금액 기준 5~7%로 품목·규모별 협의`와 「한국 제조사(수출사) 부담 · 바이어에게 별도 수수료 없음 · 대금 입금·성사 시 발생」 문장 추가.
- **EN(`assets/pay-en.js`)** — `stR2k`·`stR2s`·`stR2b`·`stR2d`·`stRateNote` 동기화(키 수 변동 없음).
- **EN 1440 헤더 가로 넘침 36px 수정** — `pay.css`에 `@media (max-width:1500px){ html[lang="en"] ... }` 간격 보정(9개 영문 메뉴 + 계정 + CTA). 자산 버전 `pay.css?v=20261217fee` · `pay-en.js?v=20261217fee`.
- **라이브 검증(2026-12-17)** — `https://pay.aidodo.kr/` 1440×900·390×844 × KO/EN 4회 로드 200, B2B 행 문구 실측 일치, 가로 넘침 **0px**, 콘솔·페이지 에러 **0**.

## 2026-12-16 (4) — PRO 수수료율을 확정 기준(플랫폼 40% : 전문가 60%)으로 통일 (커밋 `1759f37`)

정산 엔진·`pro.aidodo.kr`의 확정 기준(**전문가 60 : 플랫폼 40%**, 플랫폼 정산 수수료 40%)에 맞춰 정산·TRACE 요율표의 PRO 행과 고지 문장을 고쳤다. 직전 기록(2026-12-16 (3))에서 「범위 밖이라 그대로 두었다」고 적었던 `PRO 15%`가 이번 지시의 대상이다.

- **기준 확인** — ① 정산 엔진 `FEE_KINDS.pro_market`(`b2b-aidodo-api/src/tracePay.js`) = `rate 0.4`, label 「PRO 상담·거래 정산 수수료 40% (전문가 60%)」, longLabel 「… 플랫폼 40% 차감, 전문가 60% 지급(2026-12-16 확정)」 ② 운영 API 실측 `GET https://api.aidodo.kr/v1/platform/trace/pay/config` → `pro_market 40%` ③ `pro.aidodo.kr` 라이브 「정산 비율 — 전문가 60% : 플랫폼 40% (정식 기준)」.
- **수수료율 표(PRO 행)** — `15%` → **`40%`**, 보조 문구 `전문가가 정한 상담료에서 차감` → **`플랫폼 40% · 전문가 60% 지급`**, 정산 예정액 `거래액 − 수수료` → **`거래액의 60% (전문가 몫)`**. 청구 방식 `수취인 몫에서 차감`은 그대로(엔진 `billingMode: deducted`).
- **아래 요율 고지 문장** — `PRO 15%` → **`PRO 플랫폼 40%(전문가 60%)`**.
- **EN(`assets/pay-en.js`)** — `stR3s` 「Platform 40% · expert receives 60%」, `stR3d` 「The expert's 60% of the amount」, `stRateNote` 「… PRO platform 40% with the expert receiving 60% …」. 키 수 **566 → 566**(누락·추가 0, 스크립트 파싱 확인). 캐시 방지로 `?v=20261216fee`로 쿼리 갱신.
- **연동 섹션 링크** — `결제 API` 행의 원시 Render 호스트 `https://b2b-aidodo-api.onrender.com/health` → **`https://api.aidodo.kr/health`**(표시 텍스트도 `api.aidodo.kr ↗`). `index.html` 내 `onrender` 잔존 0건(README·docs·이 기록의 과거 항목은 내부 문서라 그대로 둠).
- **라이브 검증(2026-12-16, `https://pay.aidodo.kr/`)** — 1440×900·390×844 × KO/EN **4회 로드 전부 요청 200**, PRO 행 `40% / 플랫폼 40% · 전문가 60% 지급 / 거래액의 60% (전문가 몫)`(EN `40% / Platform 40% · expert receives 60% / The expert's 60% of the amount`), 고지 문장·`api.aidodo.kr/health` 링크 반영, **본문 내 `15%` 잔존 0건**, 콘솔 에러 0·페이지 에러 0. 390에서는 표가 행별 스택으로 읽히고 페이지 가로 넘침 0px. EN 1440은 헤더 CTA 「Talk to us」로 문서 폭 1476px(수정 전 커밋 `1759f37^` 로컬 렌더 1489px — 표 변경과 무관한 기존 헤더 이슈, 이번 범위 밖). 스크린샷 `screenshots/pro-fee-20261216/`.

## 2026-12-16 (3) — 수수료율 표기 통일: B2B는 「거래액 5~7%(품목·규모별 협의)」, BPO는 「공동사업 순마진 50:50(월정액형 별도)」

대표 확정 기준(2026-12-16)에 맞춰 정산·TRACE 요율표의 B2B·BPO 행을 고쳤다. 국내 0.5%·PRO 15%는 이번 지시 범위 밖이라 값도 문구도 그대로 두었다.

- **B2B 중개 성사** — `6%`(단일값) → **`5~7%`**, 보조 문구 `계약으로 5~7% 확정` → `거래액 기준 · 품목·규모별 협의`, 청구 방식에 `(건별 계약)` 명시. 정산 엔진(`api.aidodo.kr` `FEE_KINDS.b2b_brokerage`)도 라벨을 `B2B 중개 거래액 5~7%(품목·규모별 협의)`로 바꾸고 6%는 **계산용 중간값**으로만 남겼다.
- **BPO 업무 정산** — `콜당 900~1,500원 / 산출물 단가로 계약` → **`순마진 50:50 / 공동사업 · 월정액형 별도`**, 청구 방식 `공동사업 순마진 분배 · 월정액형은 별도 청구`, 정산 예정액 `순마진의 50%(월정액형은 계약 단가)`.
- **아래 요율 고지 문장** — 확정값(0.5%·15%·50:50)과 계약으로 정하는 값(5~7%·월정액)을 구분해 다시 썼다. EN(`assets/pay-en.js`)도 같은 뜻으로 동기화(키 수 변동 없음).

## 2026-12-15 — 운영 담당·문의 창구를 문서아 본부장으로 (커밋 `b2712bb`)

- **담당**: 문서아 · **GEO AI검색·플랫폼 기술 본부장 (23년 차)** · 판크 명함 https://panc.krsys.net/c/cmxofc2na00c3ds6zbgyaaogp · godori@aidodo.kr
- **교체 범위**: 문의 메일 `ydlee@krsys.net` → `godori@aidodo.kr` 7개 파일(index·terms·privacy·404·pay.js·pay-en.js·llms.txt — 폼 대체·오류 문구·JSON-LD 이메일 포함), 판크 카드 4곳(사진 `assets/munseoa-panc.jpg`·이름 문서아·직함 「GEO AI검색·플랫폼 기술 본부장 · 23년 차」, 히어로 CTA·바로 연결 라벨 「문서아 · … AI 명함」), 푸터 「운영 책임 문서아 — GEO AI검색·플랫폼 기술 본부장 · 판크 명함 · godori@aidodo.kr」, 개인정보 보호책임자(privacy·terms), llms.txt 운영 주체.
- **유지**: 법적 사업자 정보(주식회사 케이알시스 · 대표이사 이영도 · 사업자등록번호 · 주소 · 대표전화).
- **라이브 검증(2026-12-15)**: `/`·`/privacy.html`·`/terms.html` × 1440×900·390×844 = **6회 로드 전부 200 · 콘솔 에러 0 · 페이지 가로 넘침 0px**(390에서 수수료 표는 표 내부 스크롤). 판크 카드·연결 목록에 문서아 본부장 노출, EN 전환 시 「Operated by Moon Seo-a — head of the GEO AI Search & Platform Technology Division」 표시, `ydlee@krsys.net` 잔존 0건.

## 2026-12-14 — 정산 · TRACE 섹션 (커밋 d8f5a31 → 폴리시)

- **새 섹션 `#settle`** (`수수료율은 한 곳에, 정산은 원장과 함께 남습니다`): 정산을 실행 기록(TRACE)과 과금·정산 원장(PAY)의 대조로 설명하고, ① 수수료율 표 ② 정산 4상태(승인 대기·에스크로·정산 완료·취소) ③ 업무 완료 → 정산 7단계 흐름 ④ 관리자 대조 화면 링크를 담았다.
- **수수료율 표**: 국내 정산 이용료 **0.5%**(정산 완료 건 · 월말 별도 인보이스 · 정산 예정액 = 거래액 그대로) / B2B 중개 성사 **6%**(계약 5~7% · 별도 청구) / PRO 상담·건당 **15%**(수취인 몫에서 차감 · 정산 예정액 = 거래액 − 수수료) / BPO **콜당 900~1,500원**(금액 확정 전 0원).
- **PG 준비 상태 실시간**: `https://api.aidodo.kr/v1/platform/trace/pay/config` 를 읽어 배지로 표시 — 현재 `PG 미연동 · 에스크로 기록 단계`(결제는 일어나지 않고 실행 기록·정산 예정액만 에스크로). 6초 타임아웃, 실패 시 "상태 확인 실패"로 내려간다(문구는 KO/EN 모두 전환).
- **390 대응**: `table.tbl-settle` — 640px 이하에서 헤더를 숨기고 행을 라벨/값 두 줄로 쌓아 가로 스크롤 없이 읽힌다. `.flow.seven` 7단계는 1180px 4열 → 820px 2열 → 560px 1열.
- **KO/EN**: 신규 키 60여 개를 `pay-en.js`에 추가(누락 0). 네비게이션(상단·푸터)에 `정산 · TRACE` 링크 추가, 자산 버전 쿼리 `?v=20261214settleb`.
- **라이브 검증**: 1440×900·390×844 — 표 4행·7단계·PG 배지 정상, 콘솔·페이지 에러 **0**, 가로 넘침 **0px**. 스크린샷 `screenshots/settle-trace-20261214/`.
- **참고**: 이 사이트는 한국어·영어 2개국어다(5개국어는 kamf·showcase 등 다른 사이트). 새 섹션도 두 언어로만 넣었다.


## 2026-12-13 — 계산기 추천 기준·입금/이용료 분리·절감 범위·AX Cloud (커밋 2ad6583)

- **추천 기준 셀렉트**: B2B 계산기 `#simCriterion` — `균형 추천(D+1·원화)` / `최저 비용 우선` / `빠른 정산 우선` / `원화 수취 우선`. 후보 레일을 기준으로 정렬하고(요율·고정비·이용료는 엔진 `quoteFee` 그대로), 결제수단을 직접 고르면 그 수단이 우선(`reasonKey: manual`).
- **추천 이유 한 줄**(`#simReason`): 기준 문장 + 수취 통화·정산 속도·고정비·환전 별도 여부. 예) 최저 비용 = "…달러(USD) 정산 · 1~3 영업일 · 고정 $30 · 원화 전환 시 환전 스프레드·중개은행 수수료 별도".
- **US → KR $10,000 실측**: 균형/빠른/원화 = 인허가 파트너 원화 정산(파트너 1.5% $150 + AIDODO 0.5% $50 = **$200**, D+1) · 최저 비용 = 외국환은행 T/T(0.9% $90 + $30 + $50 = **$170**, USD 수취 — 환전 별도).
- **입금액·이용료 3줄 분리**: `파트너 정산 입금액 $9,850` → `월말 AIDODO 이용료(0.5%) −$50 (자금에서 차감 없이 월말 별도 청구)` → `이용료 반영 후 순액 $9,800`. T/T는 $9,880 / −$50 / $9,830. 엔진 `quoteFee`의 `partnerFeeMinor`·`orchestrationFeeMinor`와 1센트 안에서 일치(테스트).
- **절감액 범위·비교 기준**: 절감액을 **예상 범위**로 표시($10,000 균형 = $150~$250, T/T = $180~$280, 중간값 병기). 카드 안 `#simBasis`에 "기존 3.5~4.5%에는 카드 수수료 + **환전 스프레드·VATM** 포함, AIDODO 금액은 파트너 원가·이용료만이라 **환전 스프레드·중개은행 수수료 별도**"를 명시. 국내 건은 해외 비교를 하지 않는다는 문구로 대체.
- **브랜드**: `KR AX Cloud` → **`AX Cloud`** (index.html 2곳·pay-en.js 2곳·pay.css 주석·terms.html 2곳). 저장소 전체 `KR AX` 잔존 0건.
- **데이터·엔진**: `engine/src/fees.js` 레일에 `settlementDays`(빠른 정산 정렬)와 `settlementEtaEn`(영문 ETA) 추가 → `npm run sync-fees`로 `assets/fees.json`·`fees-data.js` 재생성. `assets/sim.js`에 `CRITERIA`·`rankRails`·`partnerPayoutUsd`·`netAfterOrchestrationUsd`·`cheapest`/`fastest` 추가(하위 호환 `payoutUsd` 유지).
- **테스트**: `engine/test/sim.test.js`에 기준별 정확값·최적성(모든 관할 조합)·직접 선택 우선·입금/이용료 분리·절감 범위 검증 5개 추가 — **`npm test` 107/107 통과** (Node 20.18.1, `/workspace/.tools` 툴체인. 기본 PATH에는 node가 없음).
- **KO/EN**: 신규 문구·라벨·이유·기준 안내 전부 `pay-en.js`에 영문 추가(키 누락 0), 영문에서는 ETA도 영문(`1–3 business days`)으로 전환.
- **라이브 검증(46/46)**: `https://pay.aidodo.kr` 1440×900·390×844 KO/EN — 기준 전환 시 경로·$9,850/−$50/$9,800(또는 $170/$9,880/−$50/$9,830) 정확, `KR AX` 0건, 콘솔·페이지 에러 0, 가로 넘침 0px. 스크린샷 `screenshots/enhance-2026-12-13/`(기준별 4장 × 4조합 + 상단 전체).

## 2026-12-13 — 미주 QA T11·T26·404 (커밋 062a352)

- **T11 용어·이해도**: 히어로 아래 `#plain` 섹션 「비수탁 · x402 · 0.5%, 쉬운 말로 바꿔 봤습니다」 — ① 비수탁(돈을 우리가 보관하지 않음) ② 레일(돈이 오가는 길)·오케스트레이션(인보이스를 하나로 연결 처리) ③ x402(AI 자동 결제 규격, 사람 결제 아님) ④ 0.5% 이용료(정산 완료 건만, 자금에서 차감 없이 월말 별도 인보이스, '정산 명세서' 설명). 아래 카드 2장으로 **국내 원화 건**(세금계산서 0%+0.5%=총 0.5%, 계좌이체 0.3%+0.5%=0.8%, 국내 PG 2.2%+0.5%=2.7%)과 **글로벌 건**(인허가 파트너 1.5%→2.0%, USDC/USDT→USD 1.1%→1.6%, Statrys 0.85%→1.35%, HK 카드 3.5%→4.0%)의 기준을 분리 표기(값은 `assets/fees.json` 그대로).
- **계산기 포함·제외**: 두 탭 계산기 아래 `#costBox` — 포함: 파트너 표시 요율·표에 적힌 건당 고정비(외국환은행 T/T $30)·AIDODO 0.5% / 제외: 환전 스프레드·환율 적용 시점, 카드 건당 고정비($0.30)·월 최소 수수료, 부가세(VAT), 은행 중개·수취 수수료·정산 지연. 계산기 상단에 `#plain` 링크(`feePlainLink`).
- **문의 폼(T26·신뢰)**: 개인정보 수집·이용 동의 체크박스(필수, `#f_consent`) — 미체크 시 접수 차단·오류 문구·체크 시 강조 해제(`pay.js`). "영업일 24시간 안에 회신 · ydlee@krsys.net · 02-1544-7668" 안내를 동의 줄 아래에 표기.
- **연락처 통일**: `bitcard1@gmail.com` 0건(index 6곳·`pay.js` 에러/메일 대체·llms.txt·JSON-LD), `ydlee@krsys.net` · `02-1544-7668` 유지, `PANCK` → `판크(PANC)`. 푸터 사업자 정보 줄에 **내 계정 · 계정 삭제·개인정보 문의**(`cloud.aidodo.kr/account/`) 추가.
- **404**: 브랜드 `404.html` 신설 — 홈·수수료 계산·도입 문의, 약관·개인정보·사업자 정보, `ydlee@krsys.net`·`02-1544-7668`. 라이브 없는 주소가 **HTTP 404 + 브랜드 페이지**로 응답(이전 GitHub 기본 404 9,379B → 교체).
- **모바일 라벨·넘침**: 공통 위젯 shadow root에 사이트별 스타일 주입(`:host([data-aidodo-site='pay'])`)으로 **430px 이하에서도 `로그인` 글자 라벨** 유지(390 실측 표시). EN 헤더 메뉴 축약(Fees·x402·Entities)과 ≤1120px 내비 숨김, ≤640px 계산기 탭 줄바꿈으로 **KO/EN 1440·1280·1120·1024·900·390 전부 가로 넘침 0px**(기존 EN 1440 110px·390 3px·1024 77px → 0).
- **EN 사전**: 신규 키 40여 개(`plain*`·`cb*`·`lConsent`·`lReply`·`bizAccount`·`errConsent`) 영문 추가 — `data-i18n` 키 누락 0.
- **검증(라이브 43/43)**: KO/EN 1440·390에서 `#plain` 6개 용어·국내/글로벌 기준·`#costBox` 4개 항목 노출, B2B 계산기($250)·초소액 계산기($3,781) 정상, 동의 미체크 접수 차단, Gmail 0건, 콘솔 에러 0, 가로 넘침 0. 404 경로 HTTP 404 확인.
- **자산**: `pay-en.js`·`pay.js` `?v=20261213q1`, `pay.css` 동일 페이지 캐시 갱신. 스크린샷 `screenshots/qa-2026-12-13/`.
- 엔진·`assets/fees.json`은 변경 없음(이 환경에 node가 없어 `npm test`는 실행하지 못함).

---

## 로그인 회원 인보이스·정산 바로가기 (2026-12-12)

- `pay.aidodo.kr` 로그인 상태에서만 상단에 **「내 인보이스 확인」·「정산 계좌 확인」** 카드(`data-aidodo-member-only`) → `cloud.aidodo.kr/account/?tab=invoices|settlement`.
- 공통 위젯 "내 공간" = **내 인보이스**, 추가 바로가기 정산 계좌·포인트 지갑 / 폼(`f_name`·`f_email`·`f_company`) 자동 채움 / 위젯 `?v=20261212w2`.
- 검증: 로그인 후 카드 노출·문의 폼 3칸 프리필(이름·이메일·회사), 1440·390 콘솔 에러 0·가로 넘침 0.

---


## 결과

- **라이브**: https://pay.aidodo.kr/ — HTTP 200 (HTTPS), `http://` → 301 → `https://`
- **저장소**: `bitcard1-art/pay-aidodo` (Public) · GitHub Pages `main` / 루트
- **도메인**: `pay.aidodo.kr` CNAME → `bitcard1-art.github.io` (사용자 uhost 등록) · Pages Custom domain `pay.aidodo.kr` · Enforce HTTPS 켬
- **엔진**: `work/pay-aidodo/engine` — `npm test` **102개 전부 통과** (Node 20, 외부 의존성 0)

## 사이트 구성 (KO/EN 동시)

| 섹션 | 내용 |
|---|---|
| 히어로 | "돈은 우리가 보관하지 않습니다" — 비수탁 포지셔닝, KR·HK·PPR 3줄 요약 |
| 법적 지위 밴드 | VASP·PG·외국환업자 아님, 국내 수취인 스테이블코인 미제공 |
| 구조 | 인보이스 → 라우팅 → 파트너 정산 → 웹훅·TRACE·승인 4단계 |
| 수수료 시뮬레이터 | $1,000~$500,000, 결제자·수취인 관할·수단 선택 → 엔진과 같은 규칙으로 경로·비용·절감액 계산 |
| 라우팅 표 | 3개 정상 경로 + KR_DIRECT_CRYPTO_BLOCKED / STABLECOIN_JURISDICTION_REVIEW 차단 2행 |
| 듀얼 엔티티 | KR 법인 / HK 법인(글로벌 허브) 역할 분리 |
| 컴플라이언스 | 하는 일 4 / 하지 않는 일 4, 법령별 처리 표(외환법 2026-12-03, 특금법·전자금융거래법, GENIUS Act 2026-01-18, 홍콩) |
| 엔진 | 코드 예시 + 라우팅·웹훅·TRACE·PPR 4개 특징, "참조 구현·fail closed" 고지 |
| 연동 | aidodo.kr /pro/(40만~150만 원) · b2b.aidodo.kr(FOB·에스크로) · cloud(월 SaaS) · bpo(월 위탁 정산) |
| FAQ | 국내법인 스테이블코인 / 자금 보관 / USDC 결제 / 수수료 확정 여부 / AIDODO 이용료(0.5%) 청구 방식 |
| 문의 | `POST b2b-aidodo-api.onrender.com/api/rfq` (`vertical: "AIDODO Pay Orchestration"`), 판크 명함 카드, CORS 실패 시 메일 대체 |
| 푸터 | AIDODO 생태계 5개 사이트(aidodo·b2b·cloud·bpo·pay) |

- KO/EN: `data-i18n` 키 **266개** 전부 영문 사전 존재(누락 0). 전환 시 `<title>`·meta description·aria-label도 교체.
- 자산: `robots.txt`·`sitemap.xml`·`llms.txt`·JSON-LD(Organization + Service + FAQPage)·OG 이미지 모두 `https://pay.aidodo.kr/` 기준.

## 엔진 요약

```
engine/src/
  routing.js      스마트 라우팅 · KR_DIRECT_CRYPTO_BLOCKED · 엔티티 선택
  entities.js     KR / HK 정산 엔티티 정의
  fees.js         레일 카탈로그·수수료표(단일 기준) → assets/fees.json·fees-data.js 로 내보냄
  legal.js        법적 가드 상수·고지 문구(국·영문)
  intent.js       결제 인텐트 생성·검증
  guardrails.js   PPR(환불·수동정산 승인 필수, 일일 한도)
  webhook.js      HMAC-SHA256 서명 검증(300초 창)·이벤트 파싱
  trace.js        TRACE 해시 체인
  orchestrator.js 인텐트·웹훅·승인·환불 실행
  adapters/       domestic_bank · kr_pg · triplea · stripe · stripe_hk · airwallex · statrys · wire_bank
```

### 테스트 (94)

| 파일 | 검증 |
|---|---|
| `kr-guardrail.test.js` | KR 당사자 전 조합(관할4 × 수단7 × 엔티티3 × 통화3)에서 crypto 후보 0, stablecoin 요청 시 `KR_DIRECT_CRYPTO_BLOCKED` |
| `hk-entity.test.js` | HK 경유 USDC→USD, KR 지급인 차단, 국내 수취인 KR 고정, 엔티티 오류 거부 |
| `routing.test.js` | 국내/해외 바이어/해외↔해외/미확인 관할 라우팅 |
| `intent.test.js` | 금액·통화·플랫폼 검증, 수수료 계산, 멱등키 |
| `webhook.test.js` | 서명 위조·만료·중복·상태 역행 차단 |
| `guardrails.test.js` | 환불 대기→승인 1회 실행, 권한·반려, 일일 한도 보류 |
| `trace.test.js` | 해시 체인 변조 탐지 |
| `adapters.test.js` | sandbox 결정성, live fail closed, KR crypto 이중 차단 |
| `fees.test.js` / `sim.test.js` | 사이트 표·시뮬레이터가 엔진과 일치(전 관할·수단 대조) |

## 배포 커밋

`042b0ed` 사이트+엔진 최초 → `pay: email fallback…` → `pay: panc card contrast…` (main) → `5289177` 4개 사이트 역방향 연결 → `2ac2ffa` 0.5% 오케스트레이션 이용료 반영 → `70ab779` 테스트 수 94개 표기 → `61c3b00` x402 초소액 레일·계산기 탭 → `4612c4b` 문구·390px QA 하네스 → `bb5c895` 390px 헤더 잘림 수정 → `1907ebc` 사람 결제/AI 결제 구분 → `7a1cc9d` 레일 라벨 축약

## 검증

| 항목 | 결과 |
|---|---|
| `https://pay.aidodo.kr/` | 200 |
| `http://pay.aidodo.kr/` | 301 → https |
| `assets/*` (css·js·sim·fees·og·사진) | 전부 200 |
| `robots.txt` / `sitemap.xml` / `llms.txt` | 200 |
| KO/EN | 266키 전부 대응, 전환 동작 확인 |
| 시뮬레이터 | US→KR $50,000 = 파트너 $750(1.5%) + AIDODO $250(0.5%) = 총 $1,000 · 절감 $1,000(−50%) / DE→US $100,000 stablecoin = 파트너 $1,100 + AIDODO $500 = 총 $1,600(1.6%) · 절감 $2,400(−60%) / KR 수취+stablecoin = 차단 안내 |
| 모바일 390px | iframe 하네스로 히어로·수수료 섹션 확인(가로 넘침 없음) 후 하네스 제거 |
| API POST | `201`, id `de444cdd-f470-4092-9720-34dba1e68add`, `stored:true`, `mail:{admin:true,confirmation:true}` → **테스트 행 삭제 완료**(조회 결과 `[]`) |

## 남은 한 가지 — 문의 폼 CORS

브라우저는 `Origin: https://pay.aidodo.kr`를 보내는데 Render `ALLOWED_ORIGINS`에 없어 preflight에 `Access-Control-Allow-Origin`이 없습니다(직접 OPTIONS 확인). 폼은 이 경우 **같은 내용을 메일로 보낼 수 있는 대체 링크**를 띄웁니다(스크린샷 09).

해결: Render `b2b-aidodo-api` 환경변수에 `https://pay.aidodo.kr` 추가 후 재배포.

```
ALLOWED_ORIGINS=https://b2b.aidodo.kr,https://aidodo.kr,https://cloud.aidodo.kr,https://bpo.aidodo.kr,https://bitcard1-art.github.io,https://pay.aidodo.kr
```

이 작업에서는 Render 대시보드 편집기가 스크립트 입력을 받지 않아 값을 바꾸지 못했고, Render API 키도 없었습니다(다른 값은 건드리지 않았습니다).

## AI 에이전트 초소액 결제(x402 · Circle Nanopayments) 반영 (2026-12-12)

B2B 월말 인보이스(0.5%) 구조는 그대로 두고, **AI 에이전트 전용 초소액 레일**을 두 번째 정산 레일로 추가했습니다. 상세 기록은 `docs/x402-micropayments.md`.

| 항목 | 반영 내용 |
|---|---|
| 용도 구분 | 사용자 지시(2026-12-12): x402는 매장에서 사람이 내는 결제가 아니라 **AI가 초 단위로 조회·API 호출할 때 건당 과금하는 AI 전용 결제**. `#x402` 리드·두 카드·비교표 「사용 주체」 열·KAMF 문구·FAQ·JSON-LD·llms.txt에 명시 |
| `#x402` 섹션 | 4단계 흐름, 카드(2.9% + $0.30) vs x402(월 1,000건 무료 → $0.001, 최소 $0.001) vs Circle Nanopayments(가스비 0, 최소 $0.000001) 비교표, 출처 링크, 가드레일 콜아웃, 6개 접점 카드 |
| 수수료 계산기 | 탭 `B2B 정산 (월말 0.5%)` / `AI 초소액 (x402)`. 초소액 탭: 단가 `$0.001~$1.00` × 월 `1,000~1,000,000`건, 레일(x402·Nanopayments·카드), 수취 주체(홍콩/국내) → 월 매출·레일 비용·0.5%(최소 $1)·정산액·카드 대비 절감·카드 최소 단가 |
| 엔진 | `MICROPAYMENT` 표(단일 기준) + `exportFeeTable().micropayments`, `assets/micro.js` 계산 모듈, `engine/test/micro.test.js` 8개 → **총 102개 통과** |
| 가드레일 | `KR_DIRECT_CRYPTO_BLOCKED` 유지 — 초소액 USDC 직접 수취는 홍콩 법인 해외 레일에서만. 국내 사업자는 카드·국내 PG·선불 충전 크레딧 + 월말 0.5% 정산 |
| 문서 | `llms.txt`(스펙·최소 금액·분기), `docs/x402-micropayments.md` |
| 390px 수정 | 기존 헤더 `도입 문의` 버튼이 13px 잘리던 문제 수정(`max-width:430px`), 하네스에서 `scrollWidth == clientWidth` 확인 |

검증(2026-12-12 07:05 ICT): `https://pay.aidodo.kr/` 200, `assets/micro.js`·`pay.js`·`pay.css`·`pay-en.js` 모두 200, KO/EN 키 376개 대응(누락 0), 계산기 기본값($0.02×200,000 x402, 홍콩) = 매출 $4,000 · 레일 $199 · AIDODO $20 · 정산 $3,781 · 카드 $60,116(성립 불가) · 절감 $59,897(−99.6%), 모바일 390×844 가로 넘침 0.

## AIDODO 오케스트레이션 SaaS 이용료 0.5% 반영 (2026-12-11)

대표 선택: **0.5% 표준형 — 고객 총 1.5~2.0%(기존 절반 이하), 1억당 50만 원 수익**. 파트너 원가 위에 AIDODO 이용료를 **별도 줄**로 표시하고, 자금에서 차감하지 않고 월말 인보이스로 청구하는 비수탁 구조를 명시했습니다.

| 항목 | 반영 내용 |
|---|---|
| 수수료 계산기 | `파트너 원가` / `AIDODO 오케스트레이션 이용료 (0.5%)` / `총 비용 (파트너 + AIDODO)` 3줄 분리. 실제 수령액은 **파트너 원가 + AIDODO 이용료 차감 후**로 변경. 요율 표기는 `2% (파트너 1.5% + AIDODO 0.5%)` |
| 청구 문구(법적 안전) | "AIDODO Pay는 자금에서 직접 수수료를 공제(차감)하지 않으며, 정산 완료 건 기준으로 **월말 SaaS 오케스트레이션 이용료(0.5%) 인보이스를 별도 발행·청구**합니다" — 계산기 하단 + FAQ |
| 라우팅 표 | 국내 0.5~2.7% · 해외 바이어→국내 `2.0% (파트너 1.5% + AIDODO 0.5%) / 1.4% + $30` · 해외↔해외 1.35~4.0% |
| FAQ | 5번째 항목 「AIDODO Pay 이용료(0.5%)는 어떻게 청구되나요?」 추가(KO/EN), 제목 「먼저 확인하는 다섯 가지」 |
| 엔진 | `ORCHESTRATION_FEE`(50bp·monthly_invoice), `quoteFee`가 `partnerFeeMinor`·`orchestrationFeeMinor`·`totalFeeMinor`·`totalRatePct` 반환. 인텐트 응답 `fee.orchestration_fee_bps: 50`, `fee.aidodo_saas_fee_rate: 0.005`, `fee.allInMinor`, `netAfterAllFeesMinor` |
| llms.txt | 요금 구조 절 신설(이용료 0.5%·청구 방식·파트너 원가·총비용 1.5~2.0%·엔진 필드) |

### 파트너 원가 재기준화 (고객 총가격은 유지)

Triple-A 정산 두 레일을 "파트너 원가"로 다시 잡았습니다. 기존 값은 AIDODO 마진이 섞인 고객가였습니다.

| 레일 | 기존 | 변경(파트너 원가) | 고객 총비용 |
|---|---|---|---|
| `partner_fiat_kr` (해외 바이어 → 원화 D+1) | 2.0% | **1.5%** | 2.0% (변동 없음) |
| `partner_fiat_global` (해외↔해외 Triple-A) | 1.8% | **1.5%** | 2.0% (+0.2%p) |

나머지 레일(Stripe HK 카드 3.5%, USDC→USD 1.1%, Airwallex 1.0%, Statrys 0.85%, T/T 0.9% + $30, 국내 0~2.2%)은 **파트너 원가로 그대로** 두고 0.5%를 더했습니다.

### 검증 (2026-12-11 23:03 ICT)

- `https://pay.aidodo.kr/` **HTTP 200**, `0.5%` 문자열 12회 노출(curl, 캐시 갱신 후)
- 브라우저: KO·EN 모두 계산기에서 US→KR $50,000 = 파트너 $750(1.5%) + AIDODO $250(0.5%) = **총 $1,000(2.0%)**, 절감 $1,000(−50.0%), 실제 수령 $49,000 표시 확인
- FAQ 5번째 항목 열림·본문 확인(KO/EN)
- `npm test` **94개 전부 통과** (Node 22, 신규 6개: 이용료 분리·청구 방식·총비용 밴드 1.5~2.0%·중간값 대비 절반 이하·요금표 내보내기·인텐트 응답 필드)
- 스크린샷: `screenshots/04-fee-05pct.png`

## 스크린샷 (`screenshots/`)

01 KO 히어로 · 02 KO 수수료(해외 바이어→국내) · 03 KO 수수료(HK 스테이블코인) · 04 KO 수수료(국내 수취 차단) · 05 KO 라우팅 표 · 06 KO 듀얼 엔티티 · 07 KO 컴플라이언스 · 08 KO 문의·판크 카드 · 09 KO 문의 CORS 대체 안내 · 10 EN 히어로 · 11 EN 수수료 · 12 모바일 390px
13~17 기존 4개 사이트의 생태계 밴드·정산 안내 역방향 연결(2026-12-11): 13 aidodo.kr KO · 14 b2b.aidodo.kr EN · 15 cloud.aidodo.kr EN · 16 bpo.aidodo.kr KO · 17 cloud 요금 안내의 결제·정산 줄
18~26 AI 초소액(x402) 반영(2026-12-12): 18 데스크톱 KO 계산기 x402 탭 · 19 데스크톱 KO x402 섹션(사람/AI 구분) · 20 데스크톱 KO 비교표(사용 주체) · 21 데스크톱 KO 6개 접점 · 22 데스크톱 EN x402 섹션 · 23~26 모바일 390×844(히어로·계산기 입력·계산 결과·사람/AI 구분 카드)

## 역방향 연결 — 기존 4개 사이트 → pay.aidodo.kr (2026-12-11)

pay.aidodo.kr 푸터가 4개 사이트를 잇고 있던 것과 반대로, 기존 4개 사이트(5개 배포 타겟)에 AIDODO Pay 카드를 추가하고 푸시·라이브 검증까지 마쳤습니다.

| 저장소 | 반영 위치 | 커밋 |
|---|---|---|
| `bitcard1-art/aidodo-lino` (aidodo.kr) | `index.html`·`en/index.html`·`pro/index.html` 생태계 밴드, `/pro/` 거래 조건의 「금액과 세금계산서」에 결제·정산 연결 1줄, `b2b/` 미러 동기화, `llms.txt` | `9633b44` |
| `bitcard1-art/b2b-aidodo` (b2b.aidodo.kr) | `build_pages.py`의 `ECO_SITES`(허브·7개 업종 전용관·가이드 공통 생성), `index.html` 허브, `assets/b2b.css` 5장 그리드, `llms.txt` | `cfcc144` |
| `bitcard1-art/kr-ax-cloud` (cloud.aidodo.kr) | `index.html` 생태계 밴드 + 도입 패키지 안내 해외 인보이스 결제·정산 줄, `assets/ax-en.js`, `assets/ax.css`, `llms.txt` | `2f935da` |
| `bitcard1-art/outsourcing-aidodo` (bpo.aidodo.kr) | `index.html` 생태계 밴드 + 위탁 정산 안내(`mkGlobal`) 줄, `assets/oss-en.js`, `assets/oss.css`, `llms.txt` | `a07a4b1` |

- 카드 문구: KO 「AIDODO Pay · 비수탁 글로벌 결제·정산 / 비수탁 결제 오케스트레이션 — 한국·홍콩 두 정산 엔티티」, EN 「AIDODO Pay · Non-Custodial Global Settlement / Non-custodial payment orchestration — Korea and Hong Kong settlement entities」
- 그리드: 4열 → **5열**(1100px 이하 3열, 720px 이하 2열, 560px 이하 1열) · 캐시 토큰 갱신(b2b.css `v=20261211o`, ax.css `v=20261211j`, oss.css `v=20261211e`, site.css `v=20261211a`)
- 라이브 검증(2026-12-11 22:47 ICT): `https://aidodo.kr/` · `/en/` · `/pro/` · `/b2b/` · `https://b2b.aidodo.kr/` · `/cosmetics/` · `/guide/` · `https://cloud.aidodo.kr/` · `https://bpo.aidodo.kr/` 모두 **HTTP 200**이며 `pay.aidodo.kr` 링크 노출 확인

## 2026-12-13 — AI 고객센터 임베드 챗봇 (cs.aidodo.kr)

- `index.html` 끝에 한 줄: `<script src="https://cs.aidodo.kr/widget.js" data-site="pay" defer></script>` — 우측 하단 「AI 상담」 → Pay 상담 AI(10) 인사 → 상담 접수·전체 화면(`https://cs.aidodo.kr/?site=pay`).
- 라이브 검증(Playwright 1440×900 · 390×844): 위젯 노출·전담 에이전트 인사말·콘솔 에러 0·페이지 오류 0·가로 넘침 0px(`scrollWidth == innerWidth`).
- 스크린샷: `work/cs-aidodo/.qa/embed8/pay-*.png`

## 2026-12-20 — 검수 지적 5건 전량 수정

| # | 지적 | 반영 |
|---|---|---|
| 1 | 5개국어(ko/en/ja/zh/vi) 확장 | `assets/pay-ja.js`·`pay-zh.js`(繁體中文, 台灣)·`pay-vi.js` 신설, 960개 키를 4개 언어(ko 원문 + en/ja/zh/vi)로 번역(= 전 화면 `data-i18n`·시뮬레이터·가드레일·payhub·피클 모달·하단 공식 정보 포함). 언어 선택 `日本語 (JA)`·`繁體中文 (ZH)`·`Tiếng Việt (VI)` 추가, `?lang=ja|zh|vi`·localStorage·hreflang(`ja`·`zh-Hant`·`vi`) 반영. `guardrails.js`·`payhub.js`·`pay-pickle.js` 동적 사전도 5개국어로 확장. |
| 2 | 센트비(SentBe) 등 송금 파트너 현재형 | `#remittance` 카드 3개(SentBe·Hanpass·GME Remit) 제목·설명을 "예정 파트너 후보 · 1순위(협의 예정)"·"법인 설립 후 정식 제휴를 협의할 예정"·"계약 완료 파트너는 현재 0곳"으로 수정. `#payhub` 송금 카드(`hubAx2bp`·`hubKamfS3p`)도 같은 표현으로 통일. |
| 3 | 플로팅 AI 버튼이 도입 문의·푸터 고지 가림 | cs 위젯에 `data-mobile-fab="hide"` 적용 — 모바일(≤768px)에서는 플로팅 버튼을 숨기고 본문 「💬 AI 상담」 버튼(`data-cs-open`, 도입 문의 하단·푸터)으로 열도록 변경. 데스크톱은 `.aidodo-official` 하단 여백 104px 확보로 페이지 끝에서도 고지 문구가 버튼 위로 올라오게 함. |
| 4 | 절대 표현("한 푼도 출금할 수 없습니다" 등) | `grSplitLead`·`grTrTitle`·`grTrV2`·`grTrIdle`·`grBucketsNote`·`grScope8`·`hubAx3c` 및 `guardrails.js`의 `trIdle`·`trBlocked`·`PLATFORM_FREEZE`를 "정책 엔진상 에이전트의 임의 출금 요청을 차단하도록 설계돼 있습니다" 같은 설계·정책 설명으로 순화. |
| 5 | 한국·홍콩 법인 상태 모호성 | "주식회사 AIDODO는 아직 설립 전"을 명시하고, 한국 AIDODO 법인은 "설립 준비 중 · 12월 30일 세무사 미팅 예정", 홍콩 법인은 "설립 검토 · 설립 후 적용 예정"으로 히어로·정산 엔티티·파트너표·컴플라이언스·문의 선택지·푸터·JSON-LD·llms에서 일괄 통일. |

- 검증: 로컬 Playwright 1440×900·390×844 × 5개국어 — 콘솔 페이지 오류 0, 가로 넘침 0px, 비한국어 페이지 한글 잔존 0(공식 법인명 제외), 모바일 플로팅 버튼 숨김 + 본문 AI 상담 버튼으로 채팅 패널 열림 확인, 데스크톱 도입 문의~푸터 전 구간 스크롤 스윕에서 플로팅 버튼 겹침 0건.
- 회귀 테스트: `test/site-copy.test.js`에 검수 5건 테스트 6개 추가.
- 배포: 커밋 `7106951` → `origin/main` 푸시, `https://pay.aidodo.kr/` 라이브 반영 확인(play-ja/zh/vi.js HTTP 200 · last-modified 2026-12-20 11:21 GMT).
- 라이브 Playwright 검증(2026-12-20): 1440×900·390×844 × ko/en/ja/zh/vi 전 10케이스 통과 — 가로 넘침 0px, 페이지·콘솔 오류 0, 금지 절대 표현 0, 데스크톱 도입 문의~푸터 스크롤 스윕 겹침 0건(푸터 고지 여유 61px), 모바일 본문 AI 상담 버튼으로 채팅 패널 열림. 스크린샷 `downloads/pay-review-20261220/{d,m}/` 70장.
- 도도 광장 TRACE 기록: **TRACE-420** (기술·인프라 본부 · 협조 결제·정산/CS).
- 자동 테스트(Node 22): 사이트 `node --test test/*.test.js` **27/27 통과**, 엔진 `npm test` **137/137 통과**.
