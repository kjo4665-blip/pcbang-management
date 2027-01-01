// C(그린)·D(퍼플) 스타일의 PC 가로메뉴: 윗줄은 메뉴 묶음, 아랫줄은 고른 묶음의 메뉴.
// 메뉴 버튼은 그대로 쓰고 보이기/숨기기만 바꿔서, 알림 숫자·권한·잠금 동작은 A/B와 같습니다.
(function () {
  const nav = document.getElementById("tabs"); if (!nav) return;
  const wide = window.matchMedia("(min-width: 1100px)");
  const order = (e) => Number(e.style.getPropertyValue("--o")) || 0;
  const br = document.createElement("i"); br.className = "skin-br"; nav.appendChild(br);
  // 묶음 이름 앞 아이콘 (CSS 가 data-ic 를 그려 줍니다)
  const ICONS = { "홈·소통": "🏠", "매장운영": "🏪", "재고·구매": "📦", "정산": "💰", "원가·레시피": "🍳", "매장관리": "🛠️" };
  nav.querySelectorAll(".tab-grp").forEach((g) => { g.dataset.ic = ICONS[g.textContent.replace(/\s/g, "")] || "📁"; });
  let open = null, lastTab = "";
  function paint() {
    const on = !!document.body.dataset.skin && wide.matches && !document.body.classList.contains("pc-normal") && !nav.classList.contains("ml-on");
    const grps = [...nav.querySelectorAll(".tab-grp")];
    const tabs = [...nav.querySelectorAll(".tab")];
    // 메뉴 순서는 사용자가 바꿔 저장할 수 있어서, 번호 범위가 아니라 "바로 앞의 묶음 제목"으로 묶음을 정합니다
    const member = new Map(); let head = null;
    [...grps, ...tabs].sort((a, b) => order(a) - order(b)).forEach((e) => { if (e.classList.contains("tab-grp")) head = e; else member.set(e, order(e) >= 500 ? null : head); });
    const groupOf = (t) => member.get(t) || null;
    const active = tabs.find((t) => t.classList.contains("is-active"));
    const key = active ? active.dataset.tab || active.dataset.copy || "" : "";
    if (key !== lastTab) { lastTab = key; open = active ? groupOf(active) : null; }   // 다른 화면으로 가면 그 묶음을 펼침
    tabs.forEach((t) => {
      const g = groupOf(t);
      t.classList.toggle("skin-sub", on && !!g);
      t.classList.toggle("skin-off", on && !!g && g !== open);
    });
    grps.forEach((g) => {
      const mine = tabs.filter((t) => groupOf(t) === g);
      const usable = mine.filter((t) => { if (t.hidden) return false; const off = t.classList.contains("skin-off"); if (off) t.classList.remove("skin-off"); const show = getComputedStyle(t).display !== "none"; if (off) t.classList.add("skin-off"); return show; });
      g.classList.toggle("skin-none", on && !usable.length);
      g.classList.toggle("skin-open", on && g === open);
      g.classList.toggle("skin-dot", on && g !== open && usable.some((t) => t.querySelector(".tb:not([hidden])")));
    });
  }
  // 보이기 검사를 하면서 클래스를 잠깐 바꾸므로, 그동안은 감시를 끊습니다.
  const mo = new MutationObserver(() => run());
  const watch = () => {
    mo.observe(nav, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden", "style"] });
    mo.observe(document.body, { attributes: true, attributeFilter: ["class", "data-skin"] });
  };
  function run() { mo.disconnect(); paint(); watch(); }
  nav.addEventListener("click", (e) => {
    const g = e.target.closest(".tab-grp");
    if (!g || !document.body.dataset.skin || !wide.matches) return;
    open = g; run();
    const s = nav.querySelector('.tab[data-tab="stock"]');   // 「재고·구매」를 누르면 「재고」를 바로 보여줌
    if (s && !s.hidden && !s.classList.contains("ml-locked") && s.classList.contains("skin-sub") && !s.classList.contains("skin-off")) s.click();
  });
  wide.addEventListener("change", run);
  window.addEventListener("skinchange", run);
  run();
})();
