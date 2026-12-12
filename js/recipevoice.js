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
  let names = [], namesAt = 0, rec = null, listening = false, status = "", chips = [], reading = false;

  // ---------- 메뉴 이름 불러오기 (읽기만) ----------
  async function loadNames() {
    if (names.length && Date.now() - namesAt < 5 * 60000) return;
    try {
      const { data } = await window.Store.client().from("recipe_menus").select("cat,name").limit(1000);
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
    return `${mic}<div class="rv-st" id="rv-st">${esc(status || (SR ? "버튼을 누르고 메뉴 이름을 말해 보세요 (예: 사이다)" : "이 기기는 음성 인식을 지원하지 않아요. 아래 검색칸을 써 주세요."))}</div>${chipsHtml}`;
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
    else if (b.dataset.rv === "pick") { const m = chips[Number(b.dataset.i)]; if (m) openMenu(m); }
  });

  // ---------- 🔊 읽어주기 ----------
  const speakText = (s) => String(s || "").replace(/(\d)\s?ml\b/gi, "$1 밀리리터").replace(/(\d)\s?kg\b/gi, "$1 킬로그램").replace(/(\d)\s?g\b/gi, "$1 그램").replace(/(\d)\s?℃/g, "$1도").replace(/\s+/g, " ").trim();
  // 1단계 → "일단계", 2단계 → "이단계" (한자어 숫자로 읽기)
  const SINO = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
  function sino(n) { if (n < 10) return SINO[n]; const t = Math.floor(n / 10), o = n % 10; return (t > 1 ? SINO[t] : "") + "십" + SINO[o]; }
  function stopRead() { reading = false; try { if (TTS) TTS.cancel(); } catch (e) {} syncRead(); }
  function startRead(box) {
    if (!TTS) return;
    const name = (box.querySelector(".rb-dt h2, .rbf-nm") || {}).textContent || "";
    const vb = box.querySelector(".rb-vb.on, .rbf-vb.on"), variant = vb ? vb.textContent.replace(/[^가-힣A-Za-z]/g, "") : "";
    const steps = [...box.querySelectorAll(".rb-st p, .rbf-st p")].map((p) => p.textContent);
    const parts = [name + (variant ? " " + variant : "") + " 만드는 법입니다."].concat(steps.length ? steps.map((t, i) => `${sino(i + 1)}단계. ${t}`) : ["등록된 조리 순서가 없어요."], ["끝입니다."]);
    try { TTS.cancel(); } catch (e) {}
    reading = true; syncRead();
    parts.forEach((t, i) => {
      const u = new SpeechSynthesisUtterance(speakText(t)); u.lang = "ko-KR"; u.rate = 0.95;
      if (i === parts.length - 1) u.onend = () => { reading = false; syncRead(); };
      u.onerror = () => { if (i === 0) { reading = false; syncRead(); } };
      TTS.speak(u);
    });
  }
  function syncRead() { document.querySelectorAll(".rv-read").forEach((b) => { b.classList.toggle("on", reading); b.textContent = reading ? "⏹ 읽기 멈춤" : "🔊 읽어주기"; }); }
  function ensureRead() {
    if (!TTS) return;
    document.querySelectorAll(".rb-dt, .rbf-l").forEach((box) => {
      if (box.querySelector(".rv-read")) return;
      const b = document.createElement("button"); b.type = "button"; b.className = "rv-read"; b.textContent = reading ? "⏹ 읽기 멈춤" : "🔊 읽어주기";
      b.addEventListener("click", (ev) => { ev.stopPropagation(); if (reading) stopRead(); else startRead(box.classList.contains("rbf-l") ? box.parentElement : box); });
      const h = box.querySelector(".rb-dt h2, .rbf-nm"); if (h && h.parentNode === box) h.insertAdjacentElement("afterend", b); else box.insertBefore(b, box.firstChild);
    });
  }

  // ---------- 화면이 다시 그려질 때마다 다시 붙이기 ----------
  let raf = 0; const again = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (!root.querySelector(".rv-bar") && root.querySelector(".rb-side")) paint(); ensureRead(); }); };
  new MutationObserver(again).observe(root, { childList: true, subtree: true });
  function watchDlg() { const d = document.getElementById("rb-dlg"); if (!d || d.__rv) return; d.__rv = 1; new MutationObserver(again).observe(d, { childList: true, subtree: true }); d.addEventListener("close", stopRead); }
  new MutationObserver(() => { watchDlg(); again(); }).observe(document.body, { childList: true });
  window.addEventListener("pagehide", stopRead);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopRead(); });
  watchDlg(); again();
})();
