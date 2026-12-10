// 📋 이번 주 보드: 해야 할 일(신메뉴·수리·발주·못 했던 일)을 모아 두는 곳.
// 완료하지 않은 일은 계속 남아서(마감이 지나면 빨간 '마감 지남') 다음 주로 이어지고, 완료하면 보드에서 사라져 '완료 기록'으로 갑니다.
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = window.Common.esc;
  const T = "board_tasks";
  const CATS = { "신메뉴": ["🍜", "#e0447a", "#fde7ef"], "수리": ["🔧", "#3a66d6", "#e6edfc"], "발주": ["📦", "#1f9d62", "#e3f6ec"], "청소": ["🧹", "#a8820a", "#fbf1cf"], "기타": ["📝", "#6b44d1", "#ece4f7"] };
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  const view = $("#view-board"); if (!view) return;
  let rows = [], emps = [], mode = "list", filter = "all", loaded = false, busy = false, showDone = false;
  try { mode = localStorage.getItem("pcbang.boardMode") === "week" ? "week" : "list"; } catch (e) {}

  const ymd = (d) => d.toLocaleDateString("sv-SE");
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const pd = (s) => new Date(s + "T00:00:00");
  const diff = (s) => Math.round((pd(s) - today()) / 864e5);
  const weekStart = () => { const d = today(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const md = (s) => { const d = pd(s); return `${DOW[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`; };
  const me = () => (window.Staff && window.Staff.name) || "";
  const narrow = () => window.matchMedia("(max-width: 760px)").matches;

  function dueInfo(t) {
    if (!t.due) return { txt: "날짜 미정", k: "none" };
    const n = diff(t.due);
    if (n < 0) return { txt: n === -1 ? "어제 지남" : `${-n}일 지남`, k: "late" };
    if (n === 0) return { txt: "오늘", k: "today" };
    if (n === 1) return { txt: "내일", k: "soon" };
    return { txt: md(t.due), k: "soon" };
  }
  const catChip = (c) => { const x = CATS[c] || CATS["기타"]; return `<span class="bd-cat" style="color:${x[1]};background:${x[2]}">${esc(c)}</span>`; };

  async function load() {
    if (busy) return; busy = true;
    try {
      const ses = window.Store && (await window.Store.session()); if (!ses) return;
      rows = await window.Store.list(T, { order: "created_at", ascending: true, limit: 1000 });
      try { emps = (await window.Store.list("employees", { order: "name", ascending: true })).filter((e) => e.active); } catch (e) {}
      loaded = true; paint();
    } catch (e) { const r = $("#bd-root"); if (r && !loaded) r.innerHTML = `<p class="muted">불러오지 못했어요: ${esc(e.message || e)}</p>`; } finally { busy = false; }
  }

  const open = () => rows.filter((t) => !t.done);
  const doneWeek = () => rows.filter((t) => t.done && t.done_at && new Date(t.done_at) >= weekStart());
  const sortOpen = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || a.created_at.localeCompare(b.created_at);

  function item(t) {
    const d = dueInfo(t);
    return `<div class="bd-row" data-open="${t.id}"><button class="bd-ck" data-ck="${t.id}" title="완료 체크" aria-label="완료"></button>
      <div class="bd-t"><b>${esc(t.title)}</b>${t.memo ? `<small>${esc(t.memo)}</small>` : ""}${t.carried ? `<small class="bd-carry">↪ 다음 주로 ${t.carried}번 넘어옴</small>` : ""}</div>
      ${catChip(t.cat)}<span class="bd-who">${t.who ? "👤 " + esc(t.who) : ""}</span><span class="bd-due ${d.k}">${d.txt}</span></div>`;
  }
  function mini(t) {
    const x = CATS[t.cat] || CATS["기타"], late = t.due && diff(t.due) < 0;
    return `<div class="bd-mini ${late ? "late" : ""}" style="border-left-color:${x[1]}" data-open="${t.id}"><button class="bd-ck sm" data-ck="${t.id}" aria-label="완료"></button><div><b>${esc(t.title)}</b><small>${t.who ? "👤 " + esc(t.who) : ""}</small></div></div>`;
  }

  function listHtml(list) {
    if (!list.length) return '<div class="card"><p class="muted" style="padding:6px 4px">해야 할 일이 없어요. 오른쪽 위 「＋ 할 일 추가」로 적어 보세요. 🎉</p></div>';
    const groups = [];
    if (narrow()) {
      const late = list.filter((t) => t.due && diff(t.due) < 0), tod = list.filter((t) => t.due && diff(t.due) === 0), rest = list.filter((t) => t.due && diff(t.due) > 0), none = list.filter((t) => !t.due);
      if (late.length) groups.push(["⚠️ 마감 지남", late]); if (tod.length) groups.push(["📍 오늘", tod]);
      const byDay = {}; rest.forEach((t) => (byDay[t.due] = byDay[t.due] || []).push(t));
      Object.keys(byDay).sort().forEach((k) => groups.push(["📅 " + md(k), byDay[k]]));
      if (none.length) groups.push(["🗂 날짜 미정", none]);
    } else {
      Object.keys(CATS).forEach((c) => { const g = list.filter((t) => t.cat === c); if (g.length) groups.push([CATS[c][0] + " " + c, g]); });
    }
    return groups.map(([n, g]) => `<div class="card bd-grp"><div class="bd-gh">${n} <span>${g.length}</span></div>${g.map(item).join("")}</div>`).join("");
  }
  function weekHtml(list) {
    const ws = weekStart(), late = list.filter((t) => t.due && pd(t.due) < ws), none = list.filter((t) => !t.due);
    let h = "";
    if (late.length) h += `<div class="card bd-latebox"><div class="bd-gh">⚠️ 지난주에서 넘어온 일 <span>${late.length}</span></div><div class="bd-latelist">${late.map(mini).join("")}</div></div>`;
    h += '<div class="bd-week">';
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i), k = ymd(d), isT = k === ymd(today()), day = list.filter((t) => t.due === k), dn = rows.filter((t) => t.done && t.due === k).length;
      h += `<div class="bd-day ${isT ? "today" : ""}"><div class="bd-dh"><b>${DOW[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}${isT ? " · 오늘" : ""}</b><span>${dn}/${day.length + dn}</span></div>${day.map(mini).join("")}<button class="bd-plus" data-add="${k}">＋</button></div>`;
    }
    h += "</div>";
    const later = list.filter((t) => t.due && diff(t.due) >= 0 && pd(t.due) > addDays(ws, 6));
    if (later.length) h += `<div class="card bd-grp"><div class="bd-gh">🔜 다음 주 이후 <span>${later.length}</span></div>${later.map(item).join("")}</div>`;
    h += `<div class="card bd-grp"><div class="bd-gh">🗂 날짜 미정 · 언젠가 할 일 <span>${none.length}</span></div>${none.length ? none.map(item).join("") : '<p class="muted" style="padding:4px">없어요.</p>'}</div>`;
    return h;
  }

  function paint() {
    const root = $("#bd-root"); if (!root) return;
    const op = open().sort(sortOpen), dw = doneWeek();
    const lateN = op.filter((t) => t.due && diff(t.due) < 0).length, todayN = op.filter((t) => t.due && diff(t.due) === 0).length;
    const total = dw.length + op.filter((t) => !t.due || diff(t.due) <= 6 - ((today().getDay() + 6) % 7)).length, pct = total ? Math.round((dw.length / total) * 100) : 0;
    let list = op;
    if (filter === "today") list = op.filter((t) => t.due && diff(t.due) === 0); else if (filter === "late") list = op.filter((t) => t.due && diff(t.due) < 0); else if (CATS[filter]) list = op.filter((t) => t.cat === filter);
    const ws = weekStart();
    const chip = (k, l) => `<button class="stf-chip ${filter === k ? "on" : ""}" data-f="${k}">${l}</button>`;
    const doneAll = rows.filter((t) => t.done).sort((a, b) => (b.done_at || "").localeCompare(a.done_at || "")).slice(0, 60);
    root.innerHTML = `<div class="bd-head"><div><h2>📋 이번 주 보드 <small>${ws.getMonth() + 1}/${ws.getDate()} ~ ${addDays(ws, 6).getMonth() + 1}/${addDays(ws, 6).getDate()}</small></h2><p class="muted" style="margin:0">끝내지 못한 일은 계속 남아서 다음 주로 이어지고, 완료하면 보드에서 사라져요.</p></div>
      <div class="bd-tools"><div class="stf-seg"><button data-m="list" class="${mode === "list" ? "on" : ""}">☑ 목록</button><button data-m="week" class="${mode === "week" ? "on" : ""}">📅 요일</button></div><button class="btn primary stf-big" data-add="">＋ 할 일 추가</button></div></div>
      <div class="card bd-prog"><div class="bd-ptop"><b>이번 주 진행률 <span>${dw.length} / ${total}</span></b><div class="bd-badges">${lateN ? `<span class="bd-bd late">⚠️ 마감 지남 ${lateN}</span>` : ""}${todayN ? `<span class="bd-bd">오늘 마감 ${todayN}</span>` : ""}${op.some((t) => t.due && diff(t.due) <= 0) ? '<button class="btn small" data-carry="1">⏭ 지난 일 다음 주로</button>' : ""}</div></div><div class="bd-bar"><i style="width:${pct}%"></i></div></div>
      <div class="bd-filter">${chip("all", "전체 " + op.length)}${chip("today", "오늘")}${chip("late", "지남")}${Object.keys(CATS).map((c) => chip(c, c)).join("")}</div>
      ${mode === "week" ? weekHtml(list) : listHtml(list)}
      <div class="card bd-done"><button class="bd-donebtn" data-showdone="1">${showDone ? "▾" : "▸"} ✅ 완료 기록 (${doneAll.length})</button>${showDone ? (doneAll.length ? doneAll.map((t) => `<div class="bd-row done"><button class="bd-ck on" data-undo="${t.id}" title="완료 취소">✓</button><div class="bd-t"><b>${esc(t.title)}</b></div>${catChip(t.cat)}<span class="bd-who">${t.done_by ? "✔ " + esc(t.done_by) : ""}</span><span class="bd-due none">${t.done_at ? new Date(t.done_at).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" }) : ""}</span></div>`).join("") : '<p class="muted" style="padding:6px">아직 없어요.</p>') : ""}</div>`;
  }

  // ---------- 추가 / 수정 창 ----------
  const REM = [[1440, "하루 전"], [240, "4시간 전"], [60, "1시간 전"], [30, "30분 전"], [0, "정각"]];
  function dlg(t, due0) {
    const d = document.createElement("dialog"); d.id = "bd-dlg"; document.body.appendChild(d);
    const rem0 = t ? (t.remind || []) : [60, 0];
    const who = [...new Set(["관리자", ...emps.map((e) => e.name)])];
    d.innerHTML = `<form method="dialog" autocomplete="off"><div class="nw-head"><h2>${t ? "✏️ 할 일 수정" : "＋ 할 일 추가"}</h2><button type="button" class="btn" data-x="1">✕ 닫기</button></div>
      <label class="fld"><span>할 일 <em>필수</em></span><input id="bd-title" value="${esc(t ? t.title : "")}" placeholder="예: 겨울 신메뉴 시식 후 가격 정하기" /></label>
      <div class="nw-two"><label class="fld"><span>분류</span><select id="bd-cat">${Object.keys(CATS).map((c) => `<option ${t && t.cat === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
      <label class="fld"><span>담당</span><select id="bd-who"><option value="">정하지 않음</option>${who.map((w) => `<option ${t && t.who === w ? "selected" : ""}>${esc(w)}</option>`).join("")}</select></label></div>
      <label class="fld"><span>마감일 <small>(비우면 날짜 미정)</small> <b id="bd-duetxt" class="bd-duetxt"></b></span><input id="bd-due" type="date" value="${t ? t.due || "" : due0 || ""}" /></label>
      <div class="row" style="gap:6px;margin:-4px 0 8px"><button type="button" class="stf-chip" data-q="0">오늘</button><button type="button" class="stf-chip" data-q="1">내일</button><button type="button" class="stf-chip" data-q="fri">이번 주 금요일</button><button type="button" class="stf-chip" data-q="mon">다음 주 월요일</button><button type="button" class="stf-chip on" data-q="cal">📅 달력에서 날짜 고르기</button><button type="button" class="stf-chip" data-q="none">날짜 없음</button></div>
      <label class="fld"><span>시작일 <small>(선택 · 며칠에 걸친 일이면 캘린더에 시작~마감 가로바로 보여요)</small></span><input id="bd-start" type="date" value="${t && t.start_on ? t.start_on : ""}" /></label>
      <div class="fld bd-rem"><span>⏰ 알림 <small>(마감 전에 폰·PC로 알려드려요. 마감일이 있어야 해요)</small></span>
        <div class="row" style="gap:8px;align-items:center;margin:4px 0"><label style="display:flex;align-items:center;gap:6px">마감 시간 <input id="bd-time" type="time" value="${t && t.due_time ? t.due_time.slice(0, 5) : "18:00"}" style="width:auto" /></label></div>
        <div class="row" id="bd-rem" style="gap:6px">${REM.map(([m, l]) => `<button type="button" class="stf-chip ${rem0.includes(m) ? "on" : ""}" data-rem="${m}">${l}</button>`).join("")}</div></div>
      <label class="fld"><span>메모</span><input id="bd-memo" value="${esc(t ? t.memo : "")}" placeholder="필요하면 적어 두세요" /></label>
      <div class="nw-foot">${t ? '<button type="button" class="btn" id="bd-del" style="color:#d9301c">삭제</button>' : ""}<span class="muted" id="bd-msg" style="flex:1"></span><button type="button" class="btn" data-x="1">취소</button><button class="btn primary stf-big" id="bd-go">${t ? "저장" : "추가하기"}</button></div></form>`;
    d.addEventListener("click", async (e) => {
      const c = e.target; if (c === d || c.closest("[data-x]")) { d.close(); d.remove(); return; }
      const rb = c.closest("[data-rem]"); if (rb) { rb.classList.toggle("on"); return; }
      const q = c.closest("[data-q]");
      if (q && q.dataset.q === "cal") { const i = $("#bd-due", d); try { i.showPicker(); } catch (er) { i.focus(); i.click(); } return; }
      if (q && q.dataset.q === "none") { $("#bd-due", d).value = ""; showDue(); return; }
      if (q) { const k = q.dataset.q, x = today(); if (k === "1") x.setDate(x.getDate() + 1); else if (k === "fri") x.setDate(x.getDate() + ((5 - x.getDay() + 7) % 7)); else if (k === "mon") x.setDate(x.getDate() + (((8 - x.getDay()) % 7) || 7)); $("#bd-due", d).value = ymd(x); showDue(); return; }
      if (c.closest("#bd-del")) { if (!confirm("이 할 일을 삭제할까요? (완료하려면 삭제 말고 체크하세요)")) return; try { await window.Store.remove(T, t.id); rows = rows.filter((r) => r.id !== t.id); d.close(); d.remove(); paint(); } catch (er) { $("#bd-msg", d).textContent = "삭제 실패: " + (er.message || er); } }
    });
    const showDue = () => { const v = $("#bd-due", d).value, el = $("#bd-duetxt", d); el.textContent = v ? "→ " + md(v) + "까지" + (diff(v) === 0 ? " (오늘)" : diff(v) > 0 ? ` (${diff(v)}일 남음)` : " (이미 지난 날짜)") : ""; };
    d.addEventListener("change", (e) => { if (e.target.id === "bd-due") showDue(); }); showDue();
    d.addEventListener("submit", async (e) => {
      e.preventDefault(); const title = $("#bd-title", d).value.trim(), msg = $("#bd-msg", d); if (!title) { msg.textContent = "할 일을 적어 주세요."; return; }
      const row = { title, cat: $("#bd-cat", d).value, who: $("#bd-who", d).value, due: $("#bd-due", d).value || null, start_on: ($("#bd-start", d).value && $("#bd-due", d).value && $("#bd-start", d).value <= $("#bd-due", d).value) ? $("#bd-start", d).value : null, due_time: $("#bd-time", d).value || "18:00", remind: [...d.querySelectorAll("#bd-rem .on")].map((b) => +b.dataset.rem), memo: $("#bd-memo", d).value.trim() };
      $("#bd-go", d).disabled = true; msg.textContent = "저장 중…";
      try {
        if (t) { const u = await window.Store.update(T, t.id, row); Object.assign(t, u || row); } else { row.created_by = me(); rows.push(await window.Store.insert(T, row)); }
        d.close(); d.remove(); paint();
      } catch (er) { $("#bd-go", d).disabled = false; msg.textContent = "저장 실패: " + (er.message || er); }
    });
    d.showModal(); setTimeout(() => $("#bd-title", d).focus(), 50);
  }

  async function setDone(id, on) {
    const t = rows.find((x) => x.id === id); if (!t) return;
    const patch = on ? { done: true, done_at: new Date().toISOString(), done_by: me() || "관리자" } : { done: false, done_at: null, done_by: "" };
    Object.assign(t, patch); paint();   // 먼저 화면에 반영
    try { await window.Store.update(T, id, patch); } catch (e) { Object.assign(t, on ? { done: false, done_at: null, done_by: "" } : { done: true }); paint(); alert("저장하지 못했어요: " + (e.message || e)); }
  }
  async function carry() {
    const nm = ymd(addDays(weekStart(), 7)), tg = open().filter((t) => t.due && diff(t.due) <= 0);
    if (!tg.length) return;
    if (!confirm(`마감이 지났거나 오늘인 ${tg.length}개를 다음 주 월요일(${md(nm)})로 옮길까요?\n(안 눌러도 일은 사라지지 않고 '마감 지남'으로 계속 남아요)`)) return;
    for (const t of tg) { const p = { due: nm, carried: (t.carried || 0) + 1 }; Object.assign(t, p); try { await window.Store.update(T, t.id, p); } catch (e) {} }
    paint();
  }

  view.addEventListener("click", (e) => {
    const c = e.target;
    const ck = c.closest("[data-ck]"); if (ck) { e.stopPropagation(); return setDone(ck.dataset.ck, true); }
    const un = c.closest("[data-undo]"); if (un) return setDone(un.dataset.undo, false);
    const add = c.closest("[data-add]"); if (add) return dlg(null, add.dataset.add);
    const m = c.closest("[data-m]"); if (m) { mode = m.dataset.m; try { localStorage.setItem("pcbang.boardMode", mode); } catch (er) {} return paint(); }
    const f = c.closest("[data-f]"); if (f) { filter = filter === f.dataset.f ? "all" : f.dataset.f; return paint(); }
    if (c.closest("[data-showdone]")) { showDone = !showDone; return paint(); }
    if (c.closest("[data-carry]")) return carry();
    const o = c.closest("[data-open]"); if (o) { const t = rows.find((x) => x.id === o.dataset.open); if (t) dlg(t); }
  });
  new MutationObserver(() => { if (view.classList.contains("is-active")) load(); }).observe(view, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", () => { if (loaded && view.classList.contains("is-active")) paint(); });
  setInterval(() => { if (view.classList.contains("is-active") && !document.getElementById("bd-dlg")) load(); }, 60000);
  window.addEventListener("load", () => setTimeout(() => { if (view.classList.contains("is-active")) load(); }, 1200));
  window.BoardModule = { load };
})();
