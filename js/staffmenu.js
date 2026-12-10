// 알바(일반 화면)에 보여줄 메뉴를 PC·폰 따로 허용/불가로 정합니다. 매장별로 store_settings.staff_menu_json 에 저장.
//  PC: 관리자 모드를 열지 않은 일반 화면 / 폰: 잠금 화면 — 알바 계정은 항상 이 화면입니다.
(function () {
  const sb = () => window.Store.client();
  const NEVER = ["home", "team", "admin", "staff"];                       // 항상 사장·마스터 전용 (홈은 항상 허용)
  const DEF_PC = ["board", "schedule", "settle", "order", "notice", "chat", "attendance", "checklist", "repair", "suggest", "guide", "recipebook"];
  const DEF_MOB = ["board", "schedule", "stock", "chat", "repair", "checklist", "suggest", "guide", "recipebook"];
  let cfg = { pc: DEF_PC.slice(), mobile: DEF_MOB.slice() };
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function applyCfg() {
    try { window.PcMode && window.PcMode.setAllow && window.PcMode.setAllow(cfg.pc); } catch (e) {}
    try { window.MLock && window.MLock.setOpen && window.MLock.setOpen(cfg.mobile); } catch (e) {}
  }
  const menus = () => [...document.querySelectorAll("#tabs .tab[data-tab]")].filter((t) => !t.classList.contains("tab-copy") && !NEVER.includes(t.dataset.tab))
    .map((t) => ({ k: t.dataset.tab, ico: (t.querySelector(".ti") || {}).textContent || "", label: ((t.querySelector(".tl") || {}).textContent || t.dataset.tab).trim() }))
    .filter((m, i, a) => a.findIndex((x) => x.k === m.k) === i);
  function render() {
    const box = $("#sm-card"); if (!box) return;
    const rows = menus().map((m) => `<tr><td>${esc(m.ico)} ${esc(m.label)}</td><td><input type="checkbox" data-sm="pc" data-k="${m.k}"${cfg.pc.includes(m.k) ? " checked" : ""}></td><td><input type="checkbox" data-sm="mobile" data-k="${m.k}"${cfg.mobile.includes(m.k) ? " checked" : ""}></td></tr>`).join("");
    box.innerHTML = `<h3>👥 알바 메뉴 허용 (PC · 폰)</h3>
      <p class="muted">체크한 메뉴만 알바에게 보입니다. 알바 계정과, 관리자 모드를 열지 않은 평소 화면에 똑같이 적용돼요. 매장 · 직원 · 직원관리 · 관리자 설정은 항상 사장님·마스터만 볼 수 있고, 홈은 항상 보입니다.</p>
      <table><thead><tr><th>메뉴</th><th>🖥 PC</th><th>📱 폰</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="row"><button type="button" class="btn primary" id="sm-save">저장</button><button type="button" class="btn" id="sm-reset">처음 설정으로</button></div>
      <p class="muted" id="sm-msg">PC의 「재고」는 체크하면 재고 화면 전체가 열리고, 체크 안 하면 재고조사·결제완료만 보여요.</p>`;
  }
  function read() {
    const g = (w) => [...document.querySelectorAll(`#sm-card input[data-sm="${w}"]:checked`)].map((i) => i.dataset.k);
    return { pc: g("pc"), mobile: g("mobile") };
  }
  async function save() {
    const msg = $("#sm-msg"), v = read();
    msg.textContent = "저장 중…";
    try {
      const { data: row } = await sb().from("store_settings").select("user_id").maybeSingle();
      let er;
      if (row) ({ error: er } = await sb().from("store_settings").update({ staff_menu_json: v, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
      else { const { data: s } = await sb().auth.getSession(); ({ error: er } = await sb().from("store_settings").insert({ user_id: s.session.user.id, staff_menu_json: v })); }
      if (er) throw er;
      cfg = v; applyCfg(); msg.textContent = "✅ 저장했어요. 알바 화면에는 새로고침하면 반영돼요.";
    } catch (e) { msg.textContent = "저장하지 못했어요: " + (e.message || e); }
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#sm-save")) save();
    else if (e.target.closest("#sm-reset")) { cfg = { pc: DEF_PC.slice(), mobile: DEF_MOB.slice() }; render(); const m = $("#sm-msg"); if (m) m.textContent = "처음 설정으로 돌렸어요. 「저장」을 눌러야 적용돼요."; }
  });
  const adm = document.getElementById("view-admin");
  if (adm) new MutationObserver(() => { if (adm.classList.contains("is-active")) render(); }).observe(adm, { attributes: true, attributeFilter: ["class"] });

  async function load() {
    for (let i = 0; i < 60; i++) { try { if (window.Store && window.Store.client && (await sb().auth.getSession()).data.session) break; } catch (e) {} await new Promise((r) => setTimeout(r, 500)); }
    try {
      const { data } = await sb().from("store_settings").select("staff_menu_json").maybeSingle();
      const j = data && data.staff_menu_json;
      if (j && Array.isArray(j.pc) && Array.isArray(j.mobile)) cfg = { pc: j.pc, mobile: j.mobile };
    } catch (e) {}
    if (document.readyState !== "complete") await new Promise((r) => window.addEventListener("load", r, { once: true }));   // 다른 스크립트가 다 뜰 때까지 기다림
    applyCfg(); render();
  }
  load();
})();
