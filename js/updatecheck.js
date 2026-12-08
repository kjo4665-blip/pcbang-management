// 새 버전 알림 + 자동 새로고침: 앱을 열어 둔 채로 새 기능이 올라오면 위쪽에 "새로고침" 안내를 띄우고,
// 30분마다 확인해서 새 버전이 있고(1) 쓰던 글이 없고(2) 3분 넘게 아무도 만지지 않았고(3) 카운터 큰 알림이 떠 있지 않으면 스스로 새로고침합니다.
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
    if (shown || (document.hidden && !force)) return;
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
  async function autoTry() {
    await check(true);   // 숨겨진 창(최소화된 채팅창 등)도 확인
    if (!shown) return;
    if (Date.now() - lastAct < IDLE_MS) return;          // 누군가 쓰는 중
    if (hasUnsaved()) return;                             // 쓰던 글이 남아 있음
    if (document.querySelector(".ctr-alert")) return;     // 카운터 메시지 알림이 떠 있음
    location.reload();
  }
  setInterval(check, 120000);
  setInterval(autoTry, AUTO_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(check, 1500); });
  setTimeout(check, 20000);
})();
