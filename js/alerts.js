// 알림: 접속 중일 때 팝업(토스트) + 소리·진동 + 브라우저 알림. 확인 주기는 기기별로 선택.
(function () {
  const { $, esc } = window.UI;
  const KEY = "pcbang.alerts";
  const PRESETS = [1, 5, 10, 30, 60, 240, 720]; // 분
  const label = (m) => (m < 60 ? `${m}분` : `${m / 60}시간`);
  const defaults = { interval: 1, sound: true, voice: true, browser: true, types: { handover: true, notice: true, low: true, missing: true }, done: {}, noticeBase: null };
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
  // 음성: 기기 기본 한국어 음성으로 읽어줌 (처음 화면을 한 번 터치해야 모바일에서 소리가 납니다)
  let unlocked = false;
  function unlock() {
    if (unlocked || !("speechSynthesis" in window)) return;
    unlocked = true;
    try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
  }
  ["click", "touchstart", "keydown"].forEach((ev) => document.addEventListener(ev, unlock, { once: true, passive: true }));
  function speak(text) {
    if (!cfg.voice || !text || !("speechSynthesis" in window)) return false;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "ko-KR"; u.rate = 1; u.volume = 1;
      const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith("ko"));
      if (v) u.voice = v;
      speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }
  function toast(title, body, tab, say) {
    const box = $("#toasts");
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<b>${esc(title)}</b><span>${esc(body)}</span>`;
    el.addEventListener("click", () => { if (tab) document.querySelector(`.tab[data-tab="${tab}"]`).click(); el.remove(); });
    box.appendChild(el);
    setTimeout(() => el.remove(), 12000);
    if (!(say && speak(say))) beep();
    else if (navigator.vibrate && cfg.sound) navigator.vibrate([200, 100, 200]);
    if (cfg.browser && "Notification" in window && Notification.permission === "granted") {
      try { new Notification((window.StoreName ? window.StoreName + " · " : "") + title, { body }); } catch (e) {}
    }
  }

  // ---- 확인 ----
  // 데이터 사용량 줄이기 (2026-12):
  //  - 공지·인수인계: 설정한 간격마다 (필요한 칸만, 같은 브라우저 탭끼리는 한 번만)
  //  - 재고 부족·퇴근 누락: ① 로그인할 때 ② 이 기기에서 재고를 저장한 직후 ③ 오래 가려져 있던 화면을 다시 볼 때(마지막 확인 3시간 뒤)
  const TAB_KEY = "pcbang.alerts.lastcheck", HEAVY_KEY = "pcbang.alerts.lastheavy", REVISIT_MS = 3 * 3600000;
  const sb = () => Store.client();
  const q = async (b) => { const { data, error } = await b; if (error) throw error; return data || []; };
  const lastHeavy = () => { try { return Number(localStorage.getItem(HEAVY_KEY) || 0); } catch (e) { return 0; } };
  async function check(opt) {
    const manual = opt === true || (opt && opt.manual), heavy = manual || !!(opt && opt.heavy);
    if (document.body.classList.contains("is-counter")) return;   // 카운터 PC는 채팅 알림만 받습니다 (재고·공지 등 팝업·음성 없음)
    try { const last = Number(localStorage.getItem(TAB_KEY) || 0); if (Date.now() - last < 50000 && !heavy) return; localStorage.setItem(TAB_KEY, String(Date.now())); if (heavy) localStorage.setItem(HEAVY_KEY, String(Date.now())); } catch (e) {}
    const fresh = [];
    const once = (key, title, body, tab, say) => { if (cfg.done[key]) return; cfg.done[key] = Date.now(); fresh.push([title, body, tab, say]); };
    try {
      if (cfg.types.handover) {
        const hs = await q(sb().from("handovers").select("id,title,assignee,due,done,deleted_at").not("done", "is", true).not("due", "is", null).order("created_at", { ascending: false }).limit(100));
        hs.filter((h) => !h.done && !h.deleted_at && h.due && new Date(h.due).getTime() < Date.now()).forEach((h) => once("ho:" + h.id, "⏰ 인수인계 기한 지남", h.title + (h.assignee ? ` (담당 ${h.assignee})` : ""), "handover", "인수인계 기한이 지났습니다. " + h.title));
      }
      if (cfg.types.notice) {
        const ns = await q(sb().from("notices").select("id,title,created_at").order("created_at", { ascending: false }).limit(20));
        if (!cfg.noticeBase) cfg.noticeBase = new Date().toISOString();
        ns.filter((n) => n.created_at > cfg.noticeBase).forEach((n) => once("nt:" + n.id, "📢 새 공지", n.title, "notice", "새 공지가 있습니다. " + n.title));
      }
      if (cfg.types.low && heavy) {
        const ps = await q(sb().from("products").select("id,name,qty,min_qty,hidden"));
        const low = window.LowCount ? await window.LowCount.list(ps) : ps.filter((p) => !p.hidden && Number(p.min_qty) > 0 && Number(p.qty) <= Number(p.min_qty));   // 홈·부족재고 화면과 같은 기준
        if (low.length) once("low:" + low.map((p) => p.id + ":" + p.qty).sort().join(",").slice(0, 400), `📦 부족 재고 ${low.length}개`, low.slice(0, 3).map((p) => p.name).join(", ") + (low.length > 3 ? " 외" : ""), "stock", "재고가 부족합니다. " + low.slice(0, 3).map((p) => p.name).join(", ") + (low.length > 3 ? " 외 " + (low.length - 3) + "개" : ""));
      }
      if (cfg.types.missing && heavy) {
        const as = await q(sb().from("attendance").select("id,worker,type,at").gte("at", new Date(Date.now() - 3 * 86400000).toISOString()).order("at", { ascending: false }).limit(300));
        const last = {};
        as.forEach((a) => { if (!last[a.worker]) last[a.worker] = a; });
        Object.values(last).filter((a) => a.type === "in" && Date.now() - new Date(a.at).getTime() > 12 * 3600 * 1000)
          .forEach((a) => once("att:" + a.id, "🕒 퇴근 기록 없음", `${a.worker}님이 12시간 넘게 근무 중으로 표시됩니다.`, "attendance", a.worker + "님 퇴근 기록이 없습니다."));
      }
    } catch (e) { setStatus("확인 실패: " + e.message); return; }
    // 오래된 기록 정리
    Object.keys(cfg.done).forEach((k) => { if (Date.now() - cfg.done[k] > 30 * 86400000) delete cfg.done[k]; });
    save();
    fresh.forEach((f, i) => setTimeout(() => toast(f[0], f[1], f[2], f[3]), i * 3500));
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
    $("#al-voice").checked = cfg.voice;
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
  $("#al-voice").addEventListener("change", (e) => { cfg.voice = e.target.checked; save(); if (cfg.voice) speak("음성 알림이 켜졌습니다."); });
  $("#al-sound").addEventListener("change", (e) => { cfg.sound = e.target.checked; save(); });
  $("#al-browser").addEventListener("change", (e) => { cfg.browser = e.target.checked; save(); });
  for (const k of Object.keys(cfg.types)) $("#al-t-" + k).addEventListener("change", (e) => { cfg.types[k] = e.target.checked; save(); });
  $("#al-perm-btn").addEventListener("click", async () => {
    if (!("Notification" in window)) return;
    await Notification.requestPermission(); renderPanel();
  });
  // ---- 앱을 닫아도 오는 푸시 알림 (서버가 5분마다 확인) ----
  const b64 = (s) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };
  const pmsg = (t) => ($("#al-push-msg").textContent = t);
  async function pushState() {
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return pmsg("이 기기·브라우저는 푸시를 지원하지 않습니다. (아이폰은 사파리에서 홈 화면에 추가한 앱으로 열어야 합니다)");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      $("#al-push-on").hidden = !!sub; $("#al-push-off").hidden = !sub;
      pmsg(sub ? "이 기기는 푸시 알림이 켜져 있습니다. (서버가 5분마다 확인)" : "이 기기는 푸시 알림이 꺼져 있습니다.");
    } catch (e) { pmsg("확인 실패: " + e.message); }
  }
  $("#al-push-on").addEventListener("click", async () => {
    try {
      if ((await Notification.requestPermission()) !== "granted") return pmsg("알림 권한을 허용해야 합니다.");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64((window.APP_CONFIG || {}).vapidPublicKey) });
      const j = sub.toJSON();
      const { error } = await Store.client().from("push_subs").upsert({ user_id: await Store.uid(), endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: "endpoint" });
      if (error) throw error;
      pushState();
    } catch (e) { pmsg("켜기 실패: " + e.message); }
  });
  $("#al-push-off").addEventListener("click", async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await Store.client().from("push_subs").delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); }
      pushState();
    } catch (e) { pmsg("끄기 실패: " + e.message); }
  });
  $("#al-push-test").addEventListener("click", async () => {
    try {
      const { data, error } = await Store.client().functions.invoke("send-push", { body: { test: true } });
      if (error) throw error;
      pmsg(data && data.sent ? "테스트 푸시를 보냈습니다. 잠시 후 알림을 확인하세요." : "보낼 기기가 없습니다. 먼저 푸시를 켜세요.");
    } catch (e) { pmsg("테스트 실패: " + e.message); }
  });
  $("#btn-alerts").addEventListener("click", pushState);

  $("#al-test").addEventListener("click", () => toast("🔔 테스트 알림", "재고가 부족합니다.", null, "재고가 부족합니다. 테스트 알림입니다."));
  $("#al-now").addEventListener("click", () => check(true));

  // ② 이 기기에서 재고(상품 수량·입출고·주문)를 저장하면 잠시 뒤 한 번 확인
  let stockT = null;
  const stockChanged = () => { clearTimeout(stockT); stockT = setTimeout(() => check({ heavy: true }), 8000); };
  ["update", "upsert", "insert"].forEach((fn) => {
    const orig = Store[fn]; if (typeof orig !== "function") return;
    Store[fn] = function (table) { const r = orig.apply(Store, arguments); if (table === "products" || table === "stock_moves" || table === "orders") Promise.resolve(r).then(stockChanged, () => {}); return r; };
  });
  // ③ 오래 가려져 있던 화면을 다시 볼 때 (마지막 확인 3시간 뒤)
  document.addEventListener("visibilitychange", () => { if (!document.hidden && started && Date.now() - lastHeavy() >= REVISIT_MS) check({ heavy: true }); });

  // ① 로그인할 때
  let started = false;
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); started = true; setTimeout(() => check({ heavy: true }), 1500); schedule(); };
})();
