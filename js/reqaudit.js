// 🚨 필수 재고조사 알림 (카운터 PC 전용): 관리자 설정 「필수 재고조사」에서 정한 카테고리를 마감 전까지 안 세면 단계별로 알립니다.
//  마감 2시간 전: 위쪽 노란 띠 + 알림음 1번  /  1시간 전: 가운데 큰 팝업 + 반복 알림음  /  마감 시각: 빨간 팝업 + 채팅 기록 + 사장님 푸시
//  "했는지"는 그 카테고리 품목 전부에 근무조 시작 이후 재고조사 기록(audited_at)이 있는지로 봅니다. 저장하면 알림은 저절로 사라집니다.
//  카운터(body.is-counter)에서만 동작 — 사장님 PC·폰에는 소리·팝업이 뜨지 않습니다.
(function () {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || /[?&]chatwin=1/.test(location.search)) return;
  const sb = () => window.Store.client();
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SHN = { any: "하루 한 번", morning: "오전조", afternoon: "오후조", night: "야간조" };
  const START = { any: 6, morning: 8, afternoon: 14, night: 22 };   // 이 시각 이후의 조사만 "이번 근무조가 한 것"으로 인정
  const H = 3600000, MIN = 60000;
  let rules = {}, rulesAt = 0, snoozeUntil = 0, lastBeep = 0, shown = "", posted = new Set();
  const counter = () => document.body.classList.contains("is-counter");

  async function loadRules() {
    if (Date.now() - rulesAt < 5 * MIN) return rules;
    try { const { data } = await sb().from("store_settings").select("opts_json").maybeSingle(); const r = data && data.opts_json && data.opts_json.requiredStock; rules = r && typeof r === "object" ? r : {}; rulesAt = Date.now(); } catch (e) {}
    return rules;
  }
  // 지금 알림 구간(마감 2시간 전 ~ 마감 1시간 뒤)에 있는 규칙의 [시작, 마감]
  function windowOf(r, now) {
    const [hh, mm] = String(r.until || "23:00").split(":").map(Number), sh = START[r.shift] != null ? START[r.shift] : 6;
    for (const off of [-1, 0]) {
      const start = new Date(now); start.setDate(start.getDate() + off); start.setHours(sh, 0, 0, 0);
      const end = new Date(start); end.setHours(hh || 0, mm || 0, 0, 0); if (end <= start) end.setDate(end.getDate() + 1);
      if (now >= new Date(end - 2 * H) && now <= new Date(+end + H) && now >= start) return { start, end };
    }
    return null;
  }
  async function pendingList(now) {
    const rs = await loadRules(), act = [];
    Object.keys(rs).forEach((cat) => { const w = windowOf(rs[cat], now); if (w) act.push({ cat, rule: rs[cat], w }); });
    if (!act.length) return [];
    let prods = []; try { const { data } = await sb().from("products").select("id,cat,audited_at,hidden"); prods = (data || []).filter((p) => !p.hidden); } catch (e) { return []; }
    const out = [];
    act.forEach((a) => {
      const ps = prods.filter((p) => (p.cat || "기타용품") === a.cat); if (!ps.length) return;
      const left = ps.filter((p) => !p.audited_at || new Date(p.audited_at) < a.w.start).length;
      if (left) out.push({ cat: a.cat, left, total: ps.length, shift: a.rule.shift, until: a.rule.until, end: a.w.end, start: a.w.start, stage: now >= a.w.end ? 3 : now >= new Date(a.w.end - H) ? 2 : 1 });
    });
    return out;
  }

  let actx = null;
  const ctx = () => actx || (actx = new (window.AudioContext || window.webkitAudioContext)());
  ["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, () => { try { ctx().resume(); } catch (e) {} }, { passive: true }));
  function beep(n, hi) {
    try { const a = ctx(); if (a.state !== "running") { a.resume(); } const t0 = a.currentTime; for (let i = 0; i < n; i++) [hi ? 988 : 784, hi ? 1319 : 988].forEach((f, k) => { const o = a.createOscillator(), g = a.createGain(); o.type = "square"; o.frequency.value = f; o.connect(g); g.connect(a.destination); const t = t0 + i * 0.6 + k * 0.2; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.start(t); o.stop(t + 0.2); }); } catch (e) {}
  }
  const left = (end, now) => { const m = Math.round((end - now) / MIN); return m >= 60 ? Math.floor(m / 60) + "시간 " + (m % 60 ? (m % 60) + "분 " : "") + "남음" : m > 0 ? m + "분 남음" : "마감 " + Math.abs(m) + "분 지남"; };
  function goAudit() {
    const c = document.querySelector('.tab-copy[data-copy="audit"]'); if (c) return c.click();
    const t = document.querySelector('.tab[data-tab="stock"]'); if (t) t.click(); setTimeout(() => { const b = document.querySelector('#stock-sub [data-sub="audit"]'); if (b) b.click(); }, 150);
  }
  function clear() { const o = document.getElementById("ra-box"); if (o) o.remove(); shown = ""; }
  function paint(list, now) {
    const mx = Math.max(...list.map((x) => x.stage)), sig = mx + "|" + list.map((x) => x.cat).join(",");
    const soundOn = !actx || actx.state === "running";
    let box = document.getElementById("ra-box");
    if (Date.now() < snoozeUntil) { if (box) box.hidden = true; return; }
    if (!box) { box = document.createElement("div"); box.id = "ra-box"; document.body.appendChild(box); }
    box.hidden = false;
    const lines = list.map((x) => `<li><b>${esc(x.cat)}</b> · ${esc(SHN[x.shift] || "")} · 아직 ${x.left}개 안 셌어요 <span>마감 ${esc(x.until)} (${left(x.end, now)})</span></li>`).join("");
    box.className = "ra-s" + mx;
    box.innerHTML = mx === 1
      ? `<div class="ra-bar"><span>⚠️ 필수 재고조사를 아직 안 했어요</span><ul>${lines}</ul><button type="button" class="btn small primary" data-ra="go">지금 하러 가기</button>${soundOn ? "" : '<small>🔕 화면을 한 번 클릭하면 알림음이 켜져요</small>'}</div>`
      : `<div class="ra-card"><h2>${mx === 3 ? "🚨 필수 재고조사 마감 시각이에요" : "⏰ 필수 재고조사 1시간 안에 끝내야 해요"}</h2><ul>${lines}</ul><div class="ra-btns"><button type="button" class="btn primary" data-ra="go">지금 재고조사 하러 가기</button><button type="button" class="btn" data-ra="snz">${mx === 3 ? "5분 뒤 다시" : "10분 뒤 다시"}</button></div>${soundOn ? "" : '<small>🔕 화면을 한 번 클릭하면 알림음이 켜져요</small>'}</div>`;
    const first = shown !== sig; shown = sig;
    const gap = mx === 3 ? 3 * MIN : mx === 2 ? 5 * MIN : 1e12;
    if (first || Date.now() - lastBeep >= gap) { beep(mx === 1 ? 1 : 2, mx === 3); lastBeep = Date.now(); }
  }
  async function postChat(list, now) {
    for (const x of list) {
      if (x.stage < 3) continue; const k = x.cat + "|" + +x.start; if (posted.has(k)) continue; posted.add(k);
      const tag = "[필수 재고조사 미완료 · " + x.cat + "]";
      try { const { data } = await sb().from("chat_messages").select("id").gte("created_at", x.start.toISOString()).ilike("body", "%" + tag + "%").limit(1); if (data && data.length) continue; } catch (e) {}
      try { window.ChatLog && window.ChatLog.post("reqstock", `⚠️ ${tag} ${SHN[x.shift] || ""} ${x.left}개 남음 · 마감 ${x.until}`); } catch (e) {}
    }
  }
  let busy = false;
  async function check(now) {
    now = now || new Date(); if (busy) return; busy = true;
    try {
      if (!counter()) return clear();
      const list = await pendingList(now);
      if (!list.length) return clear();
      paint(list, now); postChat(list, now);
    } finally { busy = false; }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ra]"); if (!b) return;
    if (b.dataset.ra === "go") { snoozeUntil = Date.now() + 2 * MIN; const o = document.getElementById("ra-box"); if (o) o.hidden = true; goAudit(); }
    if (b.dataset.ra === "snz") { const o = document.getElementById("ra-box"); snoozeUntil = Date.now() + (o && o.className === "ra-s3" ? 5 : 10) * MIN; if (o) o.hidden = true; }
  });
  window.addEventListener("pcb-cart-change", () => setTimeout(() => check(), 600));
  setInterval(() => check(), 60000); setTimeout(() => check(), 6000);
  window.ReqAudit = { check, reset: () => { rulesAt = 0; snoozeUntil = 0; shown = ""; posted.clear(); } };
})();
