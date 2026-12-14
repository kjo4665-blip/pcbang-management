// PC 왼쪽 메뉴: 평소(일반 모드)에는 꼭 필요한 6개만 보이고, 관리자 비밀번호를 넣으면 전체 메뉴(관리자 모드)가 열립니다.
//  일반 모드: 홈 · 정산 및 인수인계 · 재고조사 · 발주 · 결제완료/입고확인 · 공지 · 채팅 · 출퇴근 · 업무리스트 · 컴퓨터 유지보수 · 건의/오류 게시판  (재고조사/결제완료는 재고 메뉴의 복사본 바로가기)
//  폰은 기존 방식(mlock.js)을 그대로 씁니다.
(function () {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) { window.PcMode = { unlock() {}, lock() {}, setAllow() {}, refresh() {} }; return; }
  const nav = document.getElementById("tabs"); if (!nav) return;
  const KEY = "pcbang.pcadmin.until", LIMIT = 30 * 60 * 1000;
  const ALLOW = ["board", "schedule", "home", "settle", "order", "notice", "chat", "attendance", "checklist", "repair", "suggest", "guide", "recipebook"], STOCK_OK = ["audit", "paid", "unpaid"];
  const until = () => { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch (e) { return 0; } };
  const full = () => /\brole-(owner|master)\b/.test(document.body.className);   // 사장·마스터는 이메일 로그인만으로 전체 권한 (마스터는 관리자 설정·관리자 비번만 숨김)
  const admin = () => !document.body.classList.contains("role-staff") && (full() || Date.now() < until());
  const tab = (n) => document.querySelector(`.tab[data-tab="${n}"]`);
  const curTab = () => { const a = [...nav.querySelectorAll(".tab.is-active")].find((x) => x.dataset.tab); return a ? a.dataset.tab : "home"; };

  // 재고 메뉴 복사본 2개
  const mk = (sub, ico, label) => { const b = document.createElement("button"); b.type = "button"; b.className = "tab tab-copy"; b.dataset.copy = sub; b.innerHTML = `<span class="ti">${ico}</span><span class="tl">${label}</span>`; nav.appendChild(b); return b; };
  const cAudit = mk("audit", "📋", "재고조사"), cPaid = mk("paid", "✅", "상품 입고");
  const openSub = (sub) => { const t = tab("stock"); if (t) t.click(); setTimeout(() => { const b = document.querySelector(`#stock-sub [data-sub="${sub}"]`); if (b) b.click(); setTimeout(sync, 80); }, 40); };
  cAudit.addEventListener("click", () => openSub("audit")); cPaid.addEventListener("click", () => openSub("paid"));

  // 관리자 모드 버튼
  const ab = document.createElement("button"); ab.type = "button"; ab.id = "pc-admin"; ab.className = "pc-admin"; nav.appendChild(ab);
  function paintBtn() {
    if (admin()) { const m = Math.max(1, Math.ceil((until() - Date.now()) / 60000)); ab.innerHTML = `<span class="ti">🔓</span><span class="tl">관리자 모드 끄기 (${m}분)</span>`; }
    else ab.innerHTML = '<span class="ti">🔒</span><span class="tl">관리자 모드</span>';
  }
  function apply() {
    const adm = admin();
    document.body.classList.toggle("pc-normal", !adm);
    document.body.classList.toggle("sm-stock", ALLOW.includes("stock"));
    nav.querySelectorAll(".tab[data-tab]").forEach((t) => t.classList.toggle("sm-ok", ALLOW.includes(t.dataset.tab)));
    paintBtn();
    if (!adm) guard();
  }
  ab.addEventListener("click", async () => {
    if (admin()) { try { sessionStorage.removeItem(KEY); } catch (e) {} apply(); return; }
    if (!(await window.Common.askAdmin({ key: "pcadmin", minutes: 0, text: "관리자 모드를 열려면 관리자 비밀번호가 필요해요." }))) return;
    try { sessionStorage.setItem(KEY, String(Date.now() + LIMIT)); } catch (e) {}
    apply();
  });
  setInterval(() => { const was = document.body.classList.contains("pc-normal"); if (admin() === was) apply(); else paintBtn(); }, 15000);

  // 일반 모드에서 허용되지 않은 화면으로 가면 홈으로 (주소창에 #stock 을 직접 쳐도 막힘)
  function guard() {
    if (admin()) return;
    const t = curTab();
    if (t === "stock" && ALLOW.includes("stock")) { /* 매장이 재고 전체를 알바에게 허용함 */ }
    else if (t === "stock") {
      const s = window.StockData && window.StockData.sub ? window.StockData.sub() : "all";
      if (!STOCK_OK.includes(s)) openSub("audit");
    } else if (!ALLOW.includes(t)) { const h = tab("home"); if (h) h.click(); }
    sync();
  }
  function sync() {
    const on = curTab() === "stock" && window.StockData && window.StockData.sub ? window.StockData.sub() : "";
    cAudit.classList.toggle("is-active", on === "audit");
    cPaid.classList.toggle("is-active", on === "paid" || on === "unpaid");
    if (document.body.classList.contains("pc-normal") && curTab() === "stock" && !ALLOW.includes("stock")) { const st = tab("stock"); if (st) st.classList.remove("is-active"); }
  }
  new MutationObserver(() => { if (!admin()) guard(); else sync(); }).observe(nav, { subtree: true, attributes: true, attributeFilter: ["class"] });
  document.addEventListener("click", (e) => {
    if (admin()) return;
    if (e.target.closest("#audit-x")) { e.preventDefault(); e.stopImmediatePropagation(); window.Common && window.Common.say && window.Common.say("재고조사를 종료합니다", { force: true }); const h = tab("home"); if (h) h.click(); }   // 일반 모드의 '닫기'는 홈으로
    else if (e.target.closest("#stock-sub")) setTimeout(guard, 60);
  }, true);

  // 로그인 직후 역할(사장/마스터/직원)이 정해지면 바로 반영
  (function () { let last = ""; const key = () => (document.body.className.match(/\brole-(owner|master|staff)\b/) || [""])[0]; last = key();
    new MutationObserver(() => { const k = key(); if (k !== last) { last = k; apply(); } }).observe(document.body, { attributes: true, attributeFilter: ["class"] }); })();
  window.PcMode = { refresh() { apply(); }, setAllow(list) { const l = Array.from(new Set(["home"].concat(list || []))); ALLOW.splice(0, ALLOW.length, ...l); apply(); }, lock() { try { sessionStorage.removeItem(KEY); } catch (e) {} apply(); }, unlock() { try { sessionStorage.setItem(KEY, String(Date.now() + LIMIT)); } catch (e) {} apply(); } };
  apply();
})();
