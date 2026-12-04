# pcbang-management

팝콘 PC CAFE 까치산점 관리 앱 (개인용). 재고, 출퇴근, 컴퓨터 유지보수, 시재 정산.

## 파일 구조
- `index.html` 화면 뼈대
- `css/style.css` 스타일 A / B / C (우측 상단 버튼으로 전환)
- `js/config.js` 매장 이름, 로고 경로, 기본 스타일 설정
- `js/app.js` 동작 코드
- `assets/` 로고 등 이미지

## 로고 바꾸기
`assets/` 폴더에 로고 파일을 넣고 `js/config.js`의 `logoSrc` 값을 그 파일 경로로 바꾸세요.

## 현재 상태
- 출퇴근 기록: 이 기기 브라우저에 저장 (DB 연결 전)
- 재고, 컴퓨터 유지보수, 시재 정산: 다음 단계에서 추가
