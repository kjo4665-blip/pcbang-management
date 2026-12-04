// 인수인계, 공지, 레시피, 시재 정산 기록 화면
(function () {
  const { $, esc, fmt } = window.UI;
  const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";

  // ---- 인수인계 ----
  async function renderHandover() {
    try {
      const rows = await Store.list("handovers", { order: "created_at", ascending: false, limit: 100 });
      $("#ho-list").innerHTML = rows.length ? rows.map((h) => `
        <li class="prod ${h.done ? "muted" : ""}">
          <span>${h.urgent ? "🔴 " : ""}<b>${esc(h.title)}</b>${h.assignee ? " · 담당 " + esc(h.assignee) : ""}
            ${h.due ? '<span class="muted">· 기한 ' + esc(h.due.replace("T", " ")) + "</span>" : ""}
            <br /><span class="muted">${esc(h.body)}</span></span>
          <span class="prod-actions">
            <button class="btn small" data-ho-done="${h.id}" data-val="${h.done ? 0 : 1}">${h.done ? "다시 열기" : "완료"}</button>
            <button class="btn small" data-ho-del="${h.id}">삭제</button>
          </span>
        </li>`).join("") : '<li class="muted">인수인계가 없습니다.</li>';
    } catch (e) { $("#ho-msg").textContent = "불러오기 실패: " + e.message; }
  }
  $("#btn-ho-add").addEventListener("click", async () => {
    const title = $("#ho-title").value.trim();
    if (!title) return ($("#ho-msg").textContent = "제목을 입력해 주세요.");
    try {
      await Store.insert("handovers", {
        title, body: $("#ho-body").value.trim(), assignee: $("#ho-assignee").value.trim(),
        due: $("#ho-due").value, urgent: $("#ho-urgent").checked, done: false,
      });
      ["#ho-title", "#ho-body", "#ho-assignee", "#ho-due"].forEach((s) => ($(s).value = ""));
      $("#ho-urgent").checked = false;
      $("#ho-msg").textContent = "등록됨";
      renderHandover();
    } catch (e) { $("#ho-msg").textContent = "등록 실패: " + e.message; }
  });
  $("#ho-list").addEventListener("click", async (e) => {
    const t = e.target;
    try {
      if (t.dataset.hoDone) { await Store.update("handovers", t.dataset.hoDone, { done: t.dataset.val === "1" }); }
      if (t.dataset.hoDel && confirm("삭제할까요?")) { await Store.remove("handovers", t.dataset.hoDel); }
    } catch (err) { $("#ho-msg").textContent = "처리 실패: " + err.message; }
    if (t.dataset.hoDone || t.dataset.hoDel) renderHandover();
  });

  // ---- 공지 ----
  async function renderNotice() {
    try {
      const rows = await Store.list("notices", { order: "created_at", ascending: false, limit: 100 });
      $("#nt-list").innerHTML = rows.length ? rows.map((n) => `
        <li class="prod"><span><b>${esc(n.title)}</b><br /><span class="muted">${esc(n.body)}</span></span>
          <span class="prod-actions"><button class="btn small" data-nt-del="${n.id}">삭제</button></span></li>`).join("")
        : '<li class="muted">공지가 없습니다.</li>';
    } catch (e) { $("#nt-list").innerHTML = `<li class="muted">불러오기 실패: ${esc(e.message)}</li>`; }
  }
  $("#btn-nt-add").addEventListener("click", async () => {
    const title = $("#nt-title").value.trim();
    if (!title) return;
    await Store.insert("notices", { title, body: $("#nt-body").value.trim() });
    $("#nt-title").value = ""; $("#nt-body").value = "";
    renderNotice();
  });
  $("#nt-list").addEventListener("click", async (e) => {
    const id = e.target.dataset.ntDel;
    if (!id || !confirm("삭제할까요?")) return;
    await Store.remove("notices", id);
    renderNotice();
  });

  // ---- 레시피 ----
  let recipes = [];
  async function renderRecipe() {
    try { recipes = await Store.list("recipes", { order: "name", ascending: true }); } catch (e) { return; }
    const q = $("#rc-search").value.trim().toLowerCase();
    const rows = recipes.filter((r) => !q || (r.name + " " + r.category).toLowerCase().includes(q));
    $("#rc-list").innerHTML = rows.length ? rows.map((r) => `
      <li><details><summary><b>${esc(r.name)}</b> <span class="muted">${esc(r.category)}</span></summary>
        ${r.ingredients ? `<p><b>재료</b><br />${esc(r.ingredients).replace(/\n/g, "<br />")}</p>` : ""}
        ${(r.steps || []).length ? `<ol>${r.steps.map((s) => `<li>${esc(s).replace(/\n/g, "<br />")}</li>`).join("")}</ol>` : ""}
        ${r.notes ? `<p class="muted">${esc(r.notes)}</p>` : ""}
      </details></li>`).join("") : '<li class="muted">레시피가 없습니다.</li>';
  }
  $("#rc-search").addEventListener("input", renderRecipe);

  // ---- 시재 정산 기록 ----
  async function renderSettle() {
    try {
      const rows = await Store.list("cash_settlements", { order: "date", ascending: false, limit: 60 });
      $("#settle-list").innerHTML = rows.length ? rows.map((c) => `
        <li class="${c.voided ? "muted" : ""}"><b>${esc(c.date)}</b> · ${esc(c.shift)} · ${esc(c.actor)}
          <span class="muted">· 시스템 ${won(c.system_cash)} / 카운터 ${won(c.counter_total)} / 차이 ${won(c.difference)}</span>
          ${c.voided ? " (취소됨)" : ""}${c.note ? '<br /><span class="muted">' + esc(c.note) + "</span>" : ""}</li>`).join("")
        : '<li class="muted">정산 기록이 없습니다.</li>';
    } catch (e) { $("#settle-list").innerHTML = `<li class="muted">불러오기 실패: ${esc(e.message)}</li>`; }
  }

  window.ExtraModule = {
    render() { renderHandover(); renderNotice(); renderRecipe(); renderSettle(); },
  };
  // 로그인 후 app.js의 loadAllModules에서 호출
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); window.ExtraModule.render(); };
})();
