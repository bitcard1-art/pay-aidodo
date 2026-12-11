# AIDODO Pay — pay.aidodo.kr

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
npm test          # 94 tests
npm run demo      # 선택: 샌드박스 시나리오 출력
```

핵심 규칙:

- `payeeRegion` 또는 `payerRegion` 이 **KR** 이면 crypto 레일은 후보에 오르지 않는다
  (`KR_DIRECT_CRYPTO_BLOCKED`). 선호가 stablecoin 이어도 예외 없음.
- 국내 수취인은 `entity` 요청과 무관하게 **KR 엔티티**로 고정.
- 그 밖의 해외 거래는 **HK 엔티티**(Stripe Hong Kong·Airwallex·Statrys)가 정산.
- 해외↔해외라도 수취 관할이 US·HK 가 아니고 파트너 검토(`stablecoinJurisdictionVerified`)가
  없으면 crypto 를 열지 않는다 (`STABLECOIN_JURISDICTION_REVIEW`).
- 환불·수동 정산은 `awaiting_approval` → 사람 승인 1회 실행.
- 일일 한도 초과는 `held_for_review`.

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
