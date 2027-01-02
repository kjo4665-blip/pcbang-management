// 🏁 첫 화면: 앱을 새로 열 때(한 번) 보여줄 메뉴. 기본은 홈. 관리자 설정에서 바꾸면 store_settings.opts_json.startTab 에 저장.
(function () {
  if (/[?&]chatwin=1/.test(location.search)) return;   // 별도 채팅창은 첫 화면(홈)으로 보내지 않음
  const sb = () => window.Store.client();
  const LS = "pcb_starttab", SS = "pcb_started";
  const tabs = () => [...document.querySelectorAll("#tabs .tab[data-tab]")].map((b) => ({ k: b.dataset.tab, t: ((b.querySelector(".ti") || {}).textContent || "").trim() + " " + ((b.querySelector(".tl") || {}).textContent || b.dataset.tab).trim() }));
  const cached = () => { try { return localStorage.getItem(LS) || "home"; } catch (e) { return "home"; } };
  const goTab = (k) => { const b = document.querySelector('#tabs .tab[data-tab="' + k + '"]'); if (b && !b.hidden && !b.classList.contains("ml-locked")) b.click(); };
  // 한 번만(브라우저 탭·앱을 새로 열 때) 첫 화면으로 이동. 이후 자동 새로고침 때는 보던 화면 유지
  // 폰 브라우저는 오래 둔 탭을 다시 열 때 페이지를 새로 불러오면서 예전 주소(#stock 등)와 세션을 그대로 살려 둡니다.
  // 그래서 "15초 넘게 화면을 안 본 뒤 새로 불러온 경우"도 새로 연 것으로 보고 첫 화면으로 보냅니다.
  const HID = "pcb_hidden_at";
  window.__ipgoLink = location.hash === "#ipgo";   // 입고 확인 바로가기 주소로 들어오면 첫 화면으로 옮기지 않음 (ipgonav.js)
  let startedTab = "", startedAt = 0;
  // 폰에서 상품·채팅 링크로 잠깐 나갔다가 뒤로 가기로 돌아온 경우는 첫 화면으로 보내지 않음 (mobilelinks.js가 표시)
  const cameBack = () => { try { const t = Number(sessionStorage.getItem("pcb_nav_out") || 0); sessionStorage.removeItem("pcb_nav_out"); return t && Date.now() - t < 3 * 3600000; } catch (e) { return false; } };
  try {
    const t0 = Number(sessionStorage.getItem(HID) || 0), stale = !document.hidden && t0 && Date.now() - t0 >= 15000 && !cameBack();
    if (!sessionStorage.getItem(SS) || stale) {
      sessionStorage.setItem(SS, "1"); if (!document.hidden) sessionStorage.removeItem(HID);
      const k = cached(); startedTab = k; startedAt = Date.now();
      if (k && !window.__ipgoLink && (location.hash || "#home") !== "#" + k) setTimeout(() => goTab(k), 0);
    }
  } catch (e) {}
  // 앱을 오래(15초 넘게) 닫아 뒀다가 다시 열 때도 첫 화면으로 (브라우저·설치한 앱 모두)
  document.addEventListener("visibilitychange", () => {
    try {
      if (document.hidden) { localStorage.setItem(HID, String(Date.now())); sessionStorage.setItem(HID, String(Date.now())); return; }
      const t0 = Number(localStorage.getItem(HID) || 0); localStorage.removeItem(HID); sessionStorage.removeItem(HID); if (!t0 || Date.now() - t0 < 15000 || cameBack()) return;   // 다시 보이면 기록을 지워 둠 (그 뒤 새로고침 때 첫 화면으로 튀지 않게)
      if (document.querySelector("dialog[open]")) return;
      const k = cached(), cur = document.querySelector(".tab.is-active"); if (k && (!cur || cur.dataset.tab !== k)) goTab(k);
    } catch (e) {}
  });
  async function opts() { try { const { data } = await sb().from("store_settings").select("opts_json").maybeSingle(); return (data && data.opts_json) || {}; } catch (e) { return {}; } }
  setTimeout(async () => {
    const o = await opts(); if (!o.startTab) return;
    try { localStorage.setItem(LS, o.startTab); } catch (e) {}
    // 이 기기에 저장돼 있던 첫 화면이 예전 값이었으면, 방금 새로 연 경우에 한해 서버에 저장된 첫 화면으로 바로 옮김 (그사이 다른 메뉴를 눌렀으면 그대로 둠)
    const cur = document.querySelector(".tab.is-active");
    if (!window.__ipgoLink && startedAt && Date.now() - startedAt < 15000 && o.startTab !== startedTab && cur && cur.dataset.tab === (startedTab || "home")) goTab(o.startTab);
  }, 3000);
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
