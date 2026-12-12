// 🎤 레시피 북 말로 찾기 + 🔊 읽어주기.
// - 마이크 버튼을 누르고 메뉴 이름을 말하면 → 글자로 바꿔서(크롬 음성 인식) → 레시피북 메뉴 이름과 맞춰 보고 → 1개면 바로 열고, 여러 개면 후보 버튼을 보여 줍니다.
// - 레시피를 열면 "🔊 읽어주기" 버튼으로 메뉴 이름과 조리 순서를 소리로 읽어 줍니다 (다시 누르면 멈춤).
// 데이터는 읽기만 하고 아무것도 바꾸지 않습니다. 마이크는 버튼을 누른 동안(말이 끝날 때까지)만 켜집니다.
(function () {
  const root = document.getElementById("rb-root");
  if (!root) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const TTS = "speechSynthesis" in window ? window.speechSynthesis : null;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let names = [], namesAt = 0, rec = null, listening = false, status = "", chips = [], reading = false, aliases = new Map(), uidOf = "", wantAuto = 0;
  let autoOn = true; try { autoOn = localStorage.getItem("pcb_rv_auto") !== "0"; } catch (e) {}   // 메뉴를 열면 바로 읽기 (기본 켜짐)
  const isAdmin = () => document.body.classList.contains("role-owner") || document.body.classList.contains("role-master");

  // ---------- 메뉴 이름 불러오기 (읽기만) ----------
  async function loadNames() {
    if (names.length && Date.now() - namesAt < 60000) return;
    try {
      const c = window.Store.client();
      const { data } = await c.from("recipe_menus").select("cat,name,user_id").limit(1000);
      try { const { data: ex } = await c.from("recipe_extras").select("id,cat,title,data").eq("kind", "readname").limit(1000); aliases = new Map((ex || []).map((e) => [e.cat + "|" + e.title, { id: e.id, say: String((e.data && e.data.say) || "") }])); } catch (e) {}
      if (data && data[0]) uidOf = data[0].user_id || "";
      const seen = new Set(); names = [];
      (data || []).forEach((r) => { const k = r.cat + "|" + r.name; if (!seen.has(k) && r.name) { seen.add(k); names.push({ key: k, cat: r.cat, name: r.name, n: norm(r.name) }); } });
      namesAt = Date.now();
    } catch (e) {}
  }

  // ---------- 말 → 메뉴 이름 맞추기 ----------
  const STOP = /(레시피|레시비|알려줘|알려 줘|보여줘|보여 줘|열어줘|열어 줘|찾아줘|찾아 줘|만드는\s?법|만드는\s?방법|어떻게|해줘|좀|주세요|해주세요)/g;
  const norm = (s) => String(s || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^0-9a-z가-힣]/g, "");
  const clean = (s) => norm(String(s || "").replace(STOP, " "));
  function bigrams(s) { const a = []; for (let i = 0; i < s.length - 1; i++) a.push(s.slice(i, i + 2)); return a; }
  function dice(a, b) {
    if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
    const x = bigrams(a), y = bigrams(b), m = new Map(); x.forEach((g) => m.set(g, (m.get(g) || 0) + 1));
    let hit = 0; y.forEach((g) => { if (m.get(g) > 0) { hit++; m.set(g, m.get(g) - 1); } });
    return (2 * hit) / (x.length + y.length);
  }
  function score(q, n) {
    if (!q || !n) return 0;
    if (q === n) return 100;
    if (n.includes(q)) return 80 - Math.min(15, (n.length - q.length));
    if (q.includes(n)) return 70;
    const d = dice(q, n); return d >= 0.5 ? Math.round(d * 60) : 0;
  }
  function match(alts) {
    const best = new Map();
    alts.forEach((t) => { const q = clean(t); if (!q) return; names.forEach((m) => { const s = score(q, m.n); if (s > (best.get(m.key) || 0)) best.set(m.key, s); }); });
    return names.filter((m) => best.get(m.key)).map((m) => Object.assign({ s: best.get(m.key) }, m)).sort((a, b) => b.s - a.s || a.name.length - b.name.length);
  }

  // ---------- 레시피북 화면에서 열기 ----------
  function openMenu(m) {
    const inp = root.querySelector("#rb-q"); if (!inp) return;
    inp.value = m.name; inp.dispatchEvent(new Event("input", { bubbles: true }));   // 기존 검색칸을 그대로 이용 (목록이 이 이름으로 좁혀짐)
    const it = [...root.querySelectorAll("[data-k]")].find((x) => x.dataset.k === m.key) || root.querySelector(".rb-it");
    wantAuto = Date.now();
    if (it) it.click();
    try { if (document.activeElement && document.activeElement.id === "rb-q") document.activeElement.blur(); } catch (e) {}   // 태블릿 자판이 뜨지 않게
    chips = []; setStatus("✅ " + m.name + " 열었어요"); paint();
  }

  function handle(alts) {
    const heard = alts[0] || "";
    if (/(멈춰|그만|중지|스톱)/.test(heard)) { stopRead(); setStatus("🔇 읽기를 멈췄어요"); chips = []; paint(); return; }
    if (/읽어/.test(heard) && !clean(heard).replace(/읽어줘|읽어/g, "")) {   // "읽어줘"만 말하면 열려 있는 레시피를 읽기
      const b = document.querySelector(".rv-read"); if (b) { b.click(); setStatus("🔊 읽어 드릴게요"); } else setStatus("먼저 레시피를 열어 주세요"); chips = []; paint(); return;
    }
    const list = match(alts);
    if (!list.length) { chips = []; setStatus(`😕 "${heard}" 를 못 찾았어요. 다시 말하거나 아래 검색칸에 글자로 쳐 보세요.`); paint(); return; }
    const top = list[0], same = list.filter((x) => x.s === top.s);
    if (top.s >= 70 && same.length === 1) return openMenu(top);   // 확실히 하나
    if (list.length === 1 && top.s >= 45) return openMenu(top);      // 비슷한 게 이것 하나뿐이면 바로 열기 (예: 치킨데리야키 → 치킨 데리야끼)
    chips = list.slice(0, 6); setStatus(`"${heard}" — 아래에서 골라 주세요`); paint();
  }

  // ---------- 마이크 ----------
  async function start() {
    if (!SR) return;
    if (listening) { try { rec.stop(); } catch (e) {} return; }
    stopRead(); await loadNames();
    rec = new SR(); rec.lang = "ko-KR"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 4;
    let finalAlts = null;
    rec.onstart = () => { listening = true; chips = []; setStatus("🎤 듣는 중… 메뉴 이름을 말해 주세요"); paint(); };
    rec.onresult = (e) => {
      const r = e.results[e.results.length - 1], alts = []; for (let i = 0; i < r.length; i++) alts.push(r[i].transcript);
      if (r.isFinal) finalAlts = alts; else { setStatus("🎤 " + alts[0]); paintStatus(); }
    };
    rec.onerror = (e) => {
      listening = false;
      const m = { "not-allowed": "마이크 사용이 막혀 있어요. 주소창 왼쪽 자물쇠에서 마이크를 허용해 주세요.", "service-not-allowed": "이 기기에서는 음성 인식을 쓸 수 없어요.", "no-speech": "소리가 안 들렸어요. 다시 눌러 말해 주세요.", "audio-capture": "마이크를 찾지 못했어요.", "network": "인터넷 연결을 확인해 주세요." };
      setStatus("⚠ " + (m[e.error] || "음성 인식이 멈췄어요 (" + e.error + ")")); paint();
    };
    rec.onend = () => { listening = false; if (finalAlts) handle(finalAlts); else if (/듣는 중|🎤/.test(status)) { setStatus("소리가 안 들렸어요. 다시 눌러 말해 주세요."); paint(); } else paint(); };
    try { rec.start(); } catch (e) { setStatus("⚠ 마이크를 켜지 못했어요"); paint(); }
  }

  // ---------- 화면 그리기 ----------
  function setStatus(t) { status = t; }
  function barHtml() {
    const mic = SR ? `<button type="button" class="rv-mic${listening ? " on" : ""}" data-rv="mic">${listening ? "⏹ 듣는 중 (누르면 멈춤)" : "🎤 말로 찾기"}</button>` : "";
    const chipsHtml = chips.length ? `<div class="rv-chips">${chips.map((m, i) => `<button type="button" class="rv-chip" data-rv="pick" data-i="${i}">${esc(m.name)}<small>${esc(m.cat)}</small></button>`).join("")}</div>` : "";
    const auto = TTS ? `<button type="button" class="rv-auto${autoOn ? " on" : ""}" data-rv="auto">${autoOn ? "🔊 메뉴 읽기: 켜짐 (누르면 끔)" : "🔇 메뉴 읽기: 꺼짐 (누르면 켬)"}</button>` : "";
    return `${mic}${auto}<div class="rv-st" id="rv-st">${esc(status || (SR ? "버튼을 누르고 메뉴 이름을 말해 보세요 (예: 사이다)" : "이 기기는 음성 인식을 지원하지 않아요. 아래 검색칸을 써 주세요."))}</div>${chipsHtml}`;
  }
  function paintStatus() { const s = document.getElementById("rv-st"); if (s) s.textContent = status; }
  function paint() {
    const side = root.querySelector(".rb-side"); if (!side) return;
    let bar = side.querySelector(".rv-bar");
    if (!bar) { bar = document.createElement("div"); bar.className = "rv-bar"; side.insertBefore(bar, side.firstChild); }
    bar.innerHTML = barHtml();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rv]"); if (!b) return;
    if (b.dataset.rv === "mic") start();
    else if (b.dataset.rv === "auto") { autoOn = !autoOn; try { localStorage.setItem("pcb_rv_auto", autoOn ? "1" : "0"); } catch (x) {} if (!autoOn) stopRead(); setStatus(autoOn ? "메뉴를 열면 바로 읽어 드려요" : "메뉴를 열어도 읽지 않아요 (🔊 읽어주기 버튼으로 직접 읽기)"); paint(); }
    else if (b.dataset.rv === "pick") { const m = chips[Number(b.dataset.i)]; if (m) openMenu(m); }
  });

  // 목록에서 메뉴를 누르거나 ‹ › 로 넘길 때도 자동 읽기 (화면이 처음 열릴 때 저절로 보이는 메뉴는 읽지 않음)
  document.addEventListener("click", (e) => { if (e.target.closest(".rb-it[data-k], .rbf-a, .rv-chip")) wantAuto = Date.now(); }, true);

  // ---------- 🔊 읽어주기 ----------
  // 숫자를 말로: 개·조각·펌프… 는 "한 개, 두 조각"(고유어), g·ml·분… 는 "삼백 그램"(한자어), 분수는 "이분의 일"
  const SD = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
  function sinoInt(n) {
    if (n === 0) return "영"; if (n >= 100000000) return String(n);
    if (n >= 10000) { const hi = Math.floor(n / 10000), lo = n % 10000; return sinoInt(hi) + "만" + (lo ? sinoInt(lo) : ""); }
    let out = ""; [[1000, "천"], [100, "백"], [10, "십"]].forEach(([u, w]) => { const d = Math.floor(n / u); n %= u; if (d) out += (d > 1 ? SD[d] : "") + w; });
    return out + SD[n];
  }
  const NT = ["", "열", "스물", "서른", "마흔", "쉰", "예순", "일흔", "여든", "아흔"], NO = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉"];
  function nativeInt(n) { if (n < 1 || n > 99) return sinoInt(n); if (n === 20) return "스무"; return NT[Math.floor(n / 10)] + NO[n % 10]; }
  const ENG = ["", "원", "투", "쓰리", "포", "파이브"];
  const sinoNum = (x) => { const p = String(x).split("."); return p.length > 1 ? sinoInt(Number(p[0])) + "점" + p[1].split("").map((c) => (c === "0" ? "영" : SD[Number(c)])).join("") : sinoInt(Number(p[0])); };
  const NATIVE_U = "개|봉지|봉|캔|병|바퀴|조각|스푼|큰술|작은술|컵|장|마리|줄|알|잔|팩|포|덩이|번|펌프|시간|숟갈|숟가락|방울|꼬집";
  function speakText(str) {
    let t = String(str || "");
    t = t.replace(/(\d+)\s?\/\s?(\d+)/g, (m, a, b) => sinoInt(Number(b)) + "분의 " + sinoInt(Number(a)));   // 1/2 → 이분의 일
    t = t.replace(/(\d+(?:\.\d+)?)\s?(kg|㎏)/gi, (m, n) => sinoNum(n) + " 킬로그램");
    t = t.replace(/(\d+(?:\.\d+)?)\s?(ml|㎖)/gi, (m, n) => sinoNum(n) + " 밀리리터");
    t = t.replace(/(\d+(?:\.\d+)?)\s?(g|㎏|그램)(?![a-zA-Z])/g, (m, n) => sinoNum(n) + " 그램");
    t = t.replace(/(\d+(?:\.\d+)?)\s?(l|L|ℓ)(?![a-zA-Z])/g, (m, n) => sinoNum(n) + " 리터");
    t = t.replace(/(\d+(?:\.\d+)?)\s?(℃|°C|도)/g, (m, n) => sinoNum(n) + "도");
    t = t.replace(/(\d+(?:\.\d+)?)\s?%/g, (m, n) => sinoNum(n) + " 퍼센트");
    t = t.replace(/(\d+)\s?샷/g, (m, n) => (ENG[Number(n)] || sinoInt(Number(n))) + " 샷");
    t = t.replace(/(\d+)\s?인분/g, (m, n) => sinoInt(Number(n)) + " 인분");
    t = t.replace(/(\d+)\s?(분|초)(?![가-힣])/g, (m, n, u) => sinoInt(Number(n)) + " " + u);
    t = t.replace(new RegExp("(\\d+)\\s?(" + NATIVE_U + ")", "g"), (m, n, u) => nativeInt(Number(n)) + " " + u);
    t = t.replace(/\d+(?:\.\d+)?/g, (m) => sinoNum(m));   // 남은 숫자는 한자어로
    return t.replace(/\s+/g, " ").trim();
  }
  const RATES = [["느리게", 0.75], ["보통", 0.95], ["빠르게", 1.2]], PAUSES = [["짧게", 500], ["보통", 1200], ["길게", 2500], ["아주 길게", 4000]];
  let pauseIdx = 1, rateIdx = 1, timer = 0, runId = 0, lastBox = null, cur = null;   // cur = 지금 읽는 레시피 { box, parts, idx }
  try { const v = Number(localStorage.getItem("pcb_rv_rate")); if (v >= 0 && v < RATES.length && localStorage.getItem("pcb_rv_rate") !== null) rateIdx = v; } catch (e) {}
  try { const p = localStorage.getItem("pcb_rv_pause"); if (p !== null && Number(p) >= 0 && Number(p) < PAUSES.length) pauseIdx = Number(p); } catch (e) {}
  const catOf = (box) => ((box.querySelector(".rb-tag:not(.new), .rbf-tg span:not(.n)") || {}).textContent || "").trim();
  const sayName = (box, shown) => { const a = aliases.get(catOf(box) + "|" + shown); return a && a.say ? a.say : shown; };
  function mark(i) {   // 읽는 단계를 화면에서 강조
    if (!cur) return;
    const st = [...cur.box.querySelectorAll(".rb-st, .rbf-st")];
    st.forEach((el, k) => el.classList.toggle("rv-cur", k + 1 === i));
    const el = st[i - 1]; if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {} }
  }
  function stopRead() { runId++; clearTimeout(timer); timer = 0; reading = false; try { if (TTS) TTS.cancel(); } catch (e) {} if (cur) { cur.box.querySelectorAll(".rv-cur").forEach((x) => x.classList.remove("rv-cur")); } syncRead(); }
  function play(i) {   // i번째 부분부터 끝까지 읽기 (0 = 제목, 1.. = 단계, 마지막 = 끝)
    if (!TTS || !cur) return;
    runId++; clearTimeout(timer); timer = 0; try { TTS.cancel(); } catch (e) {}
    const my = runId, parts = cur.parts; reading = true; syncRead();
    const say = (k) => {
      if (my !== runId) return;
      cur.idx = k; mark(k);
      if (k >= parts.length) { reading = false; syncRead(); if (cur) cur.box.querySelectorAll(".rv-cur").forEach((x) => x.classList.remove("rv-cur")); return; }
      const u = new SpeechSynthesisUtterance(speakText(parts[k])); u.lang = "ko-KR"; u.rate = RATES[rateIdx][1];
      const next = () => { if (my !== runId) return; timer = setTimeout(() => say(k + 1), k === 0 || k >= parts.length - 2 ? 400 : PAUSES[pauseIdx][1]); };   // 단계 사이 잠깐 쉬기
      u.onend = next; u.onerror = () => { if (my === runId && k === i) { reading = false; syncRead(); } };
      try { TTS.speak(u); } catch (e) { stopRead(); }
    };
    say(i);
  }
  function startRead(box, from) {
    if (!TTS) return;
    lastBox = box;
    const shown = (box.querySelector(".rb-dt h2, .rbf-nm") || {}).textContent || "", name = sayName(box, shown);
    const vb = box.querySelector(".rb-vb.on, .rbf-vb.on"), variant = vb ? vb.textContent.replace(/[^가-힣A-Za-z]/g, "") : "";
    const steps = [...box.querySelectorAll(".rb-st p, .rbf-st p")].map((p) => p.textContent);
    const parts = [name + (variant ? " " + variant : "") + " 만드는 법입니다."].concat(steps.length ? steps.map((t, i) => `${sinoInt(i + 1)}단계. ${t}`) : ["등록된 조리 순서가 없어요."], ["끝입니다."]);
    cur = { box, parts, idx: 0, n: steps.length };
    play(from || 0);
  }
  // 큰 버튼: ⏮ 이전 단계 / 🔁 다시(지금 단계) / ⏭ 다음 단계
  function control(kind, box) {
    const live = cur && cur.box && cur.box.isConnected && reading;
    if (!live) {   // 읽고 있지 않을 때: 다음 = 1단계부터, 이전 = 마지막 단계, 다시 = 처음부터
      const n = box.querySelectorAll(".rb-st p, .rbf-st p").length; cur = null;
      startRead(box, kind === "next" ? 1 : kind === "prev" ? Math.max(1, n) : 0); return;
    }
    const last = cur.parts.length - 2;   // 마지막 단계(끝입니다 바로 앞)
    let k = cur.idx;
    if (kind === "next") k = Math.min(Math.max(1, k + 1), cur.n ? last : 0);
    else if (kind === "prev") k = Math.max(1, k - 1);
    else k = Math.max(1, k);   // again: 지금 단계 다시
    if (!cur.n) k = 0;
    play(k);
  }
  // 읽는 동안 화면이 꺼지지 않게 (지원하는 브라우저만. 다 읽거나 멈추면 바로 풀어 줌)
  let wl = null;
  async function holdScreen() { try { if (!navigator.wakeLock || wl) return; const l = await navigator.wakeLock.request("screen"); if (!reading) { try { l.release(); } catch (e) {} return; } wl = l; try { l.addEventListener("release", () => { if (wl === l) wl = null; }); } catch (e) {} } catch (e) {} }
  function freeScreen() { try { if (wl) { const l = wl; wl = null; l.release(); } } catch (e) {} }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && reading) holdScreen(); });   // 화면을 숨겼다 돌아오면 다시 잡음
  function syncRead() {
    if (reading) holdScreen(); else freeScreen();
    document.querySelectorAll(".rv-read").forEach((b) => { b.classList.toggle("on", reading); b.textContent = reading ? "⏹ 읽기 멈춤" : "🔊 읽어주기"; });
    document.querySelectorAll(".rv-rate").forEach((b) => { b.textContent = "속도: " + RATES[rateIdx][0]; });
    document.querySelectorAll(".rv-pause").forEach((b) => { b.textContent = "쉬는 시간: " + PAUSES[pauseIdx][0]; });
  }
  function ensureRead() {
    if (!TTS) return;
    document.querySelectorAll(".rb-dt, .rbf-l").forEach((box) => {
      if (box.querySelector(".rv-read")) return;
      const b = document.createElement("button"); b.type = "button"; b.className = "rv-read"; b.textContent = reading ? "⏹ 읽기 멈춤" : "🔊 읽어주기";
      b.addEventListener("click", (ev) => { ev.stopPropagation(); if (reading) stopRead(); else { const bx = box.classList.contains("rbf-l") ? box.parentElement : box; loadNames().then(() => startRead(bx)); } });
      const bx = box.classList.contains("rbf-l") ? box.parentElement : box;
      const ctl = document.createElement("div"); ctl.className = "rv-ctl";
      ctl.innerHTML = `<button type="button" data-ctl="prev">⏮ 이전</button><button type="button" data-ctl="again">🔁 다시</button><button type="button" data-ctl="next">다음 ⏭</button>`;
      ctl.addEventListener("click", (ev) => { const k = ev.target.closest("[data-ctl]"); if (!k) return; ev.stopPropagation(); control(k.dataset.ctl, bx); });
      let ed = null;
      if (isAdmin()) { ed = document.createElement("button"); ed.type = "button"; ed.className = "rv-alias"; ed.textContent = "✏ 읽는 말";
        ed.addEventListener("click", (ev) => { ev.stopPropagation(); editAlias(box.classList.contains("rbf-l") ? box.parentElement : box); }); }
      const r = document.createElement("button"); r.type = "button"; r.className = "rv-rate"; r.textContent = "속도: " + RATES[rateIdx][0];
      r.addEventListener("click", (ev) => { ev.stopPropagation(); rateIdx = (rateIdx + 1) % RATES.length; try { localStorage.setItem("pcb_rv_rate", String(rateIdx)); } catch (e) {} syncRead(); if (reading && cur) play(Math.max(0, cur.idx)); });   // 읽는 중이면 바뀐 속도로 처음부터 다시
      const ps = document.createElement("button"); ps.type = "button"; ps.className = "rv-pause"; ps.textContent = "쉬는 시간: " + PAUSES[pauseIdx][0];
      ps.addEventListener("click", (ev) => { ev.stopPropagation(); pauseIdx = (pauseIdx + 1) % PAUSES.length; try { localStorage.setItem("pcb_rv_pause", String(pauseIdx)); } catch (e) {} syncRead(); });   // 다음 단계부터 바로 적용
      const h = box.querySelector(".rb-dt h2, .rbf-nm"); if (h && h.parentNode === box) { h.insertAdjacentElement("afterend", ctl); if (ed) h.insertAdjacentElement("afterend", ed); h.insertAdjacentElement("afterend", ps); h.insertAdjacentElement("afterend", r); h.insertAdjacentElement("afterend", b); } else { box.insertBefore(ctl, box.firstChild); if (ed) box.insertBefore(ed, box.firstChild); box.insertBefore(ps, box.firstChild); box.insertBefore(r, box.firstChild); box.insertBefore(b, box.firstChild); }
    });
  }

  async function editAlias(box) {
    await loadNames();
    const shown = (box.querySelector(".rb-dt h2, .rbf-nm") || {}).textContent || "", cat = catOf(box), key = cat + "|" + shown, cur = aliases.get(key);
    const v = prompt(`"${shown}" 를 소리로 읽을 때 쓸 말을 적어 주세요.\n예) 만렙치킨 → 만렙 치킨\n(비우면 원래 이름 그대로 읽어요)`, cur && cur.say ? cur.say : shown);
    if (v === null) return;
    const say = v.trim();
    try {
      if (!say || say === shown) { if (cur) { await window.Store.remove("recipe_extras", cur.id); aliases.delete(key); } setStatus("읽는 말을 원래 이름으로 되돌렸어요"); }
      else if (cur) { await window.Store.update("recipe_extras", cur.id, { data: { say } }); cur.say = say; setStatus('✅ 이제 "' + say + '" 라고 읽어요'); }
      else { const row = await window.Store.insert("recipe_extras", Object.assign({ kind: "readname", cat, title: shown, data: { say }, sort: 0 }, uidOf ? { user_id: uidOf } : {})); aliases.set(key, { id: row.id, say }); setStatus('✅ 이제 "' + say + '" 라고 읽어요'); }
      paint();
      if (TTS && say && say !== shown) { stopRead(); try { const u = new SpeechSynthesisUtterance(speakText(say)); u.lang = "ko-KR"; u.rate = RATES[rateIdx][1]; TTS.speak(u); } catch (e) {} }   // 바로 들어 보기
    } catch (e) { alert("저장하지 못했어요: " + (e.message || e)); }
  }
  // 메뉴를 찾았거나 골랐으면 바로 읽기 (켜져 있을 때만)
  function autoRead() {
    if (!wantAuto) return;
    if (Date.now() - wantAuto > 2500 || !autoOn || !TTS) { wantAuto = 0; return; }   // 꺼져 있을 때 눌린 건 버리기 (나중에 켰을 때 저절로 읽지 않게)
    const dlg = document.querySelector("#rb-dlg[open]"), box = dlg ? (dlg.querySelector(".rbf") || dlg.querySelector(".rb-dt")) : root.querySelector(".rb-main .rb-dt");
    if (!box) return;
    wantAuto = 0; loadNames().then(() => startRead(box));
  }

  // ---------- 화면이 다시 그려질 때마다 다시 붙이기 ----------
  let raf = 0; const again = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (!root.querySelector(".rv-bar") && root.querySelector(".rb-side")) paint(); ensureRead(); autoRead(); }); };
  new MutationObserver(again).observe(root, { childList: true, subtree: true });
  function watchDlg() { const d = document.getElementById("rb-dlg"); if (!d || d.__rv) return; d.__rv = 1; new MutationObserver(again).observe(d, { childList: true, subtree: true }); d.addEventListener("close", stopRead); }
  new MutationObserver(() => { watchDlg(); again(); }).observe(document.body, { childList: true });
  window.addEventListener("pagehide", stopRead);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopRead(); });
  watchDlg(); again(); setTimeout(loadNames, 2500);
})();
