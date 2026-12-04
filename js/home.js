// 홈 대시보드와 시재 정산 입력
(function () {
  const { $, esc, fmt } = window.UI;
  const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
  const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

  async function renderHome() {
    try {
      const [prods, reps, att, hand, notice] = await Promise.all([
        Store.list("products", { order: "name", ascending: true }),
        Store.list("repairs", { order: "pc", ascending: true }),
        Store.list("attendance", { order: "at", ascending: false, limit: 200 }),
        Store.list("handovers", { order: "created_at", ascending: false, limit: 50 }),
        Store.list("notices", { order: "created_at", ascending: false, limit: 3 }),
      ]);

      const low = prods.filter((p) => Number(p.qty) <= Number(p.min_qty || 0) && Number(p.min_qty) > 0);
      $("#st-low").textContent = low.length + "개";
      $("#st-rep").textContent = reps.length + "대";
      $("#home-low").innerHTML = low.length
        ? low.slice(0, 8).map((p) => `<li>⚠️ <b>${esc(p.name)}</b> <span class="muted">${p.qty}/${p.min_qty}${esc(p.unit || "")}${p.vendor ? " · " + esc(p.vendor) : ""}</span></li>`).join("")
        : '<li class="muted">부족한 품목이 없습니다.</li>';

      const today = att.filter((a) => new Date(a.at) >= startOfToday());
      const inCount = today.filter((a) => a.type === "in").length;
      $("#st-att").textContent = inCount + "건";
      $("#home-att").innerHTML = today.length
        ? today.map((a) => `<li>${a.type === "in" ? "🟢 출근" : "🔴 퇴근"} <b>${esc(a.worker)}</b> <span class="muted">${fmt(a.at)}</span></li>`).join("")
        : '<li class="muted">오늘 기록이 없습니다.</li>';

      $("#home-rep").innerHTML = reps.length
        ? reps.map((r) => `<li>🖥️ <b>${r.pc}번</b> · ${esc(r.description)}</li>`).join("")
        : '<li class="muted">고장 중인 PC가 없습니다.</li>';

      const openHand = hand.filter((h) => !h.done);
      const urgent = openHand.filter((h) => h.urgent);
      $("#st-hand").textContent = urgent.length + "건";
      const handHtml = openHand.slice(0, 4).map((h) => `<li>${h.urgent ? "🔴 " : ""}<b>${esc(h.title)}</b>${h.assignee ? " · " + esc(h.assignee) : ""}</li>`);
      const noticeHtml = notice.map((n) => `<li>📢 <b>${esc(n.title)}</b></li>`);
      $("#home-notice").innerHTML = [...handHtml, ...noticeHtml].join("") || '<li class="muted">인수인계와 공지가 없습니다.</li>';
    } catch (e) {
      $("#home-low").innerHTML = `<li class="muted">불러오기 실패: ${esc(e.message)}</li>`;
    }
  }

  // ---- 시재 정산 입력 ----
  function updatePreview() {
    const diff = (Number($("#cs-counter").value) || 0) + (Number($("#cs-kiosk").value) || 0) - (Number($("#cs-system").value) || 0);
    const el = $("#cs-preview");
    const hasInput = ["#cs-system", "#cs-counter", "#cs-kiosk"].some((s) => $(s).value !== "");
    el.textContent = hasInput ? `예상 차이: ${won(diff)} (계수 + 키오스크 − 시스템 현금)` : "";
    el.className = diff < 0 ? "is-minus" : diff > 0 ? "is-plus" : "";
  }
  ["#cs-system", "#cs-counter", "#cs-kiosk"].forEach((s) => $(s).addEventListener("input", updatePreview));
  $("#cs-date").value = new Date().toISOString().slice(0, 10);
  $("#btn-cs-add").addEventListener("click", async () => {
    const date = $("#cs-date").value;
    if (!date) return ($("#cs-msg").textContent = "날짜를 입력해 주세요.");
    const system = Number($("#cs-system").value) || 0;
    const counter = Number($("#cs-counter").value) || 0;
    const kiosk = Number($("#cs-kiosk").value) || 0;
    const vault = Number($("#cs-vault").value) || 0;
    const diff = counter + kiosk - system;
    try {
      await Store.insert("cash_settlements", {
        date, shift: $("#cs-shift").value.trim(), actor: $("#cs-actor").value.trim(),
        system_cash: system, counter_total: counter, kiosk_total: kiosk, difference: diff,
        vault_total: vault, note: $("#cs-note").value.trim(), voided: false,
      });
      $("#cs-msg").textContent = `저장됨 · 차이 ${won(diff)}`;
      ["#cs-shift", "#cs-actor", "#cs-system", "#cs-counter", "#cs-kiosk", "#cs-vault", "#cs-note"].forEach((s) => ($(s).value = ""));
      updatePreview();
      window.ExtraModule && window.ExtraModule.render();
    } catch (e) { $("#cs-msg").textContent = "저장 실패: " + e.message; }
  });

  // 로그인 후 전체 새로고침 때 홈도 같이 갱신
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); renderHome(); };
  window.HomeModule = { render: renderHome };
})();
