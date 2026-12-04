// 알림: 접속 중일 때 팝업(토스트) + 소리·진동 + 브라우저 알림. 확인 주기는 기기별로 선택.
(function () {
  const { $, esc } = window.UI;
  const KEY = "pcbang.alerts";
  const PRESETS = [1, 5, 10, 30, 60, 240, 720]; // 분
  const label = (m) => (m < 60 ? `${m}분` : `${m / 60}시간`);
  const defaults = { interval: 1, sound: true, browser: true, types: { handover: true, notice: true, low: true, missing: true }, done: {}, noticeBase: null };
  let cfg = load();
  let timer = null;

  function load() {
    try { return Object.assign({}, defaults, JSON.parse(localStorage.getItem(KEY) || "{}"), { types: Object.assign({}, defaults.types, (JSON.parse(localStorage.getItem(KEY) || "{}").types) || {}) }); }
    catch (e) { return JSON.parse(JSON.stringify(defaults)); }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }

  // ---- 알림 표시 ----
  function beep() {
    if (!cfg.sound) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination); o.frequency.value = 880; g.gain.value = 0.15;
      o.start(); o.stop(ctx.currentTime + 0.25);
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    } catch (e) {}
  }
  function toast(title, body, tab) {
    const box = $("#toasts");
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<b>${esc(title)}</b><span>${esc(body)}</span>`;
    el.addEventListener("click", () => { if (tab) document.querySelector(`.tab[data-tab="${tab}"]`).click(); el.remove(); });
    box.appendChild(el);
    setTimeout(() => el.remove(), 12000);
    beep();
    if (cfg.browser && "Notification" in window && Notification.permission === "granted") {
      try { new Notification(title, { body }); } catch (e) {}
    }
  }

  // ---- 확인 ----
  async function check() {
    const fresh = [];
    const once = (key, title, body, tab) => { if (cfg.done[key]) return; cfg.done[key] = Date.now(); fresh.push([title, body, tab]); };
    try {
      if (cfg.types.handover) {
        const hs = await Store.list("handovers", { order: "created_at", ascending: false, limit: 100 });
        hs.filter((h) => !h.done && h.due && new Date(h.due).getTime() < Date.now()).forEach((h) => once("ho:" + h.id, "⏰ 인수인계 기한 지남", h.title + (h.assignee ? ` (담당 ${h.assignee})` : ""), "handover"));
      }
      if (cfg.types.notice) {
        const ns = await Store.list("notices", { order: "created_at", ascending: false, limit: 20 });
        if (!cfg.noticeBase) cfg.noticeBase = new Date().toISOString();
        ns.filter((n) => n.created_at > cfg.noticeBase).forEach((n) => once("nt:" + n.id, "📢 새 공지", n.title, "notice"));
      }
      if (cfg.types.low) {
        const ps = await Store.list("products", { order: "name", ascending: true });
        const low = ps.filter((p) => Number(p.min_qty) > 0 && Number(p.qty) <= Number(p.min_qty));
        if (low.length) once("low:" + low.map((p) => p.id + ":" + p.qty).sort().join(",").slice(0, 400), `📦 부족 재고 ${low.length}개`, low.slice(0, 3).map((p) => p.name).join(", ") + (low.length > 3 ? " 외" : ""), "stock");
      }
      if (cfg.types.missing) {
        const as = await Store.list("attendance", { order: "at", ascending: false, limit: 300 });
        const last = {};
        as.forEach((a) => { if (!last[a.worker]) last[a.worker] = a; });
        Object.values(last).filter((a) => a.type === "in" && Date.now() - new Date(a.at).getTime() > 12 * 3600 * 1000)
          .forEach((a) => once("att:" + a.id, "🕒 퇴근 기록 없음", `${a.worker}님이 12시간 넘게 근무 중으로 표시됩니다.`, "attendance"));
      }
    } catch (e) { setStatus("확인 실패: " + e.message); return; }
    // 오래된 기록 정리
    Object.keys(cfg.done).forEach((k) => { if (Date.now() - cfg.done[k] > 30 * 86400000) delete cfg.done[k]; });
    save();
    fresh.forEach((f, i) => setTimeout(() => toast(f[0], f[1], f[2]), i * 600));
    setStatus(`마지막 확인 ${new Date().toLocaleTimeString("ko-KR")} · ${label(cfg.interval)}마다 확인`);
  }
  function setStatus(t) { const el = $("#al-status"); if (el) el.textContent = t; }

  function schedule() {
    if (timer) clearInterval(timer);
    timer = setInterval(check, cfg.interval * 60000);
  }

  // ---- 설정 화면 ----
  function renderPanel() {
    const isPreset = PRESETS.includes(cfg.interval);
    $("#al-interval").innerHTML = PRESETS.map((m) => `<option value="${m}" ${cfg.interval === m ? "selected" : ""}>${label(m)}</option>`).join("") + `<option value="custom" ${isPreset ? "" : "selected"}>직접 입력</option>`;
    $("#al-custom-wrap").hidden = isPreset;
    $("#al-custom").value = isPreset ? "" : cfg.interval;
    $("#al-sound").checked = cfg.sound;
    $("#al-browser").checked = cfg.browser;
    for (const k of Object.keys(cfg.types)) $("#al-t-" + k).checked = cfg.types[k];
    const perm = "Notification" in window ? Notification.permission : "unsupported";
    $("#al-perm").textContent = perm === "granted" ? "브라우저 알림: 허용됨" : perm === "denied" ? "브라우저 알림: 차단됨 (브라우저 설정에서 허용해야 합니다)" : perm === "unsupported" ? "이 브라우저는 알림을 지원하지 않습니다" : "브라우저 알림: 아직 허용 안 함";
  }

  $("#btn-alerts").addEventListener("click", () => { $("#al-panel").hidden = !$("#al-panel").hidden; renderPanel(); });
  $("#al-close").addEventListener("click", () => ($("#al-panel").hidden = true));
  $("#al-interval").addEventListener("change", (e) => {
    if (e.target.value === "custom") { $("#al-custom-wrap").hidden = false; return; }
    cfg.interval = Number(e.target.value); $("#al-custom-wrap").hidden = true; save(); schedule(); setStatus(`${label(cfg.interval)}마다 확인`);
  });
  $("#al-custom-ok").addEventListener("click", () => {
    const unit = $("#al-unit").value === "h" ? 60 : 1;
    const m = Math.round((Number($("#al-custom").value) || 0) * unit);
    if (m < 1) return setStatus("1분 이상으로 입력해 주세요.");
    cfg.interval = m; save(); schedule(); renderPanel(); setStatus(`${label(m)}마다 확인`);
  });
  $("#al-sound").addEventListener("change", (e) => { cfg.sound = e.target.checked; save(); });
  $("#al-browser").addEventListener("change", (e) => { cfg.browser = e.target.checked; save(); });
  for (const k of Object.keys(cfg.types)) $("#al-t-" + k).addEventListener("change", (e) => { cfg.types[k] = e.target.checked; save(); });
  $("#al-perm-btn").addEventListener("click", async () => {
    if (!("Notification" in window)) return;
    await Notification.requestPermission(); renderPanel();
  });
  $("#al-test").addEventListener("click", () => toast("🔔 테스트 알림", "알림이 이렇게 표시됩니다.", null));
  $("#al-now").addEventListener("click", () => check());

  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); setTimeout(check, 1500); schedule(); };
})();
