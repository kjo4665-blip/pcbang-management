// 📅 근무 스케줄: 주간/월간 보기, 이름 칸을 눌러 근무자 선택(목록에 없으면 직접 추가), 주별 저장, 다음주 날짜 적용(기본 근무자 채우기),
// 빈 칸·아무도 없는 시간 표시, 📧 메일 전송(지금 보이는 주를 표로 보냄). 날짜는 월요일부터 자동 계산(토=파랑, 일=빨강).
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = window.Common.esc;
  const view = $("#view-schedule"); if (!view) return;
  const TW = "schedule_weeks", TD = "schedule_defaults";
  // 근무칸: 번호(배열 순서)는 저장된 근무표의 칸 번호와 같아서 절대 바꾸지 않아요. 삭제는 hidden 표시만 하고, 새 칸은 맨 뒤에 붙여요.
  // key = 기본 근무자를 저장하는 이름표(처음 5칸은 예전 이름 그대로), name = 화면에 보이는 이름(고칠 수 있음)
  const BASE = () => ["오전", "오후A", "오후B", "오후C", "야간"].map((k) => ({ key: k, name: k, hidden: false }));
  const lbl = (s) => String((s && s.name) || "근무칸").replace(/^오후(?=[A-Za-z])/, "오후 ");
  const dfOf = (t, s) => ((defs[t] || {})[s.key]) || {};
  const DN = ["월", "화", "수", "목", "금", "토", "일"];
  const TAGS = [["대타", "#4374ff"], ["사장님출근", "#c00000"], ["교육", "#34a853"], ["땜빵구해야됨", "#d9a400"]];
  const PAL = ["#5b8def", "#35a36b", "#9a6bd6", "#e08a00", "#d6477a", "#2aa6b8", "#8a6d3b", "#6c7a89"];
  // 처음 쓸 때의 기본 근무자 (구글시트 '근무 스케줄표'를 참고). ⚙️에서 고치면 서버에 저장됩니다.
  const INIT = {
    wk: { "오전": { n: "이혜인", t: "09:00-15:00" }, "오후A": { n: "박현기", t: "15:00-23:00" }, "오후B": { n: "", t: "" }, "오후C": { n: "", t: "" }, "야간": { n: "손지환", t: "23:00-09:00" } },
    sat: { "오전": { n: "김민서", t: "09:00-16:00" }, "오후A": { n: "송민석", t: "14:00-19:00" }, "오후B": { n: "", t: "" }, "오후C": { n: "박승언", t: "19:00-01:00" }, "야간": { n: "김민재", t: "23:00-09:00" } },
    sun: { "오전": { n: "김민서", t: "09:00-16:00" }, "오후A": { n: "송민석", t: "14:00-19:00" }, "오후B": { n: "", t: "" }, "오후C": { n: "박승언", t: "19:00-24:00" }, "야간": { n: "손지환", t: "23:00-09:00" } },
    names: ["송민석"],
  };
  let defs = Object.assign(JSON.parse(JSON.stringify(INIT)), { slots: BASE() }), defId = null, emps = [], ephone = {}, weeks = new Map(), loaded = false, busy = false;
  let mode = "week", ws = mondayOf(new Date()), cur = { id: null, cells: {}, tags: {} }, dirty = false, savedAt = "", filled = false;
  let mY = new Date().getFullYear(), mM = new Date().getMonth();

  function mondayOf(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const ymd = (d) => d.toLocaleDateString("sv-SE");
  const md = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
  const todayS = () => ymd(new Date());
  const dtype = (d) => (d < 5 ? "wk" : d === 5 ? "sat" : "sun");
  const key = (s, d) => s + "_" + d;
  const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const parseT = (t) => {
    const m = String(t || "").match(/(\d{1,2}):(\d{2})\s*[-~–]\s*(\d{1,2}):(\d{2})/); if (!m) return null;
    const a = +m[1] * 60 + +m[2]; let b = +m[3] * 60 + +m[4]; if (b <= a) b += 1440; return [a, b];
  };
  const fmtT = (t) => { const p = parseT(t); return p ? `${hhmm(p[0])}-${p[1] === 1440 ? "24:00" : hhmm(p[1])}` : ""; };
  const shortT = (t) => String(t || "").replace(/:00/g, "").replace(/^0/, "").replace(/-0/, "-");
  const color = (n) => { let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PAL[h % PAL.length]; };
  const me = () => (window.Staff && window.Staff.name) || "관리자";
  const sb = () => window.Store.client();

  // ---------- 데이터 ----------
  async function load(force) {
    if (busy) return; busy = true;
    try {
      const ses = window.Store && (await window.Store.session()); if (!ses) return;
      const [rows, ds, es] = await Promise.all([
        window.Store.list(TW, { order: "week_start", ascending: true, limit: 600 }),
        window.Store.list(TD, { limit: 1 }).catch(() => []),
        window.Store.list("employees", { order: "name", ascending: true }).catch(() => []),
      ]);
      weeks = new Map(rows.map((r) => [String(r.week_start).slice(0, 10), r]));
      if (ds && ds[0]) { defId = ds[0].id; const d = ds[0].data || {}; defs = { wk: d.wk || INIT.wk, sat: d.sat || INIT.sat, sun: d.sun || INIT.sun, names: d.names || INIT.names, phones: d.phones || {}, slots: Array.isArray(d.slots) && d.slots.length ? d.slots.map((x) => ({ key: x.key, name: x.name || x.key, hidden: !!x.hidden })) : BASE() }; }
      const ea = es.filter((e) => e.active && e.name !== "관리자"); emps = ea.map((e) => e.name); ephone = Object.fromEntries(ea.map((e) => [e.name, e.phone || ""]));
      if (!loaded || force) { loaded = true; openWeek(ws, false); }
      paint();
    } catch (e) { const r = $("#sc-root"); if (r && !loaded) r.innerHTML = `<p class="muted">불러오지 못했어요: ${esc(e.message || e)} (처음이면 잠시 뒤 다시 열어 주세요)</p>`; } finally { busy = false; }
  }
  function openWeek(d, keepNew) {
    ws = d; const row = weeks.get(ymd(d));
    if (row) { cur = { id: row.id, cells: JSON.parse(JSON.stringify(row.cells || {})), tags: JSON.parse(JSON.stringify(row.tags || {})) }; filled = true; savedAt = row.updated_at ? new Date(row.updated_at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""; }
    else { cur = { id: null, cells: {}, tags: {} }; filled = false; savedAt = ""; }
    dirty = false;
  }
  function fillDefaults() {
    const c = {};
    for (let d = 0; d < 7; d++) defs.slots.forEach((s, i) => { if (s.hidden) return; const x = dfOf(dtype(d), s); if (x && x.n) c[key(i, d)] = { n: x.n, t: x.t || "" }; });
    cur.cells = c; cur.tags = {}; filled = true; dirty = true;
  }
  async function saveWeek(silent) {
    const row = { week_start: ymd(ws), cells: cur.cells, tags: cur.tags, updated_by: me(), updated_at: new Date().toISOString() };
    try {
      if (cur.id) await window.Store.update(TW, cur.id, row); else { const r = await window.Store.insert(TW, row); cur.id = r.id; }
      weeks.set(ymd(ws), Object.assign({ id: cur.id }, row)); dirty = false; filled = true;
      savedAt = new Date().toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
      if (!silent) paint(); return true;
    } catch (e) { alert("저장하지 못했어요: " + (e.message || e)); return false; }
  }
  async function saveDefs() {
    const data = { wk: defs.wk, sat: defs.sat, sun: defs.sun, names: defs.names, phones: defs.phones || {}, slots: defs.slots };
    try { if (defId) await window.Store.update(TD, defId, { data, updated_at: new Date().toISOString() }); else { const r = await window.Store.insert(TD, { data }); defId = r.id; } return true; }
    catch (e) { alert("기본 근무자를 저장하지 못했어요: " + (e.message || e)); return false; }
  }
  async function guard() {   // 저장 안 한 변경이 있으면 물어보기
    if (!dirty) return true;
    if (confirm("저장 안 한 변경이 있어요.\n[확인] 저장하고 이동\n[취소] 이동 방법 다시 선택")) return await saveWeek(true);
    return confirm("저장하지 않고 그냥 이동할까요? (바꾼 내용은 사라져요)");
  }
  async function go(d) { if (!(await guard())) return; openWeek(d, false); paint(); }

  // ---------- 계산: 아무도 없는 시간 ----------
  function cellsOf(w) { const r = weeks.get(ymd(w)); return (ymd(w) === ymd(ws) ? cur.cells : r && r.cells) || null; }
  function dayIntervals(cells, prevSun, d) {   // 그날(0~1440분)에 근무가 있는 구간들 [a,b,이름]
    const out = [];
    defs.slots.forEach((s, i) => { const c = cells && cells[key(i, d)]; if (c && c.n) { const p = parseT(c.t); if (p) out.push([p[0], Math.min(p[1], 1440), c.n]); } });
    const pc = d > 0 ? cells : prevSun;   // 어제 야간이 오늘 새벽으로 넘어온 부분
    const pd = d > 0 ? d - 1 : 6;
    defs.slots.forEach((s, i) => { const c = pc && pc[key(i, pd)]; if (c && c.n) { const p = parseT(c.t); if (p && p[1] > 1440) out.push([0, p[1] - 1440, c.n]); } });
    return out;
  }
  function prevSunCells(w) {
    const pr = weeks.get(ymd(addDays(w, -7)));
    if (pr) return pr.cells || {};
    const c = {}; defs.slots.forEach((s, i) => { if (s.hidden) return; const x = dfOf("sun", s); if (x && x.n) c[key(i, 6)] = { n: x.n, t: x.t || "" }; }); return c;
  }
  function gapsOf(w, cells) {
    const prev = prevSunCells(w), res = [];
    for (let d = 0; d < 7; d++) {
      const iv = dayIntervals(cells, prev, d).sort((a, b) => a[0] - b[0]); let t = 0; const g = [];
      iv.forEach(([a, b]) => { if (a > t) g.push([t, a]); t = Math.max(t, b); }); if (t < 1440) g.push([t, 1440]);
      res.push({ iv, g });
    }
    return res;
  }
  function emptyRequired(cells) {   // 기본 근무자가 정해진 칸인데 비어 있는 곳
    const r = [];
    for (let d = 0; d < 7; d++) defs.slots.forEach((s, i) => { if (s.hidden) return; const x = dfOf(dtype(d), s); const c = cells[key(i, d)]; if (x && x.n && !(c && c.n)) r.push([i, d]); });
    return r;
  }
  const hasNames = (cells) => Object.values(cells || {}).some((c) => c && c.n);

  // ---------- 화면 ----------
  function head() {
    return `<div class="sc-top"><h2>📅 근무 스케줄</h2><span class="sc-sw"><button data-m="week" class="${mode === "week" ? "on" : ""}">주간</button><button data-m="month" class="${mode === "month" ? "on" : ""}">월간</button></span></div>`;
  }
  function paint() {
    const r = $("#sc-root"); if (!r) return;
    r.innerHTML = head() + (mode === "week" ? weekHtml() : monthHtml());
  }
  function weekHtml() {
    const we = addDays(ws, 6), cells = cur.cells, tdy = todayS();
    const emp = hasNames(cells), gp = emp ? gapsOf(ws, cells) : null, req = emp ? emptyRequired(cells) : [];
    const reqSet = new Set(req.map(([i, d]) => key(i, d)));
    let h = `<div class="sc-bar"><button class="btn sc-b" data-nav="-1">◀ 지난주</button><span class="sc-wk">${ws.getMonth() + 1}월 ${ws.getDate()}일 (월) ~ ${we.getMonth() + 1}월 ${we.getDate()}일 (일)</span><button class="btn sc-b" data-nav="1">다음주 ▶</button><button class="btn sc-b" data-nav="0">이번 주</button><span class="sc-sp"></span>
      <button class="btn sc-b grn" data-next="1">⏭ 다음주 날짜 적용</button><button class="btn sc-b" data-defs="1">⚙️ 기본 근무자</button><button class="btn sc-b pri" data-save="1">💾 현재 스케줄 저장</button><button class="btn sc-b sc-mail" data-mail="1">📧 메일 전송</button></div>
      <div class="sc-st ${dirty ? "bad" : ""}">${dirty ? "● 저장 안 됨 — 위의 「현재 스케줄 저장」을 눌러 주세요" : savedAt ? "✔ 저장됨 · " + savedAt : filled ? "" : "아직 안 짠 주예요."}</div>`;
    if (!filled && !emp) h += `<div class="sc-new">아직 이 주의 스케줄이 없어요. <button class="btn sc-b grn" data-fill="1">기본 근무자로 채우기</button> 또는 칸을 눌러 직접 정해요.</div>`;
    h += `<div class="sc-wrap"><div class="sc-grid"><div></div>`;
    for (let d = 0; d < 7; d++) { const dd = addDays(ws, d); h += `<div class="sc-hd ${d === 5 ? "sat" : d === 6 ? "sun" : ""} ${ymd(dd) === tdy ? "today" : ""}">${DN[d]}<small>${md(dd)}${ymd(dd) === tdy ? " · 오늘" : ""}</small></div>`; }
    defs.slots.forEach((s, i) => {
      if (s.hidden && !Array.from({ length: 7 }, (_, d) => cells[key(i, d)]).some((c) => c && c.n)) return;   // 삭제한 칸은 그 주에 기록이 남아 있을 때만 보여줌
      h += `<div class="sc-sl">${esc(lbl(s))}${s.hidden ? "<small>(삭제된 칸)</small>" : ""}</div>`;
      for (let d = 0; d < 7; d++) {
        const c = cells[key(i, d)], tc = d === 5 ? "sat" : d === 6 ? "sun" : "";
        if (c && c.n) h += `<div class="sc-c ${tc}" data-cell="${i}_${d}"><b>${esc(c.n)}</b><i>${esc(shortT(c.t))}</i></div>`;
        else h += `<div class="sc-c e ${tc} ${reqSet.has(key(i, d)) ? "req" : ""}" data-cell="${i}_${d}">＋${reqSet.has(key(i, d)) ? `<i>${esc(shortT(dfOf(dtype(d), s).t))}</i>` : ""}</div>`;
      }
    });
    h += `<div class="sc-sl small">특이사항</div>`;
    for (let d = 0; d < 7; d++) { const tg = cur.tags[d] || []; h += `<div class="sc-c tg ${d === 5 ? "sat" : d === 6 ? "sun" : ""}" data-tag="${d}">${tg.length ? tg.map((t) => { const f = TAGS.find((x) => x[0] === t); return `<span class="sc-tag" style="background:${f ? f[1] : "#777"}">${esc(t)}</span>`; }).join("") : '<span class="sc-plus">＋</span>'}</div>`; }
    if (emp) {
      h += `<div class="sc-sl gap">아무도<br>없는 시간</div>`;
      for (let d = 0; d < 7; d++) { const g = gp[d].g; h += `<div class="sc-c gapc ${g.length ? "has" : ""}">${g.length ? g.map(([a, b]) => `<div class="sc-gap">${hhmm(a)}~${b >= 1440 ? "24:00" : hhmm(b)}</div>`).join("") : '<div class="sc-fine">✔ 없음</div>'}</div>`; }
    }
    h += `</div></div>`;
    if (emp) {
      h += `<div class="sc-card"><h3>🕒 24시간 근무 채움 현황 <small>· 빨간 줄무늬 = 아무도 근무하지 않는 시간</small></h3><div class="sc-ax">${[0, 3, 6, 9, 12, 15, 18, 21, 24].map((x) => `<span style="left:${x / 24 * 100}%">${x}시</span>`).join("")}</div>`;
      for (let d = 0; d < 7; d++) {
        const dd = addDays(ws, d), { iv, g } = gp[d];
        h += `<div class="sc-tr"><div class="sc-dn ${d === 5 ? "sat" : d === 6 ? "sun" : ""}">${DN[d]} ${md(dd)}</div><div class="sc-barx">${iv.map(([a, b, n]) => `<div class="sc-seg" style="left:${a / 14.4}%;width:${(b - a) / 14.4}%;background:${color(n)}">${esc(n)}</div>`).join("")}${g.map(([a, b]) => `<div class="sc-seg gp" style="left:${a / 14.4}%;width:${(b - a) / 14.4}%">공백</div>`).join("")}</div></div>`;
      }
      h += `</div>`;
      const items = [];
      req.forEach(([i, d]) => items.push(`<div class="sc-ai">🔴 ${DN[d]}요일 ${md(addDays(ws, d))} · ${esc(lbl(defs.slots[i]))} 비어 있음<button class="btn sc-b dng" data-cell="${i}_${d}">근무자 정하기</button></div>`));
      gp.forEach((x, d) => x.g.forEach(([a, b]) => items.push(`<div class="sc-ai">🔴 ${DN[d]}요일 ${md(addDays(ws, d))} · ${hhmm(a)}~${b >= 1440 ? "24:00" : hhmm(b)} 아무도 근무하지 않아요</div>`)));
      h += items.length ? `<div class="sc-alert"><h3>⚠️ 빈 시간 ${items.length}곳</h3>${items.join("")}</div>` : `<div class="sc-okbox">✔ 빈 시간 없음 — 24시간 모두 근무자가 있어요</div>`;
    }
    return h;
  }
  function monthHtml() {
    const first = new Date(mY, mM, 1), start = mondayOf(first), tdy = todayS();
    const last = new Date(mY, mM + 1, 0), n = Math.ceil((((mondayOf(last) - start) / 864e5) + 7) / 7);
    let h = `<div class="sc-bar"><button class="btn sc-b" data-mm="-1">◀ ${new Date(mY, mM - 1, 1).getMonth() + 1}월</button><span class="sc-wk">${mY}년 ${mM + 1}월</span><button class="btn sc-b" data-mm="1">${new Date(mY, mM + 1, 1).getMonth() + 1}월 ▶</button><button class="btn sc-b" data-mm="0">이번 달</button></div>
      <div class="sc-note">날짜 칸을 누르면 그 주의 주간 화면으로 이동해요. 이름 바꾸기는 주간 화면에서 해요.</div><div class="sc-mg">`;
    DN.forEach((x, i) => (h += `<div class="sc-hd ${i === 5 ? "sat" : i === 6 ? "sun" : ""}">${x}</div>`));
    const gcache = {};
    for (let w = 0; w < n; w++) {
      const wsd = addDays(start, w * 7), wk = ymd(wsd), row = weeks.get(wk), cells = ymd(wsd) === ymd(ws) ? cur.cells : row ? row.cells || {} : null;
      if (cells && !gcache[wk]) gcache[wk] = hasNames(cells) ? gapsOf(wsd, cells) : null;
      for (let d = 0; d < 7; d++) {
        const dd = addDays(wsd, d), out = dd.getMonth() !== mM, cl = ["sc-d", d === 5 ? "sat" : d === 6 ? "sun" : "", out ? "out" : "", ymd(dd) === tdy ? "today" : "", ymd(dd) < tdy && !out ? "old" : ""].join(" ");
        let b = "";
        if (!out) {
          if (!cells || !hasNames(cells)) b = `<div class="sc-mk">＋ 스케줄<br>만들기</div>`;
          else {
            defs.slots.forEach((s, i) => { const c = cells[key(i, d)]; if (c && c.n) b += `<div class="sc-l"><em>${esc(String(s.name).replace("오후", ""))}</em><b>${esc(c.n)}</b></div>`; });
            const tg = (row ? row.tags : cur.tags) || {}; (tg[d] || []).forEach((t) => { const f = TAGS.find((x) => x[0] === t); b += `<span class="sc-tag s" style="background:${f ? f[1] : "#777"}">${esc(t)}</span>`; });
            const gp = gcache[wk]; const bad = (gp && gp[d].g.length) || defs.slots.some((s, i) => { if (s.hidden) return false; const x = dfOf(dtype(d), s); return x && x.n && !(cells[key(i, d)] && cells[key(i, d)].n); });
            if (bad) b += `<span class="sc-warn">⚠️ 빈 시간</span>`;
          }
        }
        h += `<div class="${cl}" data-gow="${wk}"><div class="sc-dd"><span>${dd.getDate()}</span>${ymd(dd) === tdy ? "<small>오늘</small>" : ""}</div>${b}</div>`;
      }
    }
    return h + `</div><div class="sc-leg"><span>🟧 오늘</span><span class="sat">■ 토요일</span><span class="sun">■ 일요일</span><span class="dash">▢ 아직 안 짠 주</span></div>`;
  }

  // ---------- 창들 ----------
  function modal(inner) { const d = document.createElement("dialog"); d.id = "sc-dlg"; d.className = "sc-dlg"; document.body.appendChild(d); d.innerHTML = inner; d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-x]")) { d.close(); d.remove(); } }); d.showModal(); return d; }
  const isMob = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const phoneOf = (n) => (ephone[n] || (defs.phones && defs.phones[n]) || "").trim();
  const canShare = isMob && !!navigator.share, isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const phoneHtml = (n) => {
    const ph = phoneOf(n), nm = esc(n);
    let h = ph ? `<span class="sc-ph">📱 ${esc(ph)}</span>` : '<span class="sc-ph none">연락처 없음</span>';
    h += '<span class="sc-acts">';
    if (ph && isMob) h += `<button type="button" class="sc-ab sms" data-sms="${nm}" title="${isIos ? '아이폰은 아이메시지로 나가요' : '문자 앱이 열려요'}">📱 ${isIos ? "문자·아이메시지" : "문자"}</button>`;
    if (ph && !isMob) h += `<button type="button" class="sc-ab sms" data-gm="${nm}" title="폰과 연결한 구글 메시지 웹이 열려요">📱 문자(구글 메시지)</button><button type="button" class="sc-cp" data-copy="${esc(ph)}">번호 복사</button>`;
    if (ph && !isMob && navigator.share) h += `<button type="button" class="sc-cp" data-sh="${nm}" title="메일·아이메시지 등 맥 공유창">📤 공유(메일·아이메시지)</button>`;
    h += `<button type="button" class="sc-ab kk" data-kk="${nm}">💬 ${canShare ? "카톡" : "문구 복사"}</button></span>`;
    return h;
  };
  function allNames() { return [...new Set([...emps, ...(defs.names || [])])]; }
  function pickDlg(i, d) {
    const c = cur.cells[key(i, d)] || {}, dt = dtype(d), df = dfOf(dt, defs.slots[i]);
    const p = parseT(c.t || df.t) || [540, 900];
    const dlg = modal(`<div class="sc-dh"><h3>${DN[d]}요일 ${md(addDays(ws, d))} · ${esc(lbl(defs.slots[i]))} · 누구 근무?</h3><button class="btn sc-b" data-x="1">✕</button></div>
      <div class="sc-tm"><span>근무시간</span><input type="time" id="sc-t1" value="${hhmm(p[0])}" /> ~ <input type="time" id="sc-t2" value="${hhmm(p[1])}" /></div>
      <div class="sc-mbox"><span>✏️ 보낼 글 <small>(고쳐도 돼요. {이름}은 받는 사람 이름으로 바뀌어요)</small></span><textarea id="sc-msg" rows="2"></textarea></div>
      <div class="sc-pl col">${allNames().map((n) => `<div class="sc-pr ${c.n === n ? "on" : ""}"><button type="button" class="sc-pi ${c.n === n ? "on" : ""}" data-n="${esc(n)}">${c.n === n ? "✔ " : ""}${esc(n)}</button>${phoneHtml(n)}</div>`).join("")}</div>
      <div class="sc-team"><button type="button" class="sc-ab kk big" data-kk="__team">👥 팀채팅방에 ${canShare ? "카톡으로 보내기" : "문구 복사"}</button></div>
      <div class="sc-add"><input id="sc-nn" placeholder="목록에 없는 사람 이름" /><input id="sc-np" placeholder="연락처 (선택)" inputmode="tel" /><button type="button" class="btn sc-b pri" id="sc-nb">＋ 추가해서 선택</button></div>
      <div class="sc-ft"><button type="button" class="btn sc-b dng" id="sc-clr">✕ 비우기</button><button type="button" class="btn sc-b pri" id="sc-ok">✔ 확인 (시간 저장)</button></div><p class="sc-okmsg" id="sc-okmsg" style="margin:6px 0 0;color:#e0302c;font-size:13px;text-align:right"></p>`);
    const wd = DN[d], dd = addDays(ws, d);
    const fmtH = (v) => (v || "").replace(/^0/, "");
    const defMsg = () => `{이름}님, ${dd.getMonth() + 1}/${dd.getDate()}(${wd}) ${lbl(defs.slots[i])}(${fmtH($("#sc-t1", dlg).value)}~${fmtH($("#sc-t2", dlg).value)}) 근무 가능하세요?`;
    $("#sc-msg", dlg).value = defMsg();
    const msgFor = (n) => { const raw = $("#sc-msg", dlg).value.trim(); return n === "__team" ? raw.replace(/\{이름\}님,?\s*/, "").replace(/근무 가능하세요\?/, "근무 가능하신 분 계신가요?") : raw.replace(/\{이름\}/g, n); };
    ["#sc-t1", "#sc-t2"].forEach((q) => $(q, dlg).addEventListener("change", () => { $("#sc-msg", dlg).value = defMsg(); }));
    const apply = (n) => {
      const t = ($("#sc-t1", dlg).value || "00:00") + "-" + ($("#sc-t2", dlg).value || "00:00");
      if (n) cur.cells[key(i, d)] = { n, t }; else delete cur.cells[key(i, d)];
      dirty = true; filled = true; dlg.close(); dlg.remove(); paint();
    };
    dlg.addEventListener("click", async (e) => {
      const cp = e.target.closest("[data-copy]"); if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); cp.textContent = "복사됨 ✔"; } catch (er) { cp.textContent = "복사 실패"; } return; }
      const sh = e.target.closest("[data-sh]"); if (sh) { try { await navigator.share({ text: msgFor(sh.dataset.sh) }); } catch (er) {} return; }
      const gm = e.target.closest("[data-gm]"); if (gm) {
        const n = gm.dataset.gm, ph = phoneOf(n), txt = msgFor(n);
        try { await navigator.clipboard.writeText(txt); } catch (er) {}
        let pcb = ""; try { pcb = "#pcb=" + encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify({ n: ph, t: txt, s: 1 }))))); } catch (er) {}
        try { window.postMessage({ src: "pcb-app", type: "gm-stash", n: ph, t: txt, s: 1 }, location.origin); } catch (er) {}
        window.open("https://messages.google.com/web/conversations/new" + pcb, "gmsg");
        gm.textContent = "✔ 글 복사됨 · 열린 창에 번호 " + ph + " (확장 프로그램이 자동 입력, 안 되면 직접 입력 → Cmd/Ctrl+V)";
        setTimeout(() => { gm.textContent = "📱 문자(구글 메시지)"; }, 12000);
        return;
      }
      const sm = e.target.closest("[data-sms]"); if (sm) { const n = sm.dataset.sms, dg = phoneOf(n).replace(/[^0-9+]/g, ""); location.href = `sms:${dg}${isIos ? "&" : "?"}body=${encodeURIComponent(msgFor(n))}`; return; }
      const kk = e.target.closest("[data-kk]"); if (kk) {
        const txt = msgFor(kk.dataset.kk);
        if (canShare) { try { await navigator.share({ text: txt }); } catch (er) {} }
        else { try { await navigator.clipboard.writeText(txt); kk.textContent = "복사됨 ✔ 카톡에 붙여넣기"; } catch (er) { kk.textContent = "복사 실패"; } }
        return;
      }
      const b = e.target.closest("[data-n]"); if (b) return apply(b.dataset.n);
      if (e.target.closest("#sc-clr")) return apply("");
      if (e.target.closest("#sc-ok")) {
        if (!c.n) { $("#sc-okmsg", dlg).textContent = "근무자를 먼저 눌러 골라 주세요."; return; }
        apply(c.n); return void (await saveWeek(false));
      }
      if (e.target.closest("#sc-nb")) {
        const n = $("#sc-nn", dlg).value.trim(); if (!n) return;
        const ph = $("#sc-np", dlg).value.trim();
        if (!allNames().includes(n)) defs.names = [...(defs.names || []), n];
        if (ph) { defs.phones = Object.assign({}, defs.phones, { [n]: ph }); }
        if (!allNames().includes(n) || ph) saveDefs();
        apply(n);
      }
    });
  }
  function tagDlg(d) {
    const sel = new Set(cur.tags[d] || []);
    const dlg = modal(`<div class="sc-dh"><h3>${DN[d]}요일 ${md(addDays(ws, d))} · 특이사항</h3><button class="btn sc-b" data-x="1">✕</button></div>
      <div class="sc-pl">${TAGS.map(([t, c]) => `<button type="button" class="sc-pi tg ${sel.has(t) ? "on" : ""}" data-t="${t}" style="--c:${c}">${sel.has(t) ? "✔ " : ""}${t}</button>`).join("")}</div>
      <div class="sc-add"><input id="sc-tn" placeholder="직접 입력 (예: 시험 감독)" /><button type="button" class="btn sc-b" id="sc-tb">＋ 추가</button></div>
      <div class="sc-ft"><button type="button" class="btn sc-b pri" id="sc-tok">확인</button></div>`);
    dlg.addEventListener("click", (e) => {
      const b = e.target.closest("[data-t]"); if (b) { const t = b.dataset.t; sel.has(t) ? sel.delete(t) : sel.add(t); b.classList.toggle("on"); b.textContent = (sel.has(t) ? "✔ " : "") + t; return; }
      if (e.target.closest("#sc-tb")) { const v = $("#sc-tn", dlg).value.trim(); if (v) { sel.add(v); $("#sc-tn", dlg).value = ""; const nb = document.createElement("button"); nb.type = "button"; nb.className = "sc-pi tg on"; nb.dataset.t = v; nb.style.setProperty("--c", "#777"); nb.textContent = "✔ " + v; $(".sc-pl", dlg).appendChild(nb); } return; }
      if (e.target.closest("#sc-tok")) { const a = [...sel]; if (a.length) cur.tags[d] = a; else delete cur.tags[d]; dirty = true; filled = true; dlg.close(); dlg.remove(); paint(); }
    });
  }
  function defsDlg() {
    // 작업용 사본에서 고치고, 「저장」을 눌러야 실제로 반영돼요 (닫기=취소)
    const W = { slots: defs.slots.map((x) => ({ key: x.key, name: x.name, hidden: !!x.hidden })), wk: JSON.parse(JSON.stringify(defs.wk)), sat: JSON.parse(JSON.stringify(defs.sat)), sun: JSON.parse(JSON.stringify(defs.sun)) };
    const opt = (v) => `<option value="">— 정하지 않음 —</option>` + allNames().map((n) => `<option ${v === n ? "selected" : ""}>${esc(n)}</option>`).join("");
    const cellH = (t, s) => { const x = (W[t] && W[t][s.key]) || { n: "", t: "" }; return `<div class="sc-dc"><select data-dn="${t}|${s.key}">${opt(x.n)}</select><input data-dt="${t}|${s.key}" value="${esc(x.t || "")}" placeholder="09:00-15:00" /></div>`; };
    const dlg = modal("");
    const readDom = () => {
      dlg.querySelectorAll("[data-sn]").forEach((inp) => { const sl = W.slots.find((x) => x.key === inp.dataset.sn); if (sl) sl.name = inp.value.trim() || sl.name; });
      dlg.querySelectorAll("[data-dn]").forEach((x) => { const [t, k] = x.dataset.dn.split("|"); W[t][k] = Object.assign(W[t][k] || {}, { n: x.value }); });
      dlg.querySelectorAll("[data-dt]").forEach((x) => { const [t, k] = x.dataset.dt.split("|"); const v = x.value.trim(); W[t][k] = Object.assign(W[t][k] || {}, { t: v ? fmtT(v) || v : "" }); });
    };
    const draw = () => {
      const vis = W.slots.filter((x) => !x.hidden);
      dlg.innerHTML = `<div class="sc-dh"><h3>⚙️ 기본 근무자 (이 메뉴 안에서만 사용)</h3><button class="btn sc-b" data-x="1">✕</button></div>
      <p class="muted">「다음주 날짜 적용」을 누르면 아래 기본값이 새 주에 채워져요. 근무칸 이름은 직접 고칠 수 있고, 칸은 추가·삭제할 수 있어요. 근무자를 정한 칸이 비면 "빈 시간"으로 알려드려요.</p>
      <div class="sc-dg sc-dgx"><div></div><div class="sc-hd">평일 (월~금)</div><div class="sc-hd sat">토요일</div><div class="sc-hd sun">일요일</div><div></div>
      ${vis.map((s) => `<div class="sc-sl sc-sln"><input data-sn="${esc(s.key)}" value="${esc(s.name)}" maxlength="12" aria-label="근무칸 이름" /></div>${cellH("wk", s)}${cellH("sat", s)}${cellH("sun", s)}<div class="sc-dx"><button type="button" class="btn sc-b dng" data-sdel="${esc(s.key)}">삭제</button></div>`).join("")}</div>
      ${vis.length ? "" : '<p class="muted">근무칸이 없어요. 아래에서 추가해 주세요.</p>'}
      <div class="sc-ft"><button type="button" class="btn sc-b" id="sc-sadd">＋ 근무칸 추가</button><span style="flex:1"></span><button type="button" class="btn sc-b" data-x="1">닫기</button><button type="button" class="btn sc-b pri" id="sc-ds">💾 기본 근무자 저장</button></div>`;
    };
    draw();
    dlg.addEventListener("click", async (e) => {
      if (e.target.closest("#sc-sadd")) {
        readDom();
        let n = 0; const used = new Set(W.slots.filter((x) => !x.hidden).map((x) => x.name));
        let nm = ""; for (const L of "DEFGHIJKLMNOPQRSTUVWXYZ") { if (!used.has("오후" + L)) { nm = "오후" + L; break; } } if (!nm) nm = "새 근무칸";
        n = W.slots.length; let key = "s" + n; while (W.slots.some((x) => x.key === key)) key = "s" + (++n);
        W.slots.push({ key, name: nm, hidden: false, _new: true }); W.wk[key] = { n: "", t: "" }; W.sat[key] = { n: "", t: "" }; W.sun[key] = { n: "", t: "" };
        draw(); const last = dlg.querySelectorAll("[data-sn]"); if (last.length) { const el = last[last.length - 1]; el.focus(); el.select(); }
        return;
      }
      const del = e.target.closest("[data-sdel]");
      if (del) {
        readDom(); const sl = W.slots.find((x) => x.key === del.dataset.sdel); if (!sl) return;
        if (!confirm("'" + sl.name + "' 근무칸을 삭제할까요?\n\n이미 저장한 지난 근무표의 기록은 그대로 남고, 앞으로 새로 짜는 주부터 이 칸이 빠져요.")) return;
        if (sl._new) W.slots.splice(W.slots.indexOf(sl), 1); else sl.hidden = true;
        draw(); return;
      }
      if (!e.target.closest("#sc-ds")) return;
      readDom();
      defs.slots = W.slots.map((x) => ({ key: x.key, name: x.name, hidden: !!x.hidden })); defs.wk = W.wk; defs.sat = W.sat; defs.sun = W.sun;
      if (await saveDefs()) { dlg.close(); dlg.remove(); paint(); }
    });
  }

  // ---------- 📧 메일 전송: 지금 보이는 주의 스케줄을 표로 만들어 메일로 보내요 ----------
  const MAILKEY = "sc_mail_to";
  function mailContent() {
    const we = addDays(ws, 6), cells = cur.cells, store = (window.APP_CONFIG && window.APP_CONFIG.storeName) || "";
    const range = `${ws.getMonth() + 1}/${ws.getDate()}(월) ~ ${we.getMonth() + 1}/${we.getDate()}(일)`;
    const subject = `[${store || "근무 스케줄"}] 근무 스케줄 ${range}`;
    const vis = defs.slots.map((s, i) => [s, i]).filter(([s, i]) => !s.hidden || Array.from({ length: 7 }, (_, d) => cells[key(i, d)]).some((c) => c && c.n));
    const td = "border:1px solid #d8d2c8;padding:8px 6px;text-align:center;font-size:14px;";
    const hc = (d) => (d === 5 ? "background:#2f6fde;color:#fff;" : d === 6 ? "background:#d93a2f;color:#fff;" : "background:#efeae2;color:#222;");
    let h = `<div style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#222"><h2 style="margin:0 0 4px;font-size:18px">📅 근무 스케줄</h2><p style="margin:0 0 12px;color:#555">${esc(store)} · ${esc(range)}</p>`;
    h += `<table style="border-collapse:collapse;width:100%;max-width:760px"><tr><th style="${td}background:#f7f4ef"></th>`;
    for (let d = 0; d < 7; d++) h += `<th style="${td}${hc(d)}">${DN[d]}<br><span style="font-weight:400;font-size:12px">${md(addDays(ws, d))}</span></th>`;
    h += `</tr>`;
    const lines = [subject, ""];
    vis.forEach(([s, i]) => {
      h += `<tr><td style="${td}background:#f7f4ef;font-weight:700;white-space:nowrap">${esc(lbl(s))}</td>`;
      for (let d = 0; d < 7; d++) { const c = cells[key(i, d)]; h += c && c.n ? `<td style="${td}"><b>${esc(c.n)}</b><br><span style="color:#666;font-size:12px">${esc(shortT(c.t))}</span></td>` : `<td style="${td}color:#bbb">-</td>`; }
      h += `</tr>`;
    });
    if (Object.keys(cur.tags || {}).length) {
      h += `<tr><td style="${td}background:#f7f4ef;font-weight:700">특이사항</td>`;
      for (let d = 0; d < 7; d++) h += `<td style="${td}font-size:12px">${(cur.tags[d] || []).map(esc).join("<br>") || ""}</td>`;
      h += `</tr>`;
    }
    h += `</table>`;
    for (let d = 0; d < 7; d++) {
      const ps = vis.map(([s, i]) => cells[key(i, d)]).filter((c) => c && c.n).map((c) => `${c.n} ${shortT(c.t)}`);
      const tg = (cur.tags[d] || []).join(", ");
      lines.push(`${DN[d]} ${md(addDays(ws, d))}: ${ps.join(" / ") || "-"}${tg ? "  [" + tg + "]" : ""}`);
    }
    h += `<p style="margin:12px 0 0;color:#888;font-size:12px">보낸 사람: ${esc(me())} · 관리 앱에서 보낸 메일이에요.</p></div>`;
    return { subject, html: h, text: lines.join("\n") };
  }
  function mailDlg() {
    if (!hasNames(cur.cells)) { alert("이 주에는 아직 근무자가 없어요. 스케줄을 먼저 짜 주세요."); return; }
    let last = ""; try { last = localStorage.getItem(MAILKEY) || ""; } catch (e) {}
    const we = addDays(ws, 6);
    const dlg = modal(`<div class="sc-dh"><h3>📧 스케줄 메일 보내기</h3><button class="btn sc-b" data-x="1">✕</button></div>
      <p class="muted" style="margin:0 0 8px">${ws.getMonth() + 1}/${ws.getDate()}(월) ~ ${we.getMonth() + 1}/${we.getDate()}(일) 스케줄을 표로 보내요.${dirty ? '<br><b style="color:#e0302c">저장 안 한 변경도 화면에 보이는 그대로 보내져요.</b>' : ""}</p>
      <div class="sc-add" style="flex-direction:column;align-items:stretch"><label style="font-weight:700">받는 사람 이메일 <small class="muted">(여러 명은 쉼표로)</small></label>
      <input id="sc-mto" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com" value="${esc(last)}" style="font-size:16px" /></div>
      <p id="sc-mfrom" class="muted" style="margin:6px 0 0;font-size:13px">보내는 메일 확인 중…</p>
      <p id="sc-mmsg" style="margin:6px 0 0;font-size:14px;font-weight:700"></p>
      <div class="sc-ft"><button type="button" class="btn sc-b" data-x="1">닫기</button><button type="button" class="btn sc-b pri" id="sc-msend">📨 전송</button></div>`);
    const inp = $("#sc-mto", dlg), msg = $("#sc-mmsg", dlg), btn = $("#sc-msend", dlg);
    setTimeout(() => inp.focus(), 50);
    inp.addEventListener("input", () => { msg.textContent = ""; });
    sb().functions.invoke("send-email", { body: { ping: true } }).then(({ data }) => {
      const f = $("#sc-mfrom", dlg); if (!f) return;
      if (data && data.configured) f.textContent = "보내는 메일: " + data.from;
      else { f.innerHTML = '<span style="color:#e0302c">보내는 메일이 아직 설정되지 않았어요 (사장님이 Gmail 앱 비밀번호를 등록해야 해요)</span>'; }
    }).catch(() => {});
    const send = async () => {
      const to = inp.value.trim(), list = to.split(/[,;\s]+/).filter(Boolean);
      if (!list.length) { msg.style.color = "#e0302c"; msg.textContent = "받는 사람 이메일을 써 주세요."; inp.focus(); return; }
      if (!list.every((x) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x))) { msg.style.color = "#e0302c"; msg.textContent = "이메일 주소 형식을 확인해 주세요."; inp.focus(); return; }
      btn.disabled = true; btn.textContent = "보내는 중…"; msg.style.color = "#555"; msg.textContent = "";
      try {
        const c = mailContent();
        const { data, error } = await sb().functions.invoke("send-email", { body: Object.assign({ to: list.join(","), from_name: (window.APP_CONFIG && window.APP_CONFIG.storeName) || "근무 스케줄" }, c) });
        let err = error ? (data && data.error) || "" : data && !data.ok ? data.error : "";
        if (error && !err) { try { const j = await error.context.json(); err = j.error || error.message; } catch (e2) { err = error.message || String(error); } }
        if (err) throw new Error(err);
        try { localStorage.setItem(MAILKEY, list.join(", ")); } catch (e) {}
        msg.style.color = "#1d7a40"; msg.textContent = "✔ 보냈어요 → " + list.join(", ");
        btn.textContent = "📨 다시 보내기"; btn.disabled = false;
      } catch (e) { msg.style.color = "#e0302c"; msg.textContent = "✕ " + (e.message || e); btn.textContent = "📨 전송"; btn.disabled = false; }
    };
    btn.addEventListener("click", send);
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); send(); } });
  }

  // ---------- 클릭 ----------
  view.addEventListener("click", async (e) => {
    const c = e.target;
    const m = c.closest("[data-m]"); if (m) { mode = m.dataset.m; if (mode === "month") { mY = ws.getFullYear(); mM = ws.getMonth(); } return paint(); }
    const nv = c.closest("[data-nav]"); if (nv) { const k = +nv.dataset.nav; return go(k === 0 ? mondayOf(new Date()) : addDays(ws, 7 * k)); }
    const mm = c.closest("[data-mm]"); if (mm) { const k = +mm.dataset.mm; if (k === 0) { mY = new Date().getFullYear(); mM = new Date().getMonth(); } else { const x = new Date(mY, mM + k, 1); mY = x.getFullYear(); mM = x.getMonth(); } return paint(); }
    const gw = c.closest("[data-gow]"); if (gw) { const d = new Date(gw.dataset.gow + "T00:00:00"); if (!(await guard())) return; mode = "week"; openWeek(d, false); return paint(); }
    if (c.closest("[data-save]")) return void (await saveWeek(false));
    if (c.closest("[data-defs]")) return defsDlg();
    if (c.closest("[data-mail]")) return mailDlg();
    if (c.closest("[data-fill]")) { fillDefaults(); return paint(); }
    if (c.closest("[data-next]")) {
      if (!(await guard())) return;
      const nx = addDays(ws, 7);
      if (weeks.has(ymd(nx)) && !confirm("다음 주에 이미 저장된 스케줄이 있어요. 기본 근무자로 덮어쓸까요?")) { openWeek(nx, false); return paint(); }
      openWeek(nx, false); fillDefaults(); return paint();
    }
    const ce = c.closest("[data-cell]"); if (ce) { const [i, d] = ce.dataset.cell.split("_").map(Number); return pickDlg(i, d); }
    const tg = c.closest("[data-tag]"); if (tg) return tagDlg(+tg.dataset.tag);
  });
  new MutationObserver(() => { if (view.classList.contains("is-active") && !dirty) load(); }).observe(view, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("load", () => setTimeout(() => { if (view.classList.contains("is-active")) load(); }, 1200));
  window.ScheduleModule = { load };
})();
