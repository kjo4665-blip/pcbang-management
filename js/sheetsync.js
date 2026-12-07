/* 재고조사표 구글 시트: 열기 / 앱 → 시트 갱신 */
(function () {
  const SHEET_URL = "https://docs.google.com/spreadsheets/d/1QdcaOT8XMYb0CEAXgXpj_zFSXbMbWaUemKkOYYd1wc0/edit";
  const SYNC_URL = "https://script.google.com/macros/s/AKfycbxnIctS2u7ANX5cHNHnUgbKwblphYyWOddDz4s-8zT4tNOjPRjx3EwPgy3cdexlqlun0Q/exec?key=a9eb86b95d5928fde1178082";
  let busy = false;
  function note(msg, ok) {
    let t = document.getElementById("sheetsync-toast");
    if (!t) { t = document.createElement("div"); t.id = "sheetsync-toast"; t.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;padding:10px 16px;border-radius:10px;color:#fff;font-weight:600;max-width:90vw;text-align:center"; document.body.appendChild(t); }
    t.style.background = ok ? "#2e7d32" : "#c62828"; t.textContent = msg; t.hidden = false;
    clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 5000);
  }
  async function sync(b) {
    if (busy) return; busy = true;
    const label = b.innerHTML; b.disabled = true; b.textContent = "갱신 중…";
    try {
      const r = await fetch(SYNC_URL, { redirect: "follow" });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "실패");
      note("시트 갱신 완료 (품목 " + j.items + "개)", true);
    } catch (e) { note("시트 갱신 실패: " + (e.message || e), false); }
    finally { b.disabled = false; b.innerHTML = label; busy = false; }
  }
  function mount() {
    const a = document.getElementById("btn-stock-audit");
    if (!a || document.getElementById("btn-sheetopen")) return;
    const mk = (id, text) => { const b = document.createElement("button"); b.id = id; b.type = "button"; b.className = "btn"; b.textContent = text; b.hidden = a.hidden; return b; };
    const o = mk("btn-sheetopen", "📊 시트 열기"), s = mk("btn-sheetsync", "🔄 시트 갱신");
    a.after(o); o.after(s);
    o.addEventListener("click", () => window.open(SHEET_URL, "_blank", "noopener"));
    s.addEventListener("click", () => sync(s));
    new MutationObserver(() => { o.hidden = s.hidden = a.hidden; }).observe(a, { attributes: true, attributeFilter: ["hidden"] });
  }
  mount(); new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
})();
