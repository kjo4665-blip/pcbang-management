// 🛒 이 매장에서 쓰는 구매처: 부족재고/발주 맨 위 체크칸에서 고르고 store_settings.opts_json.vendorsOff 에 저장 (매장마다 따로).
// 꺼 둔 구매처는 부족재고/발주·입고대기/결제 완료·상품 입고·주문 확인·로그인 경고에서 빠집니다. 기본은 모두 켜짐.
(function () {
  let ALL = ["쿠팡", "네이버", "식봄", "삼마유통", "빅푸드"];   // 화면에 보이는 구매처 전부 (품목에 있는 구매처로 늘어남)
  const KEY = { coupang: "쿠팡", naver: "네이버", bigfood: "빅푸드", sikbom: "식봄" };
  const sb = () => window.Store.client();
  let off = [], loaded = false, loading = null, open = false;   // open: 휴대폰에서 구매처 체크칸을 펼쳤는지 (기본은 접힘)
  async function load(force) {
    if (loaded && !force) return off;
    if (loading && !force) return loading;
    loading = (async () => {
      try { const { data } = await sb().from("store_settings").select("opts_json").maybeSingle(); const v = data && data.opts_json && data.opts_json.vendorsOff; off = Array.isArray(v) ? v.filter((x) => typeof x === "string" && x) : []; } catch (e) {}
      loaded = true; loading = null; return off;
    })();
    return loading;
  }
  function fire() { try { document.dispatchEvent(new CustomEvent("vendoruse")); } catch (e) {} }
  // 이름(쿠팡) 또는 키(coupang) 모두 받음
  const isOff = (v) => off.includes(KEY[v] || v);
  async function save(list) {
    const v = list.filter((x) => typeof x === "string" && x);
    const { data: row } = await sb().from("store_settings").select("user_id,opts_json").maybeSingle();
    const all = Object.assign({}, (row && row.opts_json) || {}, { vendorsOff: v });
    let er;
    if (row) ({ error: er } = await sb().from("store_settings").update({ opts_json: all, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
    else { const { data: s } = await sb().auth.getSession(); ({ error: er } = await sb().from("store_settings").insert({ user_id: s.session.user.id, opts_json: all })); }
    if (er) throw er;
    off = v; fire();
  }
  // 부족재고/발주 맨 위 체크칸 (사장·마스터에게만 보임: hide-adm)
  function boxHtml() {
    return `<div class="vu-row hide-adm${open ? " open" : ""}"><span class="vu-t" role="button" tabindex="0" aria-expanded="${open}">이 매장에서 쓰는 구매처<span class="vu-n"> ${ALL.filter((n) => !isOff(n)).length}/${ALL.length}</span></span>${ALL.map((n) => `<label class="vu-c${isOff(n) ? "" : " on"}"><input type="checkbox" data-vu="${n}"${isOff(n) ? "" : " checked"}> ${n}</label>`).join("")}<span class="vu-m muted"></span></div>`;
  }
  function setList(names) { const base = ["쿠팡", "네이버", "식봄", "삼마유통", "빅푸드"]; ALL = [...base, ...(names || []).filter((n) => n && !base.includes(n))]; }
  document.addEventListener("change", async (e) => {
    const c = e.target.closest && e.target.closest("[data-vu]"); if (!c) return;
    const row = c.closest(".vu-row") || document, boxes = [...row.querySelectorAll("[data-vu]")], next = boxes.filter((b) => !b.checked).map((b) => b.dataset.vu);
    if (next.length === boxes.length) { c.checked = true; const m = row.querySelector(".vu-m"); if (m) m.textContent = "하나는 켜 두어야 해요."; return; }
    const m = row.querySelector(".vu-m"); if (m) m.textContent = "저장 중…";
    try { await save(next); const m2 = document.querySelector(".vu-m"); if (m2) m2.textContent = "✅ 저장했어요"; }
    catch (err) { c.checked = !c.checked; const m2 = row.querySelector(".vu-m"); if (m2) m2.textContent = "저장 실패: " + (err.message || err); }
  });
  function toggle(e) {
    const t = e.target.closest && e.target.closest(".vu-t"); if (!t || !window.matchMedia("(max-width: 700px)").matches) return;
    if (e.type === "keydown") { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); }
    open = t.closest(".vu-row").classList.toggle("open"); t.setAttribute("aria-expanded", open);
  }
  document.addEventListener("click", toggle);
  document.addEventListener("keydown", toggle);
  window.VendorUse = { get ALL() { return ALL; }, setList, load, isOff, off: () => off.slice(), boxHtml };
})();
