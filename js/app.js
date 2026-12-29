(function () {
  const cfg = window.APP_CONFIG || {};
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const esc = window.Common.esc;
  const fmt = (d) => new Date(d).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });
  function downloadCsv(rows, name) {
    const text = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }));
    a.download = name + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
  }
  // 분류 이름에 어울리는 아이콘 (키워드로 찾음, 없으면 🏷️)
  const ICONS = [
    [/냉동/, "🧊"], [/음료.*디스펜서|디스펜서/, "🚰"], [/음료|캔|페트|사이다|콜라|주스/, "🥤"], [/원두|커피|베이스/, "☕"],
    [/티$|^티|차/, "🍵"], [/라면|면/, "🍜"], [/스낵|과자|칩/, "🍿"], [/시즈닝/, "🧂"], [/가루|파우더/, "🥄"],
    [/소스|케찹|마요/, "🥫"], [/토핑|치즈/, "🧀"], [/식재료|재료|채소|고기/, "🥬"], [/위생|청소|세제/, "🧼"],
    [/자재|포장|용기|컵|봉투|빨대/, "📦"], [/기타/, "🎲"], [/식사|밥|볶음/, "🍚"], [/디저트|빵|케이크/, "🍰"], [/주류|맥주|술/, "🍺"],
  ];
  const icon = (cat) => { const c = String(cat || ""); const m = ICONS.find((x) => x[0].test(c)); return m ? m[1] : "🏷️"; };
  window.UI = { $, $$, esc, fmt, downloadCsv, icon };

  // ---- 설정 적용 ----
  $("#store-name").textContent = cfg.storeName || "";
  $("#brand-logo").src = cfg.logoSrc || "";
  $("#auth-logo").src = cfg.logoSrc || "";

  // ---- 스타일(테마) 전환, 기기별 저장 ----
  const THEME_KEY = "pcbang.theme";
  function setTheme(name) {
    const skin = name === "c" || name === "d" ? "d" : "";   // C 는 A(노랑)의 배치·동작을 그대로 쓰고 색만 css/lookc.css 로 바꿈
    if (name === "c") document.body.dataset.tone = "c"; else delete document.body.dataset.tone;
    if (name === "f") document.body.dataset.look = "f"; else delete document.body.dataset.look;   // F 는 A 배치에 색·모양·아이콘만 덧입힘 (css/lookf.css)   // C(토스 느낌)·D(국민 느낌)는 A 화면 위에 덧입히는 스타일
    document.body.dataset.theme = skin || name === "f" ? "a" : name;
    if (skin) document.body.dataset.skin = skin; else delete document.body.dataset.skin;
    window.dispatchEvent(new Event("skinchange"));
    $$(".theme-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.setTheme === name));
    try { localStorage.setItem(THEME_KEY, name); } catch (e) {}
  }
  $$(".theme-btn").forEach((b) => b.addEventListener("click", () => setTheme(b.dataset.setTheme)));
  let savedTheme = null;
  try { if (localStorage.getItem("pcbang.themeReset1227") !== "1") { localStorage.setItem(THEME_KEY, "d"); localStorage.setItem("pcbang.themeReset1227", "1"); } } catch (e) {}   // 2026-12-27 모든 기기를 노랑(A)으로 한 번 맞춤. 이후엔 각자 고른 스타일 유지
  try { savedTheme = localStorage.getItem(THEME_KEY); } catch (e) {}
  // 폰은 D 가 기본입니다. 더보기에서 F 를 켠 폰은 F("on"), D·F 를 끈 폰은 저장해 둔 스타일("off"). (PC는 저장해 둔 스타일 그대로)
  let phone = "";
  try { if (window.IS_MOBILE) { const m = localStorage.getItem("pcbang.mobileF"); phone = m === "on" ? "f" : m === "off" ? "" : "d"; } } catch (e) {}
  let wantTheme = phone || savedTheme || cfg.defaultTheme || "a";
  if (wantTheme === "b") wantTheme = "d";   // 스타일 B 는 없앴어요 → 기본(노랑)으로
  setTheme(["b", "c", "d", "f"].includes(wantTheme) ? wantTheme : "a");

  // ---- 탭 전환 (브라우저·폰 뒤로가기로 이전 메뉴로 이동) ----
  function showTab(name) {
    if (name === "handover") name = "settle"; // 인수인계는 「정산 및 인수인계」로 합쳐졌습니다 (옛 주소·북마크 호환)
    if (!document.querySelector(`.tab[data-tab="${name}"]`)) name = "home";
    $$(".tab").forEach((x) => x.classList.toggle("is-active", x.dataset.tab === name));
    $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === "view-" + name));
    const act = document.querySelector(".tab.is-active");
    if (act && act.scrollIntoView) act.scrollIntoView({ block: "nearest", inline: "center" });
    window.scrollTo(0, 0);
    runLazy(name);
  }
  // 처음 열 때 한 번만 불러오는 탭들(시작 속도 개선): window.LazyTab(탭이름, 함수)
  const lazyFns = {}, lazyDone = {};
  let lazyReady = false;
  function runLazy(name) {
    if (!lazyReady || lazyDone[name] || !lazyFns[name]) return;
    lazyDone[name] = true;
    lazyFns[name].forEach((f) => { try { const r = f(); if (r && r.catch) r.catch(() => {}); } catch (e) {} });
  }
  window.LazyTab = function (name, fn) { (lazyFns[name] = lazyFns[name] || []).push(fn); if (lazyReady) { const act = document.querySelector(".tab.is-active"); if (act && act.dataset.tab === name) runLazy(name); } };
  window.LazyTabRun = (name) => { lazyDone[name] = false; runLazy(name); };
  $$(".tab").forEach((t) =>
    t.addEventListener("click", () => {
      const name = t.dataset.tab;
      if (location.hash !== "#" + name) history.pushState({ tab: name }, "", "#" + name);
      showTab(name);
    })
  );
  window.addEventListener("popstate", () => {
    // 열려 있는 창이 있으면 먼저 닫고, 없으면 이전 메뉴로
    const dlg = document.querySelector("dialog[open]");
    if (dlg) { dlg.close(); history.pushState({ tab: location.hash.slice(1) || "home" }, "", location.hash || "#home"); return; }
    const al = document.querySelector("#al-panel");
    if (al && !al.hidden) { al.hidden = true; history.pushState({ tab: location.hash.slice(1) || "home" }, "", location.hash || "#home"); return; }
    showTab(location.hash.slice(1) || "home");
  });
  history.replaceState({ tab: "home" }, "", location.hash || "#home");
  showTab(location.hash.slice(1) || "home");

  // ---- PC 왼쪽 세로 메뉴 접기/펴기 (기기별 저장) ----
  try { if (localStorage.getItem("pcbang.navfold") === "1") document.body.classList.add("navfold"); } catch (e) {}
  const foldBtn = document.getElementById("tab-fold");
  if (foldBtn) foldBtn.addEventListener("click", () => { const on = document.body.classList.toggle("navfold"); try { localStorage.setItem("pcbang.navfold", on ? "1" : "0"); } catch (e) {} });

  // ---- 로그인 ----
  const authMsg = (t) => { $("#auth-msg").textContent = t; };
  async function enter() {
    $("#auth").hidden = true;
    $("#app").hidden = false;
    window.loadAllModules && window.loadAllModules();
    Object.keys(lazyDone).forEach((k) => delete lazyDone[k]);
    lazyReady = true;
    const cur = document.querySelector(".tab.is-active"); if (cur) runLazy(cur.dataset.tab);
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
  $("#btn-email-reset").addEventListener("click", () => { $("#auth-email").value = ""; $("#auth-pw").value = ""; authMsg("이메일을 다시 써 주세요."); $("#auth-email").focus(); });
  // 🔑 관리자 비번: 메뉴 맨 끝에 두고, 관리자 모드일 때만 보입니다 (css)
  (function () {
    const nav = document.getElementById("tabs"); if (!nav) return;
    const t = document.createElement("button"); t.type = "button"; t.id = "tab-adminpw"; t.className = "tab"; t.style.setProperty("--o", "9000");
    t.innerHTML = '<span class="ti">🔑</span><span class="tl">관리자 비번</span>';
    nav.appendChild(t);
    t.addEventListener("click", async () => {
      const r = window.AdminPw ? await window.AdminPw.check("") : "none";
      if (r !== "none" && !(await window.Common.askAdmin({ key: "adminpw", minutes: 0, text: "관리자 비밀번호를 바꾸려면 지금 비밀번호가 필요해요." }))) return;
      window.PcMode && window.PcMode.unlock();
      const st = document.querySelector('.tab[data-tab="staff"]'); if (st) { st.classList.remove("ml-locked"); st.click(); }
      setTimeout(() => { const c = document.querySelector("#lk-go"); if (c) c.scrollIntoView({ block: "center" }); }, 400);
    });
  })();
  $("#btn-goto-import").addEventListener("click", () => {
    document.querySelector('.tab[data-tab="stock"]').click();
    document.querySelector('[data-sub="manage"]').click();
    document.querySelector('[data-panel="pn-import"]').click();
    document.querySelector("#pn-import").scrollIntoView({ behavior: "smooth", block: "center" });
  });
  // 도구 버튼 → 패널 열기/닫기
  $$("[data-panel]").forEach((b) => b.addEventListener("click", () => {
    const box = document.getElementById(b.dataset.panel);
    const show = box.hidden;
    $$(`[data-panel-group="${b.dataset.panelGroup}"]`).forEach((x) => { document.getElementById(x.dataset.panel).hidden = true; x.classList.remove("is-active"); });
    box.hidden = !show; b.classList.toggle("is-active", show);
  }));
  $("#btn-logout").addEventListener("click", async () => { await Store.signOut(); leave(); });

  document.querySelectorAll(".stat[data-go]").forEach((el) =>
    el.addEventListener("click", () => document.querySelector(`.tab[data-tab="${el.dataset.go}"]`).click())
  );

  function tickClock() { $("#clock-now").textContent = new Date().toLocaleString("ko-KR"); }
  tickClock();
  setInterval(() => { if (!document.hidden) tickClock(); }, 1000); // 화면이 가려져 있으면 시계를 갱신하지 않음
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tickClock(); });

  // 모듈 로딩 (로그인 후 한 번)
  window.loadAllModules = function () {
    window.AttendanceModule && window.AttendanceModule.render();
    window.StockModule && window.StockModule.render();
    window.RepairModule && window.RepairModule.render();
    // 체크리스트·원가·재료단가는 해당 탭을 처음 열 때 불러옵니다 (LazyTab)
    window.OrderModule && window.OrderModule.render();
  };

  // ---- 시작 ----
  // 모든 스크립트(홈·재고·원가 등)가 다 로드된 뒤에 시작해야 처음부터 데이터가 채워집니다.
  Store.init(); // 클라이언트는 즉시 만들고(다른 모듈이 바로 쓸 수 있게), 화면 진입만 로드 후에 합니다
  async function boot() {
    const s = await Store.session();
    if (s) enter(); else leave();
  }
  if (document.readyState === "complete") boot(); else window.addEventListener("load", boot);
})();

// 새로고침 버튼: 캐시를 지우고 강제로 다시 불러옵니다 (Ctrl+F5와 비슷)
document.getElementById("btn-refresh").addEventListener("click", async () => {
  try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (_) {}
  const u = new URL(location.href); u.searchParams.set("r", Date.now());
  location.replace(u.toString());
});

// 재고조사 버튼들: 맨 앞 이모지를 따로 감싸서(폰에서 아이콘 위·글자 아래로 보이게) 처리
(function () {
  function fix() {
    document.querySelectorAll("#view-stock .card-head > .btn").forEach((b) => {
      if (b.querySelector(".ico") || b.children.length) return;
      const m = /^(\S+)\s+(.+)$/.exec((b.textContent || "").trim());
      if (!m || /^[\x00-\x7F]+$/.test(m[1])) return;
      b.innerHTML = "";
      const i = document.createElement("span"); i.className = "ico"; i.textContent = m[1];
      const t = document.createElement("span"); t.className = "bt"; t.textContent = m[2];
      b.append(i, t);
    });
  }
  setInterval(() => { if (!document.hidden) fix(); }, 1500); setTimeout(fix, 500);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) fix(); });
})();
