// 재고조사 기록 화면 (관리자 전용): 날짜별·사람별로 "누가 어떤 품목을 몇 개→몇 개로 바꿨는지"
(function () {
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ymd = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  const hm = (d) => { const x = new Date(d); return String(x.getHours()).padStart(2, "0") + ":" + String(x.getMinutes()).padStart(2, "0"); };
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  let adminUntil = 0, rows = [], ov = null;

  function askAdmin() {
    if (Date.now() < adminUntil) return Promise.resolve(true);
    if (isMobile) return Promise.resolve(!document.body.classList.contains("ml-lock"));   // 폰: 관리자로 열린 상태만
    return new Promise((res) => {
      const d = document.createElement("dialog"); d.className = "rep-dlg";
      d.innerHTML = `<form method="dialog"><h3>🔒 관리자 확인</h3><input id="al-pw" type="password" autocomplete="off" placeholder="관리자 비밀번호" /><p id="al-pwm" class="muted"></p><div class="row"><button type="button" class="btn" id="al-n">취소</button><button type="button" class="btn primary" id="al-y">확인</button></div></form>`;
      document.body.appendChild(d); d.showModal(); d.querySelector("#al-pw").focus();
      const end = (v) => { d.close(); d.remove(); res(v); };
      const go = async () => { const r = await window.AdminPw.check(d.querySelector("#al-pw").value); if (r === "ok" || r === "none") { adminUntil = Date.now() + 15 * 60 * 1000; end(true); } else d.querySelector("#al-pwm").textContent = "비밀번호가 맞지 않아요."; };
      d.querySelector("#al-y").onclick = go; d.querySelector("#al-n").onclick = () => end(false);
      d.querySelector("#al-pw").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
      d.addEventListener("cancel", () => { d.remove(); res(false); });
    });
  }
  function paint() {
    const from = ov.querySelector("#al-from").value, to = ov.querySelector("#al-to").value, who = ov.querySelector("#al-who").value;
    const list = rows.filter((m) => { const d = ymd(m.at); return d >= from && d <= to && (!who || (m.actor || "(이름 없음)") === who); });
    const days = new Map();
    list.forEach((m) => { const k = ymd(m.at); (days.get(k) || days.set(k, []).get(k)).push(m); });
    ov.querySelector("#al-sum").textContent = `${list.length}건`;
    ov.querySelector("#al-list").innerHTML = list.length ? [...days.entries()].map(([k, a]) => {
      const d = new Date(k + "T00:00:00");
      return `<h4 class="al-day">${d.getMonth() + 1}/${d.getDate()} (${DOW[d.getDay()]}) · ${a.length}건</h4>` + a.map((m) => {
        const before = Number(m.qty_after) - Number(m.delta);
        return `<div class="al-row"><span class="al-t">${hm(m.at)}</span><b class="al-w">${esc(m.actor || "(이름 없음)")}</b><span class="al-n">${esc(m.product_name)}</span><span class="al-q">${before} → <b>${m.qty_after}</b> <span class="${m.delta < 0 ? "neg" : "pos"}">(${m.delta > 0 ? "+" : ""}${m.delta})</span></span></div>`;
      }).join("");
    }).join("") : '<p class="muted">이 기간에 수량이 바뀐 재고조사 기록이 없어요.</p>';
  }
  async function open() {
    if (!(await askAdmin())) return;
    ov = document.createElement("dialog"); ov.className = "rep-dlg al-dlg";
    const to = ymd(Date.now()), from = ymd(Date.now() - 6 * 864e5);
    ov.innerHTML = `<form method="dialog"><div class="card-head"><h3>📋 재고조사 기록</h3><button type="button" class="btn" id="al-x">닫기</button></div>
      <div class="row al-f"><input type="date" id="al-from" value="${from}" /> ~ <input type="date" id="al-to" value="${to}" /><select id="al-who"><option value="">전체 사람</option></select><span class="muted" id="al-sum"></span></div>
      <p class="muted">수량이 바뀐 조사만 기록돼요. (같은 수량으로 확인만 한 건은 카드의 "마지막 조사"에만 남아요.)</p><div id="al-list"><p class="muted">불러오는 중…</p></div></form>`;
    document.body.appendChild(ov); ov.showModal();
    ov.querySelector("#al-x").onclick = () => { ov.close(); ov.remove(); ov = null; };
    ov.addEventListener("cancel", () => { ov.remove(); ov = null; });
    try {
      const { data, error } = await Store.client().from("stock_moves").select("*").eq("reason", "재고조사").order("at", { ascending: false }).limit(2000);
      if (error) throw error; rows = data || [];
      const names = [...new Set(rows.map((m) => m.actor || "(이름 없음)"))].sort();
      ov.querySelector("#al-who").innerHTML = `<option value="">전체 사람</option>` + names.map((n) => `<option>${esc(n)}</option>`).join("");
      ["#al-from", "#al-to", "#al-who"].forEach((s) => ov.querySelector(s).addEventListener("change", paint)); paint();
    } catch (e) { ov.querySelector("#al-list").innerHTML = `<p class="muted">불러오기 실패: ${esc(e.message || e)}</p>`; }
  }
  function mount() {
    const a = document.getElementById("btn-stock-audit");
    if (!a || document.getElementById("btn-auditlog")) return;
    const b = document.createElement("button"); b.id = "btn-auditlog"; b.className = "btn"; b.type = "button"; b.textContent = "📋 조사 기록"; b.hidden = a.hidden;
    a.after(b); b.addEventListener("click", open);
    new MutationObserver(() => { b.hidden = a.hidden; }).observe(a, { attributes: true, attributeFilter: ["hidden"] });
  }
  mount(); new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
})();
