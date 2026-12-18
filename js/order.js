// 발주: 부족 품목을 구매처별로 모으고 주문 수량을 제안, 링크 열기·복사·주문함 표시
(function () {
  const { $, esc } = window.UI;
  let low = [];
  const ago = (t) => { const d = Math.floor((Date.now() - new Date(t)) / 86400000); return d <= 0 ? "오늘" : d + "일 전"; };

  async function render() {
    let ps;
    try { ps = await Store.list("products", { order: "name", ascending: true }); }
    catch (e) { return ($("#od-msg").textContent = "불러오기 실패: " + e.message); }
    let lastMove = {};   // 상품별 마지막 수량 변경 (누가·언제)
    try { (await Store.list("stock_moves", { order: "at", ascending: false, limit: 300 })).forEach((m) => { if (!lastMove[m.product_id]) lastMove[m.product_id] = m; }); } catch (e) { /* 이력 못 읽어도 목록은 보여줌 */ }
    const when = (t) => { const d = new Date(t); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
    low = ps.filter((p) => !p.hidden && Number(p.min_qty) > 0 && Number(p.qty) <= Number(p.min_qty));
    $("#od-count").textContent = `부족 ${low.length}개`;
    const groups = {};
    low.forEach((p) => (groups[p.vendor || "구매처 없음"] ||= []).push(p));
    const html = Object.entries(groups).map(([v, items]) => `
      <div class="od-group"><div class="card-head"><h3>🛍️ ${esc(v)} <span class="badge">${items.length}개</span></h3>
        <span><button class="btn small" data-od-open="${esc(v)}">링크 한번에 열기</button> <button class="btn small" data-od-copy="${esc(v)}">목록 복사</button></span></div>
        <ul class="list">${items.map((p) => {
          const need = Math.max(1, (Number(p.target_qty) || Number(p.min_qty) * 2) - Number(p.qty));
          const ordered = p.ordered_at && Date.now() - new Date(p.ordered_at) < 3 * 86400000;
          return `<li class="prod"><span style="display:flex;align-items:center">${p.photo_url ? `<img src="${esc(p.photo_url)}" referrerpolicy="no-referrer" style="width:44px;height:44px;object-fit:cover;border-radius:10px;margin-right:8px" />` : ""}
            <span><b>${esc(p.name)}</b> ${ordered ? `<span class="badge ok">주문함 ${ago(p.ordered_at)} · ${p.order_qty}개</span>` : ""}<br /><span class="muted">현재 ${window.QtyStep ? window.QtyStep.html(p) : p.qty} / 최소 ${p.min_qty}${p.link ? "" : " · 링크 없음"}</span>${lastMove[p.id] ? `<br /><small class="muted od-last">수량 ${lastMove[p.id].delta > 0 ? "+" : ""}${lastMove[p.id].delta} · ${esc(lastMove[p.id].actor || "이름 없음")} · ${when(lastMove[p.id].at)}${lastMove[p.id].reason ? " · " + esc(lastMove[p.id].reason) : ""}</small>` : ""}</span></span>
            <span class="prod-actions"><input type="number" min="1" value="${need}" data-od-qty="${p.id}" style="max-width:80px" />
              ${p.link ? `<a class="btn small" href="${esc(p.link)}" target="_blank" rel="noopener">🔗 상품 열기</a>` : ""}
              <button class="btn small" data-od-done="${p.id}">✔️ 주문함</button><button type="button" class="btn small hide-adm" data-hide="${p.id}" data-hname="${esc(p.name)}" title="이 매장에서 안 쓰는 상품 숨기기">🙈 숨기기</button></span></li>`;
        }).join("")}</ul></div>`).join("");
    $("#od-list").innerHTML = html || '<p class="muted">부족한 품목이 없습니다. 👍</p>';
  }

  const qtyOf = (id) => Number(document.querySelector(`[data-od-qty="${id}"]`).value) || 1;
  const byVendor = (v) => low.filter((p) => (p.vendor || "구매처 없음") === v);

  window.addEventListener("pcb-cart-change", () => { if ($("#od-list") && $("#od-list").offsetParent) render(); });   // 숨기기 등으로 바뀌면 발주 목록 새로고침
  $("#od-list").addEventListener("click", async (e) => {
    const t = e.target;
    if (t.dataset.odOpen) {
      const items = byVendor(t.dataset.odOpen).filter((p) => p.link);
      if (!items.length) return ($("#od-msg").textContent = "링크가 있는 품목이 없습니다.");
      items.forEach((p) => window.open(p.link, "_blank", "noopener"));
      $("#od-msg").textContent = `${items.length}개 링크를 열었습니다. 팝업이 막히면 브라우저에서 이 사이트의 팝업을 허용해 주세요. 각 페이지에서 수량 확인 후 장바구니에 담으세요.`;
    }
    if (t.dataset.odCopy) {
      const text = byVendor(t.dataset.odCopy).map((p) => `${p.name} ${qtyOf(p.id)}개${p.link ? "\n" + p.link : ""}`).join("\n\n");
      try { await navigator.clipboard.writeText(text); $("#od-msg").textContent = "주문 목록을 복사했습니다."; } catch (err) { $("#od-msg").textContent = "복사 실패: " + err.message; }
    }
    if (t.dataset.odDone) {
      try {
        const q = qtyOf(t.dataset.odDone), p = low.find((x) => x.id === t.dataset.odDone);
        if (!confirm(`'${p.name}'\n현재 재고 ${p.qty}${p.unit || "개"} → 주문 ${q}${p.unit || "개"}\n\n이대로 주문함으로 기록할까요?`)) return;
        await Store.update("products", p.id, { ordered_at: new Date().toISOString(), order_qty: q });
        await Store.insert("orders", { product_id: p.id, amount: q, unit: p.unit || "", supplier: p.vendor || "", actor: "", note: "발주 탭", received: false, received_qty: 0, paid: false, cancelled: false });
      }
      catch (err) { return ($("#od-msg").textContent = "저장 실패: " + err.message); }
      render();
    }
  });
  $("#btn-od-all").addEventListener("click", async () => {
    const items = low.filter((p) => p.link);
    items.forEach((p) => window.open(p.link, "_blank", "noopener"));
    $("#od-msg").textContent = `${items.length}개 링크를 열었습니다.`;
  });

  window.OrderModule = { render };
})();
