// 🏁 첫 화면: 앱을 새로 열 때(한 번) 보여줄 메뉴. 기본은 홈. 관리자 설정에서 바꾸면 store_settings.opts_json.startTab 에 저장.
(function () {
  const sb = () => window.Store.client();
  const LS = "pcb_starttab", SS = "pcb_started";
  const tabs = () => [...document.querySelectorAll("#tabs .tab[data-tab]")].map((b) => ({ k: b.dataset.tab, t: ((b.querySelector(".ti") || {}).textContent || "").trim() + " " + ((b.querySelector(".tl") || {}).textContent || b.dataset.tab).trim() }));
  const cached = () => { try { return localStorage.getItem(LS) || "home"; } catch (e) { return "home"; } };
  const goTab = (k) => { const b = document.querySelector('#tabs .tab[data-tab="' + k + '"]'); if (b && !b.hidden && !b.classList.contains("ml-locked")) b.click(); };
  // 한 번만(브라우저 탭·앱을 새로 열 때) 첫 화면으로 이동. 이후 자동 새로고침 때는 보던 화면 유지
  try {
    if (!sessionStorage.getItem(SS)) { sessionStorage.setItem(SS, "1"); const k = cached(); if (k && (location.hash || "#home") !== "#" + k) setTimeout(() => goTab(k), 0); }
  } catch (e) {}
  // 앱을 오래(3분 넘게) 닫아 뒀다가 다시 열 때도 첫 화면으로 (브라우저·설치한 앱 모두)
  const HID = "pcb_hidden_at";
  document.addEventListener("visibilitychange", () => {
    try {
      if (document.hidden) { localStorage.setItem(HID, String(Date.now())); return; }
      const t0 = Number(localStorage.getItem(HID) || 0); if (!t0 || Date.now() - t0 < 3 * 60000) return;
      if (document.querySelector("dialog[open]")) return;
      const k = cached(), cur = document.querySelector(".tab.is-active"); if (k && (!cur || cur.dataset.tab !== k)) goTab(k);
    } catch (e) {}
  });
  async function opts() { try { const { data } = await sb().from("store_settings").select("opts_json").maybeSingle(); return (data && data.opts_json) || {}; } catch (e) { return {}; } }
  setTimeout(async () => { const o = await opts(); if (o.startTab) { try { localStorage.setItem(LS, o.startTab); } catch (e) {} } }, 3000);
  async function render() {
    const box = document.getElementById("st-card"); if (!box) return;
    const o = await opts(), cur = o.startTab || "home";
    box.innerHTML = `<h3>🏁 첫 화면</h3><p class="muted">앱을 새로 열었을 때 처음 보여줄 메뉴를 고르세요. 기본은 홈이에요. 폰·PC 모두 같아요.</p>
      <div class="row"><select id="st-sel">${tabs().map((x) => `<option value="${x.k}"${x.k === cur ? " selected" : ""}>${x.t}</option>`).join("")}</select><button type="button" class="btn primary" id="st-save">저장</button></div><p class="muted" id="st-msg"></p>`;
  }
  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#st-save")) return;
    const m = document.getElementById("st-msg"), v = document.getElementById("st-sel").value; m.textContent = "저장 중…";
    const all = Object.assign({}, await opts(), { startTab: v });
    try {
      const { data: row } = await sb().from("store_settings").select("user_id").maybeSingle(); let er;
      if (row) ({ error: er } = await sb().from("store_settings").update({ opts_json: all, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
      else { const { data: s } = await sb().auth.getSession(); ({ error: er } = await sb().from("store_settings").insert({ user_id: s.session.user.id, opts_json: all })); }
      if (er) throw er; try { localStorage.setItem(LS, v); } catch (x) {} m.textContent = "✅ 저장했어요. 다음에 앱을 새로 열 때부터 이 메뉴로 시작해요.";
    } catch (x) { m.textContent = "저장하지 못했어요: " + (x.message || x); }
  });
  const adm = document.getElementById("view-admin");
  if (adm) new MutationObserver(() => { if (adm.classList.contains("is-active")) render(); }).observe(adm, { attributes: true, attributeFilter: ["class"] });
})();
