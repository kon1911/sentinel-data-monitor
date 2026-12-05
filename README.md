# SENTINEL FX
원화 기준 5개 통화의 합성 시연, 공식 장애 재생, 실제 환율 조회 및 읽기 전용 검증 센터입니다. JPY는 100엔당 원화를 표시합니다.

## 로컬 실행 및 검증
Node.js 24에서 별도 패키지 설치 없이 실행할 수 있습니다.

    node scripts/serve-fx.mjs
    node --test tests/*.test.mjs
    node scripts/check-reference.mjs

로컬 서버의 /sentinel-data-monitor/ 경로에서 정적 배포와 같은 화면을 확인할 수 있습니다. 배포 파일은 다음 명령으로 docs에 생성합니다.

    node scripts/build-pages.mjs docs

## 데이터
DEMO의 30일 시계열과 테스트 입력은 합성 값입니다. FIXTURE는 official-assets의 공개 평가 자료를 사용합니다. LIVE는 사용자가 버튼을 누를 때 ExchangeRate-API에 접속하고 검산에 필요한 통화만 해당 브라우저에 저장합니다. 출처는 [Rates By Exchange Rate API](https://www.exchangerate-api.com)입니다. 시크릿 창을 닫으면 그 세션의 기록은 사라질 수 있습니다.
