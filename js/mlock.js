// 모바일 잠금: 폰에서는 관리자 비밀번호를 입력하기 전까지 재고·채팅만 쓸 수 있습니다 (잠금 해제 후 15분 뒤 자동 잠금).
(function () {
  if (!/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) return;
  const OPEN0 = ["board", "schedule", "stock", "chat", "repair", "checklist", "suggest", "guide", "recipebook"], LIMIT = 30 * 60 * 1000, KEY = "pcbang.mlock.until", FKEY = "pcbang.mlock.forever";
  const OPEN = OPEN0.slice(), base = { list: OPEN0.slice() }; // 매장이 정한 폰 허용 메뉴(base) + 알바 계정은 홈도 열어 둡니다
  const syncOpen = () => { const st = document.body.classList.contains("role-staff"), before = OPEN.join(","); OPEN.splice(0, OPEN.length, ...base.list.filter((x) => x !== "home"), ...(st || base.list.includes("home") ? ["home"] : [])); return before !== OPEN.join(","); };
  new MutationObserver(() => { if (syncOpen() && window.MLock) { window.MLock.syncOpen(); } }).observe(document.body, { attributes: true, attributeFilter: ["class"] }); syncOpen();
  let noPw = false, busy = false;
  const until = () => { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch (e) { return 0; } };
  const forever = () => { try { return localStorage.getItem(FKEY) === "1"; } catch (e) { return false; } };
  const unlocked = () => !document.body.classList.contains("role-staff") && (noPw || forever() || /\brole-(owner|master)\b/.test(document.body.className) || Date.now() < until());
  const cur = () => { const a = document.querySelector(".tab.is-active"); return a ? a.dataset.tab : "home"; };
  const goStock = () => { const k = (document.body.classList.contains("role-staff") && OPEN.includes("home")) ? "home" : OPEN.includes("stock") ? "stock" : (OPEN.includes("home") ? "home" : OPEN[0]); const t = document.querySelector('.tab[data-tab="' + k + '"]'); if (t) t.click(); };

  const dlg = document.createElement("dialog"); dlg.id = "ml-dlg";
  dlg.innerHTML = `<h3>🔒 관리자 확인</h3><p class="muted">이 메뉴는 관리자 비밀번호가 필요해요. 재고·채팅·컴퓨터 유지보수·업무리스트·건의/오류 게시판은 바로 쓸 수 있어요.</p>
    <input id="ml-pw" type="password" inputmode="text" autocomplete="off" placeholder="관리자 비밀번호" /><label class="ml-keep"><input type="checkbox" id="ml-keep" /> 이 폰은 내 폰이에요 (관리자 계속 유지)</label><div id="ml-msg" class="muted"></div>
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
    if (dlg.querySelector("#ml-keep").checked) { try { localStorage.setItem(FKEY, "1"); } catch (e) {} }
    a2 = a1 = false; dlg.close(); paint();
    const t = want && document.querySelector(`.tab[data-tab="${want}"]`); if (t) t.click();
  }
  dlg.querySelector("#ml-ok").onclick = submit;
  dlg.querySelector("#ml-pw").addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  dlg.querySelector("#ml-no").onclick = () => dlg.close();

  // 만료 2분·1분 전에 연장 여부를 묻습니다 (예 → 다시 15분)
  const ex = document.createElement("dialog"); ex.id = "ml-ex";
  ex.innerHTML = `<h3>⏱️ 잠금 해제 연장</h3><p>잠금이 <b id="ml-left"></b> 뒤에 다시 걸려요.<br>연장하시겠습니까?</p><div class="row"><button id="ml-exno" class="btn">아니오</button><button id="ml-exyes" class="btn primary">예 (30분 연장)</button></div>`;
  document.body.appendChild(ex);
  let a2 = false, a1 = false;
  const fmt = (ms) => { const t = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(t / 60) + "분 " + String(t % 60).padStart(2, "0") + "초"; };
  ex.querySelector("#ml-exyes").onclick = () => { try { sessionStorage.setItem(KEY, String(Date.now() + LIMIT)); } catch (e) {} a2 = a1 = false; ex.close(); paint(); };
  ex.querySelector("#ml-exno").onclick = () => ex.close();
  ex.addEventListener("cancel", () => ex.close());
  setInterval(() => {
    if (noPw || forever()) return;
    const rem = until() - Date.now();
    if (rem <= 0) { if (ex.open) ex.close(); return; }
    if (ex.open) ex.querySelector("#ml-left").textContent = fmt(rem);
    if (dlg.open) return;
    if (rem <= 60000 && !a1) { a1 = a2 = true; ex.querySelector("#ml-left").textContent = fmt(rem); if (!ex.open) ex.showModal(); }
    else if (rem <= 120000 && rem > 60000 && !a2) { a2 = true; ex.querySelector("#ml-left").textContent = fmt(rem); if (!ex.open) ex.showModal(); }
  }, 1000);

  // 잠금 중에는 재고 메뉴에서 '재고조사' 화면만 쓰게 합니다
  function ensureAudit() {
    if (unlocked() || !window.StockModule) return;
    if (!document.querySelector('#stock-sub .sub.is-active[data-sub="audit"]')) window.StockModule.setSub("audit");
  }
  function paint() {
    const locked = !unlocked();
    document.body.classList.toggle("ml-lock", locked);
    ensureAudit();
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("ml-locked", locked && !OPEN.includes(t.dataset.tab) && t.id !== "ml-admin"));
    const nav = document.getElementById("tabs"); if (nav) nav.classList.toggle("ml-on", locked);
    let r = document.getElementById("ml-relock"), ad = document.getElementById("ml-admin");
    if (!locked && !noPw) {
      if (ad) ad.remove();
      if (!r) { r = document.createElement("button"); r.id = "ml-relock"; r.className = "tab"; r.style.setProperty("--o", "999"); r.innerHTML = '<span class="ti">🔒</span><span class="tl">잠그기</span>'; r.onclick = () => { try { sessionStorage.removeItem(KEY); localStorage.removeItem(FKEY); } catch (e) {} paint(); guard(); }; nav.appendChild(r); }
    } else {
      if (r) r.remove();
      if (locked && !ad) { ad = document.createElement("button"); ad.id = "ml-admin"; ad.className = "tab"; ad.style.setProperty("--o", "999"); ad.innerHTML = '<span class="ti">🔓</span><span class="tl">관리자</span>'; ad.onclick = () => ask("home"); nav.appendChild(ad); }
    }
  }
  (function () { let last = ""; const key = () => (document.body.className.match(/\brole-(owner|master|staff)\b/) || [""])[0]; last = key();
    new MutationObserver(() => { const k = key(); if (k !== last) { last = k; paint(); guard(); } }).observe(document.body, { attributes: true, attributeFilter: ["class"] }); })();
  window.MLock = { syncOpen() { syncOpen(); paint(); }, setOpen(list) { base.list = (list || []).slice(); syncOpen(); paint(); guard(); setTimeout(guard, 250); }, unlockAdmin() { try { sessionStorage.setItem(KEY, String(Date.now() + LIMIT)); } catch (e) {} a2 = a1 = false; paint(); }, lock() { try { sessionStorage.removeItem(KEY); localStorage.removeItem(FKEY); } catch (e) {} paint(); guard(); } };
  function guard() {
    if (!unlocked() && cur() === "stock") ensureAudit();
    if (unlocked() || OPEN.includes(cur())) return;
    if (busy) return; busy = true; const want0 = cur();
    goStock(); setTimeout(() => { busy = false; }, 100); if (want0 !== "home") ask(want0);
  }

  // 잠긴 메뉴를 누르면 이동하지 않고 비밀번호를 먼저 묻습니다
  document.addEventListener("click", (e) => {
    const t = e.target.closest(".tab[data-tab]"); if (!t) return;
    if (t.id !== "ml-admin" && !unlocked() && !OPEN.includes(t.dataset.tab)) { e.stopImmediatePropagation(); e.preventDefault(); ask(t.dataset.tab); }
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
