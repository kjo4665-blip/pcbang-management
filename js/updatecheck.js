// 새 버전 알림: 앱을 열어 둔 채로 새 기능이 올라오면 위쪽에 "새로고침" 안내를 띄웁니다 (옛 화면이 계속 남는 문제 방지)
(function () {
  const sig = (html) => [...String(html).matchAll(/(?:src|href)="[^"]*\?v=(\d+)"/g)].map((m) => m[1]).join(",");
  const mine = sig(document.documentElement.outerHTML);
  let shown = false;
  async function check() {
    if (shown || document.hidden) return;
    try {
      const r = await fetch(location.pathname + "?_=" + Date.now(), { cache: "no-store" });
      if (!r.ok) return;
      const now = sig(await r.text());
      if (now && mine && now !== mine) show();
    } catch (e) {}
  }
  function show() {
    shown = true;
    const d = document.createElement("div");
    d.className = "upd-bar";
    d.innerHTML = '🔄 새 버전이 올라왔어요. <button type="button" class="btn small primary">지금 새로고침</button>';
    d.querySelector("button").addEventListener("click", () => location.reload());
    document.body.prepend(d);
  }
  setInterval(check, 120000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(check, 1500); });
  setTimeout(check, 20000);
})();
