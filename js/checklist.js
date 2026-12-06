// 업무리스트: 날짜·근무조별로 항목을 체크하고 진행률을 본다
(function () {
  const { $, esc } = window.UI;
  const D = window.CHECKLIST;
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  let date = ymd(new Date());
  let shift = guessShift();
  let checks = {};

  function guessShift() {
    const h = new Date().getHours();
    return h >= 15 && h < 23 ? "afternoon" : "night";
  }

  async function load() {
    const { data, error } = await Store.client().from("checklist_checks").select("*").eq("biz_date", date).eq("shift", shift);
    if (error) throw error;
    checks = {};
    (data || []).forEach((c) => { checks[c.task_id] = c; });
  }

  async function render() {
    $("#ck-date").value = date;
    $("#ck-shift").innerHTML = D.shifts.map((s) => `<button class="chip${s.id === shift ? " is-active" : ""}" data-v="${s.id}">${esc(s.name)} ${s.start}~${s.end}</button>`).join("");
    try { await load(); } catch (e) { return ($("#ck-msg").textContent = "불러오기 실패: " + e.message); }
    const tasks = D.tasks.filter((t) => t[1] === "common" || t[1] === shift);
    const done = tasks.filter((t) => checks[t[0]] && checks[t[0]].done).length;
    $("#ck-progress").textContent = `${done} / ${tasks.length} 완료`;
    $("#ck-bar").style.width = (tasks.length ? (done / tasks.length) * 100 : 0) + "%";
    $("#ck-list").innerHTML = tasks.map((t) => {
      const c = checks[t[0]];
      const ok = c && c.done;
      return `<li class="ck-item${ok ? " is-done" : ""}"><label><input type="checkbox" data-ck="${t[0]}" ${ok ? "checked" : ""} style="flex:0" />
        <span><b>${esc(t[2])}</b>${t[1] !== "common" ? ' <span class="badge">조별</span>' : ""}<br /><span class="muted">${esc(t[3])}</span>
        ${ok && c.actor ? `<br /><span class="muted">✔ ${esc(c.actor)} ${new Date(c.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</span>` : ""}</span></label></li>`;
    }).join("");
  }

  $("#ck-list").addEventListener("change", async (e) => {
    const id = e.target.dataset.ck;
    if (!id) return;
    const actor = (window.Staff && window.Staff.name) || $("#ck-actor").value.trim();
    try {
      const { error } = await Store.client().from("checklist_checks").upsert(
        { user_id: await Store.uid(), biz_date: date, shift, task_id: id, done: e.target.checked, actor, at: new Date().toISOString() },
        { onConflict: "user_id,biz_date,shift,task_id" });
      if (error) throw error;
      $("#ck-msg").textContent = "";
    } catch (err) { $("#ck-msg").textContent = "저장 실패: " + err.message; }
    render();
  });
  $("#ck-shift").addEventListener("click", (e) => { const v = e.target.dataset.v; if (v) { shift = v; render(); } });
  $("#ck-date").addEventListener("change", (e) => { if (e.target.value) { date = e.target.value; render(); } });
  $("#ck-reset").addEventListener("click", async () => {
    if (!confirm("이 근무조의 체크를 모두 해제할까요?")) return;
    const { error } = await Store.client().from("checklist_checks").delete().eq("biz_date", date).eq("shift", shift);
    if (error) $("#ck-msg").textContent = "실패: " + error.message;
    render();
  });

  window.ChecklistModule = { render };
})();
