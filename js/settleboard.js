// 시재 정산(컨셉 D 한 화면): 공지사항 최근 3건 + 재고조사/입고확인 바로가기 버튼
(function () {
  const v = document.getElementById("view-settle"); if (!v) return;
  try { if (/[?&]stone=1/.test(location.search)) localStorage.setItem("stone", "1"); if (/[?&]stone=0/.test(location.search)) localStorage.removeItem("stone"); if (localStorage.getItem("stone") === "1") document.body.classList.add("stone"); } catch (e) {}
  const q = document.getElementById("st2-quick"), list = document.getElementById("st2-notice-list");
  const t = v.querySelector(".sh-hist-t"); if (t && t.firstChild && t.firstChild.nodeType === 3) t.firstChild.textContent = t.firstChild.textContent.replace("📒", "").trimStart();
  if (q) q.addEventListener("click", (e) => {
    const b = e.target.closest("[data-q]"); if (!b) return;
    const sub = b.dataset.q, tab = document.querySelector('#tabs .tab[data-tab="stock"]'); if (tab) tab.click();
    setTimeout(() => { const s = document.querySelector(`#stock-sub [data-sub="${sub}"]`); if (s) s.click(); }, 40);
  });
  const fit = () => { const st = v.querySelector(".st2"); if (!st || !v.classList.contains("is-active")) return; st.style.removeProperty("--st-top"); const top = st.getBoundingClientRect().top + window.scrollY; st.style.setProperty("--st-top", Math.round(top + 12) + "px"); };
  const sv = document.getElementById("btn-cs-add2"); if (sv && sv.firstChild && sv.firstChild.nodeType === 3) sv.firstChild.textContent = sv.firstChild.textContent.replace("💾", "").trimStart();
  window.addEventListener("resize", fit); new MutationObserver(() => setTimeout(fit, 60)).observe(v, { attributes: true, attributeFilter: ["class"] }); setTimeout(fit, 800); setTimeout(fit, 2500);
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
})();
