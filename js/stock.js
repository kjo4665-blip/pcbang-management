(function () {
  const $ = (s) => document.querySelector(s);
  const T = "products";
  let auditMode = false;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function render() {
    const q = $("#stock-search").value.trim().toLowerCase();
    const rows = Store.list(T)
      .filter((p) => !q || (p.name + " " + (p.cat || "")).toLowerCase().includes(q))
      .sort((a, b) => (a.cat || "").localeCompare(b.cat || "") || a.name.localeCompare(b.name));

    if (!rows.length) { $("#stock-list").innerHTML = '<li class="muted">등록된 상품이 없습니다.</li>'; return; }

    $("#stock-list").innerHTML = rows.map((p) => {
      const low = Number(p.qty) <= Number(p.min || 0);
      const qtyCell = auditMode
        ? `<input type="number" min="0" data-count="${p.id}" value="${p.qty}" style="max-width:90px" />`
        : `<button class="btn" data-dec="${p.id}">−</button> <b>${p.qty}</b> <button class="btn" data-inc="${p.id}">+</button>`;
      return `<li style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <span>${low ? "⚠️ " : ""}<b>${esc(p.name)}</b> <span class="muted">${esc(p.cat || "")}</span>
          ${low ? '<span class="muted">· 부족</span>' : ""}</span>
        <span>${qtyCell} <button class="btn" data-del="${p.id}" title="상품 삭제">삭제</button></span>
      </li>`;
    }).join("");

    if (auditMode) {
      $("#stock-list").insertAdjacentHTML("afterend", "");
    }
  }

  function setMsg(t) { $("#stock-msg").textContent = t; }

  $("#btn-prod-add").addEventListener("click", () => {
    const name = $("#prod-name").value.trim();
    if (!name) return setMsg("상품명을 입력해 주세요.");
    Store.insert(T, { name, cat: $("#prod-cat").value.trim(), min: Number($("#prod-min").value) || 0, qty: 0 });
    $("#prod-name").value = ""; $("#prod-cat").value = ""; $("#prod-min").value = "";
    setMsg(`'${name}' 추가됨`);
    render();
  });

  $("#stock-search").addEventListener("input", render);

  $("#stock-list").addEventListener("click", (e) => {
    const t = e.target;
    if (t.dataset.inc) { const p = Store.list(T).find((x) => x.id === t.dataset.inc); Store.update(T, p.id, { qty: Number(p.qty) + 1 }); }
    if (t.dataset.dec) { const p = Store.list(T).find((x) => x.id === t.dataset.dec); Store.update(T, p.id, { qty: Math.max(0, Number(p.qty) - 1) }); }
    if (t.dataset.del) {
      const p = Store.list(T).find((x) => x.id === t.dataset.del);
      if (confirm(`'${p.name}' 상품을 삭제할까요?`)) Store.remove(T, p.id);
    }
    render();
  });

  // 재고조사 모드: 실제 센 수량을 입력하고 한 번에 저장
  $("#btn-stock-audit").addEventListener("click", () => {
    if (!auditMode) {
      auditMode = true;
      $("#btn-stock-audit").textContent = "조사 저장";
      setMsg("실제 센 수량을 입력한 뒤 '조사 저장'을 누르세요.");
      render();
    } else {
      const inputs = document.querySelectorAll("[data-count]");
      let changed = 0;
      inputs.forEach((i) => {
        const id = i.dataset.count;
        const before = Store.list(T).find((x) => x.id === id);
        const after = Math.max(0, Number(i.value) || 0);
        if (before && Number(before.qty) !== after) { Store.update(T, id, { qty: after, auditedAt: new Date().toISOString() }); changed++; }
      });
      auditMode = false;
      $("#btn-stock-audit").textContent = "재고조사 모드";
      setMsg(`재고조사 저장 완료 (변경 ${changed}건, ${new Date().toLocaleString("ko-KR")})`);
      render();
    }
  });

  render();
})();
