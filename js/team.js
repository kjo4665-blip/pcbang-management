// 🏪 매장·직원: 매장 여러 개(운영자), 매장 마스터, 직원 코드 입장.
//  - 로그인 화면의 「직원 코드로 입장」 (이름 + 코드 → 직원 계정이 자동으로 만들어져 이 폰/PC에 유지됩니다)
//  - 로그인 후: 내 역할(owner 운영자 / master 매장 마스터 / staff 직원) 확인, 매장 전환, 소속 매장이 없으면 안내
//  - 「매장·직원」 메뉴: 매장 추가·마스터 지정(운영자), 직원 코드 만들기·직원 차단(운영자·마스터)
(function () {
  const cfg = window.APP_CONFIG || {};
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sb = () => window.Store.client();
  const fdt = (d) => new Date(d).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });
  const fcode = (c) => (c && c.length === 6 ? c.slice(0, 3) + "-" + c.slice(3) : c || "");
  const ROLE = { owner: "운영자(사장님)", master: "매장 마스터", staff: "직원" };
  const isMob = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  let stores = [], me = null, role = null, started = "";

  // ---------- 로그인 화면: 직원 코드로 입장 ----------
  (function () {
    const open = $("#btn-staff-code"), box = $("#staff-join"); if (!open || !box) return;
    const msg = (t) => { $("#sj-msg").textContent = t; };
    open.addEventListener("click", () => { box.hidden = !box.hidden; if (!box.hidden) setTimeout(() => $("#sj-code").focus(), 50); });
    $("#btn-staff-go").addEventListener("click", async () => {
      const nameEl = $("#sj-name"), name = nameEl ? nameEl.value.trim() : "", code = $("#sj-code").value.trim();
      if (code.replace(/[^A-Za-z0-9]/g, "").length !== 6) return msg("직원 코드 6자리를 입력해 주세요.");
      msg("입장 중…");
      let tok = ""; try { tok = localStorage.getItem("pcb_sj_tok") || ""; if (!tok) { tok = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()) + "-" + Date.now(); localStorage.setItem("pcb_sj_tok", tok); } } catch (e) { tok = String(Math.random()).slice(2) + Date.now(); }
      try {
        const r = await fetch(cfg.supabaseUrl + "/functions/v1/staff-join", { method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.supabaseKey, Authorization: "Bearer " + cfg.supabaseKey }, body: JSON.stringify({ code, name, tok }) });
        const j = await r.json();
        if (!r.ok || j.error) return msg(j.error || "입장하지 못했어요.");
        let { error } = await window.Store.signIn(j.email, j.password);
        if (error) { await new Promise((z) => setTimeout(z, 800)); ({ error } = await window.Store.signIn(j.email, j.password)); }
        if (error) return msg("입장 실패: " + error.message + " — 같은 코드를 한 번 더 눌러 보세요.");
        try { localStorage.setItem("pcb_land", "1"); } catch (e) {}
        location.reload();
      } catch (e) { msg("연결이 안 돼요. 인터넷을 확인해 주세요."); }
    });
    $("#sj-code").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#btn-staff-go").click(); });
  })();

  // ---------- 로그인 후: 역할·매장 확인 ----------
  async function setup(session) {
    if (!session || started === session.user.id) return;
    started = session.user.id;
    let claimed = 0;
    try { const r = await sb().rpc("claim_master"); claimed = r.data || 0; } catch (e) {}
    let list = [];
    try { const r = await sb().rpc("my_stores"); list = r.data || []; } catch (e) {}
    stores = list;
    if (claimed > 0) { location.reload(); return; }     // 마스터로 처음 연결된 직후: 한 번 새로 불러오기
    if (!stores.length) return noStore(session);
    me = stores.find((s) => s.is_active) || stores[0];
    role = me.role;
    document.body.classList.remove("role-owner", "role-master", "role-staff");
    document.body.classList.add("role-" + role);
    if (role === "staff") {                                   // 직원은 관리자 모드를 쓸 수 없게 (이 기기에 남은 관리자 상태도 끔)
      try { sessionStorage.removeItem("pcbang.pcadmin.until"); sessionStorage.removeItem("pcbang.mlock.until"); localStorage.removeItem("pcbang.mlock.forever"); } catch (e) {}
      window.MLock && window.MLock.lock && window.MLock.lock();
      window.PcMode && window.PcMode.lock && window.PcMode.lock();
    }
    if (role === "staff") landStaff();
    else { try { window.PcMode && window.PcMode.refresh && window.PcMode.refresh(); window.MLock && window.MLock.syncOpen && window.MLock.syncOpen(); } catch (e) {} }
    paintHeader();
    if (view && view.classList.contains("is-active")) render();
  }
  // 알바 첫 화면: 처음 입장하면 홈, 이후에도 알바가 못 쓰는 메뉴 주소로 열리면 홈으로 보냅니다
  function landStaff() {
    const ok = isMob ? ["home", "board", "schedule", "stock", "chat", "repair", "checklist", "suggest", "guide", "recipebook"] : ["board", "schedule", "home", "settle", "order", "notice", "chat", "attendance", "checklist", "repair", "suggest", "guide", "recipebook"];
    const first = "home";
    let flag = false; try { flag = localStorage.getItem("pcb_land") === "1"; localStorage.removeItem("pcb_land"); } catch (e) {}
    const cur = (location.hash || "#home").slice(1);
    if (!flag && ok.includes(cur)) return;
    try { window.MLock && window.MLock.syncOpen && window.MLock.syncOpen(); } catch (e) {}
    const b = document.querySelector('.tab[data-tab="' + first + '"]');
    if (b) { b.click(); try { history.replaceState({ tab: first }, "", "#" + first); } catch (e) {} }
  }
  function noStore(session) {
    let d = $("#tm-nostore");
    if (!d) { d = document.createElement("div"); d.id = "tm-nostore"; document.body.appendChild(d); }
    d.innerHTML = `<div class="tm-ns"><h3>🏪 소속된 매장이 없어요</h3>
      <p>이 계정(<b>${esc(session.user.email || "")}</b>)은 아직 어느 매장에도 연결되지 않았어요.</p>
      <p class="muted">• 매장 마스터라면: 사장님께 이 이메일을 마스터로 등록해 달라고 요청하세요.<br>• 알바라면: 로그아웃 후 「직원 코드로 입장」을 쓰세요.</p>
      <button class="btn primary" id="tm-ns-out">로그아웃</button></div>`;
    $("#tm-ns-out").onclick = async () => { await window.Store.signOut(); location.reload(); };
  }
  function paintHeader() {
    const nm = $("#store-name");
    if (me && nm && (stores.length > 1 || role !== "owner") && me.name) nm.textContent = me.name;
    if (me && me.name && !window.StoreName) { document.title = window.pageTitle ? window.pageTitle(me.name) : me.name; try { if (window.__paintChatWinBar) window.__paintChatWinBar(); } catch (e) {} }
    const brand = $(".brand-name");
    if (brand && stores.length > 1 && !$("#store-switch")) {
      const s = document.createElement("select"); s.id = "store-switch"; s.title = "매장 바꾸기";
      s.innerHTML = stores.map((x) => `<option value="${esc(x.id)}"${x.is_active ? " selected" : ""}>🏪 ${esc(x.name)}</option>`).join("");
      s.onchange = () => switchTo(s.value);
      brand.appendChild(s);
    }
    bindSheet();
  }
  // 폰: 헤더의 매장 이름을 누르면 아래에서 '매장 선택' 창이 올라옵니다 (좁은 화면에선 고르는 칸이 잘려서 안 보이므로)
  function bindSheet() {
    const nm = $("#store-name");
    document.body.classList.toggle("has-store-sheet", stores.length > 1);
    if (!nm || nm.dataset.ss) return;
    nm.dataset.ss = "1";
    nm.addEventListener("click", (e) => {
      if (stores.length < 2 || !window.matchMedia("(max-width: 700px)").matches) return;
      e.stopPropagation(); openSheet();
    });
  }
  function openSheet() {
    let d = $("#store-sheet"); if (d) d.remove();
    d = document.createElement("div"); d.id = "store-sheet";
    d.innerHTML = `<div class="ss-back"></div><div class="ss-box" role="dialog" aria-label="매장 선택"><div class="ss-h">매장 선택</div>` +
      stores.map((x) => { const cur = me && x.id === me.id, n = !cur ? unreadMap[x.id] || 0 : 0; return `<button class="ss-it${cur ? " cur" : ""}" data-id="${esc(x.id)}"><span>${esc(x.name)}</span>${cur ? "<b>✔</b>" : n ? `<i>새 채팅 ${n}</i>` : ""}</button>`; }).join("") + `</div>`;
    document.body.appendChild(d);
    const close = () => d.remove();
    d.querySelector(".ss-back").onclick = close;
    d.querySelectorAll(".ss-it").forEach((b) => b.onclick = () => { const id = b.dataset.id; close(); if (me && id === me.id) return; switchTo(id); });
  }
  async function switchTo(id, after) {
    const { error } = await sb().rpc("set_active_store", { p_store: id });
    if (error) { alert("매장을 바꾸지 못했어요: " + error.message); return; }
    try { if (after) sessionStorage.setItem("pcb_after_switch", after); } catch (e) {}
    location.reload();
  }
  // 알림을 눌러 들어온 경우: 그 매장으로 바꾸고 채팅을 엽니다
  function goStore(storeId, hash) {
    if (!storeId || !stores.some((x) => x.id === storeId)) return false;
    if (me && me.id === storeId) return false;
    switchTo(storeId, hash || "#chat"); return true;
  }
  function afterSwitch() {
    let h = ""; try { h = sessionStorage.getItem("pcb_after_switch") || ""; sessionStorage.removeItem("pcb_after_switch"); } catch (e) {}
    if (h) { setTimeout(() => { const n = h.replace("#", ""), tb = document.querySelector('.tab[data-tab="' + n + '"]'); if (tb) tb.click(); }, 600); }
    try { const u = new URL(location.href), sid = u.searchParams.get("store"); if (sid) { u.searchParams.delete("store"); history.replaceState(null, "", u.pathname + (u.search || "") + u.hash); goStore(sid, u.hash || "#chat"); } } catch (e) {}
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.type === "go" && e.data.store) goStore(e.data.store, e.data.hash || "#chat"); });
  // 다른 매장의 새 채팅 수 (오너만): 매장 고르는 칸에 표시
  const SEEN = "pcb.chatseen";
  const seenMap = () => { try { return JSON.parse(localStorage.getItem(SEEN) || "{}"); } catch (e) { return {}; } };
  const markSeen = () => { if (!me) return; const m = seenMap(); m[me.id] = new Date().toISOString(); try { localStorage.setItem(SEEN, JSON.stringify(m)); } catch (e) {} };
  let unreadMap = {};
  function paintUnread() {
    const sel = $("#store-switch"); if (!sel) return;
    [...sel.options].forEach((o) => { const x = stores.find((s) => s.id === o.value); if (!x) return; const n = o.value !== (me && me.id) ? unreadMap[o.value] || 0 : 0; o.textContent = "🏪 " + x.name + (n ? ` (새 채팅 ${n})` : ""); });
  }
  async function pollUnread() {
    if (role !== "owner" || stores.length < 2 || document.visibilityState !== "visible") return;
    const m = seenMap(); stores.forEach((s) => { if (!m[s.id]) m[s.id] = new Date().toISOString(); });
    try { localStorage.setItem(SEEN, JSON.stringify(m)); } catch (e) {}
    try { const r = await sb().rpc("chat_unread_counts", { p_since: m }); if (r.data) { unreadMap = r.data; paintUnread(); } } catch (e) {}
  }
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest('.tab[data-tab="chat"]')) { markSeen(); } });
  setInterval(pollUnread, 60000); setTimeout(pollUnread, 4000); setTimeout(afterSwitch, 1500);

  // ---------- 「매장·직원」 화면 ----------
  const view = $("#view-team");
  function shareCode(code, who) {
    const url = location.origin + location.pathname;
    const text = `[${me ? me.name : "매장"}] ${who}님 전용 입장 코드: ${fcode(code)}\n(24시간 안에, ${who}님만 쓸 수 있어요)\n\n1) ${url} 접속\n2) 「🔑 직원 코드로 입장」 누르고 코드만 입력`;
    return text;
  }
  async function render() {
    const root = $("#tm-root"); if (!root || !me) return;
    const canStaff = role === "owner" || role === "master";
    let html = `<div class="card"><div class="card-head"><h3>🏪 매장 · 직원</h3></div>
      <p class="tm-me">지금 매장 <b>${esc(me.name)}</b> · 내 역할 <span class="tm-badge">${esc(ROLE[role] || role)}</span></p></div>`;
    if (role === "owner") {
      html += `<div class="card"><div class="card-head"><h3>매장 목록</h3></div>
        <div class="tm-grid">${stores.map((s) => `<div class="tm-sc${s.is_active ? " cur" : ""}"><b>${esc(s.name)}</b>${s.is_active ? '<span class="tm-badge on">보는 중</span>' : ""}<span class="muted">마스터: ${s.master_email ? esc(s.master_email) : "<i>미지정</i>"}</span>
          <div class="tm-acts">${s.is_active ? `<button class="btn small hi" data-imp="${esc(s.id)}">⬇ 상품 가져오기</button>` : `<button class="btn small" data-sw="${esc(s.id)}">이 매장 보기</button>`}<button class="btn small" data-ed="${esc(s.id)}">✏️ 이름·마스터</button></div></div>`).join("")}</div>
        <div id="tm-imp"></div>
        <div class="tm-add"><b>＋ 매장 추가</b>
          <input id="tm-nn" placeholder="매장 이름 (예: 2호점)" maxlength="30" />
          <input id="tm-nm" type="email" placeholder="마스터 이메일 (나중에 지정해도 돼요)" />
          <button class="btn primary" id="tm-add">매장 만들기</button>
          <p class="muted">마스터는 앱에서 「처음 가입」을 이 이메일로 하면 자동으로 이 매장의 마스터가 돼요. 마스터는 자기 매장만 볼 수 있어요.</p></div></div>`;
    }
    if (canStaff) {
      let ov = { members: [], codes: [] };
      try { const r = await sb().rpc("staff_overview"); if (r.data) ov = r.data; } catch (e) {}
      const mem = (ov.members || []).filter((m) => m.role === "staff");
      let names = [];
      try { const er = await sb().from("employees").select("name,active"); names = (er.data || []).filter((x) => x.active !== false).map((x) => x.name); } catch (e) {}
      mem.forEach((m) => { if (m.name && !names.includes(m.name)) names.push(m.name); });
      html += `<div class="card"><div class="card-head"><h3>🔑 직원 코드 (${esc(me.name)})</h3></div>
        <div class="tm-who"><b>누구에게 줄 코드인가요?</b>
          <input id="tm-who" list="tm-names" placeholder="직원 이름 고르기 또는 직접 쓰기" maxlength="20" autocomplete="off" />
          <datalist id="tm-names">${names.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist></div>
        <button class="btn primary tm-big" id="tm-mk">＋ 이 직원 코드 만들기</button>
        <p class="muted">이름이 코드에 정해져요. 같은 이름으로 다시 만들면 예전 폰은 자동으로 막혀요 (폰을 바꿨을 때).</p>
        <div id="tm-newcode"></div>
        <div class="tm-sub">최근 코드</div>
        <div class="tm-list">${(ov.codes || []).length ? ov.codes.map((c) => {
          const exp = new Date(c.expires_at).getTime() < Date.now();
          const st = c.revoked ? "취소됨" : c.used ? "사용됨 (" + esc(c.used_name || "") + ")" : exp ? "만료" : "대기 중 · " + fdt(c.expires_at) + "까지";
          return `<div class="tm-row"><div class="tm-main"><b>${esc(c.for_name || "(이름 없음)")}</b> <span class="tm-code">${esc(fcode(c.code))}</span><div class="muted">${st}</div></div>${!c.revoked && !c.used && !exp ? `<div class="tm-acts"><button class="tm-ib dg" data-rv="${esc(c.code)}" aria-label="코드 취소" title="코드 취소">✕</button></div>` : ""}</div>`;
        }).join("") : '<p class="muted">아직 만든 코드가 없어요.</p>'}</div>
        <div class="tm-sub">입장한 직원 (${mem.length}명)</div>
        <div class="tm-list">${mem.length ? mem.map((m) => `<div class="tm-row${m.active ? "" : " off"}"><div class="tm-main"><b>${esc(m.name || "이름 없음")}</b><div class="muted">${fdt(m.since)} 입장 ${m.active ? "" : "· 차단됨"}</div></div>
          <div class="tm-acts"><button class="tm-ib ${m.active ? "dg" : ""}" data-bl="${esc(m.user_id)}" data-on="${m.active ? "0" : "1"}" aria-label="${m.active ? "차단" : "차단 해제"}" title="${m.active ? "차단" : "차단 해제"}">${m.active ? "⛔" : "↩"}</button></div></div>`).join("") : '<p class="muted">아직 없어요. 코드를 만들어 알바에게 보내 주세요.</p>'}</div></div>`;
    }
    root.innerHTML = html;
  }
  if (view) {
    view.addEventListener("click", async (e) => {
      const t = e.target.closest("button"); if (!t) return;
      try {
        if (t.dataset.sw) return switchTo(t.dataset.sw);
        if (t.id === "tm-add") {
          const n = $("#tm-nn").value.trim(), m = $("#tm-nm").value.trim();
          if (!n) return alert("매장 이름을 써 주세요.");
          const { error } = await sb().rpc("create_store", { p_name: n, p_master_email: m || null });
          if (error) return alert("만들지 못했어요: " + error.message);
          const r = await sb().rpc("my_stores"); stores = r.data || stores; render(); return;
        }
        if (t.dataset.imp) {
          const others = stores.filter((x) => !x.is_active);
          const box = $("#tm-imp");
          if (!others.length) { box.innerHTML = '<p class="muted">가져올 다른 매장이 없어요.</p>'; return; }
          box.innerHTML = `<div class="tm-impbox"><b>어느 매장에서 가져올까요?</b>
            <select id="tm-from">${others.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select>
            <div class="tm-ck"><label><input type="checkbox" value="products" checked /> 상품</label><label><input type="checkbox" value="ingredients" checked /> 재료 원가</label><label><input type="checkbox" value="recipes" checked /> 레시피</label><label><input type="checkbox" value="checklist" /> 업무리스트</label></div>
            <p class="muted">이미 있는 항목은 건너뛰어요. 재고 수량·발주·직원·정산은 가져오지 않아요.</p>
            <div class="tm-acts"><button class="btn small" id="tm-imp-x">취소</button><button class="btn primary" id="tm-imp-go">가져오기</button></div><div id="tm-imp-r" class="muted"></div></div>`;
          box.scrollIntoView({ block: "center", behavior: "smooth" }); return;
        }
        if (t.id === "tm-imp-x") { $("#tm-imp").innerHTML = ""; return; }
        if (t.id === "tm-imp-go") {
          const kinds = [...document.querySelectorAll(".tm-ck input:checked")].map((x) => x.value);
          if (!kinds.length) return alert("가져올 항목을 하나 이상 골라 주세요.");
          const from = $("#tm-from").value, nm = (stores.find((x) => x.id === from) || {}).name || "";
          if (!confirm(`'${nm}' 매장의 정보를 지금 보고 있는 '${me.name}' 매장으로 복사할까요?`)) return;
          t.disabled = true; t.textContent = "가져오는 중…";
          const { data, error } = await sb().rpc("copy_store_data", { p_from: from, p_kinds: kinds });
          t.disabled = false; t.textContent = "가져오기";
          if (error) return alert("가져오지 못했어요: " + error.message);
          $("#tm-imp-r").textContent = `✔ 상품 ${data.products}개 · 재료 원가 ${data.ingredients}개 · 레시피 ${data.recipes}개 · 업무리스트 ${data.checklist}개를 가져왔어요. 화면을 새로고침하면 보여요.`;
          return;
        }
        if (t.dataset.ed) {
          const s = stores.find((x) => x.id === t.dataset.ed); if (!s) return;
          const n = prompt("매장 이름", s.name); if (n === null) return;
          const m = prompt("마스터 이메일 (비우면 지정 안 함)", s.master_email || ""); if (m === null) return;
          const { error } = await sb().rpc("update_store", { p_store: s.id, p_name: n, p_master_email: m });
          if (error) return alert("저장하지 못했어요: " + error.message);
          const r = await sb().rpc("my_stores"); stores = r.data || stores; me = stores.find((x) => x.is_active) || me; paintHeaderName(); render(); return;
        }
        if (t.id === "tm-mk") {
          const who = ($("#tm-who").value || "").trim();
          if (!who) { $("#tm-who").focus(); return alert("누구에게 줄 코드인지 이름을 먼저 골라 주세요."); }
          const { data, error } = await sb().rpc("create_staff_code", { p_name: who });
          if (error) return alert("코드를 만들지 못했어요: " + error.message);
          const text = shareCode(data, who);
          await render();
          const box = $("#tm-newcode");
          if (box) { box.innerHTML = `<div class="tm-new"><div class="tm-who2">${esc(who)}님 전용</div><div class="tm-codebig">${esc(fcode(data))}</div><div class="muted">24시간 · ${esc(who)}님만 사용</div>
            <div class="row">${isMob ? "" : '<button class="btn primary" id="tm-gm">📱 구글 메시지</button>'}<button class="btn ${isMob ? "primary" : ""}" id="tm-share">📤 공유 (${isMob ? "카톡·문자" : "메일·아이메시지"})</button><button class="btn" id="tm-copy">📋 복사 (카톡용)</button></div></div>`;
            box.dataset.text = text; box.scrollIntoView({ block: "center", behavior: "smooth" }); }
          return;
        }
        if (t.id === "tm-share" || t.id === "tm-copy" || t.id === "tm-gm") {
          const text = $("#tm-newcode").dataset.text || "";
          if (t.id === "tm-share" && navigator.share) { try { await navigator.share({ text }); return; } catch (x) { if (x && x.name === "AbortError") return; } }
          let ok = true;
          try { await navigator.clipboard.writeText(text); } catch (x) { ok = false; prompt("복사해서 보내 주세요", text); }
          if (t.id === "tm-gm") { window.open("https://messages.google.com/web/conversations/new", "gmsg"); if (ok) t.textContent = "✔ 글 복사됨 · 열린 창에서 번호 입력 → 붙여넣기(Cmd/Ctrl+V)"; }
          else if (ok) t.textContent = "✅ 복사됨";
          return;
        }
        if (t.dataset.rv) { if (!confirm("이 코드를 취소할까요?")) return; await sb().rpc("revoke_code", { p_code: t.dataset.rv }); return render(); }
        if (t.dataset.bl) {
          const on = t.dataset.on === "1";
          if (!on && !confirm("이 직원을 차단할까요? 바로 앱을 못 쓰게 돼요. (나중에 해제할 수 있어요)")) return;
          const { error } = await sb().rpc("block_member", { p_user: t.dataset.bl, p_on: on });
          if (error) return alert("처리하지 못했어요: " + error.message);
          return render();
        }
      } catch (x) { alert("오류가 났어요: " + (x.message || x)); }
    });
    new MutationObserver(() => { if (view.classList.contains("is-active")) render(); }).observe(view, { attributes: true, attributeFilter: ["class"] });
  }
  function paintHeaderName() { const nm = $("#store-name"); if (me && nm && (stores.length > 1 || role !== "owner")) nm.textContent = me.name; const sel = $("#store-switch"); if (sel) sel.innerHTML = stores.map((x) => `<option value="${esc(x.id)}"${x.is_active ? " selected" : ""}>🏪 ${esc(x.name)}</option>`).join(""); }

  // ---------- 시작 ----------
  try {
    sb().auth.onAuthStateChange((ev, s) => {
      if (s) setTimeout(() => setup(s), 0);
      else { started = ""; role = null; document.body.classList.remove("role-owner", "role-master", "role-staff"); const sw = $("#store-switch"); if (sw) sw.remove(); const d = $("#tm-nostore"); if (d) d.remove(); }
    });
  } catch (e) {}
  window.Team = { role: () => role, store: () => me, stores: () => stores, goStore };
})();
