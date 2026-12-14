// 🏷 확장 프로그램 연동 표시: ① 이 크롬 프로필 이름 + 매장과 안 맞으면 빨간 띠  ② 쇼핑몰 계정 확인 결과 팝업(계정 다름 / 확인 못 함 / 새로 등록)
(function () {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const norm = (s) => String(s || "").replace(/[\s·.\-_]/g, "").toLowerCase();
  let profile = "";
  const storeName = () => { const e = document.getElementById("store-name"); return (e && e.textContent) || ""; };
  function paintChip() {
    let chip = document.getElementById("pf-chip");
    if (!profile) { if (chip) chip.remove(); return; }
    const sn = storeName(), ok = !sn || norm(sn).includes(norm(profile)) || norm(profile).includes(norm(sn));
    if (!chip) { chip = document.createElement("div"); chip.id = "pf-chip"; document.body.appendChild(chip); }
    chip.className = ok ? "pf-ok" : "pf-bad";
    chip.innerHTML = ok ? `🏷 이 크롬: <b>${esc(profile)}</b>` : `⚠️ 이 크롬 프로필은 <b>${esc(profile)}</b>인데 앱은 <b>${esc(sn)}</b>에 로그인돼 있어요. 매장을 확인해 주세요.`;
  }
  function dlg(kind, m) {
    const old = document.getElementById("pf-dlg"); if (old) old.remove();
    const box = document.createElement("div"); box.id = "pf-dlg"; box.className = "pf-" + kind;
    let h, t;
    if (kind === "mismatch") { t = "⛔ 계정이 달라서 담기를 멈췄어요"; h = `<p>이 매장의 ${esc(m.vendor)} 계정은 <b>${esc(m.expected)}</b> 인데, 이 크롬에는 <b>${esc(m.actual)}</b> 계정으로 로그인돼 있어요.</p><p>다른 매장 크롬 프로필에서 작업했거나 ${esc(m.vendor)} 계정이 바뀌었을 수 있어요. 장바구니에는 아무것도 담지 않았어요.</p>`; }
    else if (kind === "warn") { t = "⚠️ 계정을 확인하지 못했어요"; h = `<p><b>이유:</b> ${esc(m.why)}</p>${m.hint ? `<p>${esc(m.hint)}</p>` : ""}<p>확인을 누르면 창이 닫히고, 담기는 그대로 이어서 해요.</p>`; }
    else { t = "✅ 쇼핑몰 계정을 등록했어요"; h = `<p>이 매장의 ${esc(m.vendor)} 계정을 <b>${esc(m.name)}</b> 로 등록했어요.</p><p>맞지 않으면 확장 프로그램 아이콘에서 "등록 지우기"를 눌러 주세요. 다음부터는 이 이름과 다르면 담기를 멈춰요.</p>`; }
    box.innerHTML = `<div class="pf-card"><h3>${t}</h3>${h}<button type="button" class="btn primary" id="pf-ok">확인</button></div>`;
    document.body.appendChild(box);
    box.querySelector("#pf-ok").addEventListener("click", () => box.remove());
  }
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.src !== "pcb-ext") return;
    const d = e.data;
    if (d.type === "profile") { profile = String(d.name || "").trim(); paintChip(); }
    if (d.type === "acct") dlg(d.kind, d);
  });
  window.addEventListener("load", () => { setTimeout(paintChip, 3000); setInterval(paintChip, 15000); try { window.postMessage({ src: "pcb-app", type: "ping" }, location.origin); } catch (e) {} });
})();
