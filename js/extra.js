// 인수인계, 공지, 레시피, 시재 정산 기록 화면
(function () {
  const { $, esc, fmt } = window.UI;
  const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
  const chipsHtml = (items, active) => items.map((c) => `<button class="chip${c.v === active ? " is-active" : ""}" data-v="${esc(c.v)}">${esc(c.label)}</button>`).join("");
  const setChip = (box, v) => box.querySelectorAll(".chip").forEach((c) => c.classList.toggle("is-active", c.dataset.v === v));

  // ---- 인수인계: 미완료 우선, 긴급·기한 지남 표시 ----
  let hoAll = [];
  let hoFilter = "open";
  async function loadHoEmps() {
    const sel = $("#ho-assignee"); if (!sel) return;
    let emps = [];
    try { emps = (await Store.list("employees", { order: "name", ascending: true })).filter((e) => e.active).map((e) => e.name); } catch (e) {}
    const cur = sel.value;
    sel.innerHTML = '<option value="">담당자 선택</option>' + emps.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
    if (cur && emps.includes(cur)) sel.value = cur;
  }
  async function renderHandover() {
    loadHoEmps();
    try { hoAll = await Store.list("handovers", { order: "created_at", ascending: false, limit: 200 }); }
    catch (e) { return ($("#ho-msg").textContent = "불러오기 실패: " + e.message); }
    const now = Date.now();
    const live = hoAll.filter((h) => !h.deleted_at);
    const openCount = live.filter((h) => !h.done).length;
    $("#ho-count").textContent = `미완료 ${openCount}건`;
    { const tb = document.querySelector('.tab[data-tab="settle"] .tb'); if (tb) { tb.textContent = openCount > 99 ? "99+" : String(openCount); tb.hidden = !openCount; } }
    const dt = (v) => esc(new Date(v).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" }));
    const dHead = (h) => `<b style="font-size:calc(1em + 2pt)">${dt(h.created_at)}</b> `;
    let rows = live.filter((h) => !h.done && (hoFilter !== "urgent" || h.urgent));
    rows = rows.slice().sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent));
    $("#ho-list").innerHTML = rows.length ? rows.map((h) => {
      const overdue = h.due && new Date(h.due).getTime() < now;
      return `<li class="prod">
        <span>${dHead(h)}${h.urgent ? '<span class="badge low">긴급</span> ' : ""}${overdue ? '<span class="badge low">기한 지남</span> ' : ""}
          <b>${esc(h.title)}</b>${h.assignee ? ' <span class="muted">· 담당 ' + esc(h.assignee) + "</span>" : ""}${h.due ? '<span class="muted"> · 기한 ' + esc(h.due.replace("T", " ")) + "</span>" : ""}
          ${h.body ? '<br /><span class="muted">' + esc(h.body) + "</span>" : ""}</span>
        <span class="prod-actions">
          <button class="btn small" data-ho-done="${h.id}" data-val="1">✅ 완료</button>
          <button class="btn small" data-ho-del="${h.id}">삭제</button>
        </span></li>`;
    }).join("") : '<li class="muted">해당하는 인수인계가 없습니다.</li>';
    // 로그: 완료·삭제된 건 (기본 접힘)
    const logs = hoAll.filter((h) => h.done || h.deleted_at).sort((a, b) => new Date(b.deleted_at || b.updated_at || b.created_at) - new Date(a.deleted_at || a.updated_at || a.created_at));
    $("#ho-log-sum").textContent = `📜 로그 보기 (${logs.length}건)`;
    $("#ho-log").innerHTML = logs.length ? logs.map((h) => `<li class="prod is-done">
        <span>${dHead(h)}${h.deleted_at ? '<span class="badge">삭제됨</span> ' : '<span class="badge ok">완료</span> '}<b>${esc(h.title)}</b>${h.assignee ? ' <span class="muted">· 담당 ' + esc(h.assignee) + "</span>" : ""}
          ${h.deleted_at ? '<span class="muted"> · ' + dt(h.deleted_at) + " 삭제</span>" : ""}
          ${h.body ? '<br /><span class="muted">' + esc(h.body) + "</span>" : ""}</span>
        <span class="prod-actions"><button class="btn small" data-ho-restore="${h.id}">↩️ 다시 열기</button></span></li>`).join("") : '<li class="muted">기록이 없습니다.</li>';
  }
  $("#ho-filter").addEventListener("click", (e) => {
    const v = e.target.dataset.v; if (!v) return;
    hoFilter = v; setChip($("#ho-filter"), v); renderHandover();
  });
  $("#btn-ho-add").addEventListener("click", async () => {
    const title = $("#ho-title").value.trim();
    if (!title) return ($("#ho-msg").textContent = "제목을 입력해 주세요.");
    try {
      await Store.insert("handovers", {
        title, body: $("#ho-body").value.trim(), assignee: $("#ho-assignee").value,
        urgent: $("#ho-urgent").checked, done: false,
      });
      ["#ho-title", "#ho-body", "#ho-assignee"].forEach((s) => ($(s).value = ""));
      $("#ho-urgent").checked = false;
      $("#ho-msg").textContent = "등록됨";
      renderHandover();
    } catch (e) { $("#ho-msg").textContent = "등록 실패: " + e.message; }
  });
  $("#ho-box").addEventListener("click", async (e) => {
    const t = e.target;
    try {
      if (t.dataset.hoDone) await Store.update("handovers", t.dataset.hoDone, { done: t.dataset.val === "1" });
      if (t.dataset.hoDel && confirm("삭제할까요? (로그에는 남습니다)")) await Store.update("handovers", t.dataset.hoDel, { deleted_at: new Date().toISOString() });
      if (t.dataset.hoRestore) await Store.update("handovers", t.dataset.hoRestore, { done: false, deleted_at: null });
    } catch (err) { $("#ho-msg").textContent = "처리 실패: " + err.message; }
    if (t.dataset.hoDone || t.dataset.hoDel || t.dataset.hoRestore) renderHandover();
  });

  // ---- 공지: 고정 공지 먼저 / 수정·사진 (관리자·마스터만) ----
  const ntSb = () => window.Store.client();
  let ntFiles = [], ntUrls = {};
  async function ntShrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    } finally { URL.revokeObjectURL(url); }
  }
  async function ntUpload(files) {
    const uid = await Store.uid(), out = [];
    for (const f of files) {
      const blob = await ntShrink(f), path = `${uid}/notice/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
      const { error } = await ntSb().storage.from("chat").upload(path, blob, { contentType: "image/jpeg" }); if (error) throw error; out.push(path);
    }
    return out;
  }
  const ntThumbs = (n) => (Array.isArray(n.photos) && n.photos.length ? `<div class="rp-ph">${n.photos.map((p) => ntUrls[p] ? `<img src="${esc(ntUrls[p])}" data-nt-view="${esc(p)}" alt="공지 사진" loading="lazy" />` : "").join("")}</div>` : "");
  const ntPrev = () => { $("#nt-prev").innerHTML = ntFiles.map((f) => `<img src="${URL.createObjectURL(f)}" alt="" />`).join(""); };
  async function renderNotice() {
    try {
      const rows = await Store.list("notices", { order: "created_at", ascending: false, limit: 100 });
      rows.sort((a, b) => Number(b.pinned) - Number(a.pinned));
      const paths = [...new Set(rows.flatMap((n) => (Array.isArray(n.photos) ? n.photos : [])))]; ntUrls = {};
      if (paths.length) { try { const r = await ntSb().storage.from("chat").createSignedUrls(paths, 3600); (r.data || []).forEach((x) => { if (x.signedUrl) ntUrls[x.path] = x.signedUrl; }); } catch (e) {} }
      window.__ntRows = rows;
      $("#nt-list").innerHTML = rows.length ? rows.map((n) => `
        <li class="prod"><span>${n.pinned ? '<span class="badge ok">고정</span> ' : ""}<b>${esc(n.title)}</b> <span class="muted">· ${fmt(n.created_at)}</span>
          ${n.body ? '<br /><span class="muted">' + esc(n.body).replace(/\n/g, "<br />") + "</span>" : ""}${ntThumbs(n)}</span>
          <span class="prod-actions nt-adm">
            <button class="btn small" data-nt-edit="${n.id}">✏️ 수정</button>
            <button class="btn small" data-nt-pin="${n.id}" data-val="${n.pinned ? 0 : 1}">${n.pinned ? "고정 해제" : "고정"}</button>
            <button class="btn small" data-nt-del="${n.id}">삭제</button></span></li>`).join("")
        : '<li class="muted">공지가 없습니다.</li>';
    } catch (e) { $("#nt-list").innerHTML = `<li class="muted">불러오기 실패: ${esc(e.message)}</li>`; }
  }
  $("#nt-files").addEventListener("change", (e) => { ntFiles = ntFiles.concat([...e.target.files]).slice(0, 4); e.target.value = ""; ntPrev(); });
  $("#btn-nt-add").addEventListener("click", async () => {
    const title = $("#nt-title").value.trim();
    if (!title) return;
    const btn = $("#btn-nt-add"); btn.disabled = true;
    try { const photos = ntFiles.length ? await ntUpload(ntFiles) : []; await Store.insert("notices", { title, body: $("#nt-body").value.trim(), pinned: $("#nt-pin").checked, photos }); }
    catch (e) { btn.disabled = false; return ($("#nt-msg").textContent = "등록 실패: " + e.message); }
    btn.disabled = false; ntFiles = []; ntPrev();
    $("#nt-title").value = ""; $("#nt-body").value = ""; $("#nt-pin").checked = false; $("#nt-msg").textContent = "";
    renderNotice();
  });
  function ntEditDlg(n) {
    let keep = [...(n.photos || [])], add = [];
    const d = document.createElement("dialog"); d.className = "rep-dlg";
    d.innerHTML = `<form method="dialog"><h3>✏️ 공지 수정</h3>
      <input id="ne-t" placeholder="제목" /><textarea id="ne-b" rows="5" placeholder="내용"></textarea>
      <label class="muted"><input type="checkbox" id="ne-p" style="flex:0" /> 고정</label>
      <div id="ne-ph" class="rp-ph"></div>
      <div class="row"><label class="btn small">📷 사진 추가<input id="ne-f" type="file" accept="image/*" multiple hidden /></label><span class="muted">최대 4장</span></div>
      <p id="ne-m" class="muted"></p>
      <div class="row"><button type="button" class="btn" id="ne-x">취소</button><button type="button" class="btn primary" id="ne-ok">저장</button></div></form>`;
    document.body.appendChild(d); d.showModal();
    d.querySelector("#ne-t").value = n.title || ""; d.querySelector("#ne-b").value = n.body || ""; d.querySelector("#ne-p").checked = !!n.pinned;
    const paint = () => { d.querySelector("#ne-ph").innerHTML = keep.map((p) => `<span class="ck-th">${ntUrls[p] ? `<img src="${esc(ntUrls[p])}" alt="" />` : ""}<button type="button" class="ck-rm" data-k="${esc(p)}" aria-label="사진 지우기">✕</button></span>`).join("") + add.map((f, i) => `<span class="ck-th"><img src="${URL.createObjectURL(f)}" alt="" /><button type="button" class="ck-rm" data-a="${i}" aria-label="사진 빼기">✕</button></span>`).join(""); };
    paint();
    d.addEventListener("click", (e) => { const k = e.target.closest("[data-k]"), a = e.target.closest("[data-a]"); if (k) { keep = keep.filter((p) => p !== k.dataset.k); paint(); } if (a) { add.splice(Number(a.dataset.a), 1); paint(); } });
    d.querySelector("#ne-f").onchange = (e) => { add = add.concat([...e.target.files]).slice(0, Math.max(0, 4 - keep.length)); e.target.value = ""; paint(); };
    d.querySelector("#ne-x").onclick = () => { d.close(); d.remove(); };
    d.querySelector("#ne-ok").onclick = async () => {
      const title = d.querySelector("#ne-t").value.trim(), m = d.querySelector("#ne-m"); if (!title) { m.textContent = "제목을 써 주세요."; return; }
      d.querySelector("#ne-ok").disabled = true; m.textContent = "저장 중…";
      try {
        const up = add.length ? await ntUpload(add) : [];
        await Store.update("notices", n.id, { title, body: d.querySelector("#ne-b").value.trim(), pinned: d.querySelector("#ne-p").checked, photos: keep.concat(up) });
        const gone = (n.photos || []).filter((p) => !keep.includes(p)); if (gone.length) { try { await ntSb().storage.from("chat").remove(gone); } catch (er) {} }
        d.close(); d.remove(); renderNotice();
      } catch (er) { m.textContent = "저장 실패: " + (er.message || er); d.querySelector("#ne-ok").disabled = false; }
    };
  }
  $("#nt-list").addEventListener("click", async (e) => {
    const t = e.target;
    const v = t.closest && t.closest("[data-nt-view]");
    if (v) { const d = document.createElement("dialog"); d.className = "rep-dlg"; d.innerHTML = `<form method="dialog"><img class="rp-big-img" src="${esc(ntUrls[v.dataset.ntView] || v.src)}" alt="" /><div class="row"><button type="button" class="btn" id="nv-x">닫기</button></div></form>`; document.body.appendChild(d); d.showModal(); d.querySelector("#nv-x").onclick = () => { d.close(); d.remove(); }; return; }
    try {
      if (t.dataset.ntEdit) { const n = (window.__ntRows || []).find((x) => x.id === t.dataset.ntEdit); if (n) ntEditDlg(n); return; }
      if (t.dataset.ntPin) await Store.update("notices", t.dataset.ntPin, { pinned: t.dataset.val === "1" });
      if (t.dataset.ntDel) { if (!confirm("삭제할까요?")) return; await Store.remove("notices", t.dataset.ntDel); }
    } catch (err) { $("#nt-msg").textContent = "처리 실패: " + err.message; }
    if (t.dataset.ntPin || t.dataset.ntDel) renderNotice();
  });

  // ---- 레시피: 분류 칩 + 검색 + 펼쳐보기 ----
  let recipes = [];
  let rcCat = "";
  async function renderRecipe() {
    try { recipes = await Store.list("recipes", { order: "name", ascending: true }); } catch (e) { return; }
    const cats = [...new Set(recipes.map((r) => r.category).filter(Boolean))];
    $("#rc-cats").innerHTML = chipsHtml([{ v: "", label: "🗂️ 전체" }, ...cats.map((c) => ({ v: c, label: window.UI.icon(c) + " " + c }))], rcCat);
    const q = $("#rc-search").value.trim().toLowerCase();
    const rows = recipes.filter((r) => (!rcCat || r.category === rcCat) && (!q || window.StockData.qMatch((r.name + " " + (r.category || "")).toLowerCase(), q)));
    $("#rc-list").innerHTML = rows.length ? rows.map((r) => `
      <li><details><summary>${window.UI.icon(r.category)} <b>${esc(r.name)}</b> ${r.category ? '<span class="badge">' + esc(r.category) + "</span>" : ""}</summary>
        ${r.ingredients ? `<p><b>재료</b><br />${esc(r.ingredients).replace(/\n/g, "<br />")}</p>` : ""}
        ${(r.steps || []).length ? `<ol>${r.steps.map((s) => `<li>${esc(s).replace(/\n/g, "<br />")}</li>`).join("")}</ol>` : ""}
        ${r.notes ? `<p class="muted">${esc(r.notes)}</p>` : ""}
      </details></li>`).join("") : '<li class="muted">레시피가 없습니다.</li>';
  }
  $("#rc-search").addEventListener("input", renderRecipe);
  $("#rc-cats").addEventListener("click", (e) => {
    const v = e.target.dataset.v; if (v === undefined) return;
    rcCat = v; renderRecipe();
  });

  // ---- 시재 정산 기록: 차이 색 표시, 취소(무효) 처리 가능 ----
  // 접혀 있으면 불러오지 않음 (펼칠 때 처음 불러옴 → 데이터 절약)
  const histOpen = () => { const c = $("#settle-hist"); return !c || !c.classList.contains("collapsed"); };
  async function renderSettle() {
    if (!histOpen()) return;
    try {
      const month = $("#settle-month") ? $("#settle-month").value : "";
      const rows = (await Store.list("cash_settlements", { order: "date", ascending: false, limit: 300 })).filter((c) => !month || String(c.date).startsWith(month));
      window.__csRows = rows;
      const SH = { morning: "오전", afternoon: "오후", night: "야간" };
      const DN = [["50,000원권", "장"], ["10,000원권", "장"], ["5,000원권", "장"], ["1,000원권", "장"], ["500원", "개"], ["100원", "개"], ["50원", "개"], ["10원", "개"], ["500원 묶음", "개"], ["100원 묶음", "개"]];
      const cnt = (arr) => (Array.isArray(arr) ? arr : []).map((n, i) => (Number(n) ? `<li><span>${DN[i] ? DN[i][0] : "권종 " + (i + 1)}</span><b>${Number(n).toLocaleString("ko-KR")}${DN[i] ? DN[i][1] : ""}</b></li>` : "")).join("");
      const lst = (arr) => (Array.isArray(arr) ? arr : []).filter((x) => Number(x.amount)).map((x) => `<li><span>${esc(x.label || "(내역 없음)")}</span><b>${won(x.amount)}</b></li>`).join("");
      const sec = (t, inner, none) => `<h5>${t}</h5>` + (inner ? `<ul>${inner}</ul>` : `<p class="muted">${none || "입력 없음"}</p>`);
      const detail = (c) => {
        const pl = c.payload || {};
        const hasPl = c.payload && (pl.counter || pl.kiosk || pl.expenses);
        let h = "";
        if (!hasPl) h += '<p class="muted">이 정산은 권종별 입력 내역이 저장되어 있지 않습니다.</p>';
        else {
          h += sec("🏧 카운터 수량", pl.counterMode === "direct" ? `<li><span>직접 입력</span><b>${won(pl.counterDirect)}</b></li>` : cnt(pl.counter));
          h += sec("🖥️ 키오스크 수량", cnt(pl.kiosk));
        }
        h += `<h5>🌐 월드클래스 시재</h5><p><b>${won(c.system_cash)}</b></p><h5>🧮 정산 오차</h5><p><b>${won(c.difference)}</b></p>`;
        if (hasPl) {
          h += sec("💸 카운터 현금 지출", lst(pl.expenses)) + sec("💳 카운터 카드 지출", lst(pl.card)) + sec("👛 기타지출(현금)", lst(pl.etc)) + sec("📥 현금 수입", lst(pl.income));
        }
        h += `<h5>📝 메모</h5><p class="${c.note ? "" : "muted"}">${c.note ? esc(c.note) : "메모 없음"}</p>`;
        if (hasPl) h += `<button type="button" class="st2-load" data-cs-load="${c.id}">⬅ 왼쪽 입력칸에 불러오기</button>`;
        return h;
      };
      $("#settle-list").innerHTML = rows.length ? rows.map((c) => {
        const diff = Number(c.difference || 0);
        const cls = c.voided ? "muted" : diff < 0 ? "is-minus" : diff > 0 ? "is-plus" : "";
        const dcls = diff < 0 ? "bad" : diff > 0 ? "up" : "okc";
        return `<li class="st2-log ${cls}" data-cs-row="${c.id}"><div class="l1"><span class="tg">${esc(SH[c.shift] || c.shift)}</span><b>${esc(String(c.date).slice(5))}</b><span>👤 ${esc(c.actor)}</span><span class="ar">▸</span></div>
          <div class="l2"><span>카운터 ${won(c.counter_total)}</span><span class="${dcls}">오차 ${won(diff)}</span>${c.voided ? '<span class="badge">취소됨</span>' : ""}<button class="btn small" data-cs-void="${c.id}" data-val="${c.voided ? 0 : 1}">${c.voided ? "취소 해제" : "기록 취소"}</button></div>
          <div class="st2-det" hidden>${detail(c)}</div></li>`;
      }).join("") : '<li class="muted">정산 기록이 없습니다.</li>';
    } catch (e) { $("#settle-list").innerHTML = `<li class="muted">불러오기 실패: ${esc(e.message)}</li>`; }
  }
  $("#settle-list").addEventListener("click", async (e) => {
    const t = e.target;
    if (t.dataset.csLoad) {
      const row = (window.__csRows || []).find((x) => String(x.id) === t.dataset.csLoad);
      if (!row || !window.SettleLoad) return;
      const dirty = [...document.querySelectorAll("#view-settle input[type=number]")].some((i) => Number(i.value));
      if (dirty && !confirm("지금 입력칸에 있는 값이 이 정산 내용으로 바뀝니다. 불러올까요?")) return;
      if (window.SettleLoad(row)) window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (!t.dataset.csVoid) {
      const li = t.closest("[data-cs-row]"); if (!li || t.closest(".st2-det")) return;
      const d = li.querySelector(".st2-det"); d.hidden = !d.hidden;
      li.classList.toggle("open", !d.hidden); li.querySelector(".ar").textContent = d.hidden ? "▸" : "▾";
      return;
    }
    if (!confirm(t.dataset.val === "1" ? "이 정산 기록을 취소 처리할까요? (삭제는 되지 않고 취소 표시만 됩니다)" : "취소를 해제할까요?")) return;
    try { await Store.update("cash_settlements", t.dataset.csVoid, { voided: t.dataset.val === "1" }); }
    catch (err) { return alert("처리 실패: " + err.message); }
    renderSettle();
  });

  if ($("#settle-month")) $("#settle-month").addEventListener("change", renderSettle);
  const toggleHist = () => {
    const c = $("#settle-hist"); if (!c) return;
    const open = c.classList.toggle("collapsed") === false;
    c.querySelector(".sh-hist-arrow").textContent = open ? "▾ 접기" : "▸ 펼치기";
    if (open) { $("#settle-list").innerHTML = '<li class="muted">불러오는 중…</li>'; renderSettle(); }
  };
  if ($("#settle-toggle")) { $("#settle-toggle").addEventListener("click", toggleHist); $("#settle-toggle").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleHist(); } }); }
  $("#btn-settle-csv").addEventListener("click", async () => {
    const month = $("#settle-month").value;
    const rows = (await Store.list("cash_settlements", { order: "date", ascending: true, limit: 1000 })).filter((c) => !month || String(c.date).startsWith(month));
    const names = { morning: "오전", afternoon: "오후", night: "야간" };
    window.UI.downloadCsv([["날짜", "근무", "정산자", "전산 시재", "카운터", "키오스크", "금고 지출", "오차", "취소", "메모"],
      ...rows.map((c) => [c.date, names[c.shift] || c.shift, c.actor, c.system_cash, c.counter_total, c.kiosk_total, c.vault_total, c.difference, c.voided ? "취소" : "", c.note])], `시재정산_${month || "전체"}`);
  });

  window.ExtraModule = {
    render() { renderHandover(); renderNotice(); renderRecipe(); renderSettle(); },
  };
  // 로그인 후 app.js의 loadAllModules에서 호출
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); window.ExtraModule.render(); };
})();
