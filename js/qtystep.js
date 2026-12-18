// 재고 수량 −/숫자칸/+ (부족재고·발주·최소목표 입력 화면에서 공용). 누르면 숫자칸이 바로 바뀌고, 잠깐 멈추면 한 번에 저장(변경 이력 기록)
(function () {
  const timers = {};
  const html = (p) => `<span class="qs"><button type="button" class="btn small" data-qs-dec="${p.id}" aria-label="하나 줄이기">−</button><input type="number" min="0" inputmode="numeric" class="qs-in" data-qs-in="${p.id}" value="${Number(p.qty) || 0}" aria-label="재고 수량" /><button type="button" class="btn small" data-qs-inc="${p.id}" aria-label="하나 늘리기">+</button></span>`;

  async function findP(id) {
    const c = window.StockChange && window.StockChange.products().find((x) => x.id === id);
    if (c) return c;
    return (await window.Store.list("products")).find((x) => x.id === id);
  }
  function inputOf(id) { return document.querySelector(`[data-qs-in="${id}"]`); }
  function commitSoon(id, ms) {
    clearTimeout(timers[id]);
    timers[id] = setTimeout(async () => {
      const inp = inputOf(id); if (!inp) return;
      const v = Math.max(0, Math.floor(Number(inp.value) || 0));
      try {
        const p = await findP(id); if (!p) return;
        if (Number(p.qty) !== v) await window.StockChange.changeQty(p, v, "수동 입력");
        inp.classList.add("saved"); setTimeout(() => inp.classList.remove("saved"), 900);
        if (window.StockChange.reload) await window.StockChange.reload();
        window.dispatchEvent(new Event("pcb-cart-change"));
      } catch (e) { inp.classList.add("bad"); alert("수량 저장 실패: " + e.message); }
    }, ms);
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-qs-dec],[data-qs-inc]"); if (!t) return;
    const id = t.dataset.qsDec || t.dataset.qsInc, inp = inputOf(id); if (!inp) return;
    inp.value = Math.max(0, (Number(inp.value) || 0) + (t.dataset.qsInc ? 1 : -1));
    commitSoon(id, 700);
  });
  document.addEventListener("change", (e) => { const t = e.target; if (t && t.dataset && t.dataset.qsIn) commitSoon(t.dataset.qsIn, 100); });
  document.addEventListener("keydown", (e) => { const t = e.target; if (e.key === "Enter" && t && t.dataset && t.dataset.qsIn) { e.preventDefault(); t.blur(); } });
  window.QtyStep = { html };
})();
