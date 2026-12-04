(function () {
  const { $, $$, esc } = window.UI;
  const T = "products";
  let auditMode = false;
  let cache = [];
  let orders = [];
  let openOrd = null;
  let filter = "all";
  const isLow = (p) => Number(p.min_qty) > 0 && Number(p.qty) <= Number(p.min_qty);

  function setMsg(t) { $("#stock-msg").textContent = t; }

  async function load() {
    cache = await Store.list(T, { order: "name", ascending: true });
    orders = await Store.list("orders", { order: "created_at", ascending: false });
    return cache;
  }

  async function render() {
    try { await load(); } catch (e) { return setMsg("불러오기 실패: " + e.message); }
    const q = $("#stock-search").value.trim().toLowerCase();
    const rows = cache
      .filter((p) => !q || (p.name + " " + (p.cat || "") + " " + (p.vendor || "")).toLowerCase().includes(q))
      .filter((p) => filter !== "low" || isLow(p))
      .sort((a, b) => Number(isLow(b)) - Number(isLow(a)));
    $("#stock-count").textContent = `${rows.length}개 · 부족 ${cache.filter(isLow).length}개`;
    if (!rows.length) { $("#stock-list").innerHTML = '<li class="muted">상품이 없습니다. "상품 추가"에서 등록하세요.</li>'; return; }

    $("#stock-list").innerHTML = rows.map((p) => {
      const low = isLow(p);
      const qtyCell = auditMode
        ? `<input type="number" min="0" data-count="${p.id}" value="${p.qty}" style="max-width:90px" />`
        : `<button class="btn small" data-dec="${p.id}">−</button> <b>${p.qty}</b> <button class="btn small" data-inc="${p.id}">+</button>`;
      const link = p.link ? ` <a href="${esc(p.link)}" target="_blank" rel="noopener">열기</a>` : "";
      const thumb = p.photo_url ? `<img src="${esc(p.photo_url)}" alt="" loading="lazy" style="width:44px;height:44px;object-fit:cover;border-radius:10px;margin-right:8px" />` : "";
      const panel = openOrd === p.id ? ordPanel(p) : "";
      return `<li class="prod ${low ? "is-low" : ""}">
        <span style="display:flex;align-items:center">${thumb}<span>${low ? '<span class="badge low">부족</span> ' : ""}<b>${esc(p.name)}</b> <span class="muted">${esc(p.cat || "")}${p.vendor ? " · " + esc(p.vendor) : ""}</span>${link}
          <span class="muted">· 최소 ${p.min_qty} / 목표 ${p.target_qty}</span></span></span>
        <span class="prod-actions">${qtyCell}
          <button class="btn small" data-ord="${p.id}">입고</button>
          <button class="btn small" data-edit="${p.id}">수정</button>
          <button class="btn small" data-del="${p.id}">삭제</button></span>
      </li>${panel}`;
    }).join("");
  }

  const findP = (id) => cache.find((x) => x.id === id);

  function ordPanel(p) {
    const mine = orders.filter((o) => o.product_id === p.id && !o.cancelled).slice(0, 20);
    const hist = mine.length
      ? mine.map((o) => `<div class="muted">${new Date(o.created_at).toLocaleDateString("ko-KR")} · +${o.amount}${o.unit ? " " + esc(o.unit) : ""}${o.supplier ? " · " + esc(o.supplier) : ""}${o.note ? " · " + esc(o.note) : ""}</div>`).join("")
      : '<div class="muted">입고 기록이 없습니다.</div>';
    return `<li class="prod-ord"><div class="row">
      <input id="ord-amt" type="number" min="1" placeholder="입고 수량" style="max-width:110px" />
      <input id="ord-sup" placeholder="공급처" value="${esc(p.vendor || "")}" />
      <input id="ord-note" placeholder="메모 (선택)" />
      <button class="btn primary small" data-ord-add="${p.id}">입고 추가</button>
    </div>${hist}</li>`;
  }

  $("#btn-prod-add").addEventListener("click", async () => {
    const name = $("#prod-name").value.trim();
    if (!name) return setMsg("상품명을 입력해 주세요.");
    try {
      await Store.insert(T, {
        name,
        cat: $("#prod-cat").value.trim(),
        min_qty: Number($("#prod-min").value) || 0,
        target_qty: Number($("#prod-target").value) || 0,
        vendor: $("#prod-vendor").value.trim(),
        link: $("#prod-link").value.trim(),
        qty: 0,
      });
      ["#prod-name", "#prod-cat", "#prod-min", "#prod-target", "#prod-vendor", "#prod-link"].forEach((s) => ($(s).value = ""));
      setMsg(`'${name}' 추가됨`);
      render();
    } catch (e) { setMsg("추가 실패: " + e.message); }
  });

  $("#stock-search").addEventListener("input", render);
  $("#stock-filter").addEventListener("click", (e) => {
    const f = e.target.dataset.filter;
    if (!f) return;
    filter = f;
    $$("#stock-filter .chip").forEach((c) => c.classList.toggle("is-active", c.dataset.filter === f));
    render();
  });

  $("#stock-list").addEventListener("click", async (e) => {
    const t = e.target;
    if (t.dataset.ord) { openOrd = openOrd === t.dataset.ord ? null : t.dataset.ord; return render(); }
    if (t.dataset.ordAdd) {
      const p = findP(t.dataset.ordAdd);
      const amt = Number($("#ord-amt").value);
      if (!(amt > 0)) return setMsg("입고 수량을 입력해 주세요.");
      try {
        await Store.insert("orders", {
          product_id: p.id, amount: amt, unit: "", supplier: $("#ord-sup").value.trim(),
          actor: "", note: $("#ord-note").value.trim(), received: true, cancelled: false,
        });
        await Store.update(T, p.id, { qty: Number(p.qty) + amt });
        setMsg(`'${p.name}' ${amt}개 입고 기록됨`);
      } catch (err) { setMsg("입고 저장 실패: " + err.message); }
      return render();
    }
    try {
      if (t.dataset.inc) { const p = findP(t.dataset.inc); await Store.update(T, p.id, { qty: Number(p.qty) + 1 }); }
      if (t.dataset.dec) { const p = findP(t.dataset.dec); await Store.update(T, p.id, { qty: Math.max(0, Number(p.qty) - 1) }); }
      if (t.dataset.del) {
        const p = findP(t.dataset.del);
        if (confirm(`'${p.name}' 상품을 삭제할까요?`)) await Store.remove(T, p.id);
      }
      if (t.dataset.edit) { await editProduct(findP(t.dataset.edit)); }
    } catch (err) { setMsg("처리 실패: " + err.message); }
    if (t.dataset.inc || t.dataset.dec || t.dataset.del || t.dataset.edit) render();
  });

  async function editProduct(p) {
    const name = prompt("상품명", p.name); if (name === null) return;
    const cat = prompt("분류", p.cat || ""); if (cat === null) return;
    const min = prompt("최소수량", p.min_qty); if (min === null) return;
    const target = prompt("목표수량", p.target_qty); if (target === null) return;
    const vendor = prompt("구매처", p.vendor || ""); if (vendor === null) return;
    const link = prompt("상품 링크", p.link || ""); if (link === null) return;
    await Store.update(T, p.id, {
      name: name.trim() || p.name, cat: cat.trim(), min_qty: Number(min) || 0,
      target_qty: Number(target) || 0, vendor: vendor.trim(), link: link.trim(),
    });
  }

  // 재고조사 모드: 실제 센 수량을 입력하고 한 번에 저장
  $("#btn-stock-audit").addEventListener("click", async () => {
    if (!auditMode) {
      auditMode = true;
      $("#btn-stock-audit").textContent = "조사 저장";
      setMsg("실제 센 수량을 입력한 뒤 '조사 저장'을 누르세요.");
      render();
      return;
    }
    let changed = 0;
    try {
      for (const i of document.querySelectorAll("[data-count]")) {
        const p = findP(i.dataset.count);
        const after = Math.max(0, Number(i.value) || 0);
        if (p && Number(p.qty) !== after) {
          await Store.update(T, p.id, { qty: after, audited_at: new Date().toISOString() });
          changed++;
        }
      }
    } catch (err) { setMsg("저장 실패: " + err.message); }
    auditMode = false;
    $("#btn-stock-audit").textContent = "재고조사 모드";
    setMsg(`재고조사 저장 완료 (변경 ${changed}건, ${new Date().toLocaleString("ko-KR")})`);
    render();
  });

  window.StockModule = { render };
})();
