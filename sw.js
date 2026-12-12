// 설치 가능한 앱(PWA) + 푸시 알림 수신. 화면은 항상 네트워크 우선이라 최신 버전을 그대로 보여줍니다.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(Promise.all([self.clients.claim(), caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("pcb-static-") && k !== CACHE).map((k) => caches.delete(k))))])));
// 재방문을 빠르게: 버전 번호(?v=)가 붙은 화면 파일과 CDN 도구는 한 번 받으면 저장해 두고 씁니다(버전이 바뀌면 새 주소라 자동으로 새로 받음).
// 화면(HTML)과 서버 통신은 항상 네트워크 우선이라 최신 내용이 그대로 보입니다.
const CACHE = "pcb-static-v1";
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  const sameVersioned = u.origin === self.location.origin && /\.(js|css)$/.test(u.pathname) && u.searchParams.has("v");
  const pinnedCdn = u.hostname === "cdn.jsdelivr.net" && /@\d+\.\d+\.\d+/.test(u.pathname);
  if (!sameVersioned && !pinnedCdn) return;   // 나머지는 브라우저 기본 동작(네트워크)
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(r);
    if (hit) return hit;
    const res = await fetch(r);
    if (res && res.ok) c.put(r, res.clone()).catch(() => {});
    return res;
  }));
});
// 매장 이름이 있으면 큰 배너 그림을 그 이름으로 직접 그립니다 (실패하면 기본 배너 사용).
async function makeBanner(name) {
  try {
    // 알림창에서 너무 크게 보이지 않도록 납작한 띠 모양(약 3.6:1)으로 그립니다.
    const W = 1024, H = 288;
    const c = new OffscreenCanvas(W, H), g = c.getContext("2d");
    const F = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",sans-serif';
    g.fillStyle = "#f5a600"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#fff7ec";
    const x = 18, y = 18, w = W - 36, h = H - 36, r = 28;
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill();
    g.textAlign = "center"; g.textBaseline = "middle";
    let size = 84;
    g.fillStyle = "#4a2b0f";
    do { g.font = "800 " + size + "px " + F; size -= 4; } while (g.measureText(name).width > W - 120 && size > 28);
    g.fillText(name, W / 2, H / 2 - 24);
    g.fillStyle = "#e8541c"; g.font = "700 38px " + F;
    g.fillText("매장 알림", W / 2, H / 2 + 62);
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
    // PC에서는 채팅 알림창(💬)을 한 번 띄운 뒤 10분 동안은 새로 띄우지 않음 (폰은 그대로)
    if (/💬/.test(d.title || "") && !/Mobi|Android|iPhone|iPad/i.test(self.navigator.userAgent || "")) {
      try {
        const c = await caches.open("pcb-meta"), k = new Request("/__chat_last__");
        const r = await c.match(k), last = r ? Number(await r.text()) : 0;
        if (Date.now() - last < 600000) {
          const vis = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).some((w) => w.visibilityState === "visible");
          if (!vis) { await self.registration.showNotification("까치산 관리", { silent: true, tag: "chat-quiet" }); setTimeout(() => self.registration.getNotifications({ tag: "chat-quiet" }).then((l) => l.forEach((n) => n.close())), 300); }
          return;
        }
        await c.put(k, new Response(String(Date.now())));
      } catch (err) {}
    }
    const name = String(d.store || "").trim();
    const img = (name && await makeBanner(name)) || "assets/push-banner.png";
    await self.registration.showNotification(d.title, { body: d.body, icon: "assets/logo.svg", badge: "assets/logo.svg", vibrate: [400, 150, 400, 150, 700], silent: false, renotify: true, requireInteraction: true, image: img, tag: d.title + d.body, data: { url: d.url || "", storeId: d.storeId || "" } });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.url) || "";
  const store = (e.notification.data && e.notification.data.storeId) || "";
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => {
    if (cs.length) { cs[0].focus(); if (hash || store) cs[0].postMessage({ type: "go", hash, store }); return; }
    return self.clients.openWindow("./" + (store ? "?store=" + encodeURIComponent(store) : "") + hash);
  }));
});
