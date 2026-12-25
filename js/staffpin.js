// 직원 선택 + 개인 비밀번호(숫자 4자리) 로그인 — 폰에서만. 비밀번호 확인은 서버(staff-auth)가 합니다.
// 로그인하면 window.Staff = {id, name} 이 되어 고장 작성자·재고조사·채팅·업무리스트에 이름이 자동으로 들어갑니다.
(function () {
  const KEY = "pcbang.staff", AKEY = "pcbang.staff.admin", HOURS = 8;
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const esc = window.Common.esc;
  const call = async (body) => {
    const { data, error } = await Store.client().functions.invoke("staff-auth", { body });
    if (error && !data) throw error;
    return data || {};
  };
  // 로그인은 이 탭/앱을 쓰는 동안만 유지 (sessionStorage). 앱을 새로 열면 매번 이름을 다시 고릅니다.
  try { localStorage.removeItem(KEY); } catch (e) {}
  // 관리자로 들어가면 이 폰에서는 계속 유지 (localStorage). 직원은 기존대로 앱을 닫으면 다시 이름을 고릅니다.
  const adminKept = () => { try { return localStorage.getItem(AKEY) === "1"; } catch (e) { return false; } };
  const read = () => { try { const o = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (o && o.until > Date.now()) return o; } catch (e) {} return adminKept() ? { id: "admin", name: "관리자", until: Infinity } : null; };
  const write = (o) => { try { o ? sessionStorage.setItem(KEY, JSON.stringify(o)) : sessionStorage.removeItem(KEY); if (!o) localStorage.removeItem(AKEY); else if (o.id === "admin") localStorage.setItem(AKEY, "1"); } catch (e) {} };
  const set = (o) => { window.Staff = o ? { id: o.id, name: o.name } : null; };
  set(read());

  // ---------- 관리자 화면: 직원 상세에 폰 비밀번호 설정 칸 ----------
  function injectPinSection() {
    const box = document.getElementById("staff-detail"); if (!box || box.hidden || box.querySelector("#sf-pin-sec")) return;
    const notes = box.querySelector("#sf-notes"); if (!notes) return;
    const sec = document.createElement("div"); sec.className = "stf-sec"; sec.id = "sf-pin-sec";
    sec.innerHTML = `<h3>📱 폰 로그인 비밀번호</h3><p class="muted">직원이 폰에서 이름을 고르고 입력하는 숫자 4자리예요. 처음에는 모두 <b>1234</b>이고, 직원이 폰에서 직접 바꿀 수 있어요. <b id="sf-pin-st">확인 중…</b></p>
      <div class="row"><input id="sf-pin" type="password" inputmode="numeric" maxlength="4" placeholder="숫자 4자리" autocomplete="new-password" style="max-width:160px" />
      <button class="btn primary" id="sf-pin-save" type="button">비밀번호 저장</button><button class="btn" id="sf-pin-clear" type="button">1234로 되돌리기</button></div><p class="muted" id="sf-pin-msg"></p>`;
    notes.closest(".stf-sec").before(sec);
    call({ action: "list" }).then((r) => { const e = (r.employees || []).find((x) => x.id === box.dataset.emp); const st = sec.querySelector("#sf-pin-st"); if (st) st.textContent = e ? (e.is_default ? "지금은 처음 번호(1234)" : "✅ 직원이 정한 번호 사용 중") : ""; }).catch(() => {});
  }
  new MutationObserver(injectPinSection).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("click", async (e) => {
    const sv = e.target.closest("#sf-pin-save"), cl = e.target.closest("#sf-pin-clear"); if (!sv && !cl) return;
    const box = document.getElementById("staff-detail"), id = box && box.dataset.emp, msg = document.getElementById("sf-pin-msg"), inp = document.getElementById("sf-pin");
    if (!id) return;
    try {
      if (sv) {
        if (!/^\d{4}$/.test(inp.value)) { msg.textContent = "숫자 4자리를 입력해 주세요."; return; }
        const pinSaved = inp.value; const r = await call({ action: "set", employee_id: id, pin: inp.value });
        if (!r.ok) throw new Error(r.error || "저장 실패");
        inp.value = ""; msg.textContent = "✅ 저장했어요."; document.getElementById("sf-pin-st").textContent = inp.value === "" && /^1234$/.test(pinSaved) ? "지금은 처음 번호(1234)" : "✅ 직원이 정한 번호 사용 중";
      } else {
        if (!confirm("이 직원의 폰 비밀번호를 처음 번호(1234)로 되돌릴까요?")) return;
        await call({ action: "clear", employee_id: id }); msg.textContent = "1234로 되돌렸어요."; document.getElementById("sf-pin-st").textContent = "지금은 처음 번호(1234)";
      }
    } catch (err) { msg.textContent = "실패: " + (err.message || err); }
  });

  if (!isMobile) return;

  // ---------- 폰: 로그인 화면 ----------
  let ov = null, emps = [];
  function navBtn() {
    const nav = document.getElementById("tabs"), s = window.Staff;
    let b = document.getElementById("sp-me");
    if (!s) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("button"); b.id = "sp-me"; b.className = "tab"; b.style.setProperty("--o", "1000"); b.onclick = async () => { const s = window.Staff; if (!s) return; if (s.id === "admin") { if (!confirm("로그아웃할까요?\n(지금 계정에서 나가고, 다른 아이디로 다시 로그인할 수 있어요)")) return; try { await window.Store.signOut(); } catch (e) {} write(null); set(null); try { sessionStorage.clear(); } catch (e) {} location.reload(); return; } if (s.id !== "admin" && confirm("비밀번호를 바꿀까요?\n(취소를 누르면 다음 단계에서 나가기를 물어봐요)")) return changeScreen({ id: s.id, name: s.name }, "", false); if (confirm("나가시겠어요? (다음 사람이 이름을 고를 수 있어요)")) logout(); }; nav.appendChild(b); }
    b.innerHTML = `<span class="ti">👤</span><span class="tl">${esc(s.name)} · ${s.id === "admin" ? "로그아웃" : "비번/나가기"}</span>`;
  }
  function logout() { write(null); set(null); window.dispatchEvent(new Event("staffchange")); if (window.MLock) window.MLock.lock(); navBtn(); show(); }
  function done(o) {
    const rec = { id: o.id, name: o.name, until: Date.now() + HOURS * 3600 * 1000 };
    write(rec); set(rec); window.dispatchEvent(new Event("staffchange")); if (ov) { ov.remove(); ov = null; document.documentElement.style.overflow = ""; }
    navBtn();
    try { const sel = document.getElementById("worker-select"); if (sel && o.name !== "관리자") sel.value = o.name; } catch (e) {}
  }
  function frame(inner) { ov.innerHTML = `<div class="sp-box">${inner}</div>`; }
  function pickScreen(msg) {
    frame(`<h2>누구세요?</h2><p class="muted">${msg || "이름을 누르고 비밀번호를 입력해 주세요. (처음 비밀번호는 1234)"}</p>
      <div class="sp-grid">${emps.map((e) => `<button class="sp-name" data-id="${e.id}">${esc(e.name)}</button>`).join("") || '<p class="muted">등록된 직원이 없어요.</p>'}</div>
      <button class="sp-link" id="sp-admin">관리자로 들어가기</button>`);
    ov.querySelectorAll(".sp-name").forEach((b) => (b.onclick = () => pinScreen(emps.find((x) => x.id === b.dataset.id))));
    ov.querySelector("#sp-admin").onclick = adminScreen;
  }
  function pinScreen(emp) {
    if (!emp.has_pin) { pickScreen(`${esc(emp.name)}님은 비밀번호가 아직 없어요. 관리자에게 알려 주세요.`); return; }
    let pin = "", busy = false;
    frame(`<h2>${esc(emp.name)}</h2><div class="sp-dots" id="sp-dots"></div><p id="sp-msg" class="sp-msg">비밀번호 4자리를 눌러 주세요</p>
      <div class="sp-pad">${[1,2,3,4,5,6,7,8,9,"back",0,"clr"].map((k) => `<button class="sp-k" data-k="${k}">${k === "back" ? "←" : k === "clr" ? "지움" : k}</button>`).join("")}</div>
      <button class="sp-link" id="sp-back">다른 사람이에요</button>`);
    const dots = () => { ov.querySelector("#sp-dots").innerHTML = [0,1,2,3].map((i) => `<i class="${i < pin.length ? "on" : ""}"></i>`).join(""); }; dots();
    const msg = (t) => { ov.querySelector("#sp-msg").textContent = t; };
    ov.querySelector("#sp-back").onclick = () => pickScreen();
    ov.querySelectorAll(".sp-k").forEach((b) => (b.onclick = async () => {
      if (busy) return; const k = b.dataset.k;
      if (k === "back") pin = pin.slice(0, -1); else if (k === "clr") pin = ""; else if (pin.length < 4) pin += k;
      dots();
      if (pin.length === 4) {
        busy = true; msg("확인 중…");
        try {
          const r = await call({ action: "verify", employee_id: emp.id, pin });
          if (r.ok) return r.is_default ? changeScreen({ id: r.id, name: r.name }, pin, true) : done({ id: r.id, name: r.name });
          pin = ""; dots();
          msg(r.locked ? `${r.error} (${Math.ceil((r.wait || 300) / 60)}분 뒤 다시)` : r.no_pin ? r.error : `${r.error} (${r.left}번 남았어요)`);
        } catch (e) { pin = ""; dots(); msg("확인하지 못했어요. 인터넷을 확인해 주세요."); }
        busy = false;
      }
    }));
  }
  // 비밀번호 바꾸기 (처음 로그인이면 old=1234 로 자동, '나중에' 가능)
  function changeScreen(who, oldPin, first) {
    if (!ov) { ov = document.createElement("div"); ov.id = "sp-ov"; document.body.appendChild(ov); document.documentElement.style.overflow = "hidden"; }
    frame(`<h2>${first ? "비밀번호를 바꿔 주세요" : "비밀번호 바꾸기"}</h2><p class="muted">${first ? "지금은 처음 번호(1234)예요. 원하는 숫자 4자리로 바꾸면 다른 사람이 내 이름으로 들어오기 어려워요." : "숫자 4자리로 입력해 주세요."}</p>
      ${first ? "" : '<input id="sp-old" type="password" inputmode="numeric" maxlength="4" placeholder="지금 비밀번호" autocomplete="off" />'}
      <input id="sp-new" type="password" inputmode="numeric" maxlength="4" placeholder="새 비밀번호 (숫자 4자리)" autocomplete="off" />
      <input id="sp-new2" type="password" inputmode="numeric" maxlength="4" placeholder="새 비밀번호 한 번 더" autocomplete="off" />
      <p id="sp-msg" class="sp-msg"></p><button class="btn primary sp-ok" id="sp-ok">바꾸기</button><button class="sp-link" id="sp-skip">${first ? "나중에 하기" : "취소"}</button>`);
    const msg = (t) => { ov.querySelector("#sp-msg").textContent = t; };
    ov.querySelector("#sp-skip").onclick = () => { if (first) done(who); else { ov.remove(); ov = null; document.documentElement.style.overflow = ""; } };
    ov.querySelector("#sp-ok").onclick = async () => {
      const o = first ? oldPin : ov.querySelector("#sp-old").value, n = ov.querySelector("#sp-new").value, n2 = ov.querySelector("#sp-new2").value;
      if (!/^\d{4}$/.test(o) || !/^\d{4}$/.test(n)) return msg("숫자 4자리로 입력해 주세요.");
      if (n !== n2) return msg("새 비밀번호 두 칸이 서로 달라요.");
      msg("저장 중…");
      try {
        const r = await call({ action: "change", employee_id: who.id, old_pin: o, new_pin: n });
        if (!r.ok) return msg(r.error || "바꾸지 못했어요.");
        if (first) done(who); else { ov.remove(); ov = null; document.documentElement.style.overflow = ""; alert("비밀번호를 바꿨어요."); }
      } catch (e) { msg("확인하지 못했어요. 인터넷을 확인해 주세요."); }
    };
  }
  function adminScreen() {
    frame(`<h2>관리자</h2><p class="muted">관리자 비밀번호를 입력해 주세요.</p><input id="sp-apw" type="password" autocomplete="off" placeholder="관리자 비밀번호" />
      <p id="sp-msg" class="sp-msg"></p><button class="btn primary sp-ok" id="sp-ok">확인</button><button class="sp-link" id="sp-back">뒤로</button>`);
    const go = async () => {
      const r = await window.AdminPw.check(ov.querySelector("#sp-apw").value);
      if (r === "ok") { try { localStorage.setItem("pcbang.mlock.forever", "1"); } catch (e) {} if (window.MLock) window.MLock.unlockAdmin(); return done({ id: "admin", name: "관리자" }); }
      ov.querySelector("#sp-msg").textContent = "비밀번호가 맞지 않아요.";
    };
    ov.querySelector("#sp-ok").onclick = go; ov.querySelector("#sp-apw").onkeydown = (e) => { if (e.key === "Enter") go(); };
    ov.querySelector("#sp-back").onclick = () => pickScreen(); setTimeout(() => ov.querySelector("#sp-apw").focus(), 50);
  }
  async function roleNow() {   // 로그인 직후 역할(사장·마스터·알바)이 정해질 때까지 잠깐 기다림
    for (let i = 0; i < 24; i++) { try { const r = window.Team && window.Team.role && window.Team.role(); if (r) return r; } catch (e) {} await new Promise((z) => setTimeout(z, 250)); }
    return "";
  }
  async function show() {
    if (read() || ov) return;
    const rl = await roleNow();
    if (rl === "owner" || rl === "master") { done({ id: "admin", name: "관리자" }); return; }   // 이메일로 로그인한 사장·마스터는 이름·비밀번호 없이 바로 전체 권한
    if (read() || ov) return;
    let r;
    try { r = await call({ action: "list" }); } catch (e) { return; }
    emps = r.employees || [];
    ov = document.createElement("div"); ov.id = "sp-ov"; document.body.appendChild(ov); document.documentElement.style.overflow = "hidden";
    pickScreen();
  }
  setInterval(() => { if (window.Staff && !read()) logout(); }, 30000);
  // 앱을 2분 넘게 닫아 뒀다가(화면 끔·다른 앱) 다시 열면 자동으로 나가기 → 이름 다시 고르기
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt > 2 * 60 * 1000) { if (window.Staff) logout(); else { if (window.MLock) window.MLock.lock(); show(); } }
    hiddenAt = 0;
  });
  (async function init() {
    for (let i = 0; i < 120; i++) { try { if (await Store.session()) break; } catch (e) {} await new Promise((r) => setTimeout(r, 500)); }
    navBtn(); show();
  })();
})();
