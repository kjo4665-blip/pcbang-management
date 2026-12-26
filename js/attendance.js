// 출퇴근: 직원 선택 → 출근/퇴근, 현재 근무 중, 직원별 색 달력, 직원×날짜 근무시간 표, 엑셀/CSV 저장
(function () {
  const { $, esc } = window.UI;
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  const COLORS = ["#6d4fd6", "#e0457b", "#e8741c", "#1fa37a", "#1ea7b8", "#3b6fd1", "#b38f00", "#c040c9", "#5b8c2a", "#8a5a3c"];

  let employees = [];
  let records = [];
  let segs = [];
  let calMonth = firstOfMonth(new Date());
  let calFilter = "";

  function firstOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const hm = (d) => `${pad(new Date(d).getHours())}:${pad(new Date(d).getMinutes())}`;
  const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
  const floor10 = (min) => Math.floor(min / 10) * 10;          // 10분 단위 내림
  const hmText = (min) => `${Math.floor(min / 60)}:${pad(min % 60)}`;
  const round2 = (n) => Math.round(n * 100) / 100;
  const msg = (t) => { $("#attendance-msg").textContent = t; };
  const activeNames = () => employees.filter((e) => e.active).map((e) => e.name);
  const colorOf = (name) => {
    const i = employees.findIndex((e) => e.name === name);
    return COLORS[(i < 0 ? 0 : i) % COLORS.length];
  };
  const monthInfo = () => ({ y: calMonth.getFullYear(), m: calMonth.getMonth(), days: new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate() });

  // 출근~퇴근 구간 만들기. 퇴근이 없으면 근무중(outAt null)
  function buildSegments(list) {
    const by = {};
    for (const r of list) (by[r.worker] ||= []).push(r);
    const out = [];
    for (const [name, rs] of Object.entries(by)) {
      let open = null;
      for (const r of rs) {
        if (r.type === "in") {
          if (open) out.push({ name, inAt: open, outAt: null });
          open = r.at;
        } else if (open) {
          out.push({ name, inAt: open, outAt: r.at });
          open = null;
        }
      }
      if (open) out.push({ name, inAt: open, outAt: null });
    }
    return out;
  }

  // 자정을 넘는 근무는 날짜별로 나눈다
  function dayParts(s) {
    if (!s.outAt) return [];
    const parts = [];
    let a = new Date(s.inAt);
    const b = new Date(s.outAt);
    while (a < b) {
      const next = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1);
      const end = b < next ? b : next;
      parts.push({ key: ymd(a), min: (end - a) / 60000 });
      a = end;
    }
    return parts;
  }

  // 이번 달 집계: mins[직원][날짜] (완료 기록만), open[직원][날짜] (근무중)
  function monthAgg() {
    const { y, m, days } = monthInfo();
    const prefix = `${y}-${pad(m + 1)}-`;
    const mins = {}, open = {};
    for (const s of segs) {
      if (!s.outAt) {
        const k = ymd(s.inAt);
        if (k.startsWith(prefix)) (open[s.name] ||= {})[k] = true;
        continue;
      }
      for (const p of dayParts(s)) {
        if (!p.key.startsWith(prefix)) continue;
        const row = (mins[s.name] ||= {});
        row[p.key] = (row[p.key] || 0) + p.min;
      }
    }
    const names = [...new Set([...activeNames(), ...Object.keys(mins), ...Object.keys(open)])];
    return { y, m, days, names, mins, open };
  }

  const cellMin = (agg, name, key) => floor10((agg.mins[name] && agg.mins[name][key]) || 0);

  async function load() {
    employees = await Store.list("employees", { order: "name", ascending: true });
    records = await Store.list("attendance", { order: "at", ascending: true, limit: 5000 });
    segs = buildSegments(records);
    const sel = $("#worker-select");
    const names = activeNames();
    const keep = sel.value;
    sel.innerHTML = names.length
      ? names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("")
      : '<option value="">직원을 먼저 등록하세요 (직원 탭)</option>';
    if (names.includes(keep)) sel.value = keep;
    const aw = $("#aa-worker"); if (aw) { const k2 = aw.value; aw.innerHTML = sel.innerHTML; if (names.includes(k2)) aw.value = k2; }
  }

  function renderNow() {
    const open = segs.filter((s) => !s.outAt).sort((a, b) => new Date(a.inAt) - new Date(b.inAt));
    $("#att-now").innerHTML = open.length
      ? open.map((s) => `<li><span class="emp-chip" style="--c:${colorOf(s.name)}">${esc(s.name)}</span> 출근 ${esc(new Date(s.inAt).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" }))}</li>`).join("")
      : '<li class="muted">현재 근무 중인 직원이 없습니다.</li>';
  }

  function renderRecent() {
    const rows = records.slice(-30).reverse();
    $("#attendance-list").innerHTML = rows.length
      ? rows.map((l) => `<li><b>${esc(l.worker)}</b> · ${l.type === "in" ? "출근" : "퇴근"} · ${esc(new Date(l.at).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" }))}
          <button class="btn small" data-att-edit="${l.id}">시간 수정</button> <button class="btn small" data-att-del="${l.id}">삭제</button></li>`).join("")
      : '<li class="muted">기록이 없습니다.</li>';
  }

  let calView = "";
  function renderCalendar() {
    const { y, m, days } = monthInfo();
    $("#cal-title").textContent = `${y}년 ${m + 1}월`;
    $("#cal-filter").innerHTML = `<option value="">전체 직원</option>` +
      employees.map((e) => `<option value="${esc(e.name)}" ${calFilter === e.name ? "selected" : ""}>${esc(e.name)}${e.active ? "" : " (퇴사)"}</option>`).join("");
    $("#cal-legend").innerHTML = employees.map((e) => `<span class="emp-chip" style="--c:${colorOf(e.name)}">${esc(e.name)}</span>`).join("");

    const byDay = {};
    for (const s of segs) {
      if (calFilter && s.name !== calFilter) continue;
      (byDay[ymd(s.inAt)] ||= []).push(s);
    }
    const today = ymd(new Date());
    let html = DOW.map((d, i) => `<div class="cal-h${i === 0 ? " sun" : i === 6 ? " sat" : ""}">${d}</div>`).join("");
    for (let i = 0; i < new Date(y, m, 1).getDay(); i++) html += '<div class="cal-cell empty"></div>';
    for (let d = 1; d <= days; d++) {
      const date = new Date(y, m, d), key = ymd(date);
      const items = (byDay[key] || []).slice().sort((a, b) => new Date(a.inAt) - new Date(b.inAt))
        .map((s) => `<div class="cal-item" style="--c:${colorOf(s.name)}"><b>${esc(s.name)}</b> ${hm(s.inAt)}~${s.outAt ? hm(s.outAt) : '<span class="wk-pill sm">근무중</span>'}</div>`).join("");
      html += `<div class="cal-cell${key === today ? " today" : ""}"><div class="cal-day${date.getDay() === 0 ? " sun" : date.getDay() === 6 ? " sat" : ""}">${d}</div>${items}</div>`;
    }
    const g = $("#cal-grid"), phone = !!(window.matchMedia && window.matchMedia("(max-width: 700px)").matches);
    let sw = $("#cal-vsw");
    if (phone && !sw && g) { g.insertAdjacentHTML("beforebegin", '<div id="cal-vsw" class="cal-vsw"><button type="button" data-cv="grid">달력</button><button type="button" data-cv="list">목록</button></div>'); sw = $("#cal-vsw"); sw.addEventListener("click", (e) => { const b = e.target.closest("[data-cv]"); if (!b) return; calView = b.dataset.cv; renderCalendar(); }); }
    if (sw) { sw.hidden = !phone; sw.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.cv === (calView || "list"))); }
    if (phone && (calView || "list") === "list") {
      let lh = "";
      for (let d = 1; d <= days; d++) {
        const date = new Date(y, m, d), key = ymd(date), dow = date.getDay();
        const its = (byDay[key] || []).slice().sort((a, b) => new Date(a.inAt) - new Date(b.inAt));
        const chips = its.length ? its.map((s) => `<span class="cl-chip" style="--c:${colorOf(s.name)}">${esc(s.name)}<small>${hm(s.inAt)}~${s.outAt ? hm(s.outAt) : "근무중"}</small></span>`).join("") : '<span class="cl-no">·</span>';
        lh += `<div class="cl-row${key === today ? " today" : ""}${its.length ? "" : " off"}"><div class="cl-d${dow === 0 ? " sun" : dow === 6 ? " sat" : ""}">${d}<small>${key === today ? "오늘" : DOW[dow]}</small></div><div class="cl-ch">${chips}</div></div>`;
      }
      g.classList.add("cal-list"); g.innerHTML = lh;
    } else { if (g) g.classList.remove("cal-list"); g.innerHTML = html; }
  }

  function renderTable() {
    const agg = monthAgg();
    const { y, m, days } = agg;
    const names = calFilter ? agg.names.filter((n) => n === calFilter) : agg.names;
    const dayTot = {}, dayCnt = {};
    let grand = 0, workedDays = new Set(), people = new Set();

    const head = `<thead><tr><th class="lbl">직원</th>${range(days).map((d) => {
      const dow = new Date(y, m, d).getDay();
      return `<th class="${dow === 0 ? "sun" : dow === 6 ? "sat" : ""}">${d}<br><small>${DOW[dow]}</small></th>`;
    }).join("")}<th>합계</th></tr></thead>`;

    const body = names.map((n) => {
      let rowSum = 0;
      const cells = range(days).map((d) => {
        const key = ymd(new Date(y, m, d));
        if (agg.open[n] && agg.open[n][key]) return `<td class="open"><span class="wk-pill">● 근무중</span></td>`;
        const v = cellMin(agg, n, key);
        rowSum += v;
        dayTot[d] = (dayTot[d] || 0) + v;
        if (v > 0) { dayCnt[d] = (dayCnt[d] || 0) + 1; workedDays.add(key); people.add(n); }
        // 그날 이 직원의 출근~퇴근 시각을 같이 보여줌 (10분 미만이면 실제 분 표시)
        const ss = segs.filter((x) => x.name === n && x.outAt && ymd(x.inAt) === key);
        if (!ss.length) return `<td>${v ? hmText(v) : "-"}</td>`;
        const raw = Math.round(ss.reduce((a, x) => a + (new Date(x.outAt) - new Date(x.inAt)) / 60000, 0));
        const times = ss.map((x) => `${hm(x.inAt)}~${hm(x.outAt)}`).join("<br>");
        return `<td class="wk-seg"><small>${times}</small><br><b>${v ? hmText(v) : raw + "분"}</b></td>`;
      }).join("");
      grand += rowSum;
      return `<tr><th class="lbl"><span class="emp-chip" style="--c:${colorOf(n)}">${esc(n)}</span></th>${cells}<td><b>${rowSum ? hmText(rowSum) : "-"}</b></td></tr>`;
    }).join("");

    const totRow = `<tr class="sumrow"><th class="lbl">일별 총 근무시간</th>${range(days).map((d) => `<td>${dayTot[d] ? hmText(dayTot[d]) : "-"}</td>`).join("")}<td><b>${grand ? hmText(grand) : "-"}</b></td></tr>`;
    const cntRow = `<tr class="sumrow"><th class="lbl">일별 근무 인원</th>${range(days).map((d) => `<td>${dayCnt[d] || 0}명</td>`).join("")}<td></td></tr>`;
    $("#work-table").innerHTML = head + `<tbody>${body || '<tr><td class="muted">기록이 없습니다.</td></tr>'}${totRow}${cntRow}</tbody>`;
    // 폰: 표를 돌려서 날짜를 세로로, 직원을 가로로 보여준다 (한눈에 보이게)
    const wt = $("#work-table");
    if (wt) wt.classList.toggle("wt-rot", !!(window.matchMedia && window.matchMedia("(max-width: 700px)").matches));
    if (wt && wt.classList.contains("wt-rot") && names.length) {
      const colTot = {}, today = ymd(new Date());
      const rh = `<thead><tr><th class="lbl">날짜</th>${names.map((n) => `<th><span class="emp-chip" style="--c:${colorOf(n)}">${esc(n)}</span></th>`).join("")}<th>합계</th></tr></thead>`;
      const rb = range(days).map((d) => {
        const date = new Date(y, m, d), dow = date.getDay(), key = ymd(date);
        let dsum = 0;
        const tds = names.map((n) => {
          if (agg.open[n] && agg.open[n][key]) return `<td class="open"><span class="wk-pill sm">● 근무중</span></td>`;
          const v = cellMin(agg, n, key); dsum += v; colTot[n] = (colTot[n] || 0) + v;
          const ss = segs.filter((x) => x.name === n && x.outAt && ymd(x.inAt) === key);
          if (!ss.length) return `<td class="no">${v ? hmText(v) : "·"}</td>`;
          const raw = Math.round(ss.reduce((a2, x) => a2 + (new Date(x.outAt) - new Date(x.inAt)) / 60000, 0));
          return `<td class="wk-seg"><small>${ss.map((x) => `${hm(x.inAt)}~${hm(x.outAt)}`).join("<br>")}</small><br><b>${v ? hmText(v) : raw + "분"}</b></td>`;
        }).join("");
        return `<tr class="${key === today ? "is-today" : ""}"><th class="lbl ${dow === 0 ? "sun" : dow === 6 ? "sat" : ""}">${d}<small>${DOW[dow]}</small></th>${tds}<td><b>${dsum ? hmText(dsum) : "-"}</b></td></tr>`;
      }).join("");
      const rt = `<tr class="sumrow"><th class="lbl">합계</th>${names.map((n) => `<td><b>${colTot[n] ? hmText(colTot[n]) : "-"}</b></td>`).join("")}<td><b>${grand ? hmText(grand) : "-"}</b></td></tr>`;
      wt.innerHTML = rh + `<tbody>${rb}${rt}</tbody>`;
    }

    // 이번 달 근무 내역 목록 (직원 · 날짜 · 출근~퇴근 · 근무시간)
    const { y: yy, m: mm } = agg, pre = `${yy}-${pad(mm + 1)}-`;
    const lst = segs.filter((x) => ymd(x.inAt).startsWith(pre) && (!calFilter || x.name === calFilter)).sort((a, b) => new Date(b.inAt) - new Date(a.inAt));
    const box = $("#seg-list");
    if (box) box.innerHTML = lst.length ? lst.map((x) => {
      const d = new Date(x.inAt), mins = x.outAt ? Math.round((new Date(x.outAt) - d) / 60000) : 0;
      const dur = !x.outAt ? "근무중" : mins >= 60 ? `${Math.floor(mins / 60)}시간 ${mins % 60}분` : `${mins}분`;
      return `<li><span class="emp-chip" style="--c:${colorOf(x.name)}">${esc(x.name)}</span> ${d.getMonth() + 1}/${d.getDate()}(${DOW[d.getDay()]}) <b>${hm(x.inAt)}</b> 출근 → <b>${x.outAt ? hm(x.outAt) : "-"}</b> 퇴근 · <b>${dur}</b></li>`;
    }).join("") : '<li class="muted">이번 달 근무 기록이 없습니다.</li>';

    const activeDays = workedDays.size;
    $("#sum-title").textContent = `${y}년 ${m + 1}월 근무 기록`;
    $("#sum-people").textContent = `${people.size}명`;
    $("#sum-total").textContent = hmText(grand) + " (시간)";
    $("#sum-avg").textContent = activeDays ? hmText(Math.round(grand / activeDays)) : "0:00";
  }

  // 엑셀/CSV 공통 표 (시간은 소수 시간으로 저장해 엑셀에서 계산 가능)
  function exportRows() {
    const agg = monthAgg();
    const { y, m, days, names } = agg;
    const rows = [["날짜", "요일", ...names.map((n) => n + " (시간)"), "합계 (시간)"]];
    const totals = names.map(() => 0);
    for (let d = 1; d <= days; d++) {
      const date = new Date(y, m, d), key = ymd(date);
      let sum = 0;
      const vals = names.map((n, i) => { const v = cellMin(agg, n, key); totals[i] += v; sum += v; return round2(v / 60); });
      rows.push([key, DOW[date.getDay()], ...vals, round2(sum / 60)]);
    }
    const all = totals.reduce((a, b) => a + b, 0);
    rows.push(["월 합계", "", ...totals.map((t) => round2(t / 60)), round2(all / 60)]);
    return { rows, file: `근무기록_${y}-${pad(m + 1)}` };
  }

  async function saveExcel() {
    let XLSX; try { XLSX = await window.Common.loadXLSX(); } catch (e) { return ($("#work-msg").textContent = e.message); }
    const { rows, file } = exportRows();
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = rows[0].map((_, i) => ({ wch: i < 2 ? 12 : 14 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "근무시간");
    XLSX.writeFile(wb, file + ".xlsx");
    $("#work-msg").textContent = `${file}.xlsx 저장 완료`;
  }

  // 구글 시트는 로그인 연동 없이 CSV로 저장합니다. 드라이브에 올린 뒤 Google 스프레드시트로 열면 됩니다.
  function saveCsv() {
    const { rows, file } = exportRows();
    const text = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
    $("#work-msg").textContent = `${file}.csv 저장 완료 · 구글 드라이브에 올린 뒤 "Google 스프레드시트로 열기"를 누르면 구글 시트가 됩니다.`;
  }

  async function render() {
    try { await load(); } catch (e) { return msg("불러오기 실패: " + e.message); }
    renderNow();
    renderCalendar();
    renderTable();
    renderRecent();
    renderStaff();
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
  // 출근/퇴근을 누른 뒤 가운데에 크게 뜨는 결과 팝업 (몇 초 뒤 저절로 닫힘, 눌러도 닫힘)
  let popTimer = null;
  function punchPop(kind, title, sub, ms, extra) {
    let d = document.getElementById("punch-pop");
    if (!d) { d = document.createElement("dialog"); d.id = "punch-pop"; d.className = "punch-pop"; d.addEventListener("click", () => d.close()); document.body.appendChild(d); }
    const ic = { in: "🟢", out: "🔵", dup: "⚠️", no: "⚠️", err: "❌" }[kind] || "ℹ️";
    d.dataset.kind = kind;
    d.innerHTML = `<div class="pp-ic">${ic}</div><div class="pp-t">${esc(title)}</div>${sub ? `<div class="pp-s">${esc(sub)}</div>` : ""}${extra ? `<div class="pp-x">${esc(extra)}</div>` : ""}<button type="button" class="btn primary pp-ok">확인</button>`;
    d.querySelector(".pp-ok").addEventListener("click", (e) => { e.stopPropagation(); d.close(); });
    try { if (!d.open) d.showModal(); } catch (e) { d.setAttribute("open", ""); }
    clearTimeout(popTimer); popTimer = setTimeout(() => { try { d.close(); } catch (e) {} }, ms || 4000);
  }
  let recording = false;
  async function record(type) {
    if (recording) return; recording = true; setTimeout(() => (recording = false), 1500); // 연타 방지
    const worker = $("#worker-select").value;
    const label = type === "in" ? "출근" : "퇴근";
    if (!worker) return msg("직원을 먼저 등록하고 선택하세요 (직원 탭).");
    try {
      // 이미 같은 기록이 마지막이면 막기 (출근 후엔 퇴근만, 퇴근 후엔 출근만)
      const recs = (await window.Store.list("attendance", { order: "at", ascending: false, limit: 300 })).filter((a) => a.worker === worker);
      const last = recs[0];
      if (last && last.type === type) return punchPop("dup", `${worker}님은 이미 ${label}하였습니다`, new Date(last.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }) + "에 " + label + " 기록이 있어요", 4500), warnBeep(`${worker}님이 이미 ${label}하였습니다`), msg(`⚠️ ${worker}님은 이미 ${label}하였습니다. (${new Date(last.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })})`);
      if (!last && type === "out") return punchPop("no", `${worker}님의 출근 기록이 없습니다`, "먼저 출근을 눌러 주세요", 4500), warnBeep(`${worker}님은 출근 기록이 없습니다. 먼저 출근해 주세요`), msg(`⚠️ ${worker}님의 출근 기록이 없습니다. 먼저 출근을 눌러 주세요.`);
    } catch (e) { /* 확인 실패 시 그대로 진행 */ }
    try {
      const r = await window.Punch.send(worker, type);
      if (!r.ok) return punchPop("err", "저장하지 못했어요", r.error || "다시 한 번 눌러 주세요", 5000), warnBeep(r.error), msg("⚠️ " + (r.error || "저장 실패"));
      punchPop(type, `${worker}님 ${label}하였습니다`, new Date().toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" }), type === "in" ? 2400 : 6000, type === "out" ? "🗑️ 아 맞다! 쓰레기 버려주세요" : "");
      msg(`${worker}님 ${type === "in" ? "출근" : "퇴근"} 기록 완료 (${new Date().toLocaleTimeString("ko-KR")})`);
      warnBeep(type === "in" ? `${worker}님이 출근하셨습니다` : `${worker}님이 퇴근합니다`, true);
      if (type === "in" && window.NoticeGate) setTimeout(() => window.NoticeGate.run(worker), 2500);   // 출근 인사 음성 뒤에 공지 확인
      await render();
    } catch (e) { msg("저장 실패: " + e.message); }
  }

  // ---- 직원 관리 (직원 탭) ----
  function renderStaff() {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const dd = (d) => Math.round((new Date(d + "T00:00:00") - today) / 864e5);
    $("#emp-list").innerHTML = employees.length
      ? employees.map((e) => {
          let hb = '<span class="stf-tag mute">보건증 미등록</span>';
          if (e.health_expiry) { const n = dd(e.health_expiry); hb = n < 0 ? `<span class="stf-tag bad">보건증 만료 D+${-n}</span>` : n <= 30 ? `<span class="stf-tag warn">보건증 D-${n}</span>` : `<span class="stf-tag good">보건증 D-${n}</span>`; }
          const hd = e.hire_date ? `<span class="stf-tag">입사 D+${-dd(e.hire_date)}</span>` : '<span class="stf-tag mute">입사일 미등록</span>';
          const nf = Object.values(e.files || {}).reduce((a, v) => a + (v || []).length, 0);
          return `<li class="stf-row ${e.active ? "" : "off"}"><span class="stf-av" style="--c:${colorOf(e.name)}">${esc(e.name.slice(0, 1))}</span>
          <span class="stf-who"><b>${esc(e.name)}</b> ${e.active ? '<span class="stf-tag good">재직</span>' : '<span class="stf-tag mute">퇴사</span>'}
            <span class="stf-meta">${hd} ${hb} <span class="stf-tag ${nf ? "" : "mute"}">📎 서류 ${nf}</span> ${e.phone ? '<span class="muted">' + esc(e.phone) + "</span>" : ""}</span></span>
          <span class="prod-actions"><button class="btn small primary" data-emp-open="${e.id}">📂 상세</button><button class="btn small" data-emp-toggle="${e.id}">${e.active ? "퇴사 처리" : "재직 복구"}</button>
          <button class="btn small" data-emp-del="${e.id}">삭제</button></span></li>`;
        }).join("")
      : '<li class="muted" style="padding:14px">등록된 직원이 없습니다.</li>';
    document.dispatchEvent(new CustomEvent("staff:rendered"));
  }
  const setEmpMsg = (t) => { $("#emp-msg").textContent = t; };

  $("#btn-emp-add").addEventListener("click", async () => {
    const name = $("#emp-name").value.trim();
    if (!name) return setEmpMsg("직원 이름을 입력해 주세요.");
    try {
      await window.Store.insert("employees", { name, active: true });
      $("#emp-name").value = "";
      setEmpMsg(`${name} 등록 완료`);
    } catch (e) { return setEmpMsg("등록 실패: 같은 이름이 있는지 확인하세요. (" + e.message + ")"); }
    await render();
  });

  $("#emp-list").addEventListener("click", async (e) => {
    const t = e.target;
    try {
      if (t.dataset.empToggle) {
        const emp = employees.find((x) => x.id === t.dataset.empToggle);
        await window.Store.update("employees", emp.id, { active: !emp.active });
      }
      if (t.dataset.empEdit) {
        const emp = employees.find((x) => x.id === t.dataset.empEdit);
        const phone = prompt("연락처", emp.phone || ""); if (phone === null) return;
        const hire = prompt("입사일 (예: 2026-11-09)", emp.hire_date || ""); if (hire === null) return;
        const notes = prompt("메모", emp.notes || ""); if (notes === null) return;
        await window.Store.update("employees", emp.id, { phone: phone.trim(), hire_date: hire.trim(), notes: notes.trim() });
      }
      if (t.dataset.empDel) {
        const emp = employees.find((x) => x.id === t.dataset.empDel);
        if (!confirm(`${emp.name} 직원을 삭제할까요? 출퇴근 기록은 남습니다. (퇴사 처리만 하려면 취소)`)) return;
        await window.Store.remove("employees", emp.id);
      }
    } catch (err) { return setEmpMsg("처리 실패: " + err.message); }
    if (t.dataset.empToggle || t.dataset.empDel || t.dataset.empEdit) await render();
  });

  // 관리자: 출근/퇴근 시간을 직접 정해서 기록 추가
  $("#aa-save").addEventListener("click", async () => {
    const am = (t) => { $("#aa-msg").textContent = t; };
    const worker = $("#aa-worker").value, vi = $("#aa-in").value, vo = $("#aa-out").value;
    if (!worker) return am("직원을 선택해 주세요.");
    if (!vi && !vo) return am("출근 또는 퇴근 시간을 입력해 주세요.");
    const di = vi ? new Date(vi) : null, dout = vo ? new Date(vo) : null;
    if ((di && isNaN(di)) || (dout && isNaN(dout))) return am("시간 형식이 맞지 않습니다.");
    if (di && dout && dout <= di) return am("퇴근 시간이 출근 시간보다 늦어야 합니다.");
    const fmt = (d) => d.toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
    if (!confirm(`${worker}\n${di ? "출근 " + fmt(di) : ""}${di && dout ? "\n" : ""}${dout ? "퇴근 " + fmt(dout) : ""}\n\n이대로 기록할까요?`)) return;
    try {
      if (di) await window.Store.insert("attendance", { worker, type: "in", at: di.toISOString() });
      if (dout) await window.Store.insert("attendance", { worker, type: "out", at: dout.toISOString() });
    } catch (err) { return am("저장 실패: " + err.message); }
    $("#aa-in").value = ""; $("#aa-out").value = ""; am(`✅ ${worker} 기록을 추가했습니다.`);
    await render();
  });

  // ---- 이벤트 연결 ----
  $("#btn-in").addEventListener("click", () => record("in"));
  $("#btn-out").addEventListener("click", () => record("out"));
  $("#attendance-list").addEventListener("click", async (e) => {
    const eid = e.target.dataset.attEdit;
    if (eid) {
      const r = records.find((x) => x.id === eid);
      const cur = `${ymd(r.at)} ${hm(r.at)}`;
      const v = prompt(`${r.worker} ${r.type === "in" ? "출근" : "퇴근"} 시간 수정 (예: 2026-12-05 14:30)`, cur);
      if (!v || v === cur) return;
      const d = new Date(v.replace(" ", "T"));
      if (isNaN(d)) return msg("시간 형식이 맞지 않습니다. 예: 2026-12-05 14:30");
      try { await window.Store.update("attendance", eid, { at: d.toISOString() }); } catch (err) { return msg("수정 실패: " + err.message); }
      return render();
    }
    const id = e.target.dataset.attDel;
    if (!id || !confirm("이 기록을 삭제할까요?")) return;
    try { await window.Store.remove("attendance", id); } catch (err) { return msg("삭제 실패: " + err.message); }
    await render();
  });
  const moveMonth = (delta) => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + delta, 1); renderCalendar(); renderTable(); };
  $("#cal-prev").addEventListener("click", () => moveMonth(-1));
  $("#cal-next").addEventListener("click", () => moveMonth(1));
  $("#cal-this").addEventListener("click", () => { calMonth = firstOfMonth(new Date()); renderCalendar(); renderTable(); });
  $("#cal-filter").addEventListener("change", (e) => { calFilter = e.target.value; renderCalendar(); renderTable(); });
  $("#btn-xlsx").addEventListener("click", saveExcel);
  $("#btn-gsheet").addEventListener("click", saveCsv);

  window.AttendanceModule = { render };
})();
