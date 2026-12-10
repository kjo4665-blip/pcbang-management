// 원가율: 메뉴별 재료 원가와 마진 계산
(function () {
  const { $, esc } = window.UI;
  const won = (n) => Math.round(Number(n || 0)).toLocaleString("ko-KR") + "원";
  let menus = [];
  let comps = [];

  const compCost = (c) => (Number(c.purchaseQty) > 0 ? (Number(c.price) / Number(c.purchaseQty)) * Number(c.usageQty || 0) : 0);
  const menuCost = (m) => (m.components || []).reduce((s, c) => s + compCost(c), 0);

  async function render() {
    try { menus = await Store.list("cost_menus", { order: "name", ascending: true }); }
    catch (e) { return ($("#cm-msg").textContent = "불러오기 실패: " + e.message); }
    $("#cm-list").innerHTML = menus.length ? menus.map((m) => {
      const cost = menuCost(m), price = Number(m.selling_price) || 0;
      const rate = price ? (cost / price) * 100 : 0;
      const cls = rate > 40 ? "low" : "ok";
      return `<li><details><summary>${window.UI.icon(m.category)} <b>${esc(m.name)}</b> <span class="badge">${esc(m.category)}</span>
        <span class="badge ${cls}">원가율 ${rate.toFixed(1)}%</span></summary>
        <p class="muted">판매가 ${won(price)} · 원가 ${won(cost)} · 마진 ${won(price - cost)}</p>
        <ul class="list">${(m.components || []).map((c) => `<li>${esc(c.name)} <span class="muted">${c.usageQty}${esc(c.usageUnit || "")} 사용 · ${won(compCost(c))}</span></li>`).join("")}</ul>
        <button class="btn small" data-cm-del="${m.id}">삭제</button></details></li>`;
    }).join("") : '<li class="muted">등록된 메뉴가 없습니다.</li>';
  }

  function renderComps() {
    $("#cm-comps").innerHTML = comps.map((c, i) => `<li>${esc(c.name)} <span class="muted">${won(c.price)}/${c.purchaseQty}${esc(c.purchaseUnit)} → ${c.usageQty} 사용 = ${won(compCost(c))}</span>
      <button class="btn small" data-cm-rm="${i}">빼기</button></li>`).join("");
    const cost = comps.reduce((s, c) => s + compCost(c), 0), price = Number($("#cm-price").value) || 0;
    $("#cm-preview").textContent = comps.length ? `원가 ${won(cost)}${price ? ` · 원가율 ${((cost / price) * 100).toFixed(1)}% · 마진 ${won(price - cost)}` : ""}` : "";
  }

  $("#btn-cm-comp").addEventListener("click", () => {
    const name = $("#cc-name").value.trim();
    if (!name) return ($("#cm-msg").textContent = "재료 이름을 입력해 주세요.");
    comps.push({ kind: "재료", name, price: Number($("#cc-price").value) || 0, purchaseQty: Number($("#cc-pqty").value) || 1,
      purchaseUnit: "개", usageQty: Number($("#cc-uqty").value) || 0, usageUnit: "개" });
    ["#cc-name", "#cc-price", "#cc-pqty", "#cc-uqty"].forEach((s) => ($(s).value = ""));
    $("#cm-msg").textContent = "";
    renderComps();
  });
  $("#cm-comps").addEventListener("click", (e) => { const i = e.target.dataset.cmRm; if (i !== undefined) { comps.splice(Number(i), 1); renderComps(); } });
  $("#cm-price").addEventListener("input", renderComps);
  $("#btn-cm-add").addEventListener("click", async () => {
    const name = $("#cm-name").value.trim();
    if (!name) return ($("#cm-msg").textContent = "메뉴 이름을 입력해 주세요.");
    try {
      await Store.insert("cost_menus", { name, category: $("#cm-cat").value.trim(), selling_price: Number($("#cm-price").value) || 0, components: comps });
      comps = []; ["#cm-name", "#cm-cat", "#cm-price"].forEach((s) => ($(s).value = ""));
      $("#cm-msg").textContent = "저장됨"; renderComps(); render();
    } catch (e) { $("#cm-msg").textContent = "저장 실패: " + e.message; }
  });
  $("#cm-list").addEventListener("click", async (e) => {
    const id = e.target.dataset.cmDel;
    if (!id || !confirm("삭제할까요?")) return;
    try { await Store.remove("cost_menus", id); } catch (err) { $("#cm-msg").textContent = "실패: " + err.message; }
    render();
  });

  window.CostModule = { render };
  window.LazyTab && window.LazyTab("cost", render);
})();
