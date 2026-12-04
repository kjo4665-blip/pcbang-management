// 설치 가능한 앱(PWA)용 최소 서비스 워커: 항상 네트워크 우선이라 최신 화면을 그대로 보여줍니다.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
