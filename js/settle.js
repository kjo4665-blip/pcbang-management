// 시재 정산: 권종별 수량 계산기, 지출·수입·금고, 오차 자동 계산
// 카운터 정산 오차 = 카운터 현금 − 전산 시재 + 현금 지출 − 현금 수입  (키오스크·금고는 오차에 합산하지 않음)
(function () {
  const { $, esc } = window.UI;
  const won = (n) => Math.round(Number(n || 0)).toLocaleString("ko-KR") + "원";
  // [이름, 단위 금액]  500원 묶음=40개, 100원 묶음=50개
  const DENOMS = [["5만원", 50000], ["1만원", 10000], ["5천원", 5000], ["1천원", 1000], ["500원", 500], ["100원", 100], ["50원", 50], ["10원", 10], ["500원 묶음(40개)", 20000], ["100원 묶음(50개)", 5000]];
  const SHIFTS = [["morning", "오전"], ["afternoon", "오후"], ["night", "야간"]];
  let mode = "counts";
  let extra = { expenses: [], income: [], vault: [] };

  function build(boxId, prefix) {
    $(boxId).innerHTML = DENOMS.map((d, i) => `<label class="dn"><span>${d[0]}</span><input type="number" min="0" inputmode="numeric" data-${prefix}="${i}" placeholder="0" /></label>`).join("");
  }
  const counts = (prefix) => DENOMS.map((_, i) => Number(document.querySelector(`[data-${prefix}="${i}"]`).value) || 0);
  const sumCounts = (arr) => arr.reduce((s, n, i) => s + n * DENOMS[i][1], 0);
  const listSum = (a) => a.reduce((s, x) => s + x.amount, 0);

  function counterTotal() { return mode === "counts" ? sumCounts(counts("c")) : Number($("#cs-counter-direct").value) || 0; }
  const kioskTotal = () => sumCounts(counts("k"));

  function recalc() {
    const counter = counterTotal(), kiosk = kioskTotal();
    const system = Number($("#cs-system").value) || 0;
    const exp = listSum(extra.expenses), inc = listSum(extra.income), vault = listSum(extra.vault);
    const diff = counter - system + exp - inc;
    $("#cs-counter-sum").textContent = won(counter);
    $("#cs-kiosk-sum").textContent = won(kiosk);
    $("#r-counter").textContent = won(counter);
    $("#r-system").textContent = $("#cs-system").value === "" ? "입력 필요" : won(system);
    $("#r-exp").textContent = won(exp);
    $("#r-inc").textContent = won(inc);
    $("#r-kiosk").textContent = won(kiosk);
    $("#r-vault").textContent = won(vault);
    const el = $("#r-diff");
    el.textContent = $("#cs-system").value === "" ? "전산 시재를 입력하세요" : (diff > 0 ? "+" : "") + won(diff);
    el.className = diff < 0 ? "is-minus" : diff > 0 ? "is-plus" : "";
    return { counter, kiosk, system, exp, inc, vault, diff };
  }

  function renderExtra() {
    for (const k of ["expenses", "income", "vault"]) {
      $("#x-" + k).innerHTML = extra[k].map((x, i) => `<li>${esc(x.label || "내역")} <b>${won(x.amount)}</b> <button class="btn small" data-xrm="${k}:${i}">빼기</button></li>`).join("");
    }
    recalc();
  }

  document.querySelectorAll("[data-xadd]").forEach((btn) => btn.addEventListener("click", () => {
    const k = btn.dataset.xadd;
    const label = $(`#xl-${k}`).value.trim(), amount = Number($(`#xa-${k}`).value) || 0;
    if (!amount) return;
    extra[k].push({ label, amount });
    $(`#xl-${k}`).value = ""; $(`#xa-${k}`).value = "";
    renderExtra();
  }));
  document.addEventListener("click", (e) => {
    const v = e.target.dataset && e.target.dataset.xrm;
    if (!v) return;
    const [k, i] = v.split(":");
    extra[k].splice(Number(i), 1);
    renderExtra();
  });

  $("#cs-mode").addEventListener("click", (e) => {
    const v = e.target.dataset.v; if (!v) return;
    mode = v;
    $("#cs-mode").querySelectorAll(".chip").forEach((c) => c.classList.toggle("is-active", c.dataset.v === v));
    $("#cs-counts-box").hidden = v !== "counts";
    $("#cs-direct-box").hidden = v !== "direct";
    recalc();
  });
  $("#view-settle").addEventListener("input", recalc);

  async function loadActors() {
    try {
      const emps = (await Store.list("employees", { order: "name", ascending: true })).filter((e) => e.active);
      $("#cs-actor").innerHTML = '<option value="">정산자 선택</option>' + emps.map((e) => `<option>${esc(e.name)}</option>`).join("");
    } catch (e) {}
  }

  $("#btn-cs-add").addEventListener("click", async () => {
    const msg = (t) => ($("#cs-msg").textContent = t);
    const date = $("#cs-date").value, actor = $("#cs-actor").value;
    if (!date) return msg("정산일을 입력해 주세요.");
    if (!actor) return msg("정산자를 선택해 주세요.");
    if ($("#cs-system").value === "") return msg("전산 시재를 입력해 주세요.");
    const r = recalc();
    const shift = $("#cs-shift").value;
    const payload = { counterMode: mode, counter: mode === "counts" ? counts("c") : [], counterDirect: mode === "direct" ? r.counter : 0,
      kiosk: counts("k"), expenses: extra.expenses, income: extra.income, vault: extra.vault };
    try {
      await Store.insert("cash_settlements", {
        date, shift, actor, system_cash: r.system, counter_total: r.counter, kiosk_total: r.kiosk,
        difference: r.diff, vault_total: r.vault, note: $("#cs-note").value.trim(), voided: false, payload,
      });
      msg(`저장됨 · 카운터 오차 ${won(r.diff)}`);
      document.querySelectorAll("#view-settle input[type=number]").forEach((i) => (i.value = ""));
      $("#cs-note").value = "";
      extra = { expenses: [], income: [], vault: [] };
      renderExtra();
      window.ExtraModule && window.ExtraModule.render();
    } catch (e) { msg("저장 실패: " + e.message); }
  });

  function init() {
    build("#cs-counts-box", "c");
    build("#cs-kiosk-box", "k");
    $("#cs-date").value = new Date().toISOString().slice(0, 10);
    $("#cs-shift").innerHTML = SHIFTS.map((s) => `<option value="${s[0]}">${s[1]}</option>`).join("");
    const h = new Date().getHours();
    $("#cs-shift").value = h >= 23 || h < 7 ? "night" : h >= 15 ? "afternoon" : "morning";
    recalc();
  }
  init();

  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); loadActors(); };
})();
