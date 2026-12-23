// 🧹 오래된 주문 정리: 입고대기/결제 완료·상품 입고 화면에서, 기준(2·3·4·7일 이상 또는 날짜)보다 오래된 미입고 주문을 한 번에 취소 처리합니다.
// 삭제가 아니라 취소 처리(cancelled)라서 「최근 정리 되돌리기」로 복구할 수 있습니다. 관리자 설정에서 자동 정리(앱 주문 불러올 때 N일 이상 자동 취소)도 켤 수 있어요.
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = window.Common.esc, sb = () => window.Store.client();
  const KEY = "pcb_oldclean_last";
  let th = 3, dateStr = "", open = false, skip = new Set(), autoRan = false, msg = "", busy = false;
  const ymd = (d) => new Date(d).toLocaleDateString("sv-SE");
  const today0 = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
  const ageOf = (o) => { const c = new Date(o.created_at); c.setHours(0, 0, 0, 0); return Math.max(0, Math.round((today0() - c) / 86400000)); };
  const SD = () => window.StockData && window.StockData.get();
  const sub = () => (window.StockData && window.StockData.sub && window.StockData.sub()) || "";
  const vname = (p, o) => (p && p.vendor) || o.supplier || "미지정";

  // 아직 하나도 안 들어온 주문 (결제 전·결제 완료 모두 — 「상품 입고」 한 화면에 같이 보이므로)
  function candidates() {
    const d = SD(); if (!d || !d.ordersLoaded) return [];
    const pm = new Map(d.cache.map((p) => [p.id, p]));
    return d.orders.filter((o) => !o.cancelled && Number(o.amount) > Number(o.received_qty || 0) && !Number(o.received_qty || 0))
      .map((o) => ({ o, p: pm.get(o.product_id), age: ageOf(o) })).sort((a, b) => b.age - a.age);
  }
  function lastBatch() { try { const b = JSON.parse(localStorage.getItem(KEY) || "null"); return b && b.ids && b.ids.length && Date.now() - b.at < 14 * 86400000 ? b : null; } catch (e) { return null; } }

  async function cancelIds(ids, why) {
    const d = SD(); const byId = new Map(d.orders.map((o) => [o.id, o])); let ok = 0; const done = [];
    for (const id of ids) {
      try { const o = byId.get(id); await window.Store.update("orders", id, { cancelled: true, note: ((o && o.note) ? o.note + " · " : "") + why + " " + ymd(new Date()) }); ok++; done.push(id); } catch (e) {}
    }
    return { ok, done };
  }

  function bar() {
    let b = $("#old-bar"); if (b) return b;
    const list = $("#pend-list"); if (!list) return null;
    b = document.createElement("div"); b.id = "old-bar"; b.className = "old-bar"; list.parentNode.insertBefore(b, list);
    b.addEventListener("click", async (e) => {
      const c = e.target.closest("[data-od]"); if (c) { th = Number(c.dataset.od); dateStr = ""; skip.clear(); msg = ""; return refresh(); }
      if (e.target.closest("[data-otoggle]")) { open = !open; return refresh(); }
      const k = e.target.closest("[data-oskip]"); if (k) { k.checked ? skip.delete(k.dataset.oskip) : skip.add(k.dataset.oskip); return refresh(true); }
      if (e.target.closest("[data-ogo]")) return clean();
      if (e.target.closest("[data-oundo]")) return undo();
    });
    b.addEventListener("change", (e) => {
      if (e.target.id === "old-dt") { const v = e.target.value; if (!v) { dateStr = ""; return refresh(); } const d = new Date(v); d.setHours(0, 0, 0, 0); th = Math.max(1, Math.round((today0() - d) / 86400000)); dateStr = v; skip.clear(); msg = ""; refresh(); }
    });
    return b;
  }
  async function clean() {
    if (busy) return; const sel = candidates().filter((r) => r.age >= th && !skip.has(r.o.id)); if (!sel.length) return;
    busy = true; msg = "정리하는 중…"; refresh();
    const r = await cancelIds(sel.map((x) => x.o.id), "오래돼서 정리");
    if (r.done.length) { try { localStorage.setItem(KEY, JSON.stringify({ ids: r.done, at: Date.now() })); } catch (e) {} }
    msg = `✅ ${r.ok}건을 정리했어요 (취소 처리).` + (r.ok < sel.length ? ` ${sel.length - r.ok}건은 실패했습니다.` : "");
    skip.clear(); busy = false;
    try { await window.StockData.reload(); } catch (e) {} refresh();
  }
  async function undo() {
    const b = lastBatch(); if (!b || busy) return; busy = true; msg = "되돌리는 중…"; refresh(); let ok = 0;
    for (const id of b.ids) { try { await window.Store.update("orders", id, { cancelled: false }); ok++; } catch (e) {} }
    try { localStorage.removeItem(KEY); } catch (e) {}
    msg = `↩ ${ok}건을 되돌렸어요.`; busy = false;
    try { await window.StockData.reload(); } catch (e) {} refresh();
  }

  let obs = null, pending = false;
  function refresh(keepOpen) {
    const b = bar(); if (!b) return;
    const show = ["unpaid", "paid"].includes(sub()) && SD() && SD().ordersLoaded;
    b.hidden = !show; if (!show) return;
    const all = candidates(), old = all.filter((r) => r.age >= th), sel = old.filter((r) => !skip.has(r.o.id));
    const by = {}; sel.forEach((r) => { const v = vname(r.p, r.o); by[v] = (by[v] || 0) + 1; });
    const parts = Object.keys(by).map((k) => `${k} ${by[k]}`);
    const lb = lastBatch();
    const dmin = ymd(new Date(Date.now() - 60 * 86400000)), dmax = ymd(new Date());
    b.innerHTML = `<div class="ob-h"><b>🧹 오래된 주문 정리</b><span class="muted">자동으로 입고·결제 완료가 안 넘어간 오래된 주문을 한 번에 정리해요</span></div>
      <div class="ob-ctl"><span class="muted">기준</span>${[2, 3, 4, 7].map((n) => `<button type="button" class="chip${!dateStr && th === n ? " is-active" : ""}" data-od="${n}">${n}일 이상</button>`).join("")}
        <label class="ob-cal">📅 이 날짜 이전 <input type="date" id="old-dt" min="${dmin}" max="${dmax}" value="${esc(dateStr)}"></label></div>
      <div class="ob-sum"><b>${dateStr ? esc(dateStr) + " 이전" : th + "일 이상"} 지난 주문 ${old.length}건</b>${parts.length ? `<span class="muted"> (${esc(parts.join(" · "))})</span>` : ""}
        <span class="ob-sp"></span>
        ${old.length ? `<button type="button" class="btn" data-otoggle>${open ? "목록 접기 ▲" : "목록 보기·제외 ▼"}</button>` : ""}
        <button type="button" class="btn primary" data-ogo ${sel.length && !busy ? "" : "disabled"}>${sel.length}건 정리하기</button></div>
      ${open && old.length ? `<ul class="ob-list">${old.map((r) => `<li><label><input type="checkbox" data-oskip="${esc(r.o.id)}" ${skip.has(r.o.id) ? "" : "checked"}> <b>${esc(r.p ? r.p.name : "(삭제된 상품)")}</b> <span class="muted">${esc(vname(r.p, r.o))} · ${r.o.amount}${esc(r.o.unit || "")} · ${r.o.paid ? "결제 완료" : "결제 전"}</span></label><span class="ob-age">${r.age}일 지남</span></li>`).join("")}</ul>` : ""}
      <div class="ob-note muted">삭제가 아니라 취소 처리예요. 체크를 풀면 그 주문은 남기고, 입고가 일부라도 된 주문은 정리하지 않아요.</div>
      ${msg || lb ? `<div class="ob-msg">${esc(msg)}${lb ? ` <button type="button" class="btn small" data-oundo>↩ 최근 정리 되돌리기 (${lb.ids.length}건)</button>` : ""}</div>` : ""}`;
    decorate();
  }
  // 목록의 각 주문에 「N일 지남」 표시, 정리 대상은 붉게
  function decorate() {
    const list = $("#pend-list"); if (!list) return; if (obs) obs.disconnect();
    const d = SD(); const om = new Map(((d && d.orders) || []).map((o) => [o.id, o]));
    list.querySelectorAll("[data-pd-cancel]").forEach((btn) => {
      const o = om.get(btn.dataset.pdCancel), box = btn.closest(".pcard, .plr"); if (!o || !box) return;
      const age = ageOf(o), old = age >= th && !Number(o.received_qty || 0);
      let t = box.querySelector(".age-tag");
      if (!t) { t = document.createElement("span"); t.className = "age-tag"; const host = box.querySelector(".pc-sub, .ln small") || box; host.appendChild(t); }
      t.textContent = age === 0 ? "오늘" : age + "일 지남"; t.classList.toggle("old", old); box.classList.toggle("old-hl", old);
    });
    watch();
  }
  function watch() { const list = $("#pend-list"); if (!list) return; if (!obs) obs = new MutationObserver(() => { if (pending) return; pending = true; setTimeout(() => { pending = false; refresh(); autoRun(); }, 60); }); obs.observe(list, { childList: true }); }

  // 자동 정리 (관리자 설정): 주문 내역을 불러온 뒤 한 번, N일 이상 지난 미입고 주문을 취소 처리
  async function opts() { try { const { data } = await sb().from("store_settings").select("opts_json").maybeSingle(); return (data && data.opts_json) || {}; } catch (e) { return {}; } }
  async function autoRun() {
    if (autoRan) return; const d = SD(); if (!d || !d.ordersLoaded) return; autoRan = true;
    const o = await opts(); if (!o.oldAuto) return;
    const n = Number(o.oldDays) || 7;
    const rows = d.orders.filter((x) => !x.cancelled && Number(x.amount) > Number(x.received_qty || 0) && !Number(x.received_qty || 0) && ageOf(x) >= n);
    if (!rows.length) return;
    const r = await cancelIds(rows.map((x) => x.id), "자동 정리(" + n + "일 이상)");
    if (r.done.length) { try { localStorage.setItem(KEY, JSON.stringify({ ids: r.done, at: Date.now() })); } catch (e) {} }
    msg = `🤖 자동 정리: ${n}일 이상 지난 주문 ${r.ok}건을 취소 처리했어요.`;
    try { await window.StockData.reload(); } catch (e) {} refresh();
  }

  // 관리자 설정 카드
  async function renderAdmin() {
    const box = document.getElementById("oc2-card"); if (!box) return;
    const o = await opts(), on = !!o.oldAuto, n = Number(o.oldDays) || 7;
    box.innerHTML = `<h3>🧹 오래된 주문 자동 정리</h3>
      <p class="muted">켜면 주문 내역을 불러올 때, 아래 기간 이상 지났고 하나도 입고되지 않은 주문을 자동으로 취소 처리해요. (삭제 아님 · 화면의 「최근 정리 되돌리기」로 복구)</p>
      <div class="row"><label><input type="checkbox" id="oc2-on"${on ? " checked" : ""}> 자동 정리 사용</label>
        <select id="oc2-d">${[5, 7, 10, 14].map((x) => `<option value="${x}"${x === n ? " selected" : ""}>${x}일 이상</option>`).join("")}</select>
        <button type="button" class="btn primary" id="oc2-save">저장</button></div><p class="muted" id="oc2-msg"></p>`;
  }
  async function saveAdmin() {
    const m = document.getElementById("oc2-msg"); m.textContent = "저장 중…";
    const v = Object.assign({}, await opts(), { oldAuto: document.getElementById("oc2-on").checked, oldDays: Number(document.getElementById("oc2-d").value) || 7 });
    try {
      const { data: row } = await sb().from("store_settings").select("user_id").maybeSingle(); let er;
      if (row) ({ error: er } = await sb().from("store_settings").update({ opts_json: v, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
      else { const { data: s } = await sb().auth.getSession(); ({ error: er } = await sb().from("store_settings").insert({ user_id: s.session.user.id, opts_json: v })); }
      if (er) throw er; m.textContent = "✅ 저장했어요."; autoRan = false;
    } catch (e) { m.textContent = "저장하지 못했어요: " + (e.message || e); }
  }
  document.addEventListener("click", (e) => { if (e.target.closest("#oc2-save")) saveAdmin(); });
  const adm = document.getElementById("view-admin");
  if (adm) new MutationObserver(() => { if (adm.classList.contains("is-active")) renderAdmin(); }).observe(adm, { attributes: true, attributeFilter: ["class"] });
  // 메뉴(입고대기/상품 입고)가 바뀔 때도 갱신
  document.addEventListener("click", (e) => { if (e.target.closest(".sub, [data-orders-load]")) setTimeout(() => { refresh(); autoRun(); }, 400); });
  setTimeout(() => { watch(); refresh(); }, 1500);
})();
