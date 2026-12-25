// 원가율: 메뉴 카드(신호등) → 상세 패널 → 레시피 북에서 메뉴 고르기 → 재고 재료로 원가 계산
// 신호등 기준은 마진율(100 - 원가율). 매장별로 store_settings.cost_json { good, ok } 에 저장 (사장·마스터만 변경)
(function () {
  const root = document.getElementById("cost-root");
  if (!root) return;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sb = () => Store.client();
  const won = (n) => Math.round(Number(n || 0)).toLocaleString("ko-KR") + "원";
  const pct = (n) => (Math.round(n * 10) / 10).toFixed(1) + "%";
  const DEF = { good: 70, ok: 60 };
  const FACT = { kg: [1000, "g"], L: [1000, "ml"] };
  const LV = { g: { t: "좋음", c: "g" }, y: { t: "보통", c: "y" }, r: { t: "주의", c: "r" }, n: { t: "판매가 없음", c: "n" } };
  const isAdmin = () => document.body.classList.contains("role-owner") || document.body.classList.contains("role-master");
  const narrow = () => window.matchMedia("(max-width: 899px)").matches;

  let menus = [], ings = [], recipes = [], cfg = { ...DEF }, loaded = false;
  let cat = "전체", q = "", sort = "rate", onlyBad = false, selId = null;
  let mode = "list", pickQ = "", pickCat = "전체", draft = null, ingQ = "";

  // ---------- 계산 ----------
  function ingUnit(ic) { // 재고 재료 1기본단위(g·ml·개…)당 원가
    const price = Number(ic.price) || 0, cnt = Number(ic.buy_count) || 0, per = Number(ic.per_qty) || 0;
    if (!(price > 0 && cnt > 0 && per > 0)) return null;
    const f = FACT[ic.unit] || [1, ic.unit || "개"];
    return { cost: price / (cnt * per * f[0]), unit: f[1] };
  }
  function compCost(c) {
    if (c.ic_id) { const ic = ings.find((x) => x.id === c.ic_id); const u = ic && ingUnit(ic); if (u) return u.cost * (Number(c.usageQty) || 0); }
    return Number(c.purchaseQty) > 0 ? (Number(c.price) / Number(c.purchaseQty)) * Number(c.usageQty || 0) : 0;
  }
  const menuCost = (m) => (m.components || []).reduce((s, c) => s + compCost(c), 0);
  function stat(m) {
    const price = Number(m.selling_price) || 0, cost = menuCost(m);
    if (!(price > 0)) return { price, cost, rate: 0, mar: 0, lv: "n" };
    const rate = (cost / price) * 100, mar = 100 - rate;
    return { price, cost, rate, mar, lv: mar >= cfg.good ? "g" : mar >= cfg.ok ? "y" : "r" };
  }
  const target = (cost) => Math.ceil(cost / (1 - cfg.good / 100) / 100) * 100; // 좋음 기준이 되는 판매가 (100원 올림)
  const catOf = (m) => (m.category || "기타").replace(/류$/, "") || "기타";
  const LVORD = { r: 0, y: 1, n: 2, g: 3 };

  // ---------- 불러오기 ----------
  async function load() {
    try {
      const [a, b, c, d] = await Promise.all([
        Store.list("cost_menus", { order: "name" }),
        Store.list("ingredient_costs", { order: "name" }),
        Store.list("recipe_menus", { order: "sort" }).catch(() => []),
        sb().from("store_settings").select("cost_json").maybeSingle(),
      ]);
      menus = a; ings = b; recipes = c;
      const j = d && d.data && d.data.cost_json;
      cfg = { good: Number(j && j.good) || DEF.good, ok: Number(j && j.ok) || DEF.ok };
      loaded = true;
    } catch (e) { root.innerHTML = `<div class="card"><p class="muted">불러오기 실패: ${esc(e.message || e)}</p></div>`; return; }
    render();
  }

  // ---------- 1·2단계: 카드 목록 + 상세 ----------
  function visible() {
    const s = q.trim().toLowerCase();
    let list = menus.map((m) => ({ m, s: stat(m) }))
      .filter((x) => (cat === "전체" || catOf(x.m) === cat) && (!s || window.StockData.qMatch(x.m.name.toLowerCase(), s)) && (!onlyBad || x.s.lv === "r"));
    const by = { rate: (a, b) => LVORD[a.s.lv] - LVORD[b.s.lv] || b.s.rate - a.s.rate, margin: (a, b) => (b.s.price - b.s.cost) - (a.s.price - a.s.cost), name: (a, b) => a.m.name.localeCompare(b.m.name, "ko") };
    return list.sort(by[sort]);
  }
  function cardHtml(x) {
    const { m, s } = x;
    return `<button type="button" class="cr-card lv-${s.lv}${m.id === selId ? " sel" : ""}" data-id="${m.id}">
      <span class="cr-ch"><b>${esc(m.name)}</b><small>${esc(catOf(m))}</small></span>
      <span class="cr-rate">${s.lv === "n" ? "—" : pct(s.rate)}</span>
      <span class="cr-sub">${s.lv === "n" ? "판매가를 입력해 주세요" : `판매 ${won(s.price)} · 원가 ${won(s.cost)} · 마진 ${pct(s.mar)}`}</span></button>`;
  }
  function detailHtml(m, inPop) {
    const s = stat(m), rec = m.source_id && recipes.find((r) => "recipe:" + r.id === m.source_id);
    const rows = (m.components || []).map((c) => { const ic = c.ic_id && ings.find((x) => x.id === c.ic_id); return `<tr><td>${esc(c.name)}${ic ? "" : c.ic_id ? ' <small class="muted">(재고에서 삭제됨)</small>' : ""}</td><td class="muted">${esc(c.usageQty)}${esc(c.usageUnit || "")}</td><td class="r">${won(compCost(c))}</td></tr>`; }).join("");
    return `<div class="cr-dhd"><div><h3>${esc(m.name)}</h3><span class="muted">${esc(catOf(m))} · 판매가 ${s.price ? won(s.price) : "없음"}</span></div><button class="cr-x" data-act="close" aria-label="닫기">✕</button></div>
      <div class="cr-dm"><div class="cr-box lv-${s.lv}"><small>원가율 · ${LV[s.lv].t}</small><b>${s.lv === "n" ? "—" : pct(s.rate)}</b></div><div class="cr-box"><small>마진</small><b>${s.price ? won(s.price - s.cost) : "—"}</b><small>${s.price ? "마진율 " + pct(s.mar) : ""}</small></div></div>
      <table class="cr-tb"><tbody>${rows || '<tr><td class="muted" colspan="3">재료가 없어요</td></tr>'}</tbody><tfoot><tr><td colspan="2">원가 합계</td><td class="r">${won(s.cost)}</td></tr></tfoot></table>
      ${s.cost > 0 ? `<div class="cr-tip">원가율 ${100 - cfg.good}%(좋음)로 맞추려면 판매가 <b>${won(target(s.cost))}</b></div>` : ""}
      <div class="cr-acts"><button class="btn small" data-act="edit">✏ 수정</button>${rec ? `<button class="btn small" data-act="recipe">📖 레시피 보기</button>` : ""}<button class="btn small cr-del" data-act="del">🗑 삭제</button></div>${inPop ? "" : ""}`;
  }
  function chips() {
    const c = { g: 0, y: 0, r: 0 }; menus.forEach((m) => { const l = stat(m).lv; if (c[l] !== undefined) c[l]++; });
    return `<span class="cr-chip lv-g">좋음 ${c.g} · 마진 ${cfg.good}%↑</span><span class="cr-chip lv-y">보통 ${c.y} · ${cfg.ok}~${cfg.good}%</span><span class="cr-chip lv-r">주의 ${c.r} · ${cfg.ok}%↓</span>`;
  }
  function cats() { const set = new Set(menus.map(catOf)); return ["전체", ...[...set].sort((a, b) => a.localeCompare(b, "ko"))]; }

  function render() {
    if (!loaded) return;
    if (mode === "pick") return renderPick();
    if (mode === "edit") return renderEdit();
    if (cat !== "전체" && !cats().includes(cat)) cat = "전체";
    root.innerHTML = `<div class="card cr">
      <div class="cr-top"><h2>메뉴 원가율</h2><div class="cr-btns">${isAdmin() ? `<button class="btn small" data-act="cfg">⚙ 기준 설정</button>` : ""}<button class="btn small primary" data-act="new">＋ 원가 등록</button></div></div>
      <div class="cr-chips" id="cr-chips">${chips()}</div>
      <div class="cr-bar"><div class="cr-tabs">${cats().map((c) => `<button type="button" class="cr-tab${c === cat ? " on" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>
        <div class="cr-tools"><input id="cr-q" placeholder="🔍 메뉴 검색" value="${esc(q)}"><select id="cr-sort"><option value="rate"${sort === "rate" ? " selected" : ""}>원가율 높은순</option><option value="margin"${sort === "margin" ? " selected" : ""}>마진 큰 순</option><option value="name"${sort === "name" ? " selected" : ""}>이름순</option></select><label class="cr-bad"><input type="checkbox" id="cr-bad"${onlyBad ? " checked" : ""}> 주의만</label></div></div>
      <div class="cr-wrap${selId && !narrow() ? " open" : ""}"><div class="cr-grid" id="cr-grid"></div><div class="cr-panel" id="cr-panel"></div></div>
      <p class="muted" id="cr-msg"></p></div>`;
    renderBody();
  }
  function renderBody() {
    const g = root.querySelector("#cr-grid"); if (!g) return;
    const vs = visible();
    g.innerHTML = vs.map(cardHtml).join("") || `<p class="muted" style="padding:12px">${menus.length ? "찾는 메뉴가 없어요." : "아직 원가를 등록한 메뉴가 없어요. ＋ 원가 등록을 눌러 시작하세요."}</p>`;
    const sel = selId && menus.find((m) => m.id === selId);
    const wrap = root.querySelector(".cr-wrap"), p = root.querySelector("#cr-panel");
    if (sel && !narrow()) { wrap.classList.add("open"); p.innerHTML = detailHtml(sel, false); }
    else { wrap.classList.remove("open"); p.innerHTML = ""; }
  }
  function sheet(html, cls) {
    let d = document.getElementById("cr-dlg");
    if (!d) { d = document.createElement("dialog"); d.id = "cr-dlg"; document.body.appendChild(d); d.addEventListener("click", onClick); d.addEventListener("input", onInput); d.addEventListener("close", () => { if (d.dataset.kind === "detail") { selId = null; renderBody(); } }); }
    d.className = "cr-dlg " + (cls || ""); d.dataset.kind = cls || ""; d.innerHTML = html;
    if (!d.open) d.showModal();
    return d;
  }
  const closeSheet = () => { const d = document.getElementById("cr-dlg"); if (d && d.open) d.close(); };
  function openDetail(id) {
    selId = id;
    if (narrow()) { const m = menus.find((x) => x.id === id); if (m) sheet(detailHtml(m, true), "detail"); }
    renderBody();
  }

  // ---------- 기준 설정 (사장·마스터) ----------
  function cfgHtml(g, o) {
    const b = { g: [], y: [], r: [] };
    menus.forEach((m) => { const s = stat(m); if (s.lv === "n") return; (s.mar >= g ? b.g : s.mar >= o ? b.y : b.r).push(m.name); });
    const line = (k, t) => `<div><span class="cr-dot lv-${k}"></span> ${t} ${b[k].length}: <span class="muted">${esc(b[k].join(", ") || "-")}</span></div>`;
    return `<div class="cr-dhd"><div><h3>⚙ 원가율 기준 설정</h3><span class="muted">이 매장에만 적용 · 사장·마스터만 바꿀 수 있어요 · 마진율 기준</span></div><button class="cr-x" data-act="close" aria-label="닫기">✕</button></div>
      <div class="cr-cf"><span class="lvt lv-g">좋음</span> 마진 <input type="number" id="cf-g" min="1" max="99" step="1" value="${g}"> % 이상</div>
      <div class="cr-cf"><span class="lvt lv-y">보통</span> 마진 <input type="number" id="cf-o" min="1" max="99" step="1" value="${o}"> % 이상</div>
      <div class="cr-cf muted"><span class="lvt lv-r">주의</span> 나머지 (마진 ${o}% 미만, 자동)</div>
      <div class="cr-pv"><small class="muted">미리보기</small>${line("g", "좋음")}${line("y", "보통")}${line("r", "주의")}</div>
      <p class="cr-err" id="cf-err"></p>
      <div class="cr-acts sp"><button class="btn small" data-act="cfg-def">↺ 기본값으로</button><span><button class="btn small" data-act="close">취소</button> <button class="btn small primary" data-act="cfg-save">저장</button></span></div>`;
  }
  function cfgRefresh() {
    const d = document.getElementById("cr-dlg"); const g = Number(d.querySelector("#cf-g").value), o = Number(d.querySelector("#cf-o").value);
    const pv = document.createElement("div"); pv.innerHTML = cfgHtml(g, o);
    d.querySelector(".cr-pv").innerHTML = pv.querySelector(".cr-pv").innerHTML;
    d.querySelectorAll(".cr-cf")[2].innerHTML = pv.querySelectorAll(".cr-cf")[2].innerHTML;
    d.querySelector("#cf-err").textContent = "";
  }
  async function cfgSave() {
    const d = document.getElementById("cr-dlg"); const g = Math.round(Number(d.querySelector("#cf-g").value)), o = Math.round(Number(d.querySelector("#cf-o").value));
    const err = d.querySelector("#cf-err");
    if (!(g > 0 && g < 100 && o > 0 && o < 100)) return (err.textContent = "1~99 사이 숫자를 넣어 주세요.");
    if (o >= g) return (err.textContent = "보통 기준은 좋음 기준보다 낮아야 해요.");
    const v = { good: g, ok: o };
    try {
      const { data: row } = await sb().from("store_settings").select("user_id").maybeSingle();
      let er;
      if (row) ({ error: er } = await sb().from("store_settings").update({ cost_json: v, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
      else { const { data: s } = await sb().auth.getSession(); ({ error: er } = await sb().from("store_settings").insert({ user_id: s.session.user.id, cost_json: v })); }
      if (er) throw er;
      cfg = v; closeSheet(); render();
    } catch (e) { err.textContent = "저장 실패: " + (e.message || e); }
  }

  // ---------- 3단계: 레시피 북에서 메뉴 고르기 ----------
  const recName = (r) => (r.variant && !String(r.name).includes(r.variant) ? `${r.name} ${r.variant}` : r.name);
  const norm = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();
  function freeRecipes() {
    const used = new Set(menus.map((m) => m.source_id).filter(Boolean)), names = new Set(menus.map((m) => norm(m.name)));
    const seen = new Set(); // 같은 이름이 두 번 들어 있는 레시피는 하나만
    return recipes.filter((r) => { const k = norm(recName(r)); if (seen.has(k)) return false; seen.add(k); return !used.has("recipe:" + r.id) && !names.has(k); });
  }
  function renderPick() {
    const free = freeRecipes(), rc = ["전체", ...new Set(free.map((r) => r.cat))];
    if (!rc.includes(pickCat)) pickCat = "전체";
    root.innerHTML = `<div class="card cr">
      <div class="cr-top"><h2>＋ 원가 등록 <small class="muted">1. 메뉴 고르기</small></h2><button class="btn small" data-act="back">← 목록으로</button></div>
      <p class="muted">레시피 북에 있는 메뉴 중 아직 원가가 없는 것만 보여요. 고르면 이름과 분류가 자동으로 들어가요.</p>
      <div class="cr-bar"><div class="cr-tabs">${rc.map((c) => `<button type="button" class="cr-tab${c === pickCat ? " on" : ""}" data-pcat="${esc(c)}">${esc(c)}</button>`).join("")}</div><div class="cr-tools"><input id="cr-pq" placeholder="🔍 메뉴 검색" value="${esc(pickQ)}"></div></div>
      <div class="cr-plist" id="cr-plist"></div>
      <button class="btn small cr-manual" data-act="manual">＋ 레시피 북에 없는 메뉴 직접 입력</button></div>`;
    renderPickList();
  }
  function renderPickList() {
    const el = root.querySelector("#cr-plist"); if (!el) return;
    const s = pickQ.trim().toLowerCase();
    const list = freeRecipes().filter((r) => (pickCat === "전체" || r.cat === pickCat) && (!s || window.StockData.qMatch(recName(r).toLowerCase(), s)));
    el.innerHTML = list.map((r) => `<button type="button" class="cr-pi" data-rid="${r.id}"><b>${esc(recName(r))}</b><small>${esc(r.cat)}</small></button>`).join("") || `<p class="muted" style="padding:10px">${recipes.length ? "남은 메뉴가 없어요. 직접 입력을 눌러 주세요." : "레시피 북이 비어 있어요. 직접 입력을 눌러 주세요."}</p>`;
  }

  // ---------- 4단계: 재료·판매가 입력 ----------
  function startEdit(d) { draft = d; ingQ = ""; mode = "edit"; render(); }
  function draftStat() { return stat({ selling_price: draft.selling_price, components: draft.components }); }
  function compRow(c, i) {
    const ic = c.ic_id && ings.find((x) => x.id === c.ic_id), u = ic && ingUnit(ic);
    const info = c.ic_id ? (u ? `${won(u.cost * (u.unit === "g" || u.unit === "ml" ? 100 : 1))}/${u.unit === "g" || u.unit === "ml" ? "100" + u.unit : u.unit}` : "재고에 가격 없음") : `${won(c.price)} / ${c.purchaseQty}${esc(c.usageUnit || "개")}`;
    return `<div class="cr-ci" data-i="${i}"><span class="cr-cn"><b>${esc(c.name)}</b><small class="muted">${info}</small></span>
      <label class="cr-cq"><input type="number" min="0" step="any" data-cq="${i}" value="${c.usageQty ?? ""}" placeholder="0"><em>${esc(c.usageUnit || "개")}</em></label>
      <span class="cr-cc" data-cc="${i}">${won(compCost(c))}</span><button class="cr-x" data-rm="${i}" aria-label="빼기">✕</button></div>`;
  }
  function renderEdit() {
    const rec = draft.source_id && recipes.find((r) => "recipe:" + r.id === draft.source_id);
    root.innerHTML = `<div class="card cr">
      <div class="cr-top"><h2>${draft.id ? "✏ 원가 수정" : "＋ 원가 등록 <small class=\"muted\">2. 재료와 판매가</small>"}</h2><button class="btn small" data-act="${draft.id ? "back" : "new"}">← ${draft.id ? "목록으로" : "메뉴 다시 고르기"}</button></div>
      <div class="cr-ed">
        <div class="cr-edl">
          <div class="cr-f2"><label>메뉴 이름<input id="ed-name" value="${esc(draft.name)}"></label><label>분류<input id="ed-cat" value="${esc(draft.category)}" list="cr-catlist"></label></div>
          <datalist id="cr-catlist">${cats().filter((c) => c !== "전체").map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
          <h3>재료</h3><div id="ed-comps">${draft.components.map(compRow).join("") || '<p class="muted">아래에서 재고 상품을 검색해 재료를 넣으세요.</p>'}</div>
          <div class="cr-add"><input id="ed-ing" placeholder="🔍 재고 상품에서 재료 검색 (예: 햇반, 콜라)" value="${esc(ingQ)}" autocomplete="off"><div class="cr-res" id="ed-res"></div></div>
          <details class="cr-own"><summary>재고에 없는 재료 직접 넣기</summary><div class="cr-f2"><input id="ow-name" placeholder="재료 이름"><input id="ow-price" type="number" min="0" placeholder="구매 가격(원)"><input id="ow-qty" type="number" min="0" step="any" placeholder="구매 수량"><select id="ow-unit"><option>개</option><option>g</option><option>ml</option></select><button class="btn small" data-act="own">넣기</button></div></details>
        </div>
        <div class="cr-edr">
          ${rec ? `<div class="cr-ref"><b>📖 레시피 참고</b><ol>${(rec.steps || []).map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>` : ""}
          <label class="cr-price">판매가<input id="ed-price" type="number" min="0" step="100" value="${draft.selling_price || ""}" placeholder="판매가(원)"></label>
          <div id="ed-sum"></div>
          <p class="cr-err" id="ed-err"></p>
          <div class="cr-acts sp"><button class="btn small" data-act="back">취소</button><button class="btn primary" data-act="save">저장</button></div>
        </div></div></div>`;
    renderRes(); renderSum();
  }
  function renderSum() {
    const el = root.querySelector("#ed-sum"); if (!el) return;
    const s = draftStat();
    el.innerHTML = `<div class="cr-dm"><div class="cr-box"><small>원가</small><b>${won(s.cost)}</b></div><div class="cr-box lv-${s.lv}"><small>원가율 · ${LV[s.lv].t}</small><b>${s.lv === "n" ? "—" : pct(s.rate)}</b><small>${s.lv === "n" ? "" : "마진율 " + pct(s.mar)}</small></div></div>
      ${s.cost > 0 ? `<div class="cr-tip">원가율 ${100 - cfg.good}%(좋음)로 맞추려면 판매가 <b>${won(target(s.cost))}</b> <button class="btn small" data-act="usetarget">이 가격 쓰기</button></div>` : ""}`;
    draft.components.forEach((c, i) => { const cc = root.querySelector(`[data-cc="${i}"]`); if (cc) cc.textContent = won(compCost(c)); });
  }
  function renderRes() {
    const el = root.querySelector("#ed-res"); if (!el) return;
    const s = ingQ.trim().toLowerCase();
    if (!s) { el.innerHTML = ""; return; }
    const have = new Set(draft.components.map((c) => c.ic_id).filter(Boolean));
    const list = ings.filter((ic) => !have.has(ic.id) && window.StockData.qMatch((ic.name + " " + (ic.category || "")).toLowerCase(), s)).slice(0, 12);
    el.innerHTML = list.map((ic) => { const u = ingUnit(ic), big = u && (u.unit === "g" || u.unit === "ml"); return `<button type="button" class="cr-ri" data-ic="${ic.id}"><b>${esc(ic.name)}</b><small>${u ? `${won(u.cost * (big ? 100 : 1))}/${big ? "100" + u.unit : u.unit}` : "가격 없음 (재료 원가 계산기에서 입력)"}</small></button>`; }).join("") || '<p class="muted" style="padding:8px">찾는 재료가 없어요. 아래 "직접 넣기"를 쓰세요.</p>';
  }
  async function saveDraft() {
    const err = root.querySelector("#ed-err");
    draft.name = root.querySelector("#ed-name").value.trim(); draft.category = root.querySelector("#ed-cat").value.trim();
    if (!draft.name) return (err.textContent = "메뉴 이름을 입력해 주세요.");
    const row = { name: draft.name, category: draft.category || "기타", selling_price: Number(draft.selling_price) || 0, components: draft.components, source_id: draft.source_id || null };
    try {
      if (draft.id) await Store.update("cost_menus", draft.id, row); else draft.id = (await Store.insert("cost_menus", row)).id;
      selId = narrow() ? null : draft.id; mode = "list"; draft = null; await load();
    } catch (e) { err.textContent = "저장 실패: " + (e.message || e); }
  }

  // ---------- 이벤트 ----------
  async function onClick(e) {
    const t = e.target, $c = (s) => t.closest(s);
    const card = $c("[data-id]"); if (card && card.classList.contains("cr-card")) return openDetail(card.dataset.id);
    const tb = $c("[data-cat]"); if (tb) { cat = tb.dataset.cat; root.querySelectorAll(".cr-tab").forEach((b) => b.classList.toggle("on", b === tb)); return renderBody(); }
    const pc = $c("[data-pcat]"); if (pc) { pickCat = pc.dataset.pcat; return renderPick(); }
    const pi = $c("[data-rid]"); if (pi) { const r = recipes.find((x) => x.id === pi.dataset.rid); return startEdit({ name: recName(r), category: r.cat, selling_price: 0, components: [], source_id: "recipe:" + r.id }); }
    const ri = $c("[data-ic]"); if (ri) { const ic = ings.find((x) => x.id === ri.dataset.ic), u = ingUnit(ic); draft.components.push({ kind: "재료", ic_id: ic.id, name: ic.name, usageQty: "", usageUnit: u ? u.unit : ic.unit || "개" }); ingQ = ""; renderEdit(); const inp = root.querySelector(`[data-cq="${draft.components.length - 1}"]`); if (inp) inp.focus(); return; }
    const rm = $c("[data-rm]"); if (rm) { draft.components.splice(Number(rm.dataset.rm), 1); return renderEdit(); }
    const a = $c("[data-act]"); if (!a) return;
    const act = a.dataset.act, sel = menus.find((m) => m.id === selId);
    if (act === "close") { const d = document.getElementById("cr-dlg"); if (d && d.contains(a)) return closeSheet(); selId = null; return renderBody(); }
    if (act === "new") { mode = "pick"; pickQ = ""; return render(); }
    if (act === "back") { mode = "list"; draft = null; return render(); }
    if (act === "manual") return startEdit({ name: "", category: "", selling_price: 0, components: [], source_id: null });
    if (act === "cfg") return sheet(cfgHtml(cfg.good, cfg.ok), "cfg");
    if (act === "cfg-def") { const d = document.getElementById("cr-dlg"); d.querySelector("#cf-g").value = DEF.good; d.querySelector("#cf-o").value = DEF.ok; return cfgRefresh(); }
    if (act === "cfg-save") return cfgSave();
    if (act === "edit" && sel) { closeSheet(); return startEdit({ id: sel.id, name: sel.name, category: sel.category || "", selling_price: Number(sel.selling_price) || 0, components: JSON.parse(JSON.stringify(sel.components || [])), source_id: sel.source_id || null }); }
    if (act === "recipe" && sel) { closeSheet(); const tab = document.querySelector('.tab[data-tab="recipebook"]'); if (tab) tab.click(); return; }
    if (act === "del" && sel) { if (!confirm(`'${sel.name}' 원가를 삭제할까요?`)) return; try { await Store.remove("cost_menus", sel.id); closeSheet(); selId = null; await load(); } catch (er) { alert("삭제 실패: " + (er.message || er)); } return; }
    if (act === "own") {
      const n = root.querySelector("#ow-name").value.trim(), p = Number(root.querySelector("#ow-price").value) || 0, qn = Number(root.querySelector("#ow-qty").value) || 0;
      if (!n || !(p > 0) || !(qn > 0)) return (root.querySelector("#ed-err").textContent = "재료 이름, 구매 가격, 구매 수량을 모두 넣어 주세요.");
      draft.name = root.querySelector("#ed-name").value; draft.category = root.querySelector("#ed-cat").value;
      draft.components.push({ kind: "재료", name: n, price: p, purchaseQty: qn, purchaseUnit: root.querySelector("#ow-unit").value, usageQty: "", usageUnit: root.querySelector("#ow-unit").value });
      return renderEdit();
    }
    if (act === "usetarget") { const s = draftStat(); draft.selling_price = target(s.cost); root.querySelector("#ed-price").value = draft.selling_price; return renderSum(); }
    if (act === "save") return saveDraft();
  }
  function onInput(e) {
    const t = e.target;
    if (t.id === "cr-q") { q = t.value; return renderBody(); }
    if (t.id === "cr-sort") { sort = t.value; return renderBody(); }
    if (t.id === "cr-bad") { onlyBad = t.checked; return renderBody(); }
    if (t.id === "cr-pq") { pickQ = t.value; return renderPickList(); }
    if (t.id === "cf-g" || t.id === "cf-o") return cfgRefresh();
    if (!draft) return;
    if (t.id === "ed-ing") { ingQ = t.value; draft.name = root.querySelector("#ed-name").value; draft.category = root.querySelector("#ed-cat").value; return renderRes(); }
    if (t.id === "ed-price") { draft.selling_price = Number(t.value) || 0; return renderSum(); }
    if (t.id === "ed-name") draft.name = t.value;
    if (t.id === "ed-cat") draft.category = t.value;
    if (t.dataset.cq !== undefined) { draft.components[Number(t.dataset.cq)].usageQty = t.value === "" ? "" : Number(t.value); return renderSum(); }
  }
  root.addEventListener("click", onClick);
  root.addEventListener("input", onInput);
  root.addEventListener("change", (e) => { if (e.target.id === "cr-sort" || e.target.id === "cr-bad") onInput(e); });
  let wasNarrow = narrow();
  window.addEventListener("resize", () => { const n = narrow(); if (n !== wasNarrow) { wasNarrow = n; if (mode === "list") { closeSheet(); renderBody(); } } });

  window.CostModule = { render: () => { mode = "list"; return load(); } };
  window.LazyTab && window.LazyTab("cost", load);
})();
