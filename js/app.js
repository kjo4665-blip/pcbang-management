(function () {
  const cfg = window.APP_CONFIG || {};
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  // ---- 설정 적용 ----
  $("#store-name").textContent = cfg.storeName || "";
  $("#brand-logo").src = cfg.logoSrc || "";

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

  // ---- 출퇴근 (기기 저장; DB 연결은 다음 단계) ----
  const LOG_KEY = "pcbang.attendance";
  const loadLogs = () => {
    try { return JSON.parse(localStorage.getItem(LOG_KEY)) || []; } catch (e) { return []; }
  };
  const saveLogs = (logs) => localStorage.setItem(LOG_KEY, JSON.stringify(logs));
  const fmt = (d) => d.toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });

  function renderLogs() {
    const logs = loadLogs().slice(-30).reverse();
    $("#attendance-list").innerHTML = logs.length
      ? logs.map((l) => `<li><b>${l.name}</b> · ${l.type === "in" ? "출근" : "퇴근"} · ${fmt(new Date(l.at))}</li>`).join("")
      : '<li class="muted">기록이 없습니다.</li>';
  }

  function record(type) {
    const name = $("#worker-name").value.trim();
    if (!name) { $("#attendance-msg").textContent = "직원 이름을 입력해 주세요."; return; }
    const logs = loadLogs();
    logs.push({ name, type, at: new Date().toISOString() });
    saveLogs(logs);
    $("#attendance-msg").textContent = `${name}님 ${type === "in" ? "출근" : "퇴근"} 기록 완료 (${fmt(new Date())})`;
    renderLogs();
  }
  $("#btn-in").addEventListener("click", () => record("in"));
  $("#btn-out").addEventListener("click", () => record("out"));

  function tickClock() {
    $("#clock-now").textContent = new Date().toLocaleString("ko-KR");
  }
  tickClock();
  setInterval(tickClock, 1000);
  renderLogs();
})();
