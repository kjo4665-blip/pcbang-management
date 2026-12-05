(function () {
  const { $, $$, esc } = window.UI;
  const T = "products";
  let auditMode = false;
  let cache = [];
  let orders = [];
  let openOrd = null;
  let filter = "all";
  let catFilter = "";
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
      .filter((p) => !catFilter || (p.cat || "") === catFilter)
      .sort((a, b) => Number(isLow(b)) - Number(isLow(a)));
    const cats = [...new Set(cache.map((p) => p.cat).filter(Boolean))].sort();
    $("#stock-cats").innerHTML = cats.length ? [`<button class="chip${catFilter ? "" : " is-active"}" data-cat="">🗂️ 전체 분류</button>`, ...cats.map((c) => `<button class="chip${catFilter === c ? " is-active" : ""}" data-cat="${esc(c)}">${window.UI.icon(c)} ${esc(c)}</button>`)].join("") : "";
    refreshCombos();
    $("#stock-count").textContent = `${rows.length}개 · 부족 ${cache.filter(isLow).length}개`;
    if (!rows.length) { $("#stock-list").innerHTML = '<li class="muted">상품이 없습니다. "상품 추가"에서 등록하세요.</li>'; return; }

    $("#stock-list").innerHTML = rows.map((p) => {
      const low = isLow(p);
      const qtyCell = auditMode
        ? `<input type="number" min="0" data-count="${p.id}" value="${p.qty}" style="max-width:90px" />`
        : `<button class="btn small" data-dec="${p.id}">−</button> <b>${p.qty}</b> <button class="btn small" data-inc="${p.id}">+</button>`;
      const link = p.link ? ` <a class="btn small" href="${esc(p.link)}" target="_blank" rel="noopener">🔗 열기</a>` : "";
      const thumb = p.photo_url ? `<img src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" style="width:44px;height:44px;object-fit:cover;border-radius:10px;margin-right:8px" />` : "";
      const panel = openOrd === p.id ? ordPanel(p) : "";
      return `<li class="prod ${low ? "is-low" : ""}">
        <span style="display:flex;align-items:center">${thumb}<span>${low ? '<span class="badge low">부족</span> ' : ""}<b>${esc(p.name)}</b> <span class="muted">${window.UI.icon(p.cat)} ${esc(p.cat || "")}${p.vendor ? " · " + esc(p.vendor) : ""}</span>${link}
          <span class="muted">· 최소 ${p.min_qty} / 목표 ${p.target_qty}</span></span></span>
        <span class="prod-actions">${qtyCell}
          <button class="btn small" data-ord="${p.id}">📥 입고</button>
          <button class="btn small" data-edit="${p.id}">✏️ 수정</button>
          <button class="btn small" data-del="${p.id}">🗑️ 삭제</button></span>
      </li>${panel}`;
    }).join("");
  }

  const findP = (id) => cache.find((x) => x.id === id);

  // 구매처·분류·단위: 이미 있는 값을 목록에서 고르고, 없으면 "새로 입력"
  const DEFAULT_VENDORS = ["쿠팡", "네이버", "빅푸드", "동원홈푸드", "롯데칠성", "식봄", "지마켓"];
  const COMBO_IDS = ["pe-vendor", "pe-cat", "pe-unit", "prod-vendor", "prod-cat"];
  function comboValues(id) {
    const field = id.endsWith("vendor") ? "vendor" : id.endsWith("cat") ? "cat" : "unit";
    const vals = new Set(cache.map((p) => p[field]).filter(Boolean));
    if (field === "vendor") DEFAULT_VENDORS.forEach((v) => vals.add(v));
    return [...vals].sort((a, b) => a.localeCompare(b, "ko"));
  }
  function refreshCombo(id) {
    const input = $("#" + id);
    let sel = document.getElementById(id + "-sel");
    if (!sel) {
      sel = document.createElement("select");
      sel.id = id + "-sel";
      input.parentNode.insertBefore(sel, input);
      sel.addEventListener("change", () => {
        if (sel.value === "__new") { input.hidden = false; input.value = ""; input.focus(); }
        else { input.hidden = true; input.value = sel.value; }
      });
    }
    const vals = comboValues(id), cur = input.value.trim();
    if (cur && !vals.includes(cur)) vals.unshift(cur);
    sel.innerHTML = `<option value="">(선택 안 함)</option>` + vals.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("") + `<option value="__new">➕ 새로 입력…</option>`;
    sel.value = cur || "";
    input.hidden = true;
  }
  const refreshCombos = () => COMBO_IDS.forEach(refreshCombo);

  // 수량 변경 + 이력 기록 (판매 반영 등 다른 화면에서도 사용)
  async function changeQty(p, newQty, reason) {
    newQty = Math.max(0, Number(newQty) || 0);
    const delta = newQty - Number(p.qty);
    await Store.update(T, p.id, { qty: newQty });
    if (delta !== 0) await Store.insert("stock_moves", { product_id: p.id, product_name: p.name, delta, qty_after: newQty, reason });
    p.qty = newQty;
    return delta;
  }
  window.StockChange = { changeQty, products: () => cache, reload: () => render() };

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
  $("#stock-cats").addEventListener("click", (e) => { const c = e.target.dataset.cat; if (c === undefined) return; catFilter = c; render(); });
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
        await changeQty(p, Number(p.qty) + amt, "입고");
        setMsg(`'${p.name}' ${amt}개 입고 기록됨`);
      } catch (err) { setMsg("입고 저장 실패: " + err.message); }
      return render();
    }
    try {
      if (t.dataset.inc) { const p = findP(t.dataset.inc); await changeQty(p, Number(p.qty) + 1, "수동 +1"); }
      if (t.dataset.dec) { const p = findP(t.dataset.dec); await changeQty(p, Number(p.qty) - 1, "수동 −1"); }
      if (t.dataset.del) {
        const p = findP(t.dataset.del);
        if (confirm(`'${p.name}' 상품을 삭제할까요?`)) await Store.remove(T, p.id);
      }
      if (t.dataset.edit) { await editProduct(findP(t.dataset.edit)); }
    } catch (err) { setMsg("처리 실패: " + err.message); }
    if (t.dataset.inc || t.dataset.dec || t.dataset.del || t.dataset.edit) render();
  });

  // 상품 수정 창: 링크·사진 주소도 여기서 바꿉니다 (상품을 바꿀 때 링크만 새로 넣으면 됨)
  let editing = null;
  function editProduct(p) {
    editing = p;
    const set = (id, v) => ($(id).value = v ?? "");
    set("#pe-name", p.name); set("#pe-cat", p.cat); set("#pe-vendor", p.vendor); set("#pe-unit", p.unit);
    set("#pe-min", p.min_qty); set("#pe-target", p.target_qty); set("#pe-link", p.link); set("#pe-photo", p.photo_url);
    $("#pe-msg").textContent = "";
    ["pe-vendor", "pe-cat", "pe-unit"].forEach(refreshCombo);
    updatePhotoPreview();
    $("#pe-dialog").showModal();
  }
  function updatePhotoPreview() {
    const u = $("#pe-photo").value.trim();
    $("#pe-preview").innerHTML = u ? `<img src="${esc(u)}" alt="" referrerpolicy="no-referrer" />` : '<span class="muted">사진 없음</span>';
  }
  $("#pe-photo").addEventListener("input", updatePhotoPreview);
  $("#pe-fetch").addEventListener("click", async () => {
    const url = $("#pe-link").value.trim();
    if (!url) return ($("#pe-msg").textContent = "상품 링크를 먼저 넣어 주세요.");
    $("#pe-msg").textContent = "링크에서 이미지를 찾는 중...";
    try {
      const { data, error } = await Store.client().functions.invoke("og-image", { body: { url } });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      $("#pe-photo").value = data.image;
      updatePhotoPreview();
      $("#pe-msg").textContent = "이미지를 가져왔습니다. 저장을 눌러 주세요.";
    } catch (e) { $("#pe-msg").textContent = "가져오기 실패: " + e.message; }
  });
  $("#pe-cancel").addEventListener("click", () => $("#pe-dialog").close());
  $("#pe-save").addEventListener("click", async () => {
    const name = $("#pe-name").value.trim();
    if (!name) return ($("#pe-msg").textContent = "상품명을 입력해 주세요.");
    try {
      await Store.update(T, editing.id, {
        name, cat: $("#pe-cat").value.trim(), vendor: $("#pe-vendor").value.trim(), unit: $("#pe-unit").value.trim(),
        min_qty: Number($("#pe-min").value) || 0, target_qty: Number($("#pe-target").value) || 0,
        link: $("#pe-link").value.trim(), photo_url: $("#pe-photo").value.trim(),
      });
      $("#pe-dialog").close();
      setMsg(`'${name}' 저장됨`);
      render();
    } catch (e) { $("#pe-msg").textContent = "저장 실패: " + e.message; }
  });

  // CSV 내보내기
  $("#btn-stock-csv").addEventListener("click", () => {
    const rows = [["상품명", "분류", "수량", "최소", "목표", "단위", "구매처", "링크"], ...cache.map((p) => [p.name, p.cat, p.qty, p.min_qty, p.target_qty, p.unit, p.vendor, p.link])];
    window.UI.downloadCsv(rows, `재고_${new Date().toISOString().slice(0, 10)}`);
  });

  // 재고조사 모드: 실제 센 수량을 입력하고 한 번에 저장
  $("#btn-stock-audit").addEventListener("click", async () => {
    if (!auditMode) {
      auditMode = true;
      $("#btn-stock-audit").textContent = "💾 조사 저장";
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
          await changeQty(p, after, "재고조사");
          await Store.update(T, p.id, { audited_at: new Date().toISOString() });
          changed++;
        }
      }
    } catch (err) { setMsg("저장 실패: " + err.message); }
    auditMode = false;
    $("#btn-stock-audit").textContent = "📋 재고조사 모드";
    setMsg(`재고조사 저장 완료 (변경 ${changed}건, ${new Date().toLocaleString("ko-KR")})`);
    render();
  });

  window.StockModule = { render };
})();
