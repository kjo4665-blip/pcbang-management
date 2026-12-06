// 모바일 잠금: 폰에서는 관리자 비밀번호를 입력하기 전까지 재고·채팅만 쓸 수 있습니다 (잠금 해제 후 15분 뒤 자동 잠금).
(function () {
  if (!/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) return;
  const OPEN = ["stock", "chat"], LIMIT = 15 * 60 * 1000, KEY = "pcbang.mlock.until";
  let noPw = false, busy = false;
  const until = () => { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch (e) { return 0; } };
  const unlocked = () => noPw || Date.now() < until();
  const cur = () => { const a = document.querySelector(".tab.is-active"); return a ? a.dataset.tab : "home"; };
  const goStock = () => { const t = document.querySelector('.tab[data-tab="stock"]'); if (t) t.click(); };

  const dlg = document.createElement("dialog"); dlg.id = "ml-dlg";
  dlg.innerHTML = `<h3>🔒 관리자 확인</h3><p class="muted">이 메뉴는 관리자 비밀번호가 필요해요. 재고와 채팅은 바로 쓸 수 있어요.</p>
    <input id="ml-pw" type="password" inputmode="text" autocomplete="off" placeholder="관리자 비밀번호" /><div id="ml-msg" class="muted"></div>
    <div class="row"><button id="ml-no" class="btn">취소</button><button id="ml-ok" class="btn primary">확인</button></div>`;
  document.body.appendChild(dlg);
  let want = null;
  function ask(tab) { want = tab; dlg.querySelector("#ml-pw").value = ""; dlg.querySelector("#ml-msg").textContent = ""; if (!dlg.open) dlg.showModal(); setTimeout(() => dlg.querySelector("#ml-pw").focus(), 50); }
  async function submit() {
    const pw = dlg.querySelector("#ml-pw").value, msg = dlg.querySelector("#ml-msg");
    if (!pw) { msg.textContent = "비밀번호를 입력하세요."; return; }
    const r = await window.AdminPw.check(pw);
    if (r === "none") { noPw = true; paint(); dlg.close(); return; }
    if (r !== "ok") { msg.textContent = "비밀번호가 맞지 않아요."; dlg.querySelector("#ml-pw").select(); return; }
    try { sessionStorage.setItem(KEY, String(Date.now() + LIMIT)); } catch (e) {}
    dlg.close(); paint();
    const t = want && document.querySelector(`.tab[data-tab="${want}"]`); if (t) t.click();
  }
  dlg.querySelector("#ml-ok").onclick = submit;
  dlg.querySelector("#ml-pw").addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  dlg.querySelector("#ml-no").onclick = () => dlg.close();

  function paint() {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("ml-locked", !unlocked() && !OPEN.includes(t.dataset.tab)));
    let b = document.getElementById("ml-relock");
    if (unlocked() && !noPw) {
      if (!b) { b = document.createElement("button"); b.id = "ml-relock"; b.className = "tab"; b.style.setProperty("--o", "999"); b.innerHTML = '<span class="ti">🔒</span><span class="tl">잠그기</span>'; b.onclick = () => { try { sessionStorage.removeItem(KEY); } catch (e) {} paint(); guard(); }; document.getElementById("tabs").appendChild(b); }
    } else if (b) b.remove();
  }
  function guard() {
    if (unlocked() || OPEN.includes(cur())) return;
    if (busy) return; busy = true; const want0 = cur();
    goStock(); setTimeout(() => { busy = false; }, 100); ask(want0);
  }

  // 잠긴 메뉴를 누르면 이동하지 않고 비밀번호를 먼저 묻습니다
  document.addEventListener("click", (e) => {
    const t = e.target.closest(".tab[data-tab]"); if (!t || t.id === "ml-relock") return;
    if (!unlocked() && !OPEN.includes(t.dataset.tab)) { e.stopImmediatePropagation(); e.preventDefault(); ask(t.dataset.tab); }
  }, true);
  // 주소·알림 등 다른 길로 들어와도 막습니다
  new MutationObserver(guard).observe(document.getElementById("tabs"), { subtree: true, attributes: true, attributeFilter: ["class"] });
  setInterval(() => { paint(); guard(); }, 15000);

  (async function init() {
    // 로그인될 때까지 기다린 뒤, 관리자 비밀번호가 정해져 있으면 잠급니다 (아직 없으면 잠그지 않음)
    for (let i = 0; i < 120; i++) {
      try {
        const ses = window.Store && (await window.Store.session());
        if (ses) {
          const { data, error } = await window.Store.client().from("staff_lock").select("user_id").maybeSingle();
          if (!error) { noPw = !data; break; }
        }
      } catch (e) {}
      await new Promise((r) => setTimeout(r, 500));
    }
    paint(); guard();
  })();
  paint();
})();
