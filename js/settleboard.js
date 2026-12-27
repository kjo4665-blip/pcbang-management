// 시재 정산(컨셉 D 한 화면): 공지사항 최근 글, 바로가기 버튼, 지출·수입 입력 팝업
(function () {
  const v = document.getElementById("view-settle"); if (!v) return;
  try { if (/[?&]stone=0/.test(location.search)) localStorage.setItem("stone", "0"); if (/[?&]stone=1/.test(location.search)) localStorage.removeItem("stone"); if (localStorage.getItem("stone") !== "0") document.body.classList.add("stone"); } catch (e) {}
  const q = document.getElementById("st2-quick"), list = document.getElementById("st2-notice-list");
  const t = v.querySelector(".sh-hist-t"); if (t && t.firstChild && t.firstChild.nodeType === 3) t.firstChild.textContent = t.firstChild.textContent.replace("📒", "").trimStart();
  const fit = () => { const st = v.querySelector(".st2"); if (!st || !v.classList.contains("is-active")) return; st.style.removeProperty("--st-top"); const top = st.getBoundingClientRect().top + window.scrollY; st.style.setProperty("--st-top", Math.round(top) + "px"); };
  const mb = v.querySelector(".st2-memo b"); if (mb) mb.textContent = mb.textContent.replace("📝", "").trim();
  const sv = document.getElementById("btn-cs-add2"); if (sv && sv.firstChild && sv.firstChild.nodeType === 3) sv.firstChild.textContent = sv.firstChild.textContent.replace("💾", "").trimStart();
  window.addEventListener("resize", fit); new MutationObserver(() => setTimeout(fit, 60)).observe(v, { attributes: true, attributeFilter: ["class"] }); setTimeout(fit, 800); setTimeout(fit, 2500);
  // 바로가기
  if (q) q.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const tab = b.dataset.tab || "stock", sub = b.dataset.q;
    const tb = document.querySelector(`#tabs .tab[data-tab="${tab}"]`); if (tb) tb.click();
    if (sub) setTimeout(() => { const s = document.querySelector(`#stock-sub [data-sub="${sub}"]`); if (s) s.click(); }, 40);
  });
  // 공지사항
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  async function paint() {
    if (!list || !window.Store || !v.classList.contains("is-active")) return;
    try {
      const rows = await window.Store.list("notices", { order: "created_at", ascending: false, limit: 4 });
      list.innerHTML = rows.length ? rows.map((n) => `<li><b>${n.pinned ? "📌 " : ""}${esc(n.title)}</b><small>${esc(String(n.created_at || "").slice(5, 10).replace("-", "/"))}</small></li>`).join("") : '<li><span style="color:#999">공지가 없어요</span></li>';
    } catch (e) {}
  }
  new MutationObserver(paint).observe(v, { attributes: true, attributeFilter: ["class"] });
  setTimeout(paint, 1500);
  // 지출·수입 입력 팝업: 기존 입력 카드(.st2-ec)를 팝업 안으로 옮겼다가 닫으면 되돌려 놓음
  const pop = document.getElementById("st2-pop"), body = document.getElementById("st2-pop-body"), exp = v.querySelector(".st2-exp");
  const MAP = { exp: "e1", card: "e2", etc: "e3", inc: "e4" };
  const NAME = { exp: "카운터 현금 지출", card: "카운터 카드 지출", etc: "기타지출(현금)", inc: "현금 수입" };
  let cur = null;
  v.querySelectorAll(".cs-tiles .t").forEach((tile) => {
    const k = ["exp", "card", "etc", "inc"].find((c) => tile.classList.contains(c === "card" ? "ref" : c)); if (!k) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "st2-tadd"; b.dataset.pop = k; b.textContent = "＋ 추가"; tile.appendChild(b);
  });
  function openPop(k) {
    const card = exp && exp.querySelector("." + MAP[k]); if (!card || !pop) return;
    cur = card; body.appendChild(card); pop.hidden = false;
    const ul = card.querySelector("ul.xl"), add = card.querySelector("[data-xadd]");
    if (ul && !ul.children.length && add) add.click();
    setTimeout(() => { const i = card.querySelector("input"); if (i) i.focus(); }, 50);
  }
  function closePop() { if (!pop || pop.hidden) return; pop.hidden = true; if (cur && exp) exp.appendChild(cur); cur = null; }
  v.addEventListener("click", (e) => { const b = e.target.closest("[data-pop]"); if (b) openPop(b.dataset.pop); });
  if (pop) { document.getElementById("st2-pop-x").onclick = closePop; document.getElementById("st2-pop-done").onclick = closePop; pop.querySelector(".st2-pop-bg").onclick = closePop; }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePop(); });
})();
