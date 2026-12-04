// 월 정산: 한 달 시재 정산 요약 (일별 표, 합계, 오차 있는 날)
(function () {
  const { $, esc } = window.UI;
  const won = (n) => Math.round(Number(n || 0)).toLocaleString("ko-KR") + "원";
  const SH = { morning: "오전", afternoon: "오후", night: "야간" };
  let rows = [];

  async function render() {
    const month = $("#mo-month").value;
    try { rows = (await Store.list("cash_settlements", { order: "date", ascending: true, limit: 2000 })).filter((c) => String(c.date).startsWith(month) && !c.voided); }
    catch (e) { return ($("#mo-msg").textContent = "불러오기 실패: " + e.message); }
    const sum = (k) => rows.reduce((s, c) => s + Number(c[k] || 0), 0);
    const bad = rows.filter((c) => Number(c.difference) !== 0);
    $("#mo-n").textContent = rows.length + "건";
    $("#mo-diff").textContent = (sum("difference") > 0 ? "+" : "") + won(sum("difference"));
    $("#mo-diff").className = sum("difference") < 0 ? "neg" : "";
    $("#mo-bad").textContent = bad.length + "건";
    $("#mo-vault").textContent = won(sum("vault_total"));
    $("#mo-table").innerHTML = rows.length
      ? `<thead><tr><th>날짜</th><th>근무</th><th>정산자</th><th>전산 시재</th><th>카운터</th><th>키오스크</th><th>금고 지출</th><th>오차</th></tr></thead><tbody>` +
        rows.map((c) => `<tr class="${Number(c.difference) < 0 ? "bad" : ""}"><td>${esc(c.date)}</td><td>${SH[c.shift] || esc(c.shift)}</td><td>${esc(c.actor)}</td><td>${won(c.system_cash)}</td><td>${won(c.counter_total)}</td><td>${won(c.kiosk_total)}</td><td>${won(c.vault_total)}</td><td><b>${won(c.difference)}</b></td></tr>`).join("") + "</tbody>"
      : '<tbody><tr><td class="muted">이 달 정산 기록이 없습니다.</td></tr></tbody>';
    $("#mo-msg").textContent = "";
  }
  $("#mo-month").value = new Date().toISOString().slice(0, 7);
  $("#mo-month").addEventListener("change", render);
  $("#btn-mo-csv").addEventListener("click", () => window.UI.downloadCsv([["날짜", "근무", "정산자", "전산 시재", "카운터", "키오스크", "금고 지출", "오차", "메모"], ...rows.map((c) => [c.date, SH[c.shift] || c.shift, c.actor, c.system_cash, c.counter_total, c.kiosk_total, c.vault_total, c.difference, c.note])], `월정산_${$("#mo-month").value}`));
  window.MonthlyModule = { render };
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); render(); };
})();
