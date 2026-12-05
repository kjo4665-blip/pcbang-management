// 설치 가능한 앱(PWA) + 푸시 알림 수신. 화면은 항상 네트워크 우선이라 최신 버전을 그대로 보여줍니다.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
self.addEventListener("push", (e) => {
  let d = { title: "까치산 관리", body: "" };
  try { d = Object.assign(d, e.data.json()); } catch (err) {}
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, icon: "assets/logo.svg", badge: "assets/logo.svg", vibrate: [400, 150, 400, 150, 700], silent: false, renotify: true, requireInteraction: true, image: "assets/push-banner.png", tag: d.title + d.body }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => (cs.length ? cs[0].focus() : self.clients.openWindow("./"))));
});
