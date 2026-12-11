// 새 버전 알림 + 자동 새로고침: 앱을 열어 둔 채로 새 기능이 올라오면 위쪽에 "새로고침" 안내를 띄우고,
// 30초마다 확인해서 새 버전을 알아보면 5초 카운트다운 뒤 스스로 새로고침합니다. (쓰던 글이 남아 있거나 카운터 큰 알림이 떠 있으면 그동안은 기다려요)
(function () {
  const sig = (html) => [...String(html).matchAll(/(?:src|href)="[^"]*\?v=(\d+)"/g)].map((m) => m[1]).join(",");
  let mine = "";   // 페이지가 다 읽힌 뒤에 계산 (이 파일 뒤에 오는 스크립트도 포함해야 같은 번호로 비교됨)
  const setMine = () => { mine = sig(document.documentElement.outerHTML); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setMine); else setMine();
  const AUTO_MS = 30 * 60000, IDLE_MS = 3 * 60000;
  let shown = false, lastAct = Date.now();
  const typed = new Set();   // 사람이 글을 쓴 입력칸들

  ["pointerdown", "keydown", "wheel", "touchstart", "mousemove"].forEach((ev) => document.addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
  document.addEventListener("input", (e) => { const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) typed.add(t); }, true);
  const hasUnsaved = () => { for (const t of [...typed]) { if (!t.isConnected) { typed.delete(t); continue; } if (t.type === "checkbox" || t.type === "radio" || t.tagName === "SELECT") continue; if (String(t.value || "").trim() !== "") return true; } return false; };

  async function check(force) {
    if (shown) return;
    try {
      const r = await fetch(location.pathname + "?_=" + Date.now(), { cache: "no-store" });
      if (!r.ok) return;
      const now = sig(await r.text());
      if (now && mine && now !== mine) show();
    } catch (e) {}
  }
  const blocked = () => hasUnsaved() || !!document.querySelector(".ctr-alert");
  function show() {
    shown = true;
    const d = document.createElement("div");
    d.className = "upd-bar";
    d.innerHTML = '🔄 새 버전이 올라왔어요. <span class="ub-t"></span> <button type="button" class="btn small primary">지금 새로고침</button>';
    d.querySelector("button").addEventListener("click", () => location.reload());
    document.body.prepend(d);
    let n = 5; const t = d.querySelector(".ub-t");
    const tick = () => {
      if (blocked()) { t.textContent = "쓰던 내용이 있어서 기다리는 중이에요."; return setTimeout(tick, 2000); }
      if (n <= 0) return location.reload();
      t.textContent = n + "초 뒤 자동으로 새로고침해요."; n--; setTimeout(tick, 1000);
    };
    tick();
  }
  setInterval(check, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(check, 1000); });
  setTimeout(check, 8000);
})();
