// 브라우저용 정책 엔진 재수출.
// 단일 기준은 engine/src/agentGuardrails.js 이며, 이 파일은 브라우저(ES 모듈)에서 같은 코드를 쓴다.
// (Node 전용 API가 없어 페이지에서도 그대로 동작한다. engine 테스트가 같은 파일을 검증한다.)
export * from "../engine/src/agentGuardrails.js";
