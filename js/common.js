// 여러 화면이 함께 쓰는 공용 도구 (예전에는 파일마다 똑같은 코드가 들어 있었어요).
//  - Common.esc(text)        : 화면에 넣을 글자 안전하게 바꾸기
//  - Common.askAdmin({...})  : 관리자 비밀번호 확인 창 (맞으면 true, 취소·틀림 false). 한 번 맞으면 몇 분 동안 다시 안 물음
//  - Common.clockedIn()      : 지금 출근 중인 직원 이름 목록 (마지막 기록이 '출근'이고 12시간 안)
//  - Common.loadXLSX()       : 엑셀 도구를 필요할 때만 내려받기
(function () {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const memo = {};
  function askAdmin(o) {
    o = o || {};
    if (/\brole-(owner|master)\b/.test(document.body.className)) return Promise.resolve(true);   // 사장·마스터는 이메일 로그인만으로 전체 권한
    const key = o.key || "default", minutes = o.minutes == null ? 15 : o.minutes;
    if (Date.now() < (memo[key] || 0)) return Promise.resolve(true);
    return new Promise((res) => {
      const d = document.createElement("dialog"); d.className = "rep-dlg";
      d.innerHTML = `<form method="dialog"><h3>🔒 관리자 확인</h3>${o.text ? `<p class="muted">${esc(o.text)}</p>` : ""}<input type="password" autocomplete="off" placeholder="관리자 비밀번호" data-pw /><p class="muted" data-m></p><div class="row"><button type="button" class="btn" data-n>취소</button><button type="button" class="btn primary" data-y>확인</button></div></form>`;
      document.body.appendChild(d); d.showModal();
      const pw = d.querySelector("[data-pw]"); pw.focus();
      const end = (v) => { try { d.close(); } catch (e) {} d.remove(); res(v); };
      const go = async () => {
        const r = window.AdminPw ? await window.AdminPw.check(pw.value) : "none";
        if (r === "ok" || r === "none") { if (minutes > 0) memo[key] = Date.now() + minutes * 60 * 1000; end(true); }
        else { d.querySelector("[data-m]").textContent = "비밀번호가 맞지 않아요."; pw.select(); }
      };
      d.querySelector("[data-y]").onclick = go; d.querySelector("[data-n]").onclick = () => end(false);
      pw.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
      d.addEventListener("cancel", () => end(false));
    });
  }

  async function clockedIn() {
    const rows = await window.Store.list("attendance", { order: "at", ascending: false, limit: 300 });
    const last = new Map();
    for (const a of rows) if (!last.has(a.worker)) last.set(a.worker, a);
    const now = Date.now();
    return [...last.values()].filter((a) => a.type === "in" && now - new Date(a.at).getTime() < 12 * 3600 * 1000).map((a) => a.worker);
  }

  let xl = null;
  function loadXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (xl) return xl;
    xl = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
      s.onload = () => res(window.XLSX);
      s.onerror = () => { xl = null; rej(new Error("엑셀 도구를 불러오지 못했습니다. 인터넷을 확인하고 다시 시도하세요.")); };
      document.head.appendChild(s);
    });
    return xl;
  }

  // 짧은 안내 음성 (PC·폰). 사람이 버튼을 누른 순간에만 읽고, 같은 말은 3초 안에 두 번 읽지 않아요.
  let lastSay = { t: "", at: 0 };
  function say(text, opt) {
    try {
      if (!text || !window.speechSynthesis) return;
      const ua = navigator.userActivation; if (!(opt && opt.force) && ua && !ua.isActive) return;
      if (lastSay.t === text && Date.now() - lastSay.at < 3000) return; lastSay = { t: text, at: Date.now() };
      const u = new SpeechSynthesisUtterance(text); u.lang = "ko-KR"; u.rate = 1.05;
      const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith("ko")); if (v) u.voice = v;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }

  window.Common = { esc, askAdmin, clockedIn, loadXLSX, say };
})();
