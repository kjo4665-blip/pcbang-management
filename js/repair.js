(function () {
  const { $, esc, fmt } = window.UI;
  const T = "repairs";

  function setMsg(t) { $("#repair-msg").textContent = t; }

  async function render() {
    try {
      const rows = await Store.list(T, { order: "pc", ascending: true });
      $("#repair-list").innerHTML = rows.length
        ? rows.map((r) => `<li class="prod">
            <span><b>${r.pc}번 PC</b> · ${esc(r.description)} <span class="muted">(${fmt(r.created_at)})</span></span>
            <button class="btn primary small" data-fix="${r.id}">고침</button>
          </li>`).join("")
        : '<li class="muted">고장 중인 PC가 없습니다.</li>';
    } catch (e) { setMsg("불러오기 실패: " + e.message); }
  }

  $("#btn-rep-add").addEventListener("click", async () => {
    const pc = Number($("#rep-pc").value);
    const description = $("#rep-desc").value.trim();
    if (!pc) return setMsg("PC 번호를 입력해 주세요.");
    if (!description) return setMsg("증상을 입력해 주세요.");
    try {
      await Store.insert(T, { pc, description });
      $("#rep-pc").value = ""; $("#rep-desc").value = "";
      setMsg(`${pc}번 PC 고장 등록`);
      render();
    } catch (e) { setMsg("등록 실패: " + e.message); }
  });

  // 고치면 목록에서 사라집니다.
  $("#repair-list").addEventListener("click", async (e) => {
    const id = e.target.dataset.fix;
    if (!id) return;
    try {
      await Store.remove(T, id);
      setMsg("수리 완료 (목록에서 삭제)");
      render();
    } catch (err) { setMsg("처리 실패: " + err.message); }
  });

  window.RepairModule = { render };
})();
