// 주문내역에 있는데 앱에 없는 상품을 새로 등록: 상품 + (선택) 재료 원가 를 한 번에 저장
(function () {
  const esc = window.Common.esc;
  const UNITS = ["개", "g", "kg", "ml", "L", "봉", "봉지", "팩", "박스", "통", "병", "알", "장"];
  const pidOf = (u) => (String(u || "").match(/coupang\.com\/vp\/products\/(\d+)/) || [])[1] || "";
  // 제목에서 '구매 1개당 내용량'을 추정: 묶음 개수가 있으면 개수, 없으면 무게·용량
  function guessPer(name, pack) {
    if (pack > 1) return { per: pack, unit: "개" };
    const m = String(name || "").match(/(\d+(?:\.\d+)?)\s*(kg|㎏|ml|㎖|ℓ|g|l)(?![a-z가-힣])/i);
    if (!m) return { per: 1, unit: "개" };
    const u = m[2].toLowerCase();
    return { per: Number(m[1]), unit: u === "㎏" || u === "kg" ? "kg" : u === "g" ? "g" : u === "ml" || u === "㎖" ? "ml" : "L" };
  }
  function open(doc, it, info) {
    return new Promise((resolve) => {
      const { cache } = window.StockData.get();
      const pid = pidOf(it.link), dup = pid && cache.find((p) => pidOf(p.link) === pid);
      if (dup && confirm(`같은 쿠팡 상품이 이미 있어요: '${dup.name}'\n이 상품의 주문으로 등록할까요?\n(취소를 누르면 새 상품 만들기로 넘어가요)`)) return resolve(dup);
      const g = guessPer(it.name, info.pack), cats = [...new Set(cache.map((p) => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
      const d = doc.createElement("dialog"); d.className = "np-dlg"; let photo = "", done = false;
      d.innerHTML = `<h3>➕ 새 상품으로 등록</h3>
        <p class="muted">${esc(it.name)} · ${Number(it.price || 0).toLocaleString()}원</p>
        <div class="np-photo">${it.link ? "사진 읽는 중…" : "링크를 찾지 못했어요. 링크를 붙여 넣거나 비워 두세요."}</div>
        <label>상품명<input data-f="name" value="${esc(info.name)}"></label>
        <label>분류<select data-f="cat"><option value="">(선택 안 함)</option>${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select></label>
        <label>상품 링크<input data-f="link" value="${esc(it.link || "")}" placeholder="https://www.coupang.com/…"></label>
        <label class="np-chk"><input type="checkbox" data-f="ic" checked> 재료 원가에도 등록</label>
        <div class="np-ic"><label>구매가(원)<input type="number" min="0" data-f="price" value="${Number(it.price) || 0}"></label>
          <label>1개당 내용량<span class="np-row"><input type="number" min="0" step="any" data-f="per" value="${g.per}"><select data-f="unit">${UNITS.map((u) => `<option${u === g.unit ? " selected" : ""}>${u}</option>`).join("")}</select></span></label></div>
        <p class="muted np-msg">수량과 내용량은 제목에서 추정한 값이에요. 확인하고 저장해 주세요.</p>
        <div class="np-act"><button type="button" class="btn" data-a="no">취소</button><button type="button" class="btn primary" data-a="ok">저장</button></div>`;
      doc.body.appendChild(d);
      const q = (f) => d.querySelector(`[data-f="${f}"]`), msg = d.querySelector(".np-msg");
      const fin = (v) => { if (done) return; done = true; d.remove(); resolve(v); };
      d.addEventListener("cancel", (e) => { e.preventDefault(); fin(null); });
      q("ic").addEventListener("change", () => (d.querySelector(".np-ic").hidden = !q("ic").checked));
      d.addEventListener("click", async (e) => {
        const a = e.target.dataset.a; if (!a) return;
        if (a === "no") return fin(null);
        const name = q("name").value.trim(); if (!name) return (msg.textContent = "상품명을 입력해 주세요.");
        e.target.disabled = true; msg.textContent = "저장하는 중…";
        const cat = q("cat").value, link = q("link").value.trim();
        try {
          const p = await window.Store.insert("products", { name, cat, vendor: "쿠팡", link, photo_url: photo, min_qty: 0, target_qty: 0, qty: 0 });
          if (q("ic").checked) {
            try { await window.Store.insert("ingredient_costs", { product_id: p.id, name, category: cat, vendor: "쿠팡", link, price: Number(q("price").value) || 0, buy_count: 1, per_qty: Number(q("per").value) || 1, unit: q("unit").value, qty_locked: true, auto_note: "확인함" }); }
            catch (x) { alert("상품은 저장했지만 재료 원가 등록은 실패했어요: " + x.message); }
          }
          fin(p);
        } catch (x) { msg.textContent = "저장 실패: " + x.message; e.target.disabled = false; }
      });
      d.showModal();
      if (it.link && window.StockData.linkInfo) window.StockData.linkInfo(it.link).then((r) => {
        if (done) return; photo = (r && r.image) || "";
        d.querySelector(".np-photo").innerHTML = photo ? `<img src="${esc(photo)}" alt="" referrerpolicy="no-referrer">` : "사진을 읽지 못했어요 (나중에 넣을 수 있어요)";
      }).catch(() => { if (!done) d.querySelector(".np-photo").textContent = "사진을 읽지 못했어요"; });
    });
  }
  window.NewProduct = { open, guessPer };
})();
