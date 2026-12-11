# pay.aidodo.kr 도메인 연결 (CNAME · Pages · HTTPS · CORS)

기준일 2026-12-11. 사용자가 uhost DNS에 `pay.aidodo.kr` CNAME을 등록했습니다.

## 1. 저장소

- `CNAME` 파일 내용: `pay.aidodo.kr` (저장소 루트, 커밋·푸시 완료)
- GitHub Pages: `main` / 루트, Custom domain `pay.aidodo.kr`, Enforce HTTPS 켬
- `bitcard1-art.github.io/pay-aidodo/` 는 커스텀 도메인 설정 후 `https://pay.aidodo.kr/` 로 301

## 2. DNS (uhost)

| 타입 | 호스트 | 값 | TTL |
|---|---|---|---|
| CNAME | `pay` | `bitcard1-art.github.io` | 기본 |

- apex(`aidodo.kr`)가 아니라 서브도메인이므로 CNAME으로 충분합니다.
- A 레코드(185.199.108~111.153)를 함께 두면 안 됩니다. CNAME과 충돌합니다.

## 3. API CORS

문의 폼은 `https://b2b-aidodo-api.onrender.com/api/rfq` 로 전송합니다. 브라우저가
`Origin: https://pay.aidodo.kr` 를 보내므로 Render 환경변수에 추가해야 합니다.

```
ALLOWED_ORIGINS=https://b2b.aidodo.kr,https://aidodo.kr,https://cloud.aidodo.kr,https://bpo.aidodo.kr,https://bitcard1-art.github.io,https://pay.aidodo.kr
```

저장 후 재배포 → `GET /health` 의 `corsOrigins` 에 `https://pay.aidodo.kr` 가 보이면 완료.

## 4. 확인 명령

```
curl -sI https://pay.aidodo.kr/ | head -5          # 200
curl -sI http://pay.aidodo.kr/ | head -5           # 301 → https
curl -s https://pay.aidodo.kr/robots.txt
curl -s https://pay.aidodo.kr/llms.txt | head -3
curl -s https://b2b-aidodo-api.onrender.com/health  # corsOrigins 확인
```

## 5. 나중에 도메인을 바꿀 때

`CNAME` 파일, Pages Custom domain, DNS, API `ALLOWED_ORIGINS`, canonical·OG·sitemap·robots·llms.txt
일곱 곳을 함께 바꿉니다. 하나만 바뀌면 검색·폼 전송이 조용히 깨집니다.
