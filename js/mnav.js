// 폰 전용 아래 탭바 + 더보기 (PC는 그대로 왼쪽 메뉴)
(function () {
  const MQ = window.matchMedia("(max-width: 1099px)");
  const MAIN = [["home","홈","🏠"],["stock","재고","📦"],["chat","채팅","💬"],["schedule","일정","📅"]];
  const bar = document.createElement("div"); bar.id = "mnav";
  const sheet = document.createElement("div"); sheet.id = "mnav-sheet"; sheet.hidden = true;
  const back = document.createElement("div"); back.id = "mnav-back"; back.hidden = true;
  document.body.append(back, sheet, bar);
  const SHORT = { schedule: "일정" };
  const tabs = () => document.getElementById("tabs");
  const tabEl = n => document.querySelector('#tabs .tab[data-tab="' + n + '"]');
  const ok = el => el && !el.classList.contains("ml-locked") && getComputedStyle(el).display !== "none";
  const badge = el => { const b = el && el.querySelector(".tb"); return b && !b.hidden && b.textContent.trim() ? b.textContent.trim() : ""; };
  const close = () => { sheet.hidden = true; back.hidden = true; };
  function item(el, cls) {
    const b = document.createElement("button"); b.type = "button"; b.className = cls;
    const ic = el.querySelector(".ti"), lb = el.querySelector(".tl");
    b.innerHTML = '<span class="mi"></span><span class="ml"></span><span class="mb"></span>';
    b.children[0].textContent = ic ? ic.textContent : ""; b.children[1].textContent = (cls === "mn" && SHORT[el.dataset.tab]) || (lb ? lb.textContent : el.dataset.tab);
    const bd = badge(el); b.children[2].textContent = bd; if (!bd) b.children[2].hidden = true;
    if (el.classList.contains("is-active")) b.classList.add("on");
    b.onclick = () => { close(); el.click(); };
    return b;
  }
  function paint() {
    if (!MQ.matches || !tabs()) { if (document.body.classList.contains("has-mnav")) document.body.classList.remove("has-mnav"); return; }
    if (!document.body.classList.contains("has-mnav")) document.body.classList.add("has-mnav");
    const main = MAIN.map(m => m[0]), shown = MAIN.map(m => tabEl(m[0])).filter(ok);
    bar.textContent = ""; sheet.textContent = "";
    shown.forEach(el => bar.appendChild(item(el, "mn")));
    const rest = [...document.querySelectorAll("#tabs .tab")].filter(el => !main.includes(el.dataset.tab) && ok(el));
    const act = rest.some(el => el.classList.contains("is-active"));
    const more = document.createElement("button"); more.type = "button"; more.className = "mn" + (act ? " on" : "");
    more.innerHTML = '<span class="mi">☰</span><span class="ml">더보기</span>';
    const sum = rest.map(badge).filter(Boolean).length; if (sum) { const s = document.createElement("span"); s.className = "mb"; s.textContent = "N"; more.appendChild(s); }
    more.onclick = () => { const o = sheet.hidden; sheet.hidden = !o; back.hidden = !o; };
    if (rest.length) bar.appendChild(more);
    rest.forEach(el => sheet.appendChild(item(el, "ms")));
    if (rest.length) { sheet.appendChild(dButton()); sheet.appendChild(lookButton()); }
  }
  // 폰에는 위쪽 스타일 버튼(A~F)이 숨겨져 있어서, 여기서 F 를 켜고 끕니다 (이 폰에만 저장)
  function lookButton() {
    const on = document.body.dataset.look === "f";
    const b = document.createElement("button"); b.type = "button"; b.className = "ms";
    b.innerHTML = '<span class="mi">🎨</span><span class="ml"></span>';
    b.children[1].textContent = on ? "F 스타일 끄기" : "F 스타일 켜기";
    b.onclick = () => {
      let to = "f";
      try {
        if (on) to = localStorage.getItem("pcbang.beforeF") || "a";
        else localStorage.setItem("pcbang.beforeF", localStorage.getItem("pcbang.theme") || "a");
      } catch (e) { if (on) to = "a"; }
      try { on ? localStorage.setItem("pcbang.mobileF", "off") : localStorage.removeItem("pcbang.mobileF"); } catch (e) {}
      close();
      const t = document.querySelector('.theme-btn[data-set-theme="' + to + '"]'); if (t) t.click();
      setTimeout(paint, 120);
    };
    return b;
  }
  // 폰에서 D 스타일 켜고 끄기 (이 폰에만 저장)
  function dButton() {
    const on = document.body.dataset.skin === "d";
    const b = document.createElement("button"); b.type = "button"; b.className = "ms";
    b.innerHTML = '<span class="mi">🎨</span><span class="ml"></span>';
    b.children[1].textContent = on ? "D 스타일 끄기" : "D 스타일 켜기";
    b.onclick = () => {
      try { on ? localStorage.removeItem("pcbang.mobileF") : localStorage.setItem("pcbang.mobileF", "off"); } catch (e) {}
      close();
      const t = document.querySelector('.theme-btn[data-set-theme="' + (on ? "f" : "d") + '"]'); if (t) t.click();
      setTimeout(paint, 120);
    };
    return b;
  }
  let t; const soon = () => { clearTimeout(t); t = setTimeout(paint, 80); };
  back.onclick = close;
  const start = () => {
    paint();
    const tb = tabs(); if (tb) new MutationObserver(soon).observe(tb, { subtree: true, attributes: true, childList: true, characterData: true, attributeFilter: ["class", "hidden", "style"] });
    new MutationObserver(soon).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  };
  MQ.addEventListener && MQ.addEventListener("change", paint);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.addEventListener("load", () => setTimeout(paint, 400));
})();
