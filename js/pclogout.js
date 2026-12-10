// PC 에서 사장·마스터가 로그아웃하려면 '지금 로그인한 계정'의 비밀번호를 다시 입력해야 합니다 (로그인은 계속 유지).
// 폰(모바일)과 알바 계정은 그대로 바로 로그아웃됩니다.
(function () {
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  if (mobile) return;
  const $ = (s) => document.querySelector(s);
  const isBoss = () => document.body.classList.contains("role-owner") || document.body.classList.contains("role-master");
  const who = () => (document.body.classList.contains("role-owner") ? "사장" : "마스터");
  let dlg = null;
  function ensure() {
    if (dlg) return dlg;
    dlg = document.createElement("dialog"); dlg.id = "lo-dlg"; dlg.className = "cl-dlg";
    dlg.innerHTML = `<div class="cl-form"><h3>🔒 로그아웃 확인</h3><p class="muted" id="lo-who"></p>
      <input id="lo-pw" type="password" autocomplete="current-password" placeholder="비밀번호" />
      <p id="lo-msg" class="muted" style="color:#e0302c"></p>
      <div class="cl-row cl-btns"><button type="button" class="btn" id="lo-no">취소</button><button type="button" class="btn primary" id="lo-ok">로그아웃</button></div></div>`;
    document.body.appendChild(dlg);
    return dlg;
  }
  async function ask() {
    const d = ensure(), sb = window.Store.client();
    const ses = await window.Store.session(); const email = ses && ses.user && ses.user.email;
    if (!email) { await window.Store.signOut(); location.reload(); return; }
    $("#lo-who").textContent = `${who()} 계정(${email})의 비밀번호를 입력하면 로그아웃돼요.`;
    $("#lo-pw").value = ""; $("#lo-msg").textContent = ""; d.showModal(); setTimeout(() => $("#lo-pw").focus(), 50);
    const go = async () => {
      const pw = $("#lo-pw").value; if (!pw) { $("#lo-msg").textContent = "비밀번호를 입력하세요."; return; }
      $("#lo-ok").disabled = true;
      try {
        const { error } = await sb.auth.signInWithPassword({ email, password: pw });
        if (error) { $("#lo-msg").textContent = "비밀번호가 맞지 않아요."; $("#lo-pw").select(); return; }
        d.close(); await window.Store.signOut(); location.reload();
      } catch (e) { $("#lo-msg").textContent = "확인하지 못했어요. 인터넷을 확인해 주세요."; } finally { $("#lo-ok").disabled = false; }
    };
    $("#lo-ok").onclick = go; $("#lo-no").onclick = () => d.close(); $("#lo-pw").onkeydown = (e) => { if (e.key === "Enter") go(); };
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("#btn-logout, #tm-ns-out"); if (!b || !isBoss()) return;
    e.preventDefault(); e.stopImmediatePropagation(); ask();
  }, true);
})();
