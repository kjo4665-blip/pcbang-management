// ✅ 필수 재고조사 규칙: 관리자 설정에서 "꼭 해야 하는 카테고리"를 체크하고, 담당 근무조·마감 시각을 정한다.
// store_settings.opts_json.requiredStock = { "냉동": { shift: "morning", until: "15:00" }, ... } (체크된 카테고리만 들어감)
// 이 화면은 규칙을 저장만 합니다. (알림은 아직 연결 안 됨)
(function () {
  const sb = () => window.Store.client();
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SH = [["any", "하루 한 번", "23:00"], ["morning", "오전조", "15:00"], ["afternoon", "오후조", "23:00"], ["night", "야간조", "07:00"]];
  const defUntil = (s) => (SH.find((x) => x[0] === s) || SH[0])[2];
  async function opts() { try { const { data } = await sb().from("store_settings").select("opts_json").maybeSingle(); return (data && data.opts_json) || {}; } catch (e) { return {}; } }
  let rules = {};
  async function render() {
    const box = document.getElementById("rq-card"); if (!box) return;
    box.innerHTML = '<h3>✅ 필수 재고조사</h3><p class="muted">불러오는 중…</p>';
    let cats = [];
    try { const { data } = await sb().from("products").select("cat,hidden"); cats = [...new Set((data || []).filter((p) => !p.hidden).map((p) => p.cat || "기타용품"))].sort((a, b) => a.localeCompare(b, "ko")); } catch (e) {}
    const o = await opts(); rules = (o.requiredStock && typeof o.requiredStock === "object") ? o.requiredStock : {};
    Object.keys(rules).forEach((k) => { if (!cats.includes(k)) cats.push(k); });
    box.innerHTML = `<h3>✅ 필수 재고조사</h3>
      <p class="muted">꼭 세어야 하는 카테고리에 체크하세요. 체크 안 한 카테고리는 해도 되고 안 해도 돼요. 누가 해야 하는지(근무조)와 몇 시까지인지도 정해요.</p>
      <div class="rq-list">${cats.map((c) => { const r = rules[c], on = !!r, sh = (r && r.shift) || "any", un = (r && r.until) || defUntil(sh);
        return `<div class="rq-row${on ? " on" : ""}" data-cat="${esc(c)}">
          <label class="rq-ck"><input type="checkbox" class="rq-on"${on ? " checked" : ""}> <b>${esc(c)}</b></label>
          <span class="rq-opt"><select class="rq-shift">${SH.map(([k, n]) => `<option value="${k}"${k === sh ? " selected" : ""}>${n}</option>`).join("")}</select>
          <label class="rq-un">마감 <input type="time" class="rq-until" value="${esc(un)}"></label></span></div>`; }).join("") || '<p class="muted">품목이 아직 없어요.</p>'}</div>
      <div class="row"><button type="button" class="btn primary" id="rq-save">저장</button><span class="muted" id="rq-msg"></span></div>`;
  }
  function read() {
    const v = {};
    document.querySelectorAll("#rq-card .rq-row").forEach((r) => { if (!r.querySelector(".rq-on").checked) return; const u = r.querySelector(".rq-until").value; v[r.dataset.cat] = { shift: r.querySelector(".rq-shift").value, until: /^\d\d:\d\d$/.test(u) ? u : "23:00" }; });
    return v;
  }
  document.addEventListener("change", (e) => {
    const row = e.target.closest("#rq-card .rq-row"); if (!row) return;
    if (e.target.classList.contains("rq-on")) row.classList.toggle("on", e.target.checked);
    if (e.target.classList.contains("rq-shift")) row.querySelector(".rq-until").value = defUntil(e.target.value);
  });
  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#rq-save")) return;
    const m = document.getElementById("rq-msg"), b = e.target.closest("#rq-save"); m.textContent = "저장 중…"; b.disabled = true;
    try {
      const v = read(), all = Object.assign({}, await opts(), { requiredStock: v });
      const { data: row } = await sb().from("store_settings").select("user_id").maybeSingle(); let er;
      if (row) ({ error: er } = await sb().from("store_settings").update({ opts_json: all, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
      else { const { data: s } = await sb().auth.getSession(); ({ error: er } = await sb().from("store_settings").insert({ user_id: s.session.user.id, opts_json: all })); }
      if (er) throw er; rules = v; m.textContent = "✅ 저장했어요 (필수 " + Object.keys(v).length + "개)";
    } catch (x) { m.textContent = "저장하지 못했어요: " + (x.message || x); }
    b.disabled = false;
  });
  const adm = document.getElementById("view-admin");
  if (adm) new MutationObserver(() => { if (adm.classList.contains("is-active")) render(); }).observe(adm, { attributes: true, attributeFilter: ["class"] });
  window.RequiredStock = { rules: () => rules };
})();
