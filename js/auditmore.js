// 재고조사 화면: 자주 안 쓰는 버튼(설치하기·내 폰에서 조사·시트 열기·시트 갱신·조사 기록)을 「⋯ 더보기」 안으로 모읍니다.
(function () {
  const IDS = ["btn-install", "btn-myphone", "btn-sheetopen", "btn-sheetsync", "btn-auditlog"];
  function mount() {
    const head = document.querySelector("#sv-list .card-head"), a = document.getElementById("btn-stock-audit");
    if (!head || !a) return;
    let box = document.getElementById("audit-more");
    if (!box) {
      box = document.createElement("span"); box.id = "audit-more"; box.hidden = a.hidden;
      box.innerHTML = '<button type="button" class="btn" id="audit-more-btn">⋯ 더보기 ▾</button><div id="audit-more-panel" hidden></div>';
      head.appendChild(box);
      box.querySelector("#audit-more-btn").addEventListener("click", (e) => { e.stopPropagation(); const p = box.querySelector("#audit-more-panel"); p.hidden = !p.hidden; e.currentTarget.textContent = p.hidden ? "⋯ 더보기 ▾" : "⋯ 더보기 ▴"; });
      document.addEventListener("click", (e) => { if (!e.target.closest("#audit-more")) { const p = box.querySelector("#audit-more-panel"); if (p && !p.hidden) { p.hidden = true; box.querySelector("#audit-more-btn").textContent = "⋯ 더보기 ▾"; } } });
      new MutationObserver(() => { box.hidden = a.hidden; }).observe(a, { attributes: true, attributeFilter: ["hidden"] });
    }
    const panel = box.querySelector("#audit-more-panel");
    IDS.forEach((id) => { const b = document.getElementById(id); if (b && b.parentNode !== panel) panel.appendChild(b); });
  }
  mount(); new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
})();
