// 왼쪽 메뉴 「입고 확인」: 누르면 재고 → 상품 입고(입고 확인 대기 카드) 화면이 열리고, 대기 건수를 빨간 숫자로 보여 줍니다.
(function () {
  const b = document.getElementById("tab-ipgo");
  if (!b) return;
  const tb = b.querySelector(".tb");
  const stockTab = () => document.querySelector('#tabs .tab[data-tab="stock"]');
  // 「재고」를 누르면 입고 확인 화면에 머물지 않고 재고현황으로 (입고 확인 메뉴는 누른 뒤 아래에서 다시 바꿈)
  const s0 = stockTab();
  if (s0) s0.addEventListener("click", () => {
    const paid = document.querySelector('#stock-sub [data-sub="paid"]'), all = document.querySelector('#stock-sub [data-sub="all"]');
    if (paid && all && paid.classList.contains("is-active")) all.click();
  });
  b.addEventListener("click", () => {
    const t = stockTab(); if (t) t.click();
    setTimeout(() => { const s = document.querySelector('#stock-sub [data-sub="paid"]'); if (s) s.click(); }, 40);
  });
  // 주소 끝에 #ipgo 를 붙여 들어오면(관제센터 「입고」 버튼) 로그인된 화면이 뜨는 대로 입고 확인을 연다
  if (window.__ipgoLink) {
    const app = document.getElementById("app");
    let n = 0;
    const tm = setInterval(() => {
      if (app && !app.hidden) { clearInterval(tm); setTimeout(() => b.click(), 300); }
      else if (++n > 600) clearInterval(tm);   // 2분 동안 로그인하지 않으면 그만둠
    }, 200);
  }
  const count = () => {
    const S = window.StockData; if (!S) return null;
    const d = S.get(); if (!d.ordersLoaded) return null;
    return d.orders.filter((o) => !o.cancelled && Number(o.amount) > Number(o.received_qty || 0)).length;
  };
  const paint = () => { const n = count(); if (n === null) return; tb.textContent = n > 99 ? "99+" : String(n); tb.hidden = !n; };
  setTimeout(() => { try { if (window.StockData && window.StockData.ensureOrders) window.StockData.ensureOrders().then(paint, () => {}); } catch (e) {} }, 3000);
  setInterval(paint, 5000);
})();
