// 💬 무엇이든 물어보세요 (모바일 전용): 아래에서 올라오는 대화창 + 🎤 말하기 + 🔊 읽어주기.
// 질문은 Edge Function "ask-ai" 로 보내고, 출근·재고·입고 자료는 읽기만 합니다. 쿠팡 담기는 확인 버튼을 눌러야 시작됩니다(결제 안 함).
(function () {
  const MQ = window.matchMedia("(max-width: 900px)");
  const esc = (s) => window.Common.esc(s);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const TTS = "speechSynthesis" in window ? window.speechSynthesis : null;
  const CHIPS = ["오늘 누가 출근했어?", "부족한 재고 알려줘", "오늘 입고된 거 뭐야?", "부족한 거 쿠팡 담아줘", "직원 채팅 보내줘"];
  const ACTS = [];
  let hist = [], busy = false, rec = null, listening = false, voice = true, built = false;
  try { voice = localStorage.getItem("pcb_ask_voice") !== "0"; } catch (e) {}

  const st = document.createElement("style");
  st.textContent = `#ask-q{position:fixed;left:16px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:900;display:flex;align-items:center;justify-content:center;gap:4px;width:auto;height:38px;padding:0 14px 0 10px;background:#fff;border:3px solid #E5302A;border-radius:19px;color:#E5302A;font:inherit;font-weight:900;font-size:15px;box-shadow:0 8px 20px rgba(0,0,0,.2);cursor:pointer;box-sizing:border-box}
#ask-q svg{width:20px;height:20px;fill:none;stroke:#E5302A;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
#ask-q b{font-weight:900;letter-spacing:.5px}
body:has(#view-home.is-active) #ask-q{bottom:calc(90px + env(safe-area-inset-bottom,0px));width:66px;height:52px;padding:0;border-radius:18px}
body[data-skin="d"]:not(#x):not(#y):not(#z) .ld-fab{padding-left:74px;gap:8px;box-sizing:border-box}
body[data-skin="d"]:not(#x):not(#y):not(#z) .ld-fab .m{padding:0 10px;font-size:13px;gap:6px;height:52px;border-radius:18px}
body[data-skin="d"]:not(#x):not(#y):not(#z) .ld-fab .m svg{width:16px;height:16px}
body[data-skin="d"]:not(#x):not(#y):not(#z) .ld-fab .q{width:48px}
#ask-fab{position:fixed;left:14px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:900;background:#222;color:#FCD535;border:0;border-radius:99px;padding:12px 18px;font-weight:900;font-size:15px;box-shadow:0 6px 18px rgba(0,0,0,.25)}
#ask-bg{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:9000}
#ask-sheet{position:fixed;left:0;right:0;bottom:0;height:78vh;z-index:9001;background:#fff;border-radius:26px 26px 0 0;box-shadow:0 -8px 30px rgba(0,0,0,.2);display:flex;flex-direction:column;color:#222;font-family:inherit}
#ask-sheet .grab{width:44px;height:5px;background:#ddd;border-radius:9px;margin:10px auto 0}
#ask-sheet .sh{display:flex;justify-content:space-between;align-items:center;padding:8px 18px;font-weight:900;font-size:17px;gap:8px}
#ask-sheet .sh button{border:0;background:transparent;color:#888;font-weight:700;font-size:13px;padding:6px}
#ask-sheet .msgs{flex:1;overflow:auto;display:flex;flex-direction:column;gap:10px;padding:10px 14px}
#ask-sheet .u{align-self:flex-end;background:#FCD535;border-radius:16px 16px 4px 16px;padding:9px 13px;font-weight:700;max-width:82%;font-size:15px}
#ask-sheet .a{align-self:flex-start;background:#F4F4F4;border-radius:16px 16px 16px 4px;padding:9px 13px;max-width:90%;font-size:15px;line-height:1.5;white-space:pre-wrap}
#ask-sheet .card{background:#FFF7DA;border:1px solid #F1DFA0;border-radius:10px;padding:8px 10px;margin-top:6px;font-size:13px;white-space:normal}
#ask-sheet .card i{font-style:normal;display:inline-block;background:#fff;border:1px solid #F1DFA0;border-radius:7px;padding:2px 7px;margin:2px 2px 0 0;font-weight:700}
#ask-sheet .btns{display:flex;gap:8px;margin-top:8px}#ask-sheet .btns button{padding:9px 15px;border-radius:10px;font-size:14px;font-weight:800;border:1px solid #ddd;background:#fff}#ask-sheet .btns .y{background:#222;color:#FCD535;border-color:#222}
#ask-sheet .chips{display:flex;gap:6px;padding:0 14px 8px;overflow:auto}#ask-sheet .chips button{white-space:nowrap;border:1px solid #E0C25A;background:#fff;color:#8a6d00;border-radius:99px;padding:7px 12px;font-size:13px;font-weight:700}
#ask-sheet .inb{display:flex;gap:8px;padding:10px 14px calc(14px + env(safe-area-inset-bottom,0px));align-items:center;border-top:1px solid #eee}
#ask-sheet .inb input{flex:1;min-width:0;background:#f4f4f4;border:0;border-radius:22px;padding:13px 16px;font-size:16px}
#ask-sheet .mic{width:52px;height:52px;border-radius:50%;border:0;background:#E5484D;color:#fff;font-size:24px;flex:none}#ask-sheet .mic.on{box-shadow:0 0 0 6px rgba(229,72,77,.25);animation:askp 1s infinite}
@keyframes askp{50%{box-shadow:0 0 0 12px rgba(229,72,77,.1)}}
#ask-sheet .send{border:0;background:#222;color:#FCD535;border-radius:22px;padding:13px 16px;font-weight:900;flex:none}
#ask-sheet .vset{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:2px 18px 8px;font-size:13px;font-weight:700;color:#555}#ask-sheet .vset select{max-width:170px;padding:7px;border:1px solid #ddd;border-radius:10px;font-size:14px;background:#fff}#ask-sheet .vset button{border:1px solid #E0C25A;background:#fff;color:#8a6d00;border-radius:10px;padding:8px 12px;font-weight:800}
#ask-sheet .listen{text-align:center;color:#E5484D;font-weight:800;font-size:13px;padding-bottom:4px}`;
  document.head.appendChild(st);

  const $ = (s) => document.querySelector(s);
  function add(cls, html) { const m = $("#ask-sheet .msgs"); const d = document.createElement("div"); d.className = cls; d.innerHTML = html; m.appendChild(d); m.scrollTop = m.scrollHeight; return d; }
  const kv = () => (TTS ? TTS.getVoices() : []).filter((x) => /^ko/i.test(x.lang));
  const pref = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  let unlocked = false;
  function unlock() {   // 폰은 "누른 순간"에 한 번 소리를 열어 둬야, 나중에(답이 온 뒤) 읽어 줄 수 있어요
    if (unlocked || !TTS) return; unlocked = true;
    try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; TTS.speak(u); } catch (e) {}
  }
  function speak(t, force) {
    if ((!voice && !force) || !TTS) return;
    const text = String(t).replace(/[*#_`]/g, "");
    const go = (useSaved) => {
      const u = new SpeechSynthesisUtterance(text); u.lang = "ko-KR";
      const list = kv(), want = useSaved ? pref("pcb_ask_vname", "") : ""; const v = list.find((x) => x.name === want) || list[0]; if (v) u.voice = v;
      u.rate = Number(pref("pcb_ask_rate", "1")) || 1;
      u.onerror = (e) => { if (useSaved && e.error !== "canceled" && e.error !== "interrupted") go(false); };   // 고른 목소리가 안 나오면 기본 목소리로
      try { TTS.resume(); } catch (x) {}
      TTS.speak(u);
    };
    try { TTS.cancel(); setTimeout(() => go(true), 120); } catch (e) {}
  }
  function setListen(on) { listening = on; const m = $("#ask-sheet .mic"); if (m) m.classList.toggle("on", on); const l = $("#ask-listen"); if (l) l.hidden = !on; }

  function startCart(ids) {   // 기존 「쿠팡 자동 담기」를 그대로 실행 (cart.js 가 document 에서 data-cart 클릭을 처리)
    const b = document.createElement("button"); b.dataset.cart = "쿠팡"; if (ids && ids.length) b.dataset.ids = JSON.stringify(ids); b.hidden = true; document.body.appendChild(b); b.click(); b.remove();
    close();
  }
  async function doAct(i, btn) {
    const act = ACTS[i]; if (!act) return; const box = btn.parentElement; ACTS[i] = null;
    box.innerHTML = "<span style='color:#888'>처리 중…</span>";
    try {
      if (act.type === "cart") { box.remove(); return startCart(act.ids); }
      if (act.type === "stock") {
        const p = (window.StockChange ? window.StockChange.products() : []).find((x) => String(x.id) === String(act.id));
        if (!p) throw new Error("재고 목록을 아직 못 불러왔어요. 재고 화면을 한 번 열어 주세요.");
        await window.StockChange.changeQty(p, Number(act.to), "음성 수량 입력"); window.StockChange.reload();
        box.innerHTML = `<span style="color:#1a7f37">✅ ${esc(act.name)} ${esc(act.to)}${esc(act.unit)}로 바꿨어요.</span>`; speak("바꿨어요");
      } else if (act.type === "chat") {
        const inp = document.getElementById("chat-input"), sb = document.getElementById("chat-send");
        if (!inp || !sb) throw new Error("채팅을 아직 못 불러왔어요. 잠시 뒤 다시 해 주세요.");
        inp.value = act.text; sb.click(); await new Promise((r) => setTimeout(r, 1200));
        box.innerHTML = '<span style="color:#1a7f37">✅ 채팅으로 보냈어요.</span>'; speak("보냈어요");
      } else if (act.type === "notice") {
        await window.Store.insert("notices", { title: act.title, body: act.body || "", pinned: false, photos: [] });
        box.innerHTML = '<span style="color:#1a7f37">✅ 공지를 올렸어요.</span>'; speak("올렸어요");
      }
    } catch (e) { box.innerHTML = `<span style="color:#d33">실패했어요: ${esc(e.message || e)}</span>`; }
  }
  async function send(text) {
    text = String(text || "").trim(); if (!text || busy) return;
    const ch = $("#ask-chips"); if (ch) ch.hidden = true;
    add("u", esc(text)); hist.push({ role: "user", content: text }); busy = true;
    const wait = add("a", "…");
    try {
      const { data, error } = await window.Store.client().functions.invoke("ask-ai", { body: { messages: hist } });
      if (error) throw error;
      if (data && data.error) throw new Error(data.error === "no_key" ? "no_key" : data.error);
      const reply = data.reply || "잘 모르겠어요.";
      hist.push({ role: "assistant", content: reply });
      let html = esc(reply);
      const acts = Array.isArray(data.actions) ? data.actions : data.action ? [data.action] : [];
      acts.forEach((act) => {
        const i = ACTS.push(act) - 1; let card = "";
        if (act.type === "cart" && act.items && act.items.length) card = `<div class="card">${act.items.map((x) => `<i>${esc(x.name)}</i>`).join("")}</div>`;
        else if (act.type === "stock") card = `<div class="card"><b>${esc(act.name)}</b> ${esc(act.from)}${esc(act.unit)} → <b>${esc(act.to)}${esc(act.unit)}</b></div>`;
        else if (act.type === "chat") card = `<div class="card">💬 직원 채팅: ${esc(act.text)}</div>`;
        else if (act.type === "notice") card = `<div class="card">📢 공지: <b>${esc(act.title)}</b>${act.body ? "<br>" + esc(act.body) : ""}</div>`;
        else return;
        const yes = { cart: "네, 담아줘", stock: "네, 바꿔줘", chat: "네, 보내줘", notice: "네, 올려줘" }[act.type];
        html += card + `<div class="btns"><button class="y" data-ask-do="${i}">${yes}</button><button data-ask-no>아니오</button></div>`;
      });
      wait.innerHTML = html; speak(reply);
    } catch (e) {
      hist.pop();
      wait.innerHTML = e.message === "no_key" ? "AI 연결이 아직 안 됐어요. 관리자가 AI 키를 설정해야 해요." : "답을 못 가져왔어요: " + esc(e.message || e);
    }
    busy = false; const m = $("#ask-sheet .msgs"); if (m) m.scrollTop = m.scrollHeight;
  }
  function mic() {
    if (!SR) { add("a", "이 브라우저는 말하기를 지원하지 않아요. 글자로 물어봐 주세요."); return; }
    if (listening) { try { rec.stop(); } catch (e) {} return; }
    try { TTS && TTS.cancel(); } catch (e) {}
    rec = new SR(); rec.lang = "ko-KR"; rec.interimResults = true; rec.continuous = false;
    let fin = "";
    rec.onresult = (e) => { let t = ""; for (let i = 0; i < e.results.length; i++) { t += e.results[i][0].transcript; if (e.results[i].isFinal) fin = t; } $("#ask-in").value = t; };
    rec.onerror = (e) => { setListen(false); if (e.error === "not-allowed") add("a", "마이크 사용을 허용해 주세요."); };
    rec.onend = () => { setListen(false); const inp = $("#ask-in"); if (!inp) return; const t = (inp.value || fin).trim(); if (t) { inp.value = ""; send(t); } };
    try { rec.start(); setListen(true); } catch (e) { setListen(false); }
  }
  function close() { try { rec && listening && rec.stop(); } catch (e) {} try { TTS && TTS.cancel(); } catch (e) {} ["ask-bg", "ask-sheet"].forEach((id) => { const el = document.getElementById(id); if (el) el.remove(); }); built = false; }
  function open() {
    if (built) return; built = true;
    const bg = document.createElement("div"); bg.id = "ask-bg"; bg.addEventListener("click", close);
    const sh = document.createElement("div"); sh.id = "ask-sheet";
    sh.innerHTML = `<div class="grab"></div><div class="sh"><span>💬 무엇이든 물어보세요</span><span><button id="ask-set">⚙️</button><button id="ask-vo">${voice ? "🔊" : "🔇"}</button><button id="ask-new">새 대화</button><button id="ask-x">✕</button></span></div>
<div class="vset" id="ask-vset" hidden><label>목소리 <select id="ask-vsel"></select></label><label>속도 <select id="ask-rate"><option value="0.8">느리게</option><option value="1">보통</option><option value="1.2">빠르게</option><option value="1.4">아주 빠르게</option></select></label><button id="ask-vtest">▶ 들어보기</button></div>
<div class="msgs"><div class="a">안녕하세요! 출근·재고·입고를 물어보거나, 쿠팡 담기·재고 수량 바꾸기·채팅/공지 보내기를 시켜 보세요. 🎤를 눌러 말로 해도 돼요.</div></div>
<div class="chips" id="ask-chips">${CHIPS.map((c) => `<button data-q="${esc(c)}">${esc(c)}</button>`).join("")}</div>
<div class="listen" id="ask-listen" hidden>🔴 듣고 있어요… 말씀하세요</div>
<div class="inb"><input id="ask-in" placeholder="질문을 입력하세요…" autocomplete="off"><button class="mic" id="ask-mic">🎤</button><button class="send" id="ask-send">보내기</button></div>`;
    document.body.append(bg, sh);
    sh.addEventListener("click", (e) => {
      const t = e.target; unlock();
      if (t.id === "ask-x") return close();
      if (t.id === "ask-mic") return mic();
      if (t.id === "ask-send") { const v = $("#ask-in").value; $("#ask-in").value = ""; return send(v); }
      if (t.id === "ask-set") { const vs = $("#ask-vset"); vs.hidden = !vs.hidden; if (!vs.hidden) fillVoices(); return; }
      if (t.id === "ask-vtest") return speak("안녕하세요. 이 목소리로 읽어 드릴게요.", true);
      if (t.id === "ask-vo") { voice = !voice; try { localStorage.setItem("pcb_ask_voice", voice ? "1" : "0"); TTS && !voice && TTS.cancel(); } catch (x) {} t.textContent = voice ? "🔊" : "🔇"; return; }
      if (t.id === "ask-new") { hist = []; close(); return open(); }
      if (t.dataset.q) return send(t.dataset.q);
      if (t.dataset.askDo !== undefined) return doAct(Number(t.dataset.askDo), t);
      if (t.hasAttribute("data-ask-no")) { t.parentElement.innerHTML = "<span style='color:#888'>담지 않았어요.</span>"; }
    });
    sh.querySelector("#ask-in").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { const v = e.target.value; e.target.value = ""; send(v); } });
  }
  function fillVoices() {
    const sel = $("#ask-vsel"), rt = $("#ask-rate"); if (!sel) return;
    const list = kv(), want = pref("pcb_ask_vname", "");
    sel.innerHTML = list.length ? list.map((v) => `<option value="${esc(v.name)}"${v.name === want ? " selected" : ""}>${esc(v.name)}</option>`).join("") : "<option value=''>(이 폰은 목소리 선택을 지원하지 않아요)</option>";
    rt.value = pref("pcb_ask_rate", "1");
    sel.onchange = () => { try { localStorage.setItem("pcb_ask_vname", sel.value); } catch (e) {} speak("안녕하세요. 이 목소리예요.", true); };
    rt.onchange = () => { try { localStorage.setItem("pcb_ask_rate", rt.value); } catch (e) {} speak("이 속도로 읽어 드릴게요.", true); };
  }
  try { TTS && (TTS.onvoiceschanged = () => { if ($("#ask-vset") && !$("#ask-vset").hidden) fillVoices(); }); } catch (e) {}
  // 모든 화면 왼쪽 아래에 떠 있는 빨간 테두리 「🎤 AI」 버튼 (홈에서는 재고조사·채팅·출퇴근 줄의 맨 왼쪽 자리)
  const MIC = '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  function ensureFab() {
    ["ask-fab", "ask-top"].forEach((id) => { const o = document.getElementById(id); if (o) o.remove(); });
    let f = document.getElementById("ask-q");
    if (!MQ.matches) { if (f) f.remove(); document.body.classList.remove("has-ask-pill"); return; }
    if (!f) {
      f = document.createElement("button"); f.id = "ask-q"; f.type = "button"; f.title = "AI에게 물어보기"; f.setAttribute("aria-label", "무엇이든 물어보세요 (말하기)");
      f.innerHTML = MIC + "<b>AI</b>";
      f.addEventListener("click", () => { unlock(); open(); setTimeout(mic, 150); });
      document.body.appendChild(f);
    }
    document.body.classList.add("has-ask-pill");
  }
  setInterval(() => { if (MQ.matches && !document.getElementById("ask-q")) ensureFab(); }, 1500);
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); ensureFab(); };
  MQ.addEventListener && MQ.addEventListener("change", ensureFab);
})();
