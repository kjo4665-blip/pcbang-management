// 마스터가 「직원관리」 메뉴를 열 때는 마스터 로그인 비밀번호를 한 번 더 묻습니다 (맞으면 10분 동안 다시 안 물음). 사장 계정은 묻지 않아요.
(function () {
  const KEY = "pcbang.stafflock.until", MIN = 10 * 60 * 1000;
  const isMaster = () => document.body.classList.contains("role-master");
  const until = () => { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch (e) { return 0; } };
  const ok = () => Date.now() < until();
  const cur = () => { const a = document.querySelector("#tabs .tab.is-active[data-tab]"); return a ? a.dataset.tab : ""; };
  const home = () => { const h = document.querySelector('#tabs .tab[data-tab="home"]'); if (h) h.click(); };
  let dlg = null, busy = false;

  function ask() {
    return new Promise((resolve) => {
      if (!dlg) {
        dlg = document.createElement("dialog"); dlg.id = "sl-dlg"; dlg.className = "rep-dlg";
        dlg.innerHTML = `<h3>🔒 마스터 비밀번호</h3><p class="muted">직원관리는 마스터 비밀번호를 한 번 더 입력해야 열려요.</p>
          <input id="sl-pw" type="password" autocomplete="current-password" placeholder="마스터 로그인 비밀번호" /><div id="sl-msg" class="muted"></div>
          <div class="row"><button type="button" id="sl-no" class="btn">취소</button><button type="button" id="sl-ok" class="btn primary">확인</button></div>`;
        document.body.appendChild(dlg);
      }
      const pw = dlg.querySelector("#sl-pw"), msg = dlg.querySelector("#sl-msg");
      pw.value = ""; msg.textContent = "";
      const end = (v) => { try { dlg.close(); } catch (e) {} resolve(v); };
      const go = async () => {
        if (!pw.value) { msg.textContent = "비밀번호를 입력하세요."; return; }
        msg.textContent = "확인 중…";
        try {
          const sb = window.Store.client();
          const { data: s } = await sb.auth.getSession();
          const email = s && s.session && s.session.user && s.session.user.email;
          if (!email) throw new Error("로그인 정보를 찾지 못했어요.");
          const { error } = await sb.auth.signInWithPassword({ email, password: pw.value });
          if (error) { msg.textContent = "비밀번호가 맞지 않아요."; pw.select(); return; }
          try { sessionStorage.setItem(KEY, String(Date.now() + MIN)); } catch (e) {}
          end(true);
        } catch (e) { msg.textContent = "확인하지 못했어요: " + (e.message || e); }
      };
      dlg.querySelector("#sl-ok").onclick = go; dlg.querySelector("#sl-no").onclick = () => end(false);
      pw.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
      dlg.oncancel = () => end(false);
      dlg.showModal(); setTimeout(() => pw.focus(), 50);
    });
  }

  // 직원관리 탭을 누르면 이동하기 전에 비밀번호부터 묻습니다
  document.addEventListener("click", async (e) => {
    const t = e.target.closest('.tab[data-tab="staff"]');
    if (!t || !isMaster() || ok()) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (busy) return; busy = true;
    const yes = await ask(); busy = false;
    if (yes) t.click();
  }, true);

  // 주소 직접 입력·알림 등 다른 길로 들어와도 막습니다
  const nav = document.getElementById("tabs");
  if (nav) new MutationObserver(() => { if (isMaster() && !ok() && !busy && cur() === "staff") { home(); ask().then((yes) => { if (yes) { const s = document.querySelector('#tabs .tab[data-tab="staff"]'); if (s) s.click(); } }); busy = true; setTimeout(() => { busy = false; }, 300); } })
    .observe(nav, { subtree: true, attributes: true, attributeFilter: ["class"] });
})();
