(function () {
  const cfg = window.APP_CONFIG || {};
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (d) => new Date(d).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });
  window.UI = { $, $$, esc, fmt };

  // ---- 설정 적용 ----
  $("#store-name").textContent = cfg.storeName || "";
  $("#brand-logo").src = cfg.logoSrc || "";
  $("#auth-logo").src = cfg.logoSrc || "";

  // ---- 스타일(테마) 전환, 기기별 저장 ----
  const THEME_KEY = "pcbang.theme";
  function setTheme(name) {
    document.body.dataset.theme = name;
    $$(".theme-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.setTheme === name));
    try { localStorage.setItem(THEME_KEY, name); } catch (e) {}
  }
  $$(".theme-btn").forEach((b) => b.addEventListener("click", () => setTheme(b.dataset.setTheme)));
  let savedTheme = null;
  try { savedTheme = localStorage.getItem(THEME_KEY); } catch (e) {}
  setTheme(savedTheme || cfg.defaultTheme || "a");

  // ---- 탭 전환 ----
  $$(".tab").forEach((t) =>
    t.addEventListener("click", () => {
      $$(".tab").forEach((x) => x.classList.toggle("is-active", x === t));
      $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === "view-" + t.dataset.tab));
    })
  );

  // ---- 로그인 ----
  const authMsg = (t) => { $("#auth-msg").textContent = t; };
  async function enter() {
    $("#auth").hidden = true;
    $("#app").hidden = false;
    window.loadAllModules && window.loadAllModules();
  }
  function leave() {
    $("#app").hidden = true;
    $("#auth").hidden = false;
    authMsg("");
  }
  $("#btn-login").addEventListener("click", async () => {
    const email = $("#auth-email").value.trim(), pw = $("#auth-pw").value;
    if (!email || !pw) return authMsg("이메일과 비밀번호를 입력해 주세요.");
    authMsg("로그인 중...");
    const { error } = await Store.signIn(email, pw);
    if (error) return authMsg("로그인 실패: " + error.message);
    enter();
  });
  $("#btn-signup").addEventListener("click", async () => {
    const email = $("#auth-email").value.trim(), pw = $("#auth-pw").value;
    if (!email || pw.length < 6) return authMsg("이메일과 6자 이상 비밀번호를 입력해 주세요.");
    const { data, error } = await Store.signUp(email, pw);
    if (error) return authMsg("가입 실패: " + error.message);
    if (data.session) return enter();
    authMsg("가입 확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인하세요.");
  });
  $("#btn-logout").addEventListener("click", async () => { await Store.signOut(); leave(); });

  // ---- 출퇴근 (DB 저장) ----
  async function renderAttendance() {
    try {
      const rows = await Store.list("attendance", { order: "at", ascending: false, limit: 30 });
      $("#attendance-list").innerHTML = rows.length
        ? rows.map((l) => `<li><b>${esc(l.worker)}</b> · ${l.type === "in" ? "출근" : "퇴근"} · ${fmt(l.at)}
            <button class="btn small" data-att-del="${l.id}">삭제</button></li>`).join("")
        : '<li class="muted">기록이 없습니다.</li>';
    } catch (e) { $("#attendance-list").innerHTML = `<li class="muted">불러오기 실패: ${esc(e.message)}</li>`; }
  }
  async function recordAttendance(type) {
    const worker = $("#worker-name").value.trim();
    if (!worker) { $("#attendance-msg").textContent = "직원 이름을 입력해 주세요."; return; }
    try {
      await Store.insert("attendance", { worker, type, at: new Date().toISOString() });
      $("#attendance-msg").textContent = `${worker}님 ${type === "in" ? "출근" : "퇴근"} 기록 완료 (${fmt(new Date())})`;
      renderAttendance();
    } catch (e) { $("#attendance-msg").textContent = "저장 실패: " + e.message; }
  }
  $("#btn-in").addEventListener("click", () => recordAttendance("in"));
  $("#btn-out").addEventListener("click", () => recordAttendance("out"));
  $("#attendance-list").addEventListener("click", async (e) => {
    const id = e.target.dataset.attDel;
    if (!id || !confirm("이 기록을 삭제할까요?")) return;
    await Store.remove("attendance", id);
    renderAttendance();
  });

  function tickClock() { $("#clock-now").textContent = new Date().toLocaleString("ko-KR"); }
  tickClock();
  setInterval(tickClock, 1000);

  // 모듈 로딩 (로그인 후 한 번)
  window.loadAllModules = function () {
    renderAttendance();
    window.StockModule && window.StockModule.render();
    window.RepairModule && window.RepairModule.render();
  };

  // ---- 시작 ----
  (async function boot() {
    Store.init();
    const s = await Store.session();
    if (s) enter(); else leave();
  })();
})();
