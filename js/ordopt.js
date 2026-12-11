// 📥 주문 입고 확인 방식(자동/수동): 관리자 설정에서 고르고 store_settings.opts_json 에 저장. 기본은 자동.
(function () {
  const sb = () => window.Store.client();
  let cache = null;
  async function load(force) {
    if (cache && !force) return cache;
    try { const { data } = await sb().from("store_settings").select("opts_json").maybeSingle(); cache = (data && data.opts_json) || {}; } catch (e) { cache = cache || {}; }
    return cache;
  }
  async function auto() { const c = await load(); return c.recvConfirm !== "manual"; }
  async function render() {
    const box = document.getElementById("oo-card"); if (!box) return;
    const a = (await load(true)).recvConfirm !== "manual";
    box.innerHTML = `<h3>📥 주문 입고 확인 방식</h3>
      <p class="muted">상품 입고 화면에서 배송 도착 주문을 한꺼번에 입고할 때 「모두 입고할까요?」 확인창을 띄울지 정해요.</p>
      <div class="row"><label><input type="radio" name="oo-m" value="auto"${a ? " checked" : ""}> 자동 확인 (확인창 없이 바로 입고) — 기본</label></div>
      <div class="row"><label><input type="radio" name="oo-m" value="manual"${a ? "" : " checked"}> 수동 확인 (입고 전에 확인창으로 한 번 더 물어보기)</label></div>
      <div class="row"><button type="button" class="btn primary" id="oo-save">저장</button></div><p class="muted" id="oo-msg"></p>`;
  }
  async function save() {
    const m = document.getElementById("oo-msg"); m.textContent = "저장 중…";
    const v = Object.assign({}, await load(true), { recvConfirm: (document.querySelector('input[name="oo-m"]:checked') || {}).value === "manual" ? "manual" : "auto" });
    try {
      const { data: row } = await sb().from("store_settings").select("user_id").maybeSingle();
      let er;
      if (row) ({ error: er } = await sb().from("store_settings").update({ opts_json: v, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
      else { const { data: s } = await sb().auth.getSession(); ({ error: er } = await sb().from("store_settings").insert({ user_id: s.session.user.id, opts_json: v })); }
      if (er) throw er;
      cache = v; m.textContent = "✅ 저장했어요.";
    } catch (e) { m.textContent = "저장하지 못했어요: " + (e.message || e); }
  }
  document.addEventListener("click", (e) => { if (e.target.closest("#oo-save")) save(); });
  const adm = document.getElementById("view-admin");
  if (adm) new MutationObserver(() => { if (adm.classList.contains("is-active")) render(); }).observe(adm, { attributes: true, attributeFilter: ["class"] });
  window.OrderOpt = { auto };
})();
