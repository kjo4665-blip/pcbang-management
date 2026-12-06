// 판매 반영(엑셀/CSV 업로드로 재고 자동 차감) + 재고 변동 이력
(function () {
  const { $, esc } = window.UI;
  let plan = [];   // [{product, qty, from}]
  const norm = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();

  function findProduct(name, prods) {
    const n = norm(name);
    return prods.find((p) => norm(p.name) === n) || prods.find((p) => n.length >= 2 && (norm(p.name).includes(n) || n.includes(norm(p.name))));
  }

  async function analyze(file) {
    if (!window.XLSX) throw new Error("엑셀 도구를 불러오지 못했습니다.");
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: "array" });
    const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
    if (rows.length < 2) throw new Error("내용이 없습니다.");
    // 헤더 찾기: 상품/품명/메뉴 열, 수량 열
    let hi = rows.findIndex((r) => r.some((c) => /상품|품명|메뉴|품목/.test(String(c))) && r.some((c) => /수량|판매/.test(String(c))));
    if (hi < 0) hi = 0;
    const head = rows[hi].map(String);
    const ni = head.findIndex((c) => /상품|품명|메뉴|품목/.test(c)) >= 0 ? head.findIndex((c) => /상품|품명|메뉴|품목/.test(c)) : 0;
    const qi = head.findIndex((c) => /수량|판매/.test(c)) >= 0 ? head.findIndex((c) => /수량|판매/.test(c)) : 1;
    const prods = window.StockChange.products();
    const menus = await Store.list("cost_menus", { order: "name", ascending: true });
    const out = [], unmatched = [];
    const add = (p, q, from) => { const x = out.find((o) => o.product.id === p.id); if (x) { x.qty += q; x.from.push(from); } else out.push({ product: p, qty: q, from: [from] }); };
    for (const r of rows.slice(hi + 1)) {
      const name = String(r[ni] || "").trim(), qty = Number(String(r[qi]).replace(/,/g, ""));
      if (!name || !qty) continue;
      const direct = findProduct(name, prods);
      const menu = menus.find((m) => norm(m.name) === norm(name));
      if (menu && (menu.components || []).length) {
        let any = false;
        for (const c of menu.components) {
          const p = findProduct(c.name, prods);
          if (p && Number(c.usageQty) > 0) { add(p, Number(c.usageQty) * qty, `${name} ×${qty}`); any = true; }
        }
        if (!any) unmatched.push(name);
      } else if (direct) add(direct, qty, `${name} ×${qty}`);
      else unmatched.push(name);
    }
    return { out, unmatched };
  }

  function show(res) {
    plan = res.out;
    $("#sl-preview").innerHTML = plan.length
      ? `<table class="wt"><thead><tr><th>상품</th><th>현재</th><th>차감</th><th>반영 후</th><th>출처</th></tr></thead><tbody>` +
        plan.map((x) => `<tr><td>${esc(x.product.name)}</td><td>${x.product.qty}</td><td>−${x.qty}</td><td>${Math.max(0, x.product.qty - x.qty)}</td><td class="muted">${esc(x.from.slice(0, 2).join(", "))}${x.from.length > 2 ? " 외" : ""}</td></tr>`).join("") + "</tbody></table>"
      : '<p class="muted">차감할 상품이 없습니다.</p>';
    $("#sl-unmatched").textContent = res.unmatched.length ? `매칭 안 된 항목 ${res.unmatched.length}개: ${[...new Set(res.unmatched)].slice(0, 12).join(", ")}` : "";
    $("#btn-sl-apply").hidden = !plan.length;
  }

  $("#sl-file").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    $("#sl-msg").textContent = "분석 중...";
    try { show(await analyze(f)); $("#sl-msg").textContent = "확인 후 '재고에 반영'을 누르세요."; }
    catch (err) { $("#sl-msg").textContent = "실패: " + err.message; }
  });
  $("#btn-sl-apply").addEventListener("click", async () => {
    if (!confirm(`${plan.length}개 상품의 재고를 차감할까요?`)) return;
    try {
      for (const x of plan) await window.StockChange.changeQty(x.product, x.product.qty - x.qty, "판매 반영");
      $("#sl-msg").textContent = `${plan.length}개 상품에 반영했습니다.`;
      plan = []; $("#sl-preview").innerHTML = ""; $("#btn-sl-apply").hidden = true; $("#sl-file").value = "";
      window.StockChange.reload(); renderMoves();
    } catch (err) { $("#sl-msg").textContent = "반영 실패: " + err.message; }
  });

  async function renderMoves() {
    try {
      const rows = await Store.list("stock_moves", { order: "at", ascending: false, limit: 80 });
      $("#mv-list").innerHTML = rows.length ? rows.map((m) => `<li><b>${esc(m.product_name)}</b> <span class="${m.delta < 0 ? "neg" : "pos"}">${m.delta > 0 ? "+" : ""}${m.delta}</span> <span class="muted">→ ${m.qty_after} · ${esc(m.reason)}${m.actor ? " · " + esc(m.actor) : ""} · ${new Date(m.at).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" })}</span></li>`).join("") : '<li class="muted">변동 이력이 없습니다.</li>';
    } catch (e) { $("#mv-list").innerHTML = `<li class="muted">불러오기 실패: ${esc(e.message)}</li>`; }
  }
  window.MovesModule = { render: renderMoves };
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); renderMoves(); };
})();
