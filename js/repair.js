(function () {
  const $ = (s) => document.querySelector(s);
  const T = "repairs";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function render() {
    const rows = Store.list(T).sort((a, b) => Number(a.pc) - Number(b.pc));
    if (!rows.length) { $("#repair-list").innerHTML = '<li class="muted">고장 중인 PC가 없습니다.</li>'; return; }
    $("#repair-list").innerHTML = rows.map((r) => `
      <li style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <span><b>${r.pc}번 PC</b> · ${esc(r.desc)} <span class="muted">(${new Date(r.createdAt).toLocaleString("ko-KR")})</span></span>
        <button class="btn primary" data-fix="${r.id}">고침</button>
      </li>`).join("");
  }

  function setMsg(t) { $("#repair-msg").textContent = t; }

  $("#btn-rep-add").addEventListener("click", () => {
    const pc = Number($("#rep-pc").value);
    const desc = $("#rep-desc").value.trim();
    if (!pc) return setMsg("PC 번호를 입력해 주세요.");
    if (!desc) return setMsg("증상을 입력해 주세요.");
    Store.insert(T, { pc, desc });
    $("#rep-pc").value = ""; $("#rep-desc").value = "";
    setMsg(`${pc}번 PC 고장 등록`);
    render();
  });

  // 고치면 목록에서 사라집니다.
  $("#repair-list").addEventListener("click", (e) => {
    const id = e.target.dataset.fix;
    if (!id) return;
    const r = Store.list(T).find((x) => x.id === id);
    Store.remove(T, id);
    setMsg(`${r.pc}번 PC 수리 완료 (목록에서 삭제)`);
    render();
  });

  render();
})();
