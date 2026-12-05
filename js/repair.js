// 컴퓨터 유지보수: 고장 등록 → 고침(이력 저장 후 목록에서 제거) → 이력 검색
(function () {
  const { $, esc, fmt } = window.UI;
  const T = "repairs";
  const H = "repair_history";
  let open = [];
  let history = [];

  function setMsg(t) { $("#repair-msg").textContent = t; }

  async function render() {
    try {
      [open, history] = await Promise.all([
        Store.list(T, { order: "pc", ascending: true }),
        Store.list(H, { order: "fixed_at", ascending: false, limit: 300 }),
      ]);
    } catch (e) { return setMsg("불러오기 실패: " + e.message); }

    $("#rep-count").textContent = `고장 ${open.length}대`;
    $("#repair-list").innerHTML = open.length
      ? open.map((r) => {
          const pcCount = history.filter((h) => h.pc === r.pc).length;
          return `<li class="prod">
            <span><span class="badge low">${r.pc}번</span> <b>${esc(r.description)}</b>
              <span class="muted">· ${fmt(r.created_at)}${pcCount ? ` · 과거 수리 ${pcCount}회` : ""}</span></span>
            <button class="btn primary small" data-fix="${r.id}">🔧 고침</button>
          </li>`;
        }).join("")
      : '<li class="muted">고장 중인 PC가 없습니다.</li>';
    renderHistory();
  }

  function renderHistory() {
    const q = $("#rep-hist-search").value.trim();
    const rows = history.filter((h) => !q || String(h.pc) === q);
    $("#repair-history").innerHTML = rows.length
      ? rows.slice(0, 100).map((h) => `<li><b>${h.pc}번</b> · ${esc(h.description)} <span class="muted">· 고침 ${fmt(h.fixed_at)}</span></li>`).join("")
      : '<li class="muted">수리 이력이 없습니다.</li>';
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

  // 고침: 이력에 먼저 남기고 나서 목록에서 지운다
  $("#repair-list").addEventListener("click", async (e) => {
    const id = e.target.dataset.fix;
    if (!id) return;
    const r = open.find((x) => x.id === id);
    if (!r || !confirm(`${r.pc}번 PC를 수리 완료로 처리할까요?`)) return;
    try {
      await Store.insert(H, { pc: r.pc, description: r.description, reported_at: r.created_at });
      await Store.remove(T, id);
      setMsg(`${r.pc}번 PC 수리 완료 (이력에 저장됨)`);
    } catch (err) { return setMsg("처리 실패: " + err.message); }
    render();
  });

  $("#rep-hist-search").addEventListener("input", renderHistory);

  window.RepairModule = { render };
})();
