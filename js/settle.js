// 시재 정산: 권종별 수량 계산기, 지출·수입·금고, 오차 자동 계산
// 정산 오차 = 현재 시재(금고) − 월드클래스 시재 + 카운터 현금 지출 + 기타지출(현금) − 현금 수입  (키오스크·카드 지출·금고는 오차에 합산하지 않음)
(function () {
  const { $, esc } = window.UI;
  const won = (n) => Math.round(Number(n || 0)).toLocaleString("ko-KR") + "원";
  // 권종 아이콘 (간단한 모양 그림 — 지폐는 색깔 직사각형, 동전은 원)
  const BILL = { 50000: ["#f6c445", "#b57e08", "5만"], 10000: ["#7cc576", "#3d8b37", "1만"], 5000: ["#e8a27c", "#b8623a", "5천"], 1000: ["#8fb8e8", "#3f78b8", "1천"] };
  const COIN = { 500: [26, "#d9dde2", "#9aa1ab"], 100: [22, "#d9dde2", "#9aa1ab"], 50: [19, "#cfa95b", "#9a7a2e"], 10: [17, "#d08a4f", "#97592a"] };
  function icon(v, label) {
    if (BILL[v]) { const b = BILL[v]; return `<svg class="cs-ic" viewBox="0 0 44 26" width="44" height="26"><rect x="1" y="1" width="42" height="24" rx="3" fill="${b[0]}" stroke="${b[1]}" stroke-width="1.5"/><circle cx="9" cy="13" r="5" fill="none" stroke="${b[1]}" stroke-width="1.2" opacity=".6"/><text x="29" y="17" text-anchor="middle" font-size="11" font-weight="800" fill="${b[1]}">${b[2]}</text></svg>`; }
    if (COIN[v]) { const c = COIN[v], r = c[0] / 2; return `<svg class="cs-ic" viewBox="0 0 44 26" width="44" height="26"><circle cx="22" cy="13" r="${r - 0.5}" fill="${c[1]}" stroke="${c[2]}" stroke-width="1.5"/><circle cx="22" cy="13" r="${r - 4}" fill="none" stroke="${c[2]}" stroke-width="0.8" opacity=".6"/><text x="22" y="16.5" text-anchor="middle" font-size="9" font-weight="800" fill="${c[2]}">${v}</text></svg>`; }
    const roll = label.startsWith("500") ? ["#d9dde2", "#9aa1ab"] : ["#d9dde2", "#9aa1ab"];
    return `<svg class="cs-ic" viewBox="0 0 44 26" width="44" height="26"><rect x="4" y="9" width="36" height="10" rx="2" fill="${roll[0]}" stroke="${roll[1]}" stroke-width="1.3"/><ellipse cx="6" cy="14" rx="3" ry="6" fill="${roll[0]}" stroke="${roll[1]}" stroke-width="1.3"/><ellipse cx="38" cy="14" rx="3" ry="6" fill="${roll[0]}" stroke="${roll[1]}" stroke-width="1.3"/><text x="22" y="17" text-anchor="middle" font-size="8" font-weight="800" fill="${roll[1]}">${label.startsWith("500") ? "500×40" : "100×50"}</text></svg>`;
  }
  const DENOMS = [["50,000원", 50000], ["10,000원", 10000], ["5,000원", 5000], ["1,000원", 1000], ["500원", 500], ["100원", 100], ["50원", 50], ["10원", 10], ["500원 묶음 (40개)", 20000], ["100원 묶음 (50개)", 5000]];
  const SHIFTS = [["morning", "오전"], ["afternoon", "오후"], ["night", "야간"]];
  const SHIFT_NAME = Object.fromEntries(SHIFTS);
  const KEYS = ["expenses", "card", "etc", "income"];
  let mode = "counts";
  let extra = { expenses: [], card: [], etc: [], income: [], vault: [] };

  function build() {
    const ic = (d) => icon(d[1] === 20000 ? 0 : d[1] === 5000 && d[0].includes("묶음") ? 0 : d[1], d[0]);
    const row = (p, d, i) => {
      const nm = p === "k" ? d[0].replace(/ \((40|50)개\)/, "") : d[0];
      return `<div class="st2-row"><div class="cs-dn">${ic(d)}<b>${nm}</b></div><div class="st2-step"><button type="button" class="stp" data-step="${p}:${i}:-1" aria-label="줄이기">−</button><input type="number" min="0" inputmode="numeric" data-${p}="${i}" placeholder="0" /><button type="button" class="stp" data-step="${p}:${i}:1" aria-label="늘리기">＋</button></div><div class="st2-amt" data-amt-${p}="${i}">0원</div></div>`;
    };
    $("#cs-rows-c").innerHTML = DENOMS.map((d, i) => row("c", d, i)).join("");
    $("#cs-rows-k").innerHTML = DENOMS.map((d, i) => row("k", d, i)).join("");
  }
  const q = (p, i) => document.querySelector(`[data-${p}="${i}"]`);
  const counts = (p) => DENOMS.map((_, i) => Number(q(p, i).value) || 0);
  const sumCounts = (arr) => arr.reduce((s, n, i) => s + n * DENOMS[i][1], 0);
  const listSum = (k) => extra[k].reduce((s, x) => s + (Number(x.amount) || 0), 0);

  function recalc() {
    for (const p of ["c", "k"]) DENOMS.forEach((d, i) => {
      const n = Number(q(p, i).value) || 0, a = document.querySelector(`[data-amt-${p}="${i}"]`);
      a.textContent = won(n * d[1]); a.classList.toggle("z", !n); q(p, i).classList.toggle("has", n > 0);
      const mi = q(p, i).parentElement.querySelector('[data-step$=":-1"]'); if (mi) mi.disabled = !n;
    });
    const counter = mode === "counts" ? sumCounts(counts("c")) : Number($("#cs-counter-direct").value) || 0;
    const kiosk = sumCounts(counts("k"));
    const hasSys = $("#cs-system").value !== "";
    const system = Number($("#cs-system").value) || 0;
    const exp = listSum("expenses") + listSum("etc"), inc = listSum("income"), vault = listSum("vault");
    const diff = counter - system + exp - inc;
    $("#cs-counter-sum").textContent = won(counter);
    $("#cs-kiosk-sum").textContent = won(kiosk);
    $("#r-kiosk").textContent = won(kiosk);
    $("#r-vault").textContent = won(vault);
    KEYS.forEach((k) => ($("#xs-" + k).textContent = won(listSum(k))));
    $("#r-cnt").textContent = won(counter); $("#r-exp").textContent = won(listSum("expenses")); $("#r-inc").textContent = won(inc); $("#r-card").textContent = won(listSum("card")); $("#r-etc").textContent = won(listSum("etc"));
    const el = $("#r-diff");
    el.textContent = hasSys ? (diff > 0 ? "+" : "") + won(diff) : "월드클래스 시재 입력 필요";
    el.parentElement.className = "cs-res main" + (!hasSys ? "" : diff < 0 ? " is-minus" : diff > 0 ? " is-plus" : " is-zero");
    const ws = $("#wc-state"), wg = $("#wc-gap");
    if (ws) { ws.textContent = hasSys ? "✔ 입력 완료" : "입력 대기"; ws.className = hasSys ? "ok" : "wait"; }
    if (wg) { wg.textContent = hasSys ? (diff === 0 ? "정산 오차 0원" : "정산 오차 " + (diff > 0 ? "+" : "") + won(diff)) : "정산 오차 -"; wg.className = hasSys && diff !== 0 ? "gap" : ""; }
    const bd = $("#r-badge"); if (bd) bd.textContent = !hasSys ? "입력 대기" : diff === 0 ? "일치" : diff < 0 ? "부족" : "초과";
    $("#r-diff-note").textContent = !hasSys ? "월드클래스 시재를 입력하면 비교합니다." : diff === 0 ? "월드클래스 시재와 정확히 일치합니다." : diff < 0 ? "금고 현금이 월드클래스보다 부족합니다." : "금고 현금이 월드클래스보다 많습니다.";
    return { counter, kiosk, system, vault, diff };
  }

  function renderExtra() {
    for (const k of KEYS) {
      $("#x-" + k).innerHTML = extra[k].map((x, i) => `<li><input placeholder="내역" value="${esc(x.label)}" data-xl="${k}:${i}" /><input type="number" placeholder="금액" value="${x.amount || ""}" data-xa="${k}:${i}" style="max-width:130px" /><button type="button" class="st2-sv" data-cssave title="정산 저장">💾 저장</button><button class="btn small" data-xrm="${k}:${i}">✕</button></li>`).join("");
      document.querySelector(`[data-empty="${k}"]`).hidden = extra[k].length > 0;
    }
    recalc();
  }
  document.querySelectorAll("[data-xadd]").forEach((b) => b.addEventListener("click", () => { extra[b.dataset.xadd].push({ label: "", amount: 0 }); renderExtra(); }));
  $("#view-settle").addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.xl) { const [k, i] = t.dataset.xl.split(":"); extra[k][i].label = t.value; return; }
    if (t.dataset.xa) { const [k, i] = t.dataset.xa.split(":"); extra[k][i].amount = Number(t.value) || 0; }
    recalc();
  });
  $("#view-settle").addEventListener("click", (e) => {
    const v = e.target.dataset.xrm; if (!v) return;
    const [k, i] = v.split(":"); extra[k].splice(Number(i), 1); renderExtra();
  });
  $("#view-settle").addEventListener("click", (e) => {
    const b = e.target.closest("[data-step]"); if (!b) return;
    const [p, i, d] = b.dataset.step.split(":"), inp = q(p, i);
    inp.value = String(Math.max(0, (Number(inp.value) || 0) + Number(d)));
    inp.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const paintAv = () => { const a = $("#cs-actor"), v = $("#cs-av"); if (a && v) v.textContent = a.value ? a.value.trim().charAt(0) : "?"; };
  $("#cs-actor").addEventListener("change", paintAv);
  document.querySelectorAll('input[name="csmode"]').forEach((r) => r.addEventListener("change", () => {
    mode = document.querySelector('input[name="csmode"]:checked').value;
    const cb = $("#cs-counts-box"); if (cb) cb.hidden = mode !== "counts";
    $("#cs-direct-box").hidden = mode !== "direct";
    recalc();
  }));

  async function loadActors() {
    try {
      const emps = (await Store.list("employees", { order: "name", ascending: true })).filter((e) => e.active);
      $("#cs-actor").innerHTML = '<option value="">직원 선택</option>' + emps.map((e) => `<option>${esc(e.name)}</option>`).join(""); paintAv();
    } catch (e) {}
  }
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  function tickClock() {
    const t = $("#cs-clock-t"); if (!t) return;
    const d = new Date(), h = d.getHours(), p2 = (n) => String(n).padStart(2, "0");
    t.innerHTML = `<small>${h < 12 ? "오전" : "오후"}</small> ${h % 12 || 12}:${p2(d.getMinutes())}<small class="sec">:${p2(d.getSeconds())}</small>`;
    $("#cs-clock-d").textContent = `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. (${DOW[d.getDay()]})`;
  }
  // 경고음: 삑-삑 (브라우저 내장 소리, 파일 필요 없음)
  function warnBeep(text, quiet) {
    try {
      if (quiet) throw 0;
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      const c = new A(), t0 = c.currentTime;
      [0, 0.28].forEach((d) => { const o = c.createOscillator(), g = c.createGain(); o.type = "square"; o.frequency.value = 880; o.connect(g); g.connect(c.destination);
        g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.25, t0 + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.22); o.start(t0 + d); o.stop(t0 + d + 0.24); });
      setTimeout(() => c.close(), 900);
    } catch (e) { /* 소리 실패는 무시 */ }
    // 음성 안내: "이미 출근하셨습니다"
    try {
      const say = String(text || "");
      if (say && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(say); u.lang = "ko-KR"; u.rate = 1; setTimeout(() => { speechSynthesis.cancel(); speechSynthesis.speak(u); }, quiet ? 0 : 650); }
    } catch (e) { /* 음성 실패는 무시 */ }
  }
  let punching = false;
  setInterval(() => { if (!document.hidden) tickClock(); }, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tickClock(); });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-punch]"); if (!b) return;
    if (punching) return; punching = true; setTimeout(() => (punching = false), 1500); // 연타 방지
    const type = b.dataset.punch, label = type === "in" ? "출근" : "퇴근", out = $("#cs-punch-msg");
    const worker = $("#cs-actor") ? $("#cs-actor").value : "";
    if (!worker) { out.textContent = "⚠️ 아래 「정산자」에서 직원을 먼저 선택해 주세요."; out.className = "cs-punch-msg bad"; warnBeep("직원을 먼저 선택해 주세요"); return; }
    const now = new Date();
    try {
      const recs = (await Store.list("attendance", { order: "at", ascending: false, limit: 300 })).filter((a) => a.worker === worker);
      const last = recs[0];
      const when = (a) => new Date(a.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
      if (last && last.type === type) { out.textContent = `⚠️ ${worker}님은 이미 ${label}하였습니다. (${when(last)})`; out.className = "cs-punch-msg bad"; warnBeep(`${worker}님이 이미 ${label}하였습니다`); return; }
      if (!last && type === "out") { out.textContent = `⚠️ ${worker}님의 출근 기록이 없습니다. 먼저 출근을 눌러 주세요.`; out.className = "cs-punch-msg bad"; warnBeep(`${worker}님은 출근 기록이 없습니다. 먼저 출근해 주세요`); return; }
    } catch (err) { /* 확인 실패 시에는 그대로 진행 */ }
    if (!confirm(`${worker}님 ${label}를 기록할까요?\n현재 시각 ${now.toLocaleTimeString("ko-KR")}`)) return;
    b.disabled = true;
    try {
      const pr = await window.Punch.send(worker, type);
      if (!pr.ok) { out.textContent = "⚠️ " + (pr.error || "저장 실패"); out.className = "cs-punch-msg bad"; warnBeep(pr.error); b.disabled = false; return; }
      out.textContent = `✅ ${worker}님 ${label} 기록 완료 (${new Date().toLocaleTimeString("ko-KR")})`; out.className = "cs-punch-msg ok"; warnBeep(type === "in" ? `${worker}님이 출근하셨습니다` : `${worker}님이 퇴근합니다`, true);
      if (type === "in" && window.NoticeGate) setTimeout(() => window.NoticeGate.run(worker), 2500);   // 출근하면 안 읽은 공지 확인
      if (window.AttendanceModule) window.AttendanceModule.render();
    } catch (err) { out.textContent = "⚠️ 저장 실패: " + err.message; out.className = "cs-punch-msg bad"; }
    b.disabled = false;
  });
  const CLOCK = '<div class="cs-clock"><div class="cs-clock-row"><button type="button" class="cs-punch in" data-punch="in">🟢<span>출근</span></button><div class="cs-clock-mid"><b id="cs-clock-t"></b><span id="cs-clock-d" class="muted"></span></div><button type="button" class="cs-punch out" data-punch="out">🔴<span>퇴근</span></button></div><div id="cs-punch-msg" class="cs-punch-msg"></div></div>';
  function paintClockBox() { const cb = $("#cs-clockbox"); if (cb && !cb.firstChild) { cb.innerHTML = CLOCK; tickClock(); } }
  async function loadLast() {
    paintClockBox();
    try {
      const rows = (await Store.list("cash_settlements", { order: "created_at", ascending: false, limit: 10 })).filter((r) => !r.voided);
      const r = rows[0];
      const d = r ? Number(r.difference || 0) : 0;
      $("#cs-last").innerHTML = r
        ? `<div class="hero2"><div class="hl"><div class="hero-lab">현재 시재</div><div class="hero-num">${won(r.counter_total)}</div><div class="hero-chips"><span class="chip p ${d < 0 ? "neg" : d > 0 ? "pos" : ""}">해당 정산 오차 ${d > 0 ? "+" : ""}${won(d)}</span></div></div><div class="hr"><div class="hero-lab2">마지막 정산</div><div class="hero-chips"><span class="chip">👤 ${esc(r.actor)}</span><span class="chip">📅 ${esc(r.date)} ${esc(SHIFT_NAME[r.shift] || r.shift)}</span><span class="chip">🕒 ${new Date(r.created_at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })} 저장</span></div></div></div>`
        : '<div class="hero-lab">현재 시재</div><div class="hero-num none">저장된 정산이 아직 없습니다</div>';
      tickClock();
    } catch (e) {}
  }

  let csBusy = false;   // 같은 정산이 두 번 저장되는 것을 막습니다 (연속 터치·저장 버튼 2개)
  // 화면 가운데 큰 알림창 (확인 버튼 하나). focus: 확인을 누르면 그 칸으로 이동해 빨갛게 깜빡임
  // 소리 + 음성: 성공은 딩동(올라가는 2음), 안내·실패는 낮은 삐삐. 그다음 제목을 한국어로 읽어 줘요 (PC·폰 공통)
  let actx = null;
  function audioUnlock() {   // 버튼을 누른 순간에 소리 장치를 깨워 둬야 폰에서도 나중에 울려요
    try { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!actx) actx = new A(); if (actx.state === "suspended") actx.resume(); } catch (e) {}
    try { if (window.speechSynthesis && !audioUnlock.sp) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); audioUnlock.sp = 1; } } catch (e) {}
  }
  function csSound(kind, say) {
    let dur = 0;
    try {
      audioUnlock(); if (actx) {
        const notes = kind === "ok" ? [[880, 0, .16], [1320, .17, .28]] : [[440, 0, .14], [440, .2, .14], [330, .4, .22]];
        notes.forEach(([f, t, d]) => {
          const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + t;
          o.type = kind === "ok" ? "sine" : "square"; o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(kind === "ok" ? 0.35 : 0.18, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
          o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + d + 0.05); dur = Math.max(dur, t + d);
        });
      }
    } catch (e) {}
    try {
      if (say && window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance(say); u.lang = "ko-KR"; u.rate = 1.05;
        const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith("ko")); if (v) u.voice = v;
        setTimeout(() => { try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} }, Math.round(dur * 1000) + 120);
      }
    } catch (e) {}
  }
  function csPop(kind, title, lines, focus) {
    csSound(kind, title + (kind === "ok" ? "." : ""));
    const old = document.getElementById("cs-pop"); if (old) { try { old.close(); } catch (e) {} old.remove(); }
    const d = document.createElement("dialog"); d.id = "cs-pop"; d.className = "cs-pop " + kind;
    d.innerHTML = `<div class="cs-pop-ic">${kind === "ok" ? "✔" : "!"}</div><h3>${esc(title)}</h3>${(lines || []).map((l) => `<p>${esc(l)}</p>`).join("")}<button type="button" class="cs-pop-ok">확인</button>`;
    document.body.appendChild(d);
    const close = () => {
      try { d.close(); } catch (e) {} d.remove();
      if (focus) { const el = $(focus); if (el) { const box = el.closest("label, .st2-wcn, .st2-whohd") || el; box.scrollIntoView({ behavior: "smooth", block: "center" }); box.classList.remove("cs-blink"); void box.offsetWidth; box.classList.add("cs-blink"); setTimeout(() => box.classList.remove("cs-blink"), 2600); setTimeout(() => { try { el.focus({ preventScroll: true }); } catch (e) {} }, 350); } }
    };
    d.querySelector(".cs-pop-ok").addEventListener("click", close);
    d.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    d.showModal(); setTimeout(() => d.querySelector(".cs-pop-ok").focus(), 30);
  }
  const saveBtns = () => [$("#btn-cs-add2"), ...document.querySelectorAll("[data-cssave]")].filter(Boolean);
  const setSaving = (on) => saveBtns().forEach((b) => { if (on) { b.dataset.t = b.dataset.t || b.textContent; b.textContent = "저장 중…"; b.disabled = true; } else { if (b.dataset.t) b.textContent = b.dataset.t; b.disabled = false; } });
  $("#btn-cs-add").addEventListener("click", async () => {
    audioUnlock();
    if (csBusy) return;
    csBusy = true; setTimeout(() => { csBusy = false; }, 6000);
    const msg = (t) => { $("#cs-msg").textContent = t; const m2 = $("#cs-msg2"); if (m2) m2.textContent = t; };
    const actor = $("#cs-actor").value;
    const now = new Date(), pad = (n) => String(n).padStart(2, "0");
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const hh = now.getHours(), shift = hh >= 23 || hh < 7 ? "night" : hh >= 15 ? "afternoon" : "morning";
    if (!actor) { csBusy = false; msg("정산자를 선택해 주세요."); return csPop("bad", "근무자를 선택해 주세요", ["정산하는 사람을 먼저 골라야 저장돼요.", "확인을 누르면 정산자 칸으로 이동해요."], "#cs-actor"); }
    if ($("#cs-system").value === "") { csBusy = false; msg("월드클래스 시재를 입력해 주세요."); return csPop("bad", "월드클래스 시재를 입력해 주세요", ["시재 칸이 비어 있어요. 0원이면 0을 써 주세요.", "확인을 누르면 시재 칸으로 이동해요."], "#cs-system"); }
    setSaving(true);
    const r = recalc();
    const clean = (k) => extra[k].filter((x) => Number(x.amount));
    const payload = { counterMode: mode, counter: mode === "counts" ? counts("c") : [], counterDirect: mode === "direct" ? r.counter : 0,
      kiosk: counts("k"), expenses: clean("expenses"), card: clean("card"), etc: clean("etc"), income: clean("income"), vault: clean("vault") };
    try {
      await Store.insert("cash_settlements", {
        date, shift, actor, system_cash: r.system, counter_total: r.counter, kiosk_total: r.kiosk,
        difference: r.diff, vault_total: r.vault, note: $("#cs-note").value.trim(), voided: false, payload,
      });
      msg(`저장됨 · 카운터 오차 ${won(r.diff)}`);
      setSaving(false);
      csPop("ok", "정산이 완료되었습니다", [`정산자: ${actor}`, `저장 시각: ${now.toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })}`, `카운터 오차: ${r.diff > 0 ? "+" : ""}${won(r.diff)}`]);
      // 입력한 숫자(권종 수량·월드클래스 시재·지출·수입)는 저장 뒤에도 그대로 남겨 둡니다. 새로 시작할 때는 「입력 모두 지우기」.
      $("#cs-note").value = "";
      loadLast();
      window.ExtraModule && window.ExtraModule.render();
    } catch (e) { csBusy = false; setSaving(false); msg("저장 실패: " + e.message); csPop("bad", "저장하지 못했어요", [/fetch|network|Failed/i.test(e.message || "") ? "인터넷 연결을 확인해 주세요." : "이유: " + (e.message || e), "입력한 숫자는 그대로 있어요. 다시 「정산 저장」을 눌러 주세요."]); }
  });

  $("#view-settle").addEventListener("click", (e) => { if (e.target.closest("[data-cssave]")) $("#btn-cs-add").click(); });
  $("#btn-cs-add2").addEventListener("click", () => $("#btn-cs-add").click());
  $("#btn-cs-clear").addEventListener("click", () => {
    if (!confirm("입력한 숫자(권종 수량, 월드클래스 시재, 지출·수입)를 모두 지울까요?\n저장된 정산 기록은 그대로예요.")) return;
    document.querySelectorAll("#view-settle input[type=number]").forEach((i) => (i.value = ""));
    $("#cs-note").value = ""; extra = { expenses: [], card: [], etc: [], income: [], vault: [] }; renderExtra();
    $("#cs-msg").textContent = ""; $("#cs-msg2").textContent = "";
  });
  // 교대별 정산 기록에서 "왼쪽에 불러오기" — 그 정산의 입력값을 입력칸에 채웁니다(정산자는 바꾸지 않음).
  window.SettleLoad = function (c) {
    const pl = c.payload || {};
    if (!pl.counter && !pl.kiosk && !pl.expenses) return false;
    const rd = document.querySelector(`input[name="csmode"][value="${pl.counterMode === "direct" ? "direct" : "counts"}"]`);
    if (rd) { rd.checked = true; rd.dispatchEvent(new Event("change", { bubbles: true })); }
    DENOMS.forEach((_, i) => {
      q("c", i).value = pl.counterMode === "direct" ? "" : (Number((pl.counter || [])[i]) || "");
      q("k", i).value = Number((pl.kiosk || [])[i]) || "";
    });
    if (pl.counterMode === "direct") $("#cs-counter-direct").value = pl.counterDirect || "";
    $("#cs-system").value = c.system_cash != null ? c.system_cash : "";
    $("#cs-note").value = c.note || "";
    extra = { expenses: [], card: [], etc: [], income: [], vault: [] };
    for (const k of Object.keys(extra)) extra[k] = (pl[k] || []).map((x) => ({ label: x.label || "", amount: Number(x.amount) || 0 }));
    renderExtra();
    const m = `${String(c.date).slice(5)} ${c.actor} 정산 내용을 불러왔어요. 저장하면 새 기록으로 추가됩니다.`;
    $("#cs-msg").textContent = m; if ($("#cs-msg2")) $("#cs-msg2").textContent = m;
    return true;
  };
  build();
  paintClockBox();
  $("#settle-month").value = new Date().toISOString().slice(0, 7);
  renderExtra();

  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); loadActors(); loadLast(); };
})();
