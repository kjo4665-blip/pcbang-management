// 직원 선택 + 개인 비밀번호(숫자 4자리) 로그인 — 폰에서만. 비밀번호 확인은 서버(staff-auth)가 합니다.
// 로그인하면 window.Staff = {id, name} 이 되어 고장 작성자·재고조사·채팅·업무리스트에 이름이 자동으로 들어갑니다.
(function () {
  const KEY = "pcbang.staff", HOURS = 8;
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const call = async (body) => {
    const { data, error } = await Store.client().functions.invoke("staff-auth", { body });
    if (error && !data) throw error;
    return data || {};
  };
  const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || "null"); return o && o.until > Date.now() ? o : null; } catch (e) { return null; } };
  const write = (o) => { try { o ? localStorage.setItem(KEY, JSON.stringify(o)) : localStorage.removeItem(KEY); } catch (e) {} };
  const set = (o) => { window.Staff = o ? { id: o.id, name: o.name } : null; };
  set(read());

  // ---------- 관리자 화면: 직원 상세에 폰 비밀번호 설정 칸 ----------
  function injectPinSection() {
    const box = document.getElementById("staff-detail"); if (!box || box.hidden || box.querySelector("#sf-pin-sec")) return;
    const notes = box.querySelector("#sf-notes"); if (!notes) return;
    const sec = document.createElement("div"); sec.className = "stf-sec"; sec.id = "sf-pin-sec";
    sec.innerHTML = `<h3>📱 폰 로그인 비밀번호</h3><p class="muted">직원이 폰에서 자기 이름을 고르고 입력하는 숫자 4자리예요. <b id="sf-pin-st">확인 중…</b></p>
      <div class="row"><input id="sf-pin" type="password" inputmode="numeric" maxlength="4" placeholder="숫자 4자리" autocomplete="new-password" style="max-width:160px" />
      <button class="btn primary" id="sf-pin-save" type="button">비밀번호 저장</button><button class="btn" id="sf-pin-clear" type="button">삭제</button></div><p class="muted" id="sf-pin-msg"></p>`;
    notes.closest(".stf-sec").before(sec);
    call({ action: "list" }).then((r) => { const e = (r.employees || []).find((x) => x.id === box.dataset.emp); const st = sec.querySelector("#sf-pin-st"); if (st) st.textContent = e ? (e.has_pin ? "✅ 설정됨" : "아직 없음") : ""; }).catch(() => {});
  }
  new MutationObserver(injectPinSection).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("click", async (e) => {
    const sv = e.target.closest("#sf-pin-save"), cl = e.target.closest("#sf-pin-clear"); if (!sv && !cl) return;
    const box = document.getElementById("staff-detail"), id = box && box.dataset.emp, msg = document.getElementById("sf-pin-msg"), inp = document.getElementById("sf-pin");
    if (!id) return;
    try {
      if (sv) {
        if (!/^\d{4}$/.test(inp.value)) { msg.textContent = "숫자 4자리를 입력해 주세요."; return; }
        const r = await call({ action: "set", employee_id: id, pin: inp.value });
        if (!r.ok) throw new Error(r.error || "저장 실패");
        inp.value = ""; msg.textContent = "✅ 저장했어요."; document.getElementById("sf-pin-st").textContent = "✅ 설정됨";
      } else {
        if (!confirm("이 직원의 폰 비밀번호를 삭제할까요? 삭제하면 폰에서 이 직원은 들어올 수 없어요.")) return;
        await call({ action: "clear", employee_id: id }); msg.textContent = "삭제했어요."; document.getElementById("sf-pin-st").textContent = "아직 없음";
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
    if (!b) { b = document.createElement("button"); b.id = "sp-me"; b.className = "tab"; b.style.setProperty("--o", "1000"); b.onclick = () => { if (confirm("나가시겠어요? (다음 사람이 이름을 고를 수 있어요)")) logout(); }; nav.appendChild(b); }
    b.innerHTML = `<span class="ti">👤</span><span class="tl">${esc(s.name)} · 나가기</span>`;
  }
  function logout() { write(null); set(null); if (window.MLock) window.MLock.lock(); navBtn(); show(); }
  function done(o) {
    const rec = { id: o.id, name: o.name, until: Date.now() + HOURS * 3600 * 1000 };
    write(rec); set(rec); if (ov) { ov.remove(); ov = null; document.documentElement.style.overflow = ""; }
    navBtn();
    try { const sel = document.getElementById("worker-select"); if (sel && o.name !== "관리자") sel.value = o.name; } catch (e) {}
  }
  function frame(inner) { ov.innerHTML = `<div class="sp-box">${inner}</div>`; }
  function pickScreen(msg) {
    frame(`<h2>누구세요?</h2><p class="muted">${msg || "이름을 누르고 비밀번호를 입력해 주세요."}</p>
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
          if (r.ok) return done({ id: r.id, name: r.name });
          pin = ""; dots();
          msg(r.locked ? `${r.error} (${Math.ceil((r.wait || 300) / 60)}분 뒤 다시)` : r.no_pin ? r.error : `${r.error} (${r.left}번 남았어요)`);
        } catch (e) { pin = ""; dots(); msg("확인하지 못했어요. 인터넷을 확인해 주세요."); }
        busy = false;
      }
    }));
  }
  function adminScreen() {
    frame(`<h2>관리자</h2><p class="muted">관리자 비밀번호를 입력해 주세요.</p><input id="sp-apw" type="password" autocomplete="off" placeholder="관리자 비밀번호" />
      <p id="sp-msg" class="sp-msg"></p><button class="btn primary sp-ok" id="sp-ok">확인</button><button class="sp-link" id="sp-back">뒤로</button>`);
    const go = async () => {
      const r = await window.AdminPw.check(ov.querySelector("#sp-apw").value);
      if (r === "ok") { if (window.MLock) window.MLock.unlockAdmin(); return done({ id: "admin", name: "관리자" }); }
      ov.querySelector("#sp-msg").textContent = "비밀번호가 맞지 않아요.";
    };
    ov.querySelector("#sp-ok").onclick = go; ov.querySelector("#sp-apw").onkeydown = (e) => { if (e.key === "Enter") go(); };
    ov.querySelector("#sp-back").onclick = () => pickScreen(); setTimeout(() => ov.querySelector("#sp-apw").focus(), 50);
  }
  async function show() {
    if (read() || ov) return;
    let r;
    try { r = await call({ action: "list" }); } catch (e) { return; }
    if (!r.any_pin) return;          // 아직 아무도 비밀번호가 없으면 막지 않습니다
    emps = r.employees || [];
    ov = document.createElement("div"); ov.id = "sp-ov"; document.body.appendChild(ov); document.documentElement.style.overflow = "hidden";
    pickScreen();
  }
  setInterval(() => { if (window.Staff && !read()) logout(); }, 30000);
  (async function init() {
    for (let i = 0; i < 120; i++) { try { if (await Store.session()) break; } catch (e) {} await new Promise((r) => setTimeout(r, 500)); }
    navBtn(); show();
  })();
})();
