// ★ 오늘 꼭 할 것: 관리자가 할 일·날짜·직원을 적으면 업무리스트 맨 위와 홈 맨 위에 빨간 별표로 뜹니다.
// 저장: checklist_tasks(shift='must', due_date, assignees) · 완료: checklist_checks(biz_date=due_date, shift='must')
// 폰 직원은 본인 것 + 전체만, PC·관리자는 모두(이름 표시). 안 한 일은 날짜가 지나도 남습니다.
(function () {
  const { $, esc } = window.UI;
  const view = $("#view-checklist"), home = $("#view-home");
  if (!view || !home) return;
  const sb = () => window.Store.client();
  const ymd = (d) => d.toLocaleDateString("sv-SE");
  const today = () => ymd(new Date());
  const md = (s) => `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일`;
  const hm = (at) => new Date(at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
  const who = (t) => (t.assignees && t.assignees.length ? t.assignees.map((a) => a.name).join(", ") : "전체");
  let items = [], checks = {}, emps = [], week = null, weekKey = "", slotNames = null, picked = new Set();

  const main = view.querySelector(".card");
  main.querySelector(".card-head").insertAdjacentHTML("afterend",
    '<button id="must-open" class="btn small must-open" type="button">★ 오늘 꼭 할 것 적기</button><div id="must-box" class="must-box" hidden></div>');
  main.insertAdjacentHTML("afterend", `<div class="card" id="must-edit" hidden>
    <div class="card-head"><h2>★ 오늘 꼭 할 것</h2><button id="must-close" class="btn small" type="button">닫기</button></div>
    <label class="must-l">할 일</label><input id="must-title" maxlength="80" placeholder="예: 에어컨 필터 청소하기" />
    <label class="must-l">날짜</label><input id="must-date" type="date" />
    <label class="must-l">누가 할까요</label><div class="chips" id="must-who"></div>
    <button id="must-add" class="btn primary must-add" type="button">추가하기</button><p id="must-msg" class="muted"></p>
    <h3>등록된 것</h3><ul id="must-list" class="list"></ul></div>`);
  home.parentElement.insertAdjacentHTML("afterbegin", '<div id="must-home" class="card must-box" hidden></div>');   // 화면들 위에 둬서 로그인 뒤 첫 화면이 어디든 보이게
  const isStaff = () => !!(window.Staff && window.Staff.id !== "admin");   // 폰에서 이름으로 로그인한 직원 (적기 버튼 없음)
  let loadErr = "";
  // 홈·재고(잠긴 폰의 첫 화면)·매장이 정한 첫 화면에서만 위에 보입니다. 업무리스트에는 체크 칸이 따로 있어요.
  function placeHome() {
    let start = "home"; try { start = localStorage.getItem("pcb_starttab") || "home"; } catch (e) {}
    const cur = document.querySelector("main > .view.is-active"), tab = cur ? cur.id.replace("view-", "") : "home";
    const h = $("#must-home");
    h.hidden = !h.innerHTML || tab === "checklist" || !(tab === "home" || tab === "stock" || tab === start);
    $("#must-open").hidden = isStaff();
  }
  const watch = new MutationObserver(placeHome);
  home.parentElement.querySelectorAll(":scope > .view").forEach((v) => watch.observe(v, { attributes: true, attributeFilter: ["class"] }));

  async function load() {
    const ses = window.Store && (await window.Store.session()); if (!ses) { items = []; checks = {}; return; }
    const { data, error } = await sb().from("checklist_tasks").select("id,title,due_date,assignees").eq("shift", "must").eq("active", true)
      .order("due_date", { ascending: false }).limit(300);
    if (error) throw error;
    items = (data || []).reverse(); checks = {};
    if (items.length) {
      const r = await sb().from("checklist_checks").select("task_id,done,actor,at").eq("shift", "must").in("task_id", items.map((t) => t.id));
      if (r.error) throw r.error;
      (r.data || []).forEach((c) => { checks[c.task_id] = c; });
    }
  }
  // 직원 화면에 보일 것: 안 한 것(오늘까지) + 오늘 날짜이거나 오늘 끝낸 것
  function mine() {
    const s = window.Staff, t0 = today();
    return items.filter((t) => {
      if (s && s.id !== "admin" && t.assignees && t.assignees.length && !t.assignees.some((a) => a.id === s.id)) return false;
      const c = checks[t.id];
      return c && c.done ? t.due_date === t0 || ymd(new Date(c.at)) === t0 : t.due_date <= t0;
    });
  }
  const sub = (t) => {
    const c = checks[t.id], s = window.Staff, names = s && s.id !== "admin" ? "" : who(t);
    return [t.due_date < today() ? md(t.due_date) : "오늘", names, c && c.done ? `✔ ${c.actor || ""} ${hm(c.at)}` : ""].filter(Boolean).join(" · ");
  };
  function paint() {
    const list = mine(), done = list.filter((t) => checks[t.id] && checks[t.id].done).length;
    const box = $("#must-box"); box.hidden = !list.length;
    box.innerHTML = list.length ? `<h3>★ 오늘 꼭 할 것 <em>${done} / ${list.length} 완료</em></h3><ul class="list">` + list.map((t) => {
      const ok = checks[t.id] && checks[t.id].done;
      return `<li class="ck-item must-item${ok ? " is-done" : ""}"><label><input type="checkbox" data-must="${esc(t.id)}" ${ok ? "checked" : ""} /><span><b>★ ${esc(t.title)}</b><br /><span class="muted">${esc(sub(t))}</span></span></label></li>`;
    }).join("") + "</ul>" : "";
    const todo = list.filter((t) => !(checks[t.id] && checks[t.id].done)), h = $("#must-home");
    const ic = '<svg class="mh-ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="m9 14 2 2 4-4"/></svg>';
    h.innerHTML = todo.length ? `<h3>${ic}<span>오늘 꼭 할 것</span> <em>${todo.length}개</em></h3>` + list.map((t) => { const ok = checks[t.id] && checks[t.id].done;
        return `<label class="mh-item${ok ? " is-done" : ""}"><input type="checkbox" data-must="${esc(t.id)}" ${ok ? "checked" : ""} /><span class="mh-t"><b>${esc(t.title)}</b><span class="muted">${esc(sub(t))}</span></span></label>`; }).join("")
      + '<button type="button" class="btn primary" id="must-go">업무리스트에서 체크하기</button>' : "";
    placeHome();
  }
  let seq = 0;
  async function refresh() {
    const n = ++seq;
    placeHome();
    try { await load(); loadErr = ""; } catch (e) { loadErr = "불러오지 못했어요: " + (e.message || e); if (!$("#must-edit").hidden) $("#must-msg").textContent = loadErr; return; }
    if (n !== seq) return;
    paint(); if (!$("#must-edit").hidden) paintList();
  }

  // ---------- 관리자: 적는 화면 ----------
  async function hoursFor(date) {
    const d = new Date(date + "T00:00:00"), mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const k = ymd(mon), di = (d.getDay() + 6) % 7;
    try {
      if (weekKey !== k) { const r = await sb().from("schedule_weeks").select("cells").eq("week_start", k).limit(1); week = r.data && r.data[0] ? r.data[0].cells || {} : null; weekKey = k; }
    } catch (e) { week = null; }
    const by = {}; let any = false;
    Object.entries(week || {}).forEach(([key, c]) => {
      if (+key.split("_")[1] !== di || !c || !c.n) return;
      any = true; (by[c.n] = by[c.n] || []).push(String(c.t || "").replace(/:00/g, "").replace("-", "~"));
    });
    return { any, by };
  }
  async function paintWho() {
    const date = $("#must-date").value || today(), { any, by } = await hoursFor(date);
    const chip = (id, name, note) => `<button type="button" class="chip${(id ? picked.has(id) : !picked.size) ? " is-active" : ""}" data-who="${esc(id)}">${esc(name)}${note ? ` <small>${esc(note)}</small>` : ""}</button>`;
    $("#must-who").innerHTML = chip("", "전체", "") + emps.map((e) => chip(e.id, e.name, by[e.name] ? by[e.name].filter(Boolean).join(", ") + (by[e.name][0] ? "시" : "근무") : any ? "근무 없음" : "")).join("");
  }
  function paintList() {
    const t0 = today();
    $("#must-list").innerHTML = items.slice().reverse().map((t) => {
      const c = checks[t.id], st = c && c.done ? `✔ ${esc(c.actor || "")} ${hm(c.at)}` : t.due_date < t0 ? '<span class="must-late">아직 안 함</span>' : "";
      return `<li class="must-row"><span><b>${esc(t.title)}</b><br /><span class="muted">${md(t.due_date)} · ${esc(who(t))} ${st}</span></span><button type="button" class="btn small" data-mdel="${esc(t.id)}">삭제</button></li>`;
    }).join("") || `<li class="muted">${esc(loadErr || "아직 적은 것이 없어요.")}</li>`;
  }
  const showEdit = (on) => { $("#must-edit").hidden = !on; main.hidden = on; };
  async function askAdmin() {
    if (isStaff()) return false;
    if (window.IS_MOBILE && !document.body.classList.contains("ml-lock")) return true;
    return window.Common.askAdmin({ key: "checklist", text: "오늘 꼭 할 것을 적으려면 관리자 비밀번호가 필요해요." });
  }
  $("#must-open").addEventListener("click", async () => {
    if (!(await askAdmin())) return;
    picked = new Set(); weekKey = ""; $("#must-msg").textContent = ""; $("#must-date").value = today(); showEdit(true);
    const r = await sb().from("employees").select("id,name").eq("active", true).order("name", { ascending: true });
    emps = (r.data || []).filter((e) => e.name !== "관리자");
    if (r.error) $("#must-msg").textContent = "직원 목록을 불러오지 못했어요: " + r.error.message;
    await paintWho(); await refresh(); paintList();
  });
  $("#must-close").addEventListener("click", () => showEdit(false));
  $("#must-date").addEventListener("change", paintWho);
  $("#must-who").addEventListener("click", (e) => {
    const b = e.target.closest("[data-who]"); if (!b) return;
    const id = b.dataset.who;
    if (!id) picked.clear(); else picked.has(id) ? picked.delete(id) : picked.add(id);
    paintWho();
  });
  $("#must-add").addEventListener("click", async () => {
    const title = $("#must-title").value.trim(), date = $("#must-date").value, msg = $("#must-msg"), btn = $("#must-add");
    if (!title || !date) { msg.textContent = "할 일과 날짜를 적어 주세요."; return; }
    btn.disabled = true;
    try {
      const { error } = await sb().from("checklist_tasks").insert({ user_id: await window.Store.uid(), id: "must-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        shift: "must", title, detail: "", sort: 0, due_date: date, assignees: emps.filter((x) => picked.has(x.id)).map((x) => ({ id: x.id, name: x.name })) });
      if (error) throw error;
      $("#must-title").value = ""; msg.textContent = "✅ 추가했어요."; await refresh(); paintList();
    } catch (e) { msg.textContent = "저장 실패: " + (e.message || e); }
    btn.disabled = false;
  });
  $("#must-list").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-mdel]"); if (!b || !confirm("이 할 일을 지울까요?")) return;
    const { error } = await sb().from("checklist_tasks").update({ active: false }).eq("id", b.dataset.mdel);
    if (error) $("#must-msg").textContent = "삭제 실패: " + error.message;
    await refresh(); paintList();
  });

  // ---------- 체크 ----------
  const onCheck = async (e) => {
    const id = e.target.dataset.must, t = items.find((x) => x.id === id); if (!t) return;
    const actor = (window.Staff && window.Staff.name) || $("#ck-actor").value.trim();
    try {
      const { error } = await sb().from("checklist_checks").upsert(
        { user_id: await window.Store.uid(), biz_date: t.due_date, shift: "must", task_id: id, done: e.target.checked, actor, at: new Date().toISOString() },
        { onConflict: "user_id,biz_date,shift,task_id" });
      if (error) throw error;
    } catch (err) { alert("저장하지 못했어요: " + (err.message || err)); }
    refresh();
  };
  $("#must-box").addEventListener("change", onCheck);
  $("#must-home").addEventListener("change", onCheck);
  $("#must-home").addEventListener("click", (e) => {
    if (!e.target.closest("#must-go")) return;
    const tab = document.querySelector('.tab[data-tab="checklist"]'); if (tab) tab.click();
  });

  // ---------- 다시 읽는 때: 처음, 로그인·로그아웃, 홈/업무리스트를 열 때, 앱으로 돌아올 때 ----------
  window.addEventListener("staffchange", () => { items = []; checks = {}; showEdit(false); paint(); refresh(); });
  window.addEventListener("hashchange", () => { if (/^#?(home|checklist)?$/.test(location.hash)) refresh(); if (location.hash !== "#checklist") showEdit(false); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  (async function init() {
    if (document.readyState !== "complete") await new Promise((r) => window.addEventListener("load", r, { once: true }));   // 직원 로그인 정보(staffpin.js)가 읽힌 뒤에
    for (let i = 0; i < 60; i++) { try { if (await window.Store.session()) break; } catch (e) {} await new Promise((r) => setTimeout(r, 500)); }
    refresh();
  })();
})();
