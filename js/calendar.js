// 🗓 캘린더: 월/주/프로젝트(타임라인)/목록 보기, 반복·여러 알림, 한국 공휴일, 이번 주 보드·근무표 겹쳐 보기.
// 사장·마스터만 사용합니다(표 cal_events 의 RLS 도 같은 조건). 알림: 접속 중이면 화면 가운데 창 + 알림음, 닫혀 있으면 서버(send-push)가 푸시.
// 종일 일정의 알림 기준 시각은 오전 9시입니다.
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const view = $("#view-calendar"); if (!view) return;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const T = "cal_events";
  const sb = () => window.Store.client();
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  const COLORS = ["#3a7bd5", "#7a4fd6", "#2e9e5b", "#e0302c", "#f4a300", "#2aa6b8", "#d6477a", "#6c7a89"];
  const REMINDS = [[1440, "하루 전"], [240, "4시간 전"], [60, "1시간 전"], [30, "30분 전"], [15, "15분 전"], [0, "정시"]];
  const NTH = ["", "첫째", "둘째", "셋째", "넷째", "다섯째"];

  // ---------- 날짜 도구 (모두 한국 시간 기준 '날짜 문자열' YYYY-MM-DD) ----------
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const pd = (s) => { const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; };
  const dayDiff = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
  const todayD = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const lastDom = (y, m) => new Date(y, m + 1, 0).getDate();
  const nthOf = (d) => Math.ceil(d.getDate() / 7);
  const isLastWeekday = (d) => d.getDate() + 7 > lastDom(d.getFullYear(), d.getMonth());
  const md = (s) => { const d = pd(s); return `${d.getMonth() + 1}/${d.getDate()}(${DOW[d.getDay()]})`; };
  const remindLabel = (m) => (m === 0 ? "정시" : m === 1440 ? "하루 전" : m % 1440 === 0 ? `${m / 1440}일 전` : m % 60 === 0 ? `${m / 60}시간 전` : `${m}분 전`);

  // ---------- 한국 공휴일 (2026~2027은 공식 달력 기준 표, 그 밖의 해는 고정 날짜만) ----------
  const HOL = {
    "2026-01-01": "신정", "2026-02-16": "설날 연휴", "2026-02-17": "설날", "2026-02-18": "설날 연휴", "2026-03-01": "삼일절", "2026-03-02": "대체공휴일", "2026-05-01": "노동절", "2026-05-05": "어린이날",
    "2026-05-24": "부처님오신날", "2026-05-25": "대체공휴일", "2026-06-03": "지방선거일", "2026-06-06": "현충일", "2026-07-17": "제헌절", "2026-08-15": "광복절", "2026-08-17": "대체공휴일",
    "2026-09-24": "추석 연휴", "2026-09-25": "추석", "2026-09-26": "추석 연휴", "2026-10-03": "개천절", "2026-10-05": "대체공휴일", "2026-10-09": "한글날", "2026-12-25": "성탄절",
    "2027-01-01": "신정", "2027-02-06": "설날 연휴", "2027-02-07": "설날", "2027-02-08": "설날 연휴", "2027-02-09": "대체공휴일", "2027-03-01": "삼일절", "2027-05-01": "노동절", "2027-05-03": "대체공휴일",
    "2027-05-05": "어린이날", "2027-05-13": "부처님오신날", "2027-06-06": "현충일", "2027-07-17": "제헌절", "2027-07-19": "대체공휴일", "2027-08-15": "광복절", "2027-08-16": "대체공휴일",
    "2027-09-14": "추석 연휴", "2027-09-15": "추석", "2027-09-16": "추석 연휴", "2027-10-03": "개천절", "2027-10-04": "대체공휴일", "2027-10-09": "한글날", "2027-10-11": "대체공휴일", "2027-12-25": "성탄절", "2027-12-27": "대체공휴일",
  };
  const FIXED = { "01-01": "신정", "03-01": "삼일절", "05-05": "어린이날", "06-06": "현충일", "08-15": "광복절", "10-03": "개천절", "10-09": "한글날", "12-25": "성탄절" };
  function holiday(s) {
    if (HOL[s]) return HOL[s];
    const y = +s.slice(0, 4); if (y === 2026 || y === 2027) return "";
    return FIXED[s.slice(5)] || "";
  }

  // ---------- 반복 일정 펼치기 ----------
  // 반환: [{ev, s:'YYYY-MM-DD', e:'YYYY-MM-DD'}] (범위 [from,to] 날짜 문자열과 겹치는 것)
  function matches(ev, d, st) {
    const r = ev.repeat, n = Math.max(1, +r.interval || 1);
    switch (r.type) {
      case "daily": return dayDiff(st, d) % n === 0;
      case "weekly": {
        const days = r.days && r.days.length ? r.days : [st.getDay()];
        if (!days.includes(d.getDay())) return false;
        const w0 = addDays(st, -st.getDay()), w1 = addDays(d, -d.getDay());
        return Math.floor(dayDiff(w0, w1) / 7) % n === 0;
      }
      case "monthly_day": { const mm = (d.getFullYear() - st.getFullYear()) * 12 + d.getMonth() - st.getMonth(); return mm % n === 0 && d.getDate() === Math.min(st.getDate(), lastDom(d.getFullYear(), d.getMonth())); }
      case "monthly_nth": {
        const mm = (d.getFullYear() - st.getFullYear()) * 12 + d.getMonth() - st.getMonth();
        if (mm % n !== 0 || d.getDay() !== st.getDay()) return false;
        return r.nth === -1 ? isLastWeekday(d) : nthOf(d) === (r.nth || nthOf(st));
      }
      case "monthly_last": { const mm = (d.getFullYear() - st.getFullYear()) * 12 + d.getMonth() - st.getMonth(); return mm % n === 0 && d.getDate() === lastDom(d.getFullYear(), d.getMonth()); }
      case "yearly": return (d.getFullYear() - st.getFullYear()) % n === 0 && d.getMonth() === st.getMonth() && d.getDate() === st.getDate();
    }
    return false;
  }
  function occurrences(ev, from, to) {
    const st = pd(ev.start_date), en = pd(ev.end_date), len = Math.max(0, dayDiff(st, en)), f = pd(from), t = pd(to), out = [];
    const r = ev.repeat;
    if (!r || !r.type || r.type === "none") {
      if (en >= f && st <= t) out.push({ ev, s: ev.start_date, e: ev.end_date });
      return out;
    }
    const ex = new Set((ev.exdates || []).map((x) => String(x).slice(0, 10)));
    const until = r.until ? pd(r.until) : null, maxN = r.count ? +r.count : 0;
    let cnt = 0;
    const lim = until && until < t ? until : t;
    for (let d = new Date(st), guard = 0; d <= lim && guard < 4000; d = addDays(d, 1), guard++) {
      if (!(d.getTime() === st.getTime() || matches(ev, d, st))) continue;
      cnt++; if (maxN && cnt > maxN) break;
      const ds = ymd(d); if (ex.has(ds)) continue;
      const e = addDays(d, len); if (e >= f) out.push({ ev, s: ds, e: ymd(e) });
    }
    return out;
  }
  const baseMs = (ev, s) => { const [h, m] = String(ev.start_time || "09:00").split(":").map(Number); const d = pd(s); d.setHours(h || 0, m || 0, 0, 0); return d.getTime(); };
  const repeatText = (ev) => {
    const r = ev.repeat; if (!r || !r.type || r.type === "none") return "";
    const n = +r.interval || 1, st = pd(ev.start_date), p = n > 1 ? `${n}` : "";
    const base = { daily: n > 1 ? `${n}일마다` : "매일", weekly: `${n > 1 ? n + "주마다" : "매주"} ${(r.days && r.days.length ? r.days : [st.getDay()]).map((x) => DOW[x]).join("·")}`, monthly_day: `${n > 1 ? n + "개월마다" : "매월"} ${st.getDate()}일`, monthly_nth: `${n > 1 ? n + "개월마다" : "매월"} ${r.nth === -1 ? "마지막" : NTH[r.nth || nthOf(st)]} ${DOW[st.getDay()]}요일`, monthly_last: `${n > 1 ? n + "개월마다" : "매월"} 마지막 날`, yearly: n > 1 ? `${n}년마다` : "매년" }[r.type] || "";
    return base + (r.until ? ` · ${md(r.until)}까지` : r.count ? ` · ${r.count}회` : "");
  };

  // ---------- 상태 ----------
  const LS = "pcbang.cal.ui";
  let slotNames = ["오전", "오후A", "오후B", "오후C", "야간"];
  let me = null, events = [], board = [], sched = new Map(), emps = [], loaded = false, busy = false;
  let cfg = { holidays: true, sound: true, popup: true, defRemind: [30] }, cfgRow = null;
  let ui = { mode: "month", layers: { owner: true, master: true, hol: true, board: true, sched: false } };
  try { Object.assign(ui, JSON.parse(localStorage.getItem(LS) || "{}")); ui.layers = Object.assign({ owner: true, master: true, hol: true, board: true, sched: false }, ui.layers); } catch (e) {}
  let anchor = todayD(), sel = ymd(todayD());
  const saveUi = () => { try { localStorage.setItem(LS, JSON.stringify(ui)); } catch (e) {} };
  const role = () => (document.body.classList.contains("role-owner") ? "owner" : document.body.classList.contains("role-master") ? "master" : "");
  const canUse = () => !!role();
  const narrow = () => window.matchMedia("(max-width: 1099px)").matches;

  async function load() {
    if (busy) return; busy = true;
    try {
      const ses = window.Store && (await window.Store.session()); if (!ses || !canUse()) return; me = ses.user.id;
      const [ev, bd, wk, em, st, sd] = await Promise.all([
        sb().from(T).select("*").order("start_date", { ascending: true }).limit(3000),
        sb().from("board_tasks").select("id,title,cat,who,due,start_on,done").eq("done", false).limit(500),
        sb().from("schedule_weeks").select("week_start,cells").limit(300),
        sb().from("employees").select("name,active").order("name", { ascending: true }),
        sb().from("store_settings").select("user_id,cal_json").maybeSingle(),
        sb().from("schedule_defaults").select("data").limit(1),
      ]);
      if (ev.error) throw ev.error;
      events = ev.data || []; board = (bd.data || []).filter((b) => b.due); emps = ((em.data || []).filter((e) => e.active && e.name !== "관리자")).map((e) => e.name);
      sched = new Map((wk.data || []).map((r) => [String(r.week_start).slice(0, 10), r.cells || {}]));
      try { const sl = sd && sd.data && sd.data[0] && sd.data[0].data && sd.data[0].data.slots; if (Array.isArray(sl) && sl.length) slotNames = sl.map((x) => x.name || x.key); } catch (e) {}
      cfgRow = st.data || null; if (st.data && st.data.cal_json) cfg = Object.assign({}, cfg, st.data.cal_json);
      loaded = true; paint(); checkAlerts();
    } catch (e) { const r = $("#cal-root"); if (r && !loaded) r.innerHTML = `<p class="muted">불러오지 못했어요: ${esc(e.message || e)}</p>`; } finally { busy = false; }
  }
  async function saveCfg(patch) {
    cfg = Object.assign({}, cfg, patch);
    const ses = await window.Store.session();
    const { data: row } = await sb().from("store_settings").select("user_id").maybeSingle();
    if (row) await sb().from("store_settings").update({ cal_json: cfg, updated_at: new Date().toISOString() }).eq("user_id", row.user_id);
    else await sb().from("store_settings").insert({ user_id: ses.user.id, cal_json: cfg });
  }

  // ---------- 보기용 항목 만들기 ----------
  const showEv = (ev) => role() !== "owner" ? true : (ev.created_by_role === "owner" ? ui.layers.owner : ev.created_by_role === "master" ? ui.layers.master : true);
  function itemsFor(from, to) {
    const out = [];
    events.filter(showEv).forEach((ev) => occurrences(ev, from, to).forEach((o) => out.push({ k: "ev", ev, s: o.s, e: o.e, title: ev.title, color: ev.color, time: ev.all_day ? "" : String(ev.start_time || "").slice(0, 5), rep: !!(ev.repeat && ev.repeat.type && ev.repeat.type !== "none") })));
    if (ui.layers.board) board.forEach((b) => { const s = b.start_on && b.start_on <= b.due ? b.start_on : b.due; if (b.due >= from && s <= to) out.push({ k: "bd", b, s, e: b.due, title: "📋 " + b.title, color: "#e8a300" }); });
    return out;
  }
  function schedDay(ds) {
    if (!ui.layers.sched) return [];
    const d = pd(ds), mon = addDays(d, -((d.getDay() + 6) % 7)), cells = sched.get(ymd(mon)); if (!cells) return [];
    const di = (d.getDay() + 6) % 7, out = [];
    slotNames.forEach((s, i) => { const c = cells[i + "_" + di]; if (c && c.n) out.push({ slot: s, n: c.n, t: c.t || "" }); });
    return out;
  }
  const dayItems = (ds) => itemsFor(ds, ds).sort((a, b) => (a.time || "").localeCompare(b.time || ""));

  // ---------- 화면 ----------
  const title = () => (ui.mode === "week" || ui.mode === "proj" ? weekLabel() : `${anchor.getFullYear()}년 ${anchor.getMonth() + 1}월`);
  const weekStartD = (d) => addDays(d, -d.getDay());
  const weekLabel = () => { const s = weekStartD(anchor), e = addDays(s, 6); return `${s.getFullYear()}년 ${s.getMonth() + 1}/${s.getDate()} ~ ${e.getMonth() + 1}/${e.getDate()}`; };

  function paint() {
    const root = $("#cal-root"); if (!root) return;
    if (!canUse()) { root.innerHTML = '<p class="muted">캘린더는 사장님·마스터 계정에서만 볼 수 있어요.</p>'; return; }
    const lay = (k, t) => `<button type="button" class="cl-chip ${ui.layers[k] ? "on" : ""}" data-lay="${k}">${ui.layers[k] ? "☑" : "☐"} ${t}</button>`;
    const modes = [["month", "월"], ["week", "주"], ["proj", "프로젝트"], ["list", "목록"]];
    root.innerHTML = `<div class="cl-top"><button type="button" class="cl-title" data-act="pick">${title()} ▾</button>
      <button type="button" class="btn small" data-act="prev" aria-label="이전">‹</button><button type="button" class="btn small" data-act="next" aria-label="다음">›</button><button type="button" class="btn small" data-act="today">오늘</button>
      <span class="cl-seg">${modes.map((m) => `<button type="button" class="${ui.mode === m[0] ? "on" : ""}" data-mode="${m[0]}">${m[1]}</button>`).join("")}</span>
      <button type="button" class="btn small" data-act="search">🔍</button><button type="button" class="btn small" data-act="cfg">⚙ 일정 설정</button>
      <button type="button" class="btn primary cl-add" data-act="new">＋ 일정 만들기</button></div>
      <div class="cl-lay"><span class="muted">보기</span>${role() === "owner" ? lay("owner", "사장") + lay("master", "마스터") : ""}${lay("hol", "🇰🇷 공휴일")}${lay("board", "📋 이번 주 보드")}${lay("sched", "👥 근무표")}</div>
      <div class="cl-body cl-${ui.mode}">${ui.mode === "month" ? monthHtml() : ui.mode === "week" ? weekHtml() : ui.mode === "proj" ? projHtml() : listHtml()}</div>
      <div class="cl-bell" id="cl-bell"></div>`;
    paintBell();
  }

  function bars(weekStart, items, maxLanes) {
    const ws = ymd(weekStart), we = ymd(addDays(weekStart, 6));
    const segs = items.filter((i) => i.e >= ws && i.s <= we).map((i) => {
      const a = Math.max(0, dayDiff(weekStart, pd(i.s))), b = Math.min(6, dayDiff(weekStart, pd(i.e)));
      return Object.assign({}, i, { a, b, cl: i.s < ws, cr: i.e > we });
    }).sort((x, y) => x.a - y.a || (y.b - y.a) - (x.b - x.a));
    const lanes = []; segs.forEach((g) => { let l = 0; while (lanes[l] && lanes[l] >= g.a) l++; lanes[l] = g.b; g.l = l; });
    const hidden = Array(7).fill(0);
    const html = segs.map((g) => {
      if (g.l >= maxLanes) { for (let c = g.a; c <= g.b; c++) hidden[c]++; return ""; }
      const bd = g.k === "bd";
      return `<div class="cl-ev ${bd ? "bd" : ""} ${g.cl ? "cl" : ""} ${g.cr ? "cr" : ""}" style="grid-row:${g.l + 2};grid-column:${g.a + 1}/${g.b + 2};${bd ? "" : "background:" + g.color}" data-open="${g.k}:${g.k === "ev" ? g.ev.id : g.b.id}:${g.s}" title="${esc(g.title)}">${g.cl ? "◂ " : ""}${g.time ? g.time + " " : ""}${esc(g.title)}${g.rep ? " 🔁" : ""}${g.cr ? " ▸" : ""}</div>`;
    }).join("");
    const more = hidden.map((n, c) => (n ? `<div class="cl-more" style="grid-row:${maxLanes + 2};grid-column:${c + 1}" data-day="${ymd(addDays(weekStart, c))}">+${n}개</div>` : "")).join("");
    return html + more;
  }

  function monthHtml() {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1), gs = weekStartD(first), nW = Math.ceil((first.getDay() + lastDom(first.getFullYear(), first.getMonth())) / 7);
    const gridEnd = ymd(addDays(gs, nW * 7 - 1)), items = itemsFor(ymd(gs), gridEnd), maxL = narrow() ? 3 : 4, td = ymd(todayD());
    let h = `<div class="cl-main"><div class="cl-dow">${DOW.map((d, i) => `<span class="${i === 0 ? "sun" : i === 6 ? "sat" : ""}">${d}</span>`).join("")}</div>`;
    for (let w = 0; w < nW; w++) {
      const ws = addDays(gs, w * 7);
      h += `<div class="cl-wk" style="grid-template-rows:auto repeat(${maxL + 1},19px)">`;
      for (let c = 0; c < 7; c++) {
        const d = addDays(ws, c), ds = ymd(d), hol = ui.layers.hol && cfg.holidays !== false ? holiday(ds) : "", sc = schedDay(ds);
        h += `<div class="cl-d ${d.getMonth() !== first.getMonth() ? "o" : ""} ${hol || c === 0 ? "red" : ""} ${c === 6 ? "sat" : ""} ${ds === sel ? "s" : ""} ${ds === td ? "t" : ""}" style="grid-column:${c + 1};grid-row:1" data-day="${ds}"><span>${d.getDate()}</span>${hol ? `<small>${esc(hol)}</small>` : ""}${sc.length ? `<small class="sc">👥 ${esc([...new Set(sc.map((x) => x.n))].join("·"))}</small>` : ""}</div>`;
      }
      h += bars(ws, items, maxL) + "</div>";
    }
    return h + `</div>${sidePanel()}`;
  }

  function dayPanelItems(ds) {
    const its = dayItems(ds), hol = ui.layers.hol && cfg.holidays !== false ? holiday(ds) : "", sc = schedDay(ds);
    let h = "";
    if (hol) h += `<div class="cl-it"><i style="background:#e0302c"></i><div><b>🇰🇷 ${esc(hol)}</b><small>공휴일</small></div></div>`;
    its.forEach((i) => {
      if (i.k === "ev") { const ev = i.ev; h += `<div class="cl-it" data-open="ev:${ev.id}:${i.s}"><i style="background:${ev.color}"></i><div><b>${esc(ev.title)}</b>${i.rep ? " 🔁" : ""}<small>${ev.all_day ? (i.s !== i.e ? `${md(i.s)}~${md(i.e)} · ${Math.round(dayDiff(pd(i.s), pd(i.e))) + 1}일` : "종일") : `${String(ev.start_time || "").slice(0, 5)}${ev.end_time ? "~" + String(ev.end_time).slice(0, 5) : ""}`} · ${ev.created_by_role === "owner" ? "사장" : ev.created_by_role === "master" ? "마스터" : ""}${ev.visibility === "private" ? " 🔒" : ""}${ev.assignee ? " · 담당 " + esc(ev.assignee) : ""}</small>${ev.remind && ev.remind.length ? `<small>🔔 ${ev.remind.slice().sort((a, b) => b - a).map(remindLabel).join(" · ")}${ev.all_day ? " (기준 " + String(ev.start_time || "09:00").slice(0, 5) + ")" : ""}</small>` : ""}${ev.place ? `<small>📍 ${esc(ev.place)}</small>` : ""}</div></div>`; }
      else h += `<div class="cl-it" data-open="bd:${i.b.id}:${i.s}"><i style="background:#e8a300"></i><div><b>${esc(i.title)}</b><small>이번 주 보드 · ${i.s !== i.e ? md(i.s) + "~" : ""}${md(i.e)} 마감${i.b.who ? " · 담당 " + esc(i.b.who) : ""}</small></div></div>`;
    });
    if (sc.length) h += `<div class="cl-it"><i style="background:#5d6b82"></i><div><b>👥 근무표</b>${sc.map((x) => `<small>${x.slot} · ${esc(x.n)} ${esc(x.t)}</small>`).join("")}</div></div>`;
    return h || '<p class="muted">이 날 일정이 없어요.</p>';
  }
  function sidePanel() {
    return `<aside class="cl-side"><b>${md(sel)}</b>${dayPanelItems(sel)}<button type="button" class="btn small" data-act="new" data-date="${sel}">＋ 이 날 일정 추가</button></aside>`;
  }

  function weekHtml() {
    const s = weekStartD(anchor), td = ymd(todayD());
    let h = '<div class="cl-weekcols">';
    for (let i = 0; i < 7; i++) {
      const d = addDays(s, i), ds = ymd(d), hol = ui.layers.hol && cfg.holidays !== false ? holiday(ds) : "";
      h += `<div class="cl-wcol ${ds === td ? "t" : ""} ${ds === sel ? "s" : ""}"><div class="cl-wh ${i === 0 || hol ? "red" : ""}" data-day="${ds}">${DOW[i]} ${d.getDate()}${hol ? `<small>${esc(hol)}</small>` : ""}</div>${dayPanelItems(ds).replace(/<p class="muted">.*?<\/p>/, "")}</div>`;
    }
    return h + "</div>";
  }

  function projHtml() {
    const s = weekStartD(anchor), e = addDays(s, 6), items = itemsFor(ymd(s), ymd(e)), td = ymd(todayD());
    const groups = new Map();
    items.forEach((i) => { const key = i.k === "bd" ? "bd:" + i.b.id : "ev:" + (i.ev.project || i.ev.title); if (!groups.has(key)) groups.set(key, { label: i.k === "bd" ? i.title : i.ev.project || i.ev.title, color: i.color, bd: i.k === "bd", list: [] }); groups.get(key).list.push(i); });
    let h = `<div class="cl-tl"><div class="cl-tlh">프로젝트</div>${[...Array(7)].map((_, i) => { const d = addDays(s, i), ds = ymd(d); return `<div class="cl-tlh ${ds === td ? "t" : ""} ${i === 0 || (ui.layers.hol && holiday(ds)) ? "red" : ""}">${d.getDate()} ${DOW[i]}</div>`; }).join("")}`;
    if (!groups.size) h += '<div class="cl-tlrow muted" style="grid-column:1/9;padding:14px">이 주에는 일정이 없어요.</div>';
    groups.forEach((g) => {
      h += `<div class="cl-tlp"><span class="sw" style="background:${g.color}"></span>${esc(g.label)}</div><div class="cl-tlc">`;
      g.list.forEach((i) => { const a = Math.max(0, dayDiff(s, pd(i.s))), b = Math.min(6, dayDiff(s, pd(i.e))); h += `<div class="cl-bar ${i.k === "bd" ? "bd" : ""}" style="left:calc(${a} * 100% / 7 + 2px);width:calc(${b - a + 1} * 100% / 7 - 4px);${i.k === "bd" ? "" : "background:" + i.color}" data-open="${i.k}:${i.k === "ev" ? i.ev.id : i.b.id}:${i.s}">${i.time ? i.time + " " : ""}${esc(i.k === "bd" ? md(i.s) + "~" + md(i.e) : i.title)}</div>`; });
      h += "</div>";
    });
    if (ui.layers.hol && cfg.holidays !== false) { const hs = [...Array(7)].map((_, i) => ({ i, n: holiday(ymd(addDays(s, i))) })).filter((x) => x.n); h += `<div class="cl-tlp">🇰🇷 공휴일</div><div class="cl-tlc" style="height:auto;min-height:30px;padding:6px 8px">${hs.length ? hs.map((x) => `${x.i === 0 ? "" : ""}${DOW[x.i]} ${esc(x.n)}`).join(" · ") : '<span class="muted">이번 주 없음</span>'}</div>`; }
    return h + "</div>";
  }

  function listHtml() {
    const from = ymd(anchor), to = ymd(addDays(anchor, 90)), items = itemsFor(from, to).filter((i) => i.e >= from);
    const byDay = new Map(); items.forEach((i) => { const d = i.s < from ? from : i.s; if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(i); });
    const days = [...byDay.keys()].sort();
    if (!days.length) return '<div class="cl-main"><p class="muted" style="padding:14px">앞으로 90일 동안 일정이 없어요.</p></div>';
    return `<div class="cl-main cl-listv">${days.map((d) => `<div class="cl-lh ${holiday(d) && ui.layers.hol ? "red" : ""}" data-day="${d}">${md(d)}${ui.layers.hol && holiday(d) ? " · " + esc(holiday(d)) : ""}</div>${dayPanelItemsFor(byDay.get(d), d)}`).join("")}</div>`;
  }
  function dayPanelItemsFor(list, d) {
    return list.sort((a, b) => (a.time || "").localeCompare(b.time || "")).map((i) => i.k === "ev"
      ? `<div class="cl-it" data-open="ev:${i.ev.id}:${i.s}"><i style="background:${i.ev.color}"></i><div><b>${esc(i.ev.title)}</b>${i.rep ? " 🔁" : ""}<small>${i.ev.all_day ? (i.s !== i.e ? md(i.s) + "~" + md(i.e) : "종일") : String(i.ev.start_time || "").slice(0, 5)}${i.ev.remind && i.ev.remind.length ? " · 🔔 " + i.ev.remind.slice().sort((a, b) => b - a).map(remindLabel).join(" · ") : ""}</small></div></div>`
      : `<div class="cl-it" data-open="bd:${i.b.id}:${i.s}"><i style="background:#e8a300"></i><div><b>${esc(i.title)}</b><small>이번 주 보드 · ${md(i.e)} 마감</small></div></div>`).join("");
  }

  // ---------- 알림 상태 줄 ----------
  function paintBell() {
    const el = $("#cl-bell"); if (!el) return;
    const perm = "Notification" in window ? Notification.permission : "unsupported";
    const ok = perm === "granted";
    el.className = "cl-bell " + (ok ? "ok" : "bad");
    el.innerHTML = ok ? `🔔 이 기기 알림: 켜짐 · 사장·마스터 일정 알림은 꺼지지 않아요 (알림 창은 화면 가운데에 떠요)` : `⚠ 이 기기는 알림이 꺼져 있어요. 일정 알림을 받으려면 켜 주세요. <button type="button" class="btn small primary" id="cl-perm">알림 켜기</button>`;
    const b = $("#cl-perm"); if (b) b.onclick = async () => {
      try { await Notification.requestPermission(); } catch (e) {}
      const push = document.querySelector("#al-push-on, #push-on, #btn-push-on"); if (push) push.click();
      paintBell();
    };
  }

  // ---------- 일정 만들기/수정 창 ----------
  function dlg() { let d = $("#cl-dlg"); if (!d) { d = document.createElement("dialog"); d.id = "cl-dlg"; d.className = "cl-dlg"; document.body.appendChild(d); } return d; }
  function toast(m) { const t = document.createElement("div"); t.className = "cl-toast"; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2200); }

  function openForm(ev, occ, presetDate) {
    const isNew = !ev, d = dlg();
    const base = ev ? JSON.parse(JSON.stringify(ev)) : { title: "", memo: "", place: "", start_date: presetDate || sel, end_date: presetDate || sel, all_day: true, start_time: "10:00", end_time: "11:00", color: COLORS[0], project: "", remind: (cfg.defRemind || [30]).slice(), repeat: null, visibility: "private", assignee: "" };
    let occS = occ || base.start_date; const len = dayDiff(pd(base.start_date), pd(base.end_date));
    if (ev && occ) { base.start_date = occ; base.end_date = ymd(addDays(pd(occ), len)); }
    const rp = base.repeat && base.repeat.type ? base.repeat : { type: "none", interval: 1, days: [], nth: 0, until: null, count: null };
    const st = { color: base.color, remind: new Set((base.remind || []).map(Number)), rtype: rp.type, days: new Set(rp.days || []), end: rp.until ? "until" : rp.count ? "count" : "none" };
    const emp = emps.map((n) => `<option ${base.assignee === n ? "selected" : ""}>${esc(n)}</option>`).join("");
    const customs = [...st.remind].filter((m) => !REMINDS.some((r) => r[0] === m));
    d.innerHTML = `<form method="dialog" class="cl-form" id="cl-form"><h3>${isNew ? "일정 만들기" : "일정 수정"}</h3>
      <label class="fld"><span>제목</span><input id="cf-title" maxlength="80" value="${esc(base.title)}" placeholder="예: 신규 PC 교체 공사" /></label>
      <div class="cl-row"><label class="cl-ck"><input type="checkbox" id="cf-all" ${base.all_day ? "checked" : ""} /> 종일</label><label class="fld cf-a" style="flex:0 0 auto"><span>알림 기준 시각 (알림이 이 시각 기준으로 울려요)</span><input type="time" id="cf-at" value="${String(base.start_time || "09:00").slice(0, 5)}" /></label></div>
      <div class="cl-row"><label class="fld"><span>시작</span><input type="date" id="cf-sd" value="${base.start_date}" /></label><label class="fld cf-t"><span>시간</span><input type="time" id="cf-st" value="${String(base.start_time || "10:00").slice(0, 5)}" /></label>
        <label class="fld"><span>끝</span><input type="date" id="cf-ed" value="${base.end_date}" /></label><label class="fld cf-t"><span>시간</span><input type="time" id="cf-et" value="${String(base.end_time || "11:00").slice(0, 5)}" /></label></div>
      <div class="fld"><span>색 · 프로젝트</span><div class="cl-row" id="cf-colors">${COLORS.map((c) => `<button type="button" class="cl-sw ${c === st.color ? "on" : ""}" style="background:${c}" data-c="${c}" aria-label="색"></button>`).join("")}<input id="cf-proj" maxlength="40" placeholder="프로젝트 이름(선택, 타임라인에서 묶여요)" value="${esc(base.project)}" style="flex:1;min-width:150px" /></div></div>
      <div class="fld"><span>알림 (여러 개 선택 · 위의 시작 시각 또는 알림 기준 시각 기준)</span><div class="cl-row" id="cf-rem">${REMINDS.map((r) => `<button type="button" class="cl-chip ${st.remind.has(r[0]) ? "on" : ""}" data-m="${r[0]}">${r[1]}</button>`).join("")}${customs.map((m) => `<button type="button" class="cl-chip on" data-m="${m}">${remindLabel(m)}</button>`).join("")}
        <span class="cl-cust"><input id="cf-cm" type="number" min="1" placeholder="직접(분)" style="width:84px" /><button type="button" class="btn small" id="cf-cm-ok">추가</button></span></div></div>
      <div class="fld"><span>반복</span><select id="cf-rt">${[["none", "반복 안 함"], ["daily", "매일"], ["weekly", "매주"], ["monthly_day", "매월 같은 날"], ["monthly_nth", "매월 N번째 요일"], ["monthly_last", "매월 마지막 날"], ["yearly", "매년"]].map((o) => `<option value="${o[0]}" ${st.rtype === o[0] ? "selected" : ""}>${o[1]}</option>`).join("")}</select>
        <div id="cf-rsub" class="cl-rsub"></div></div>
      <div class="cl-row">${role() === "master" ? `<label class="fld"><span>공개 범위</span><select id="cf-vis"><option value="private" ${base.visibility !== "all" ? "selected" : ""}>나만 보기 🔒</option><option value="all" ${base.visibility === "all" ? "selected" : ""}>사장님과 공유</option></select></label>` : ""}
        <label class="fld"><span>담당자</span><select id="cf-as"><option value="">없음</option>${emp}</select></label></div>
      <label class="fld"><span>장소</span><input id="cf-place" maxlength="80" value="${esc(base.place)}" /></label>
      <label class="fld"><span>메모</span><textarea id="cf-memo" rows="3">${esc(base.memo)}</textarea></label>
      <p class="muted" id="cf-msg"></p>
      <div class="cl-row cl-btns"><button type="button" class="btn primary" id="cf-save">저장</button>${isNew ? "" : '<button type="button" class="btn danger" id="cf-del">삭제</button>'}<button type="button" class="btn" id="cf-no">취소</button></div></form>`;
    const q = (s) => $(s, d), msg = (t) => (q("#cf-msg").textContent = t);
    const syncAll = () => { $$(".cf-t", d).forEach((x) => (x.hidden = q("#cf-all").checked)); $$(".cf-a", d).forEach((x) => (x.hidden = !q("#cf-all").checked)); };
    q("#cf-all").onchange = syncAll; syncAll();
    q("#cf-colors").onclick = (e) => { const b = e.target.closest("[data-c]"); if (!b) return; st.color = b.dataset.c; $$(".cl-sw", d).forEach((x) => x.classList.toggle("on", x === b)); };
    q("#cf-rem").onclick = (e) => { const b = e.target.closest("[data-m]"); if (!b) return; const m = +b.dataset.m; if (st.remind.has(m)) st.remind.delete(m); else st.remind.add(m); b.classList.toggle("on", st.remind.has(m)); };
    q("#cf-cm-ok").onclick = () => { const v = Math.round(+q("#cf-cm").value); if (!(v > 0) || v > 60 * 24 * 60) return msg("1분 이상의 숫자를 넣어 주세요."); st.remind.add(v); const b = document.createElement("button"); b.type = "button"; b.className = "cl-chip on"; b.dataset.m = v; b.textContent = remindLabel(v); q("#cf-cm").parentElement.before(b); q("#cf-cm").value = ""; };
    const sub = () => {
      const t = q("#cf-rt").value, sd = pd(q("#cf-sd").value || base.start_date); st.rtype = t; let h = "";
      if (t !== "none") {
        const unit = { daily: "일", weekly: "주", monthly_day: "개월", monthly_nth: "개월", monthly_last: "개월", yearly: "년" }[t];
        h += `<div class="cl-row"><span>매</span><input id="cf-iv" type="number" min="1" max="99" value="${rp.interval || 1}" style="width:64px" /><span>${unit}마다</span></div>`;
        if (t === "weekly") h += `<div class="cl-row" id="cf-days">${DOW.map((x, i) => `<button type="button" class="cl-chip ${st.days.size ? (st.days.has(i) ? "on" : "") : i === sd.getDay() ? "on" : ""}" data-d="${i}">${x}</button>`).join("")}</div>`;
        if (t === "monthly_day") h += `<p class="muted">매월 ${sd.getDate()}일에 반복 (31일처럼 없는 달은 그 달 마지막 날)</p>`;
        if (t === "monthly_nth") h += `<div class="cl-row"><select id="cf-nth"><option value="${nthOf(sd)}" ${rp.nth !== -1 ? "selected" : ""}>${NTH[nthOf(sd)]} 주 ${DOW[sd.getDay()]}요일</option><option value="-1" ${rp.nth === -1 ? "selected" : ""}>마지막 ${DOW[sd.getDay()]}요일</option></select></div>`;
        h += `<div class="cl-row"><span>끝</span><select id="cf-end"><option value="none" ${st.end === "none" ? "selected" : ""}>계속 반복</option><option value="until" ${st.end === "until" ? "selected" : ""}>날짜까지</option><option value="count" ${st.end === "count" ? "selected" : ""}>횟수만큼</option></select>
          <input id="cf-until" type="date" value="${rp.until || ""}" ${st.end === "until" ? "" : "hidden"} /><input id="cf-count" type="number" min="1" max="999" value="${rp.count || 10}" style="width:70px" ${st.end === "count" ? "" : "hidden"} /></div>`;
      }
      q("#cf-rsub").innerHTML = h;
      const days = q("#cf-days"); if (days) days.onclick = (e) => { const b = e.target.closest("[data-d]"); if (!b) return; b.classList.toggle("on"); };
      const en = q("#cf-end"); if (en) en.onchange = () => { st.end = en.value; q("#cf-until").hidden = en.value !== "until"; q("#cf-count").hidden = en.value !== "count"; };
    };
    q("#cf-rt").onchange = sub; q("#cf-sd").onchange = sub; sub();
    q("#cf-no").onclick = () => d.close();
    const readForm = () => {
      const f = { title: q("#cf-title").value.trim(), all_day: q("#cf-all").checked, start_date: q("#cf-sd").value, end_date: q("#cf-ed").value || q("#cf-sd").value, start_time: q("#cf-all").checked ? (q("#cf-at").value || "09:00") : q("#cf-st").value, end_time: q("#cf-all").checked ? null : q("#cf-et").value, color: st.color, project: q("#cf-proj").value.trim(), remind: [...st.remind].sort((a, b) => b - a), visibility: q("#cf-vis") ? q("#cf-vis").value : "private", assignee: q("#cf-as").value, place: q("#cf-place").value.trim(), memo: q("#cf-memo").value.trim() };
      if (!f.title) return msg("제목을 입력해 주세요.") || null;
      if (!f.start_date) return msg("시작 날짜를 골라 주세요.") || null;
      if (f.end_date < f.start_date) return msg("끝 날짜가 시작보다 빨라요.") || null;
      if (!f.all_day && f.start_date === f.end_date && f.end_time && f.end_time < f.start_time) return msg("끝 시간이 시작보다 빨라요.") || null;
      const t = q("#cf-rt").value;
      if (t === "none") f.repeat = null;
      else {
        const r = { type: t, interval: Math.max(1, +q("#cf-iv").value || 1) };
        if (t === "weekly") { r.days = $$("#cf-days .on", d).map((b) => +b.dataset.d); if (!r.days.length) r.days = [pd(f.start_date).getDay()]; }
        if (t === "monthly_nth") r.nth = +q("#cf-nth").value;
        const en = q("#cf-end").value; if (en === "until") { r.until = q("#cf-until").value; if (!r.until || r.until < f.start_date) return msg("반복 끝 날짜를 확인해 주세요.") || null; } if (en === "count") r.count = Math.max(1, +q("#cf-count").value || 1);
        f.repeat = r;
      }
      return f;
    };
    q("#cf-save").onclick = async () => {
      const f = readForm(); if (!f) return;
      const repeating = ev && ev.repeat && ev.repeat.type && ev.repeat.type !== "none";
      let scope = "all";
      if (repeating) { const changed = JSON.stringify(f.repeat || null) !== JSON.stringify(ev.repeat || null); scope = await askScope(changed ? "수정 (반복 설정을 바꿨어요)" : "수정", changed ? "all" : "one"); if (!scope) return; }
      msg("저장 중…");
      try { await persist(ev, f, scope, occS, len); d.close(); toast("저장했어요."); await load(); } catch (e) { msg("저장하지 못했어요: " + (e.message || e)); }
    };
    const del = q("#cf-del");
    if (del) del.onclick = async () => {
      const repeating = ev.repeat && ev.repeat.type && ev.repeat.type !== "none";
      let scope = "all";
      if (repeating) { scope = await askScope("삭제", "one"); if (!scope) return; } else if (!confirm("이 일정을 삭제할까요?")) return;
      try { await removeEv(ev, scope, occS); d.close(); toast("삭제했어요."); await load(); } catch (e) { msg("삭제하지 못했어요: " + (e.message || e)); }
    };
    d.showModal();
  }

  function askScope(verb, def) {
    return new Promise((res) => {
      const d = document.createElement("dialog"); d.className = "cl-dlg cl-scope";
      d.innerHTML = `<h3>반복 일정 ${verb}</h3><div class="cl-rad"><label><input type="radio" name="sc" value="one" ${def === "one" ? "checked" : ""} /> 이 일정만</label><label><input type="radio" name="sc" value="future" /> 이 일정 및 이후 일정</label><label><input type="radio" name="sc" value="all" ${def === "all" ? "checked" : ""} /> 모든 일정</label></div>
        <div class="cl-row cl-btns"><button class="btn primary" id="sc-ok">확인</button><button class="btn" id="sc-no">취소</button></div>`;
      document.body.appendChild(d); d.showModal();
      const done = (v) => { d.close(); d.remove(); res(v); };
      $("#sc-ok", d).onclick = () => done($("input[name=sc]:checked", d).value); $("#sc-no", d).onclick = () => done(null);
      d.addEventListener("cancel", () => done(null));
    });
  }
  async function persist(ev, f, scope, occ, len) {
    const who = (window.Staff && window.Staff.name) || (role() === "owner" ? "사장" : "마스터");
    const meta = { created_by_role: role(), created_by_name: who };
    if (!ev) { const { error } = await sb().from(T).insert(Object.assign({ user_id: (await window.Store.session()).user.id }, f, meta)); if (error) throw error; return; }
    const repeating = ev.repeat && ev.repeat.type && ev.repeat.type !== "none";
    const up = (patch) => sb().from(T).update(Object.assign({ updated_at: new Date().toISOString() }, patch)).eq("id", ev.id);
    if (!repeating || scope === "all") {
      let p = Object.assign({}, f);
      if (repeating) { const delta = dayDiff(pd(occ), pd(f.start_date)); p.start_date = ymd(addDays(pd(ev.start_date), delta)); p.end_date = ymd(addDays(pd(p.start_date), dayDiff(pd(f.start_date), pd(f.end_date)))); }
      const { error } = await up(p); if (error) throw error; return;
    }
    if (scope === "one") {
      const ex = [...new Set([...(ev.exdates || []).map((x) => String(x).slice(0, 10)), occ])];
      let r = await up({ exdates: ex }); if (r.error) throw r.error;
      r = await sb().from(T).insert(Object.assign({ user_id: ev.user_id }, f, { repeat: null }, meta)); if (r.error) throw r.error; return;
    }
    // future: 원래 일정은 어제까지, 이후는 새 일정으로
    if (occ <= ev.start_date) { const { error } = await up(Object.assign({}, f)); if (error) throw error; return; }
    const rp = Object.assign({}, ev.repeat, { until: ymd(addDays(pd(occ), -1)) }); delete rp.count;
    let r = await up({ repeat: rp }); if (r.error) throw r.error;
    r = await sb().from(T).insert(Object.assign({ user_id: ev.user_id }, f, meta)); if (r.error) throw r.error;
  }
  async function removeEv(ev, scope, occ) {
    const repeating = ev.repeat && ev.repeat.type && ev.repeat.type !== "none";
    if (!repeating || scope === "all" || occ <= ev.start_date && scope === "future") { const { error } = await sb().from(T).delete().eq("id", ev.id); if (error) throw error; return; }
    if (scope === "one") { const ex = [...new Set([...(ev.exdates || []).map((x) => String(x).slice(0, 10)), occ])]; const { error } = await sb().from(T).update({ exdates: ex }).eq("id", ev.id); if (error) throw error; return; }
    const rp = Object.assign({}, ev.repeat, { until: ymd(addDays(pd(occ), -1)) }); delete rp.count;
    const { error } = await sb().from(T).update({ repeat: rp }).eq("id", ev.id); if (error) throw error;
  }

  // ---------- 날짜 고르기 ----------
  function openPicker() {
    const d = dlg(); let py = anchor.getFullYear(), pm = anchor.getMonth(), pdn = anchor.getDate();
    const draw = () => {
      const first = new Date(py, pm, 1), n = lastDom(py, pm);
      const years = [...Array(9)].map((_, i) => py - 4 + i);
      d.innerHTML = `<div class="cl-form"><h3>날짜로 이동</h3><div class="cl-row"><button class="btn small" data-yy="-9">‹‹</button>${years.map((y) => `<button type="button" class="cl-chip ${y === py ? "on" : ""}" data-y="${y}">${y}</button>`).join("")}<button class="btn small" data-yy="9">››</button></div>
        <div class="cl-mgrid">${[...Array(12)].map((_, i) => `<button type="button" class="cl-chip ${i === pm ? "on" : ""}" data-m="${i}">${i + 1}월</button>`).join("")}</div>
        <div class="cl-dgrid">${DOW.map((x) => `<b>${x}</b>`).join("")}${[...Array(first.getDay())].map(() => "<i></i>").join("")}${[...Array(n)].map((_, i) => `<button type="button" class="${i + 1 === pdn ? "on" : ""}" data-d="${i + 1}">${i + 1}</button>`).join("")}</div>
        <div class="cl-row cl-btns"><button class="btn primary" id="pk-go">이동</button><button class="btn" id="pk-today">오늘</button><button class="btn" id="pk-no">닫기</button></div></div>`;
    };
    draw();
    d.onclick = (e) => {
      const t = e.target.closest("button"); if (!t) return;
      if (t.dataset.y) { py = +t.dataset.y; draw(); } else if (t.dataset.yy) { py += +t.dataset.yy; draw(); } else if (t.dataset.m) { pm = +t.dataset.m; pdn = Math.min(pdn, lastDom(py, pm)); draw(); } else if (t.dataset.d) { pdn = +t.dataset.d; draw(); }
      else if (t.id === "pk-go") { anchor = new Date(py, pm, pdn); sel = ymd(anchor); d.close(); paint(); } else if (t.id === "pk-today") { anchor = todayD(); sel = ymd(anchor); d.close(); paint(); } else if (t.id === "pk-no") d.close();
    };
    d.showModal();
  }

  function openSearch() {
    const d = dlg();
    d.innerHTML = `<div class="cl-form"><h3>일정 검색</h3><input id="sr-q" placeholder="제목·메모·장소·프로젝트" autofocus /><div id="sr-list" class="cl-srl"></div><div class="cl-row cl-btns"><button class="btn" id="sr-no">닫기</button></div></div>`;
    const run = () => {
      const q = $("#sr-q", d).value.trim().toLowerCase(); const el = $("#sr-list", d); if (!q) { el.innerHTML = '<p class="muted">검색어를 입력하세요.</p>'; return; }
      const from = ymd(addDays(todayD(), -365)), to = ymd(addDays(todayD(), 365)), out = [];
      events.filter((e) => [e.title, e.memo, e.place, e.project].join(" ").toLowerCase().includes(q)).forEach((e) => occurrences(e, from, to).forEach((o) => out.push(o)));
      out.sort((a, b) => a.s.localeCompare(b.s));
      el.innerHTML = out.length ? out.slice(0, 60).map((o) => `<div class="cl-it" data-go="${o.s}"><i style="background:${o.ev.color}"></i><div><b>${esc(o.ev.title)}</b><small>${md(o.s)}${o.s !== o.e ? "~" + md(o.e) : ""}</small></div></div>`).join("") : '<p class="muted">찾은 일정이 없어요.</p>';
    };
    $("#sr-q", d).oninput = run; run();
    d.onclick = (e) => { if (e.target.id === "sr-no") d.close(); const g = e.target.closest("[data-go]"); if (g) { anchor = pd(g.dataset.go); sel = g.dataset.go; d.close(); paint(); } };
    d.showModal();
  }

  function openCfg() {
    const d = dlg();
    d.innerHTML = `<div class="cl-form"><h3>⚙ 일정 설정 <small class="muted">(사장·마스터만)</small></h3>
      <label class="cl-ck"><input type="checkbox" id="cg-hol" ${cfg.holidays !== false ? "checked" : ""} /> 한국 공휴일 표시</label>
      <label class="cl-ck"><input type="checkbox" id="cg-pop" ${cfg.popup !== false ? "checked" : ""} /> 알림이 울리면 화면 가운데에 창 띄우기</label>
      <label class="cl-ck"><input type="checkbox" id="cg-snd" ${cfg.sound !== false ? "checked" : ""} /> 알림음 울리기</label>
      <div class="fld"><span>새 일정의 기본 알림</span><div class="cl-row" id="cg-rem">${REMINDS.map((r) => `<button type="button" class="cl-chip ${(cfg.defRemind || []).includes(r[0]) ? "on" : ""}" data-m="${r[0]}">${r[1]}</button>`).join("")}</div></div>
      <p class="muted">사장·마스터 계정의 일정 알림은 끌 수 없어요. 알림이 안 오면 이 기기의 알림 권한을 확인하세요.</p>
      <div class="cl-row cl-btns"><button class="btn primary" id="cg-ok">저장</button><button class="btn" id="cg-test">알림 시험</button><button class="btn" id="cg-no">닫기</button></div><p id="cg-msg" class="muted"></p></div>`;
    $("#cg-rem", d).onclick = (e) => { const b = e.target.closest("[data-m]"); if (b) b.classList.toggle("on"); };
    $("#cg-no", d).onclick = () => d.close();
    $("#cg-test", d).onclick = () => showAlert({ title: "알림 시험", when: "이렇게 화면 가운데에 알림이 떠요", sub: "소리가 나는지 확인해 보세요", key: "test:" + Date.now() }, true);
    $("#cg-ok", d).onclick = async () => {
      try { await saveCfg({ holidays: $("#cg-hol", d).checked, popup: $("#cg-pop", d).checked, sound: $("#cg-snd", d).checked, defRemind: $$("#cg-rem .on", d).map((b) => +b.dataset.m) }); d.close(); paint(); toast("저장했어요."); }
      catch (e) { $("#cg-msg", d).textContent = "저장하지 못했어요: " + (e.message || e); }
    };
    d.showModal();
  }

  // ---------- 알림 (접속 중: 가운데 창 + 소리) ----------
  const FK = "pcbang.cal.fired";
  const fired = () => { try { return JSON.parse(localStorage.getItem(FK) || "{}"); } catch (e) { return {}; } };
  function mark(k) { const f = fired(), now = Date.now(); f[k] = now; Object.keys(f).forEach((x) => { if (now - f[x] > 3 * 864e5) delete f[x]; }); try { localStorage.setItem(FK, JSON.stringify(f)); } catch (e) {} }
  let actx = null;
  function beep(times) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume();
      for (let i = 0; i < (times || 4); i++) { const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + i * 0.45; o.type = "sine"; o.frequency.value = i % 2 ? 988 : 784; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36); o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + 0.4); }
      if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
    } catch (e) {}
  }
  const queue = []; let showing = false;
  function showAlert(a, force) {
    if (cfg.popup === false && !force) { if (cfg.sound !== false) beep(3); return; }
    queue.push(a); if (!showing) next();
  }
  function next() {
    const a = queue.shift(); if (!a) { showing = false; return; }
    showing = true;
    const d = document.createElement("dialog"); d.className = "cl-dlg cl-alert";
    d.innerHTML = `<h3>🔔 ${esc(a.when || "곧 시작해요")}</h3><div class="cl-bigt">${esc(a.title)}</div><p class="muted">${esc(a.sub || "")}</p><div class="cl-row cl-btns"><button class="btn primary" id="cal-al-ok">확인</button><button class="btn" id="cal-al-snz">10분 뒤 다시 알림</button></div>`;
    document.body.appendChild(d); d.showModal();
    if (cfg.sound !== false) beep(6);
    const stop = setInterval(() => { if (cfg.sound !== false && d.open) beep(3); }, 15000);
    const close = () => { clearInterval(stop); try { d.close(); } catch (e) {} d.remove(); next(); };
    $("#cal-al-ok", d).onclick = close;
    $("#cal-al-snz", d).onclick = () => { setTimeout(() => showAlert(Object.assign({}, a, { when: "다시 알려드려요" })), 10 * 60 * 1000); close(); };
    d.addEventListener("cancel", (e) => e.preventDefault());
  }
  let lastFetch = 0;
  async function checkAlerts() {
    if (!canUse() || document.hidden) return;
    const now = Date.now();
    if (!loaded || now - lastFetch > 120000) { lastFetch = now; if (!loaded) { await load(); return; } else load(); }
    const from = ymd(addDays(todayD(), -1)), to = ymd(addDays(todayD(), 2)), f = fired();
    events.forEach((ev) => {
      if (!ev.remind || !ev.remind.length || (ev.created_by && me && ev.created_by !== me)) return;
      occurrences(ev, from, to).forEach((o) => ev.remind.forEach((m) => {
        const fire = baseMs(ev, o.s) - m * 60000, k = `c:${ev.id}:${o.s}:${m}`;
        if (f[k] || now < fire || now - fire > 30 * 60000) return;
        mark(k);
        const startAt = baseMs(ev, o.s), mins = Math.round((startAt - now) / 60000);
        showAlert({ key: k, title: ev.title, when: m === 0 ? "지금 시작해요" : `${remindLabel(m)} 알림`, sub: `${md(o.s)} ${ev.all_day ? "종일" : String(ev.start_time || "").slice(0, 5)}${ev.place ? " · " + ev.place : ""}${ev.assignee ? " · 담당 " + ev.assignee : ""}${mins > 0 ? ` (${mins >= 60 ? Math.floor(mins / 60) + "시간 " + (mins % 60 ? mins % 60 + "분" : "") : mins + "분"} 뒤)` : ""}` });
      }));
    });
  }
  setInterval(checkAlerts, 20000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkAlerts(); });
  window.addEventListener("load", () => setTimeout(checkAlerts, 2500));
  ["click", "touchstart", "keydown"].forEach((e) => document.addEventListener(e, () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (er) {} }, { once: true, passive: true }));

  // ---------- 이벤트 ----------
  const openItem = (kind, id, ds) => {
    if (kind === "ev") { const ev = events.find((e) => e.id === id); if (ev) openForm(ev, ds); }
    else { const t = document.querySelector('.tab[data-tab="board"]'); if (t) t.click(); }
  };
  view.addEventListener("click", (e) => {
    const t = e.target;
    const lay = t.closest("[data-lay]"); if (lay) { ui.layers[lay.dataset.lay] = !ui.layers[lay.dataset.lay]; saveUi(); return paint(); }
    const md_ = t.closest("[data-mode]"); if (md_) { ui.mode = md_.dataset.mode; saveUi(); return paint(); }
    const op = t.closest("[data-open]"); if (op) { const [k, id, ds] = op.dataset.open.split(":"); if (k === "ev" || !t.closest(".cl-side")) return openItem(k, id, ds); return openItem(k, id, ds); }
    const act = t.closest("[data-act]");
    if (act) {
      const a = act.dataset.act;
      if (a === "prev" || a === "next") { const s = a === "next" ? 1 : -1; if (ui.mode === "month" || ui.mode === "list") anchor = new Date(anchor.getFullYear(), anchor.getMonth() + (ui.mode === "list" ? 0 : s), ui.mode === "list" ? anchor.getDate() + s * 30 : 1); else anchor = addDays(anchor, 7 * s); if (ui.mode === "month") sel = ymd(anchor); return paint(); }
      if (a === "today") { anchor = todayD(); sel = ymd(anchor); return paint(); }
      if (a === "pick") return openPicker();
      if (a === "search") return openSearch();
      if (a === "cfg") return openCfg();
      if (a === "new") return openForm(null, null, act.dataset.date || sel);
    }
    const day = t.closest("[data-day]"); if (day) { sel = day.dataset.day; if (ui.mode === "month") { if (narrow() || true) { anchor = new Date(pd(sel).getFullYear(), pd(sel).getMonth(), 1); } } return paint(); }
  });
  view.addEventListener("dblclick", (e) => { const day = e.target.closest(".cl-d[data-day]"); if (day && !e.target.closest("[data-open]")) openForm(null, null, day.dataset.day); });
  new MutationObserver(() => { if (view.classList.contains("is-active")) load(); }).observe(view, { attributes: true, attributeFilter: ["class"] });
  setInterval(() => { if (view.classList.contains("is-active") && !document.querySelector("#cl-dlg[open]")) load(); }, 60000);
  window.addEventListener("resize", () => { if (loaded && view.classList.contains("is-active")) paint(); });
  window.CalModule = { load, occurrences, holiday };
})();
