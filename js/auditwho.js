// 재고조사는 '출근 중인 사람'만, 그 사람 이름으로 기록됩니다.
//  - 폰: 로그인한 직원이 출근 중이어야 함 (출근은 PC에서). 관리자로 열었으면 '관리자'로 기록.
//  - PC: 지금 출근 중인 직원 중에서 (1명이면 자동, 여러 명이면 고르기). 없으면 관리자 비밀번호로만 진행.
(function () {
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const HOURS12 = 12 * 3600 * 1000, KEEP = 20 * 60 * 1000;
  let ok = null, adminUntil = 0;   // ok: {name, until} 방금 확인된 사람 (연속 저장 때 매번 묻지 않게 잠깐 기억)

  async function clockedIn() {
    const rows = await Store.list("attendance", { order: "at", ascending: false, limit: 300 });
    const last = new Map();
    for (const a of rows) if (!last.has(a.worker)) last.set(a.worker, a);
    const now = Date.now();
    return [...last.values()].filter((a) => a.type === "in" && now - new Date(a.at).getTime() < HOURS12).map((a) => a.worker);
  }
  function dlg(html, onMount) {
    return new Promise((res) => {
      const d = document.createElement("dialog"); d.className = "rep-dlg"; d.innerHTML = `<form method="dialog">${html}</form>`;
      document.body.appendChild(d); d.showModal();
      const end = (v) => { try { d.close(); } catch (e) {} d.remove(); res(v); };
      d.addEventListener("cancel", () => end(null));
      onMount(d, end);
    });
  }
  const notice = (msg) => dlg(`<h3>🕒 출근 확인</h3><p>${msg}</p><div class="row"><button type="button" class="btn primary" id="aw-x">확인</button></div>`, (d, end) => { d.querySelector("#aw-x").onclick = () => end(null); });
  async function adminOk() {
    if (Date.now() < adminUntil) return true;
    const v = await dlg(`<h3>🔒 관리자 확인</h3><p class="muted">출근한 직원이 없어도 관리자는 조사할 수 있어요.</p><input id="aw-pw" type="password" autocomplete="off" placeholder="관리자 비밀번호" /><p id="aw-pwm" class="muted"></p><div class="row"><button type="button" class="btn" id="aw-n">취소</button><button type="button" class="btn primary" id="aw-y">확인</button></div>`, (d, end) => {
      const go = async () => { const r = await window.AdminPw.check(d.querySelector("#aw-pw").value); if (r === "ok" || r === "none") end(true); else d.querySelector("#aw-pwm").textContent = "비밀번호가 맞지 않아요."; };
      d.querySelector("#aw-y").onclick = go; d.querySelector("#aw-n").onclick = () => end(null);
      d.querySelector("#aw-pw").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } }; d.querySelector("#aw-pw").focus();
    });
    if (v) adminUntil = Date.now() + 15 * 60 * 1000;
    return !!v;
  }
  const remember = (name) => { ok = { name, until: Date.now() + KEEP }; return name; };

  // 이름을 돌려줍니다. 막혔으면 안내 창을 띄우고 null.
  async function who() {
    if (ok && ok.until > Date.now()) return ok.name;
    let list;
    try { list = await clockedIn(); } catch (e) { await notice("출근 기록을 확인하지 못했어요. 인터넷을 확인하고 다시 해 주세요."); return null; }
    if (isMobile) {
      const s = window.Staff;
      if (s) {
        if (list.includes(s.name)) return remember(s.name);
        await notice(`<b>${esc(s.name)}</b>님, 아직 출근 기록이 없어요.<br />매장 PC에서 출근을 기록한 후 재고조사를 해 주세요.`); return null;
      }
      if (!document.body.classList.contains("ml-lock")) return remember("관리자");   // 폰에서 관리자로 열린 상태
      await notice("매장 PC에서 출근을 기록한 후 재고조사를 해 주세요."); return null;
    }
    if (list.length === 1) return remember(list[0]);
    if (list.length > 1) {
      const pick = await dlg(`<h3>👤 조사하는 사람</h3><p class="muted">지금 출근 중인 직원이에요. 누가 조사하나요?</p><div class="aw-pick">${list.map((n) => `<button type="button" class="btn big" data-n="${esc(n)}">${esc(n)}</button>`).join("")}</div><div class="row"><button type="button" class="btn" id="aw-c">취소</button></div>`, (d, end) => {
        d.addEventListener("click", (e) => { const b = e.target.closest("[data-n]"); if (b) end(b.dataset.n); }); d.querySelector("#aw-c").onclick = () => end(null);
      });
      return pick ? remember(pick) : null;
    }
    const go = await dlg(`<h3>🕒 출근한 직원이 없어요</h3><p>먼저 <b>출퇴근 메뉴에서 출근</b>을 찍어 주세요.<br />(사장님은 아래에서 관리자 비밀번호로 진행할 수 있어요.)</p><div class="row"><button type="button" class="btn" id="aw-c">닫기</button><button type="button" class="btn primary" id="aw-a">관리자로 진행</button></div>`, (d, end) => {
      d.querySelector("#aw-c").onclick = () => end(null); d.querySelector("#aw-a").onclick = () => end(true);
    });
    if (go && (await adminOk())) return remember("관리자");
    return null;
  }
  window.AuditWho = { who, clockedIn, forget: () => { ok = null; } };

  // 폰: 로그인했는데 아직 출근 전이면 재고 화면 맨 위에 안내
  async function banner() {
    if (!isMobile) return;
    const v = document.getElementById("view-stock"); if (!v) return;
    let b = document.getElementById("aw-banner");
    const s = window.Staff;
    if (!s) { if (b) b.remove(); return; }
    let on = true; try { on = (await clockedIn()).includes(s.name); } catch (e) { return; }
    if (on) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.id = "aw-banner"; b.className = "aw-banner"; v.prepend(b); }
    b.innerHTML = `🕒 <b>${esc(s.name)}</b>님, 아직 출근 기록이 없어요. 매장 PC에서 출근을 기록한 후 재고조사를 해 주세요.`;
  }
  setInterval(banner, 30000); setTimeout(banner, 3000);
  document.addEventListener("click", (e) => { if (e.target.closest(".tab, #sp-me, #stock-sub")) setTimeout(banner, 400); });
})();
