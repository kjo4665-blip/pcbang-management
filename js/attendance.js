// 출퇴근: 직원 선택 → 출근/퇴근, 오늘 현황, 월 달력, 일별 근무시간 표, 엑셀/CSV 저장
(function () {
  const { $, esc } = window.UI;
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  let employees = [];
  let records = [];          // 전체 기록(시간순)
  let segs = [];             // 출근~퇴근 구간
  let calMonth = firstOfMonth(new Date());

  function firstOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const hm = (d) => `${pad(new Date(d).getHours())}:${pad(new Date(d).getMinutes())}`;
  const hoursOf = (s) => (s.outAt ? (new Date(s.outAt) - new Date(s.inAt)) / 3600000 : 0);
  const hmText = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${pad(m % 60)}`; };
  const round2 = (n) => Math.round(n * 100) / 100;
  const msg = (t) => { $("#attendance-msg").textContent = t; };
  const activeNames = () => employees.filter((e) => e.active).map((e) => e.name);

  // 직원별로 출근→퇴근 구간을 만든다. 퇴근이 없으면 근무중(outAt null).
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
  }

  function renderToday() {
    const today = ymd(new Date());
    const mine = segs.filter((s) => ymd(s.inAt) === today);
    const by = {};
    for (const s of mine) {
      const w = (by[s.name] ||= { first: s.inAt, open: false, h: 0 });
      if (new Date(s.inAt) < new Date(w.first)) w.first = s.inAt;
      if (!s.outAt) w.open = true;
      w.h += hoursOf(s);
    }
    const names = Object.keys(by);
    $("#att-today").innerHTML = names.length
      ? names.map((n) => {
          const w = by[n];
          return `<li><b>${esc(n)}</b> <span class="badge ${w.open ? "ok" : ""}">${w.open ? "근무중" : "퇴근"}</span> <span class="muted">첫 출근 ${hm(w.first)} · 누적 ${hmText(w.h)}</span></li>`;
        }).join("")
      : '<li class="muted">오늘 출근 기록이 없습니다.</li>';
  }

  function renderRecent() {
    const rows = records.slice(-30).reverse();
    $("#attendance-list").innerHTML = rows.length
      ? rows.map((l) => `<li><b>${esc(l.worker)}</b> · ${l.type === "in" ? "출근" : "퇴근"} · ${esc(new Date(l.at).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" }))}
          <button class="btn small" data-att-del="${l.id}">삭제</button></li>`).join("")
      : '<li class="muted">기록이 없습니다.</li>';
  }

  function monthInfo() {
    const y = calMonth.getFullYear(), m = calMonth.getMonth();
    return { y, m, days: new Date(y, m + 1, 0).getDate() };
  }

  function renderCalendar() {
    const { y, m, days } = monthInfo();
    $("#cal-title").textContent = `${y}년 ${m + 1}월`;
    const byDay = {};
    for (const s of segs) (byDay[ymd(s.inAt)] ||= []).push(s);
    let html = DOW.map((d, i) => `<div class="cal-h${i === 0 ? " sun" : i === 6 ? " sat" : ""}">${d}</div>`).join("");
    for (let i = 0; i < new Date(y, m, 1).getDay(); i++) html += '<div class="cal-cell empty"></div>';
    for (let d = 1; d <= days; d++) {
      const key = ymd(new Date(y, m, d));
      const items = (byDay[key] || []).slice().sort((a, b) => new Date(a.inAt) - new Date(b.inAt))
        .map((s) => `<div class="cal-item"><b>${esc(s.name)}</b> ${hm(s.inAt)}~${s.outAt ? hm(s.outAt) : "근무중"}</div>`).join("");
      html += `<div class="cal-cell"><div class="cal-day">${d}</div>${items}</div>`;
    }
    $("#cal-grid").innerHTML = html;
  }

  // 이번 달 일별·직원별 근무시간 (표와 엑셀이 같이 씀)
  function monthData() {
    const { y, m, days } = monthInfo();
    const inMonth = segs.filter((s) => { const d = new Date(s.inAt); return d.getFullYear() === y && d.getMonth() === m; });
    const names = [...activeNames(), ...new Set(inMonth.map((s) => s.name))].filter((n, i, a) => a.indexOf(n) === i);
    const hours = {}, open = {};
    for (const s of inMonth) {
      const k = ymd(s.inAt);
      (hours[k] ||= {})[s.name] = ((hours[k] || {})[s.name] || 0) + hoursOf(s);
      if (!s.outAt) (open[k] ||= {})[s.name] = true;
    }
    return { y, m, days, names, hours, open };
  }

  function renderTable() {
    const { y, m, days, names, hours, open } = monthData();
    const totals = names.map(() => 0);
    let head = `<thead><tr><th>날짜</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}<th>합계</th></tr></thead>`;
    let body = "";
    for (let d = 1; d <= days; d++) {
      const date = new Date(y, m, d), key = ymd(date), dow = date.getDay();
      let rowSum = 0;
      const cells = names.map((n, i) => {
        const h = (hours[key] || {})[n] || 0;
        totals[i] += h; rowSum += h;
        if (open[key] && open[key][n]) return `<td>근무중</td>`;
        return `<td>${h ? hmText(h) : "-"}</td>`;
      }).join("");
      body += `<tr><td class="${dow === 0 ? "sun" : dow === 6 ? "sat" : ""}">${m + 1}/${d} (${DOW[dow]})</td>${cells}<td><b>${rowSum ? hmText(rowSum) : "-"}</b></td></tr>`;
    }
    const grand = totals.reduce((a, b) => a + b, 0);
    const foot = `<tfoot><tr><td>월 합계</td>${totals.map((t) => `<td>${hmText(t)}</td>`).join("")}<td>${hmText(grand)}</td></tr></tfoot>`;
    $("#work-table").innerHTML = head + `<tbody>${body}</tbody>` + foot;
  }

  // 엑셀/CSV 공통 표 (시간은 소수 시간으로 저장해 합계 계산이 가능하게)
  function exportRows() {
    const { y, m, days, names, hours } = monthData();
    const rows = [["날짜", "요일", ...names.map((n) => n + " (시간)"), "합계 (시간)"]];
    const totals = names.map(() => 0);
    for (let d = 1; d <= days; d++) {
      const date = new Date(y, m, d), key = ymd(date);
      let sum = 0;
      const vals = names.map((n, i) => { const h = (hours[key] || {})[n] || 0; totals[i] += h; sum += h; return round2(h); });
      rows.push([key, DOW[date.getDay()], ...vals, round2(sum)]);
    }
    rows.push(["월 합계", "", ...totals.map(round2), round2(totals.reduce((a, b) => a + b, 0))]);
    return { rows, file: `근무기록_${y}-${pad(m + 1)}` };
  }

  function saveExcel() {
    if (!window.XLSX) return ($("#work-msg").textContent = "엑셀 도구를 불러오지 못했습니다. 새로고침 후 다시 시도하세요.");
    const { rows, file } = exportRows();
    const ws = window.XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = rows[0].map((_, i) => ({ wch: i < 2 ? 12 : 14 }));
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, "근무시간");
    window.XLSX.writeFile(wb, file + ".xlsx");
    $("#work-msg").textContent = `${file}.xlsx 저장 완료`;
  }

  // 구글 시트는 로그인 연동 없이 CSV로 저장합니다. 드라이브에 올리면 구글 시트로 열 수 있습니다.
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
    renderToday();
    renderRecent();
    renderCalendar();
    renderTable();
    renderStaff();
  }

  async function record(type) {
    const worker = $("#worker-select").value;
    if (!worker) return msg("직원을 먼저 등록하고 선택하세요 (직원 탭).");
    try {
      await window.Store.insert("attendance", { worker, type, at: new Date().toISOString() });
      msg(`${worker}님 ${type === "in" ? "출근" : "퇴근"} 기록 완료 (${new Date().toLocaleTimeString("ko-KR")})`);
      await render();
    } catch (e) { msg("저장 실패: " + e.message); }
  }

  // ---- 직원 관리 (직원 탭) ----
  function renderStaff() {
    $("#emp-list").innerHTML = employees.length
      ? employees.map((e) => `<li class="prod"><span><b>${esc(e.name)}</b> ${e.active ? '<span class="badge ok">재직</span>' : '<span class="badge">퇴사</span>'}</span>
          <span class="prod-actions"><button class="btn small" data-emp-toggle="${e.id}">${e.active ? "퇴사 처리" : "재직 복구"}</button>
          <button class="btn small" data-emp-del="${e.id}">삭제</button></span></li>`).join("")
      : '<li class="muted">등록된 직원이 없습니다.</li>';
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
      if (t.dataset.empDel) {
        const emp = employees.find((x) => x.id === t.dataset.empDel);
        if (!confirm(`${emp.name} 직원을 삭제할까요? 출퇴근 기록은 남습니다. (퇴사 처리만 하려면 취소)`)) return;
        await window.Store.remove("employees", emp.id);
      }
    } catch (err) { return setEmpMsg("처리 실패: " + err.message); }
    if (t.dataset.empToggle || t.dataset.empDel) await render();
  });

  // ---- 이벤트 연결 ----
  $("#btn-in").addEventListener("click", () => record("in"));
  $("#btn-out").addEventListener("click", () => record("out"));
  $("#attendance-list").addEventListener("click", async (e) => {
    const id = e.target.dataset.attDel;
    if (!id || !confirm("이 기록을 삭제할까요?")) return;
    try { await window.Store.remove("attendance", id); } catch (err) { return msg("삭제 실패: " + err.message); }
    await render();
  });
  $("#cal-prev").addEventListener("click", () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCalendar(); renderTable(); });
  $("#cal-next").addEventListener("click", () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCalendar(); renderTable(); });
  $("#btn-xlsx").addEventListener("click", saveExcel);
  $("#btn-gsheet").addEventListener("click", saveCsv);

  window.AttendanceModule = { render };
})();
