// 📮 불편접수함 (사장님용): 손님이 QR로 보낸 불편사항을 읽고 처리 상태를 남깁니다.
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ST = { new: "🆕 신규", seen: "👀 확인함", done: "✅ 처리완료" };
  let rows = [], urls = {}, filter = "new", catf = "all";
  const sb = () => Store.client();
  const when = (d) => new Date(d).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

  async function load() {
    rows = await Store.list("complaints", { order: "created_at", ascending: false, limit: 300 });
    const paths = rows.map((r) => r.photo_path).filter(Boolean); urls = {};
    if (paths.length) { try { const r = await sb().storage.from("chat").createSignedUrls(paths, 3600); (r.data || []).forEach((x) => { if (x.signedUrl) urls[x.path] = x.signedUrl; }); } catch (e) {} }
    const n = rows.filter((r) => r.status === "new").length, tb = document.querySelector('.tab[data-tab="complaints"] .tb');
    if (tb) { tb.textContent = n || ""; tb.hidden = !n; }
  }
  function paint() {
    const list = $("#cp-list"); if (!list) return;
    const shown = rows.filter((r) => (filter === "all" || r.status === filter) && (catf === "all" || r.place === catf));
    $("#cp-chips").innerHTML = [["new", "신규"], ["seen", "확인함"], ["done", "처리완료"], ["all", "전체"]].map(([k, t]) => `<button class="chip${filter === k ? " is-active" : ""}" data-f="${k}" type="button">${t} ${k === "all" ? rows.length : rows.filter((r) => r.status === k).length}</button>`).join("");
    $("#cp-cats").innerHTML = [["all", "분류 전체"], ["고장신고", "🔧 고장신고"], ["PC신고", "🖥️ PC신고"], ["불편신고", "😣 불편신고"], ["건의·요청사항", "💬 건의·요청"]].map(([k, t]) => `<button class="chip${catf === k ? " is-active" : ""}" data-c="${k}" type="button">${t} ${k === "all" ? "" : rows.filter((r) => r.place === k).length}</button>`).join("");
    list.innerHTML = shown.length ? shown.map((r) => `<li class="cp-item" data-id="${r.id}">
      <div class="cp-top"><span class="badge">${esc(r.place)}${r.seat ? " · " + esc(r.seat) : ""}</span><span class="muted">${when(r.created_at)}</span><span class="cp-st">${ST[r.status] || r.status}</span></div>
      <p class="cp-body">${esc(r.body).replace(/\n/g, "<br />")}</p>
      ${r.photo_path && urls[r.photo_path] ? `<img class="cp-ph" src="${esc(urls[r.photo_path])}" data-view="${esc(r.photo_path)}" alt="사진" loading="lazy" />` : ""}
      <input class="cp-memo" data-memo="${r.id}" value="${esc(r.memo)}" placeholder="메모 (조치한 내용 등)" />
      <div class="cp-act"><button class="btn small" data-st="seen" type="button">👀 확인함</button><button class="btn small primary" data-st="done" type="button">✅ 처리완료</button><button class="btn small" data-st="new" type="button">↩ 신규로</button><button class="btn small" data-del type="button">🗑️ 삭제</button></div></li>`).join("") : '<li class="muted">해당하는 접수가 없어요.</li>';
  }
  async function render() { try { await load(); paint(); } catch (e) { const l = $("#cp-list"); if (l) l.innerHTML = `<li class="muted">불러오기 실패: ${esc(e.message || e)}</li>`; } }

  document.addEventListener("click", async (e) => {
    const root = $("#view-complaints"); if (!root || !root.contains(e.target)) return;
    const chip = e.target.closest("[data-f]"); if (chip) { filter = chip.dataset.f; return paint(); }
    const cc = e.target.closest("[data-c]"); if (cc) { catf = cc.dataset.c; return paint(); }
    const img = e.target.closest("[data-view]");
    if (img) { const d = document.createElement("dialog"); d.className = "rep-dlg"; d.innerHTML = `<form method="dialog"><img class="rp-big-img" src="${esc(img.src)}" alt="" /><div class="row"><button type="button" class="btn" id="cp-x">닫기</button></div></form>`; document.body.appendChild(d); d.showModal(); d.querySelector("#cp-x").onclick = () => { d.close(); d.remove(); }; return; }
    const li = e.target.closest(".cp-item"); if (!li) return; const id = li.dataset.id, r = rows.find((x) => x.id === id);
    try {
      const st = e.target.closest("[data-st]");
      if (st) { await Store.update("complaints", id, { status: st.dataset.st, memo: li.querySelector(".cp-memo").value }); await render(); return; }
      if (e.target.closest("[data-del]")) { if (!confirm("이 접수를 삭제할까요? 되돌릴 수 없어요.")) return; await Store.remove("complaints", id); if (r && r.photo_path) { try { await sb().storage.from("chat").remove([r.photo_path]); } catch (x) {} } await render(); }
    } catch (err) { alert("실패: " + (err.message || err)); }
  });
  document.addEventListener("change", async (e) => {
    const m = e.target.closest("[data-memo]"); if (!m) return;
    try { await Store.update("complaints", m.dataset.memo, { memo: m.value }); } catch (err) {}
  });
  document.addEventListener("click", (e) => { if (e.target.closest('.tab[data-tab="complaints"]')) setTimeout(render, 50); });
  const prev = window.loadAllModules; window.loadAllModules = function () { prev && prev(); render(); };
  window.ComplaintsModule = { render };
})();
