// 설치 가능한 앱(PWA) + 푸시 알림 수신. 화면은 항상 네트워크 우선이라 최신 버전을 그대로 보여줍니다.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
// 매장 이름이 있으면 큰 배너 그림을 그 이름으로 직접 그립니다 (실패하면 기본 배너 사용).
async function makeBanner(name) {
  try {
    const W = 1024, H = 512;
    const c = new OffscreenCanvas(W, H), g = c.getContext("2d");
    const F = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",sans-serif';
    g.fillStyle = "#f5a600"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#fff7ec";
    const x = 28, y = 28, w = W - 56, h = H - 56, r = 36;
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill();
    g.textAlign = "center"; g.textBaseline = "middle";
    let size = 110;
    g.fillStyle = "#4a2b0f";
    do { g.font = "800 " + size + "px " + F; size -= 4; } while (g.measureText(name).width > W - 140 && size > 28);
    g.fillText(name, W / 2, H / 2 - 20);
    g.fillStyle = "#e8541c"; g.font = "700 46px " + F;
    g.fillText("매장 알림", W / 2, H / 2 + 100);
    const blob = await c.convertToBlob({ type: "image/png" });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return "data:image/png;base64," + btoa(bin);
  } catch (err) { return null; }
}
self.addEventListener("push", (e) => {
  let d = { title: "까치산 관리", body: "" };
  try { d = Object.assign(d, e.data.json()); } catch (err) {}
  e.waitUntil((async () => {
    const name = String(d.store || "").trim();
    const img = (name && await makeBanner(name)) || "assets/push-banner.png";
    await self.registration.showNotification(d.title, { body: d.body, icon: "assets/logo.svg", badge: "assets/logo.svg", vibrate: [400, 150, 400, 150, 700], silent: false, renotify: true, requireInteraction: true, image: img, tag: d.title + d.body, data: { url: d.url || "" } });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.url) || "";
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => {
    if (cs.length) { cs[0].focus(); if (hash) cs[0].postMessage({ type: "go", hash }); return; }
    return self.clients.openWindow("./" + hash);
  }));
});
