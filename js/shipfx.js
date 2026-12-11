// ✨ 주문 상태 반짝임(색·속도) — 관리자 설정에서 바꾸고 store_settings.opts_json.shipFx 에 저장합니다.
// 화면에서는 CSS 변수(--fx-ord-c / -s …)만 바꿔서 적용하므로 서버 부담이 없습니다.
(function () {
  const sb = () => window.Store.client();
  const KEYS = [["ord", "주문", "#d62f2f", 2.8], ["prep", "배송 준비중", "#d62f2f", 2.8], ["go", "배송중", "#e67e22", 2.2], ["done", "배송완료", "#1f8f4a", 1.2]];
  const COLORS = [["#d62f2f", "빨강"], ["#e67e22", "주황"], ["#1f8f4a", "초록"], ["#1c6fd1", "파랑"], ["#7b4fb3", "보라"]];
  const LS = "pcb_shipfx";
  const def = () => { const o = { on: true, mode: "card" }; KEYS.forEach(([k, , c, s]) => (o[k] = { c, s })); return o; };
  const clean = (v) => { const d = def(), o = { on: !(v && v.on === false), mode: v && v.mode === "text" ? "text" : "card" }; KEYS.forEach(([k]) => { const x = (v && v[k]) || {}; const c = COLORS.some((q) => q[0] === x.c) ? x.c : d[k].c; let s = Number(x.s); if (!(s >= 0.5 && s <= 10)) s = d[k].s; o[k] = { c, s: Math.round(s * 10) / 10 }; }); return o; };
  function apply(v) {
    const cfg = clean(v), st = document.documentElement.style;
    KEYS.forEach(([k]) => { st.setProperty("--fx-" + k + "-c", cfg[k].c); st.setProperty("--fx-" + k + "-s", cfg[k].s + "s"); });
    document.body.classList.toggle("fx-off", !cfg.on); document.body.classList.toggle("fx-text", cfg.mode === "text");
    return cfg;
  }
  async function opts() { try { const { data } = await sb().from("store_settings").select("opts_json").maybeSingle(); return (data && data.opts_json) || {}; } catch (e) { return {}; } }
  async function pull() { const o = await opts(); if (o.shipFx) { try { localStorage.setItem(LS, JSON.stringify(o.shipFx)); } catch (e) {} apply(o.shipFx); } return o; }
  try { apply(JSON.parse(localStorage.getItem(LS) || "null")); } catch (e) { apply(null); }
  setTimeout(pull, 2500);
  document.addEventListener("click", (e) => { if (e.target.closest(".tab, .sub, [data-orders-load]")) setTimeout(pull, 1500); });

  let cur = def();
  const sample = (k, label, c, s) => `<span class="fx-sample" id="sfx-s-${k}" style="--fx:${c};--fs:${s}s">${label}</span>`;
  async function render() {
    const box = document.getElementById("sfx-card"); if (!box) return;
    const o = await opts(); cur = clean(o.shipFx);
    box.innerHTML = `<h3>✨ 주문 상태 반짝임</h3>
      <p class="muted">상품 입고 화면에서 주문 상태가 반짝이는 방식과 색·속도를 정해요. 칸 전체를 고르면 카드 전체가 상태 색으로 반짝이고, 배송완료는 입고 버튼도 같이 반짝여요. 초 숫자가 작을수록 빨라요.</p>
      <label class="sfx-on"><input type="checkbox" id="sfx-on"${cur.on ? " checked" : ""}> 반짝임 사용</label>
      <div class="sfx-mode"><label><input type="radio" name="sfx-m" value="card"${cur.mode === "card" ? " checked" : ""}> 칸 전체 반짝임 (카드·글자 같이) — 기본</label><label><input type="radio" name="sfx-m" value="text"${cur.mode === "text" ? " checked" : ""}> 글자만 반짝임</label></div>
      <div class="sfx-grid">${KEYS.map(([k, label]) => `<div class="sfx-row" data-k="${k}">
        <div class="sfx-nm">${sample(k, label, cur[k].c, cur[k].s)}</div>
        <div class="sfx-sw">${COLORS.map(([c, n]) => `<button type="button" class="sfx-c${cur[k].c === c ? " on" : ""}" data-c="${c}" style="--c:${c}" title="${n}" aria-label="${n}"></button>`).join("")}</div>
        <label class="sfx-sec"><input type="number" min="0.5" max="10" step="0.1" value="${cur[k].s}"> 초</label></div>`).join("")}</div>
      <div class="row"><button type="button" class="btn primary" id="sfx-save">저장</button><button type="button" class="btn" id="sfx-reset">기본값으로</button></div><p class="muted" id="sfx-msg"></p>`;
  }
  function read() {
    const v = { on: document.getElementById("sfx-on").checked, mode: (document.querySelector('input[name="sfx-m"]:checked') || {}).value };
    document.querySelectorAll("#sfx-card .sfx-row").forEach((r) => { v[r.dataset.k] = { c: (r.querySelector(".sfx-c.on") || {}).dataset.c, s: Number(r.querySelector("input").value) }; });
    return clean(v);
  }
  function preview() { const v = read(); KEYS.forEach(([k]) => { const el = document.getElementById("sfx-s-" + k); if (el) { el.style.setProperty("--fx", v[k].c); el.style.setProperty("--fs", v[k].s + "s"); } }); }
  document.addEventListener("click", async (e) => {
    const c = e.target.closest("#sfx-card .sfx-c");
    if (c) { c.parentNode.querySelectorAll(".sfx-c").forEach((x) => x.classList.remove("on")); c.classList.add("on"); return preview(); }
    if (e.target.closest("#sfx-reset")) { const d = def(); KEYS.forEach(([k]) => { const r = document.querySelector('#sfx-card .sfx-row[data-k="' + k + '"]'); r.querySelectorAll(".sfx-c").forEach((x) => x.classList.toggle("on", x.dataset.c === d[k].c)); r.querySelector("input").value = d[k].s; }); document.getElementById("sfx-on").checked = true; const mr = document.querySelector('input[name="sfx-m"][value="card"]'); if (mr) mr.checked = true; return preview(); }
    if (e.target.closest("#sfx-save")) {
      const m = document.getElementById("sfx-msg"); m.textContent = "저장 중…"; const v = read(); const all = Object.assign({}, await opts(), { shipFx: v });
      try {
        const { data: row } = await sb().from("store_settings").select("user_id").maybeSingle(); let er;
        if (row) ({ error: er } = await sb().from("store_settings").update({ opts_json: all, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
        else { const { data: s } = await sb().auth.getSession(); ({ error: er } = await sb().from("store_settings").insert({ user_id: s.session.user.id, opts_json: all })); }
        if (er) throw er; try { localStorage.setItem(LS, JSON.stringify(v)); } catch (x) {} apply(v); m.textContent = "✅ 저장했어요. 다른 기기에는 화면을 새로 열면 적용돼요.";
      } catch (x) { m.textContent = "저장하지 못했어요: " + (x.message || x); }
    }
  });
  document.addEventListener("input", (e) => { if (e.target.closest("#sfx-card") && (e.target.type === "number" || e.target.id === "sfx-on" || e.target.name === "sfx-m")) preview(); });
  const adm = document.getElementById("view-admin");
  if (adm) new MutationObserver(() => { if (adm.classList.contains("is-active")) render(); }).observe(adm, { attributes: true, attributeFilter: ["class"] });
})();
