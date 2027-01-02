(function () {
  const { $, $$, esc } = window.UI;
  const T = "products";
  let auditMode = false;
  let cache = [], hiddenList = [];   // hiddenList: 숨긴 상품 (재고 체크·알림·발주·조사에서 모두 제외)
  let orders = [], ordersLoaded = false;   // 주문 기록은 "📥 주문 내역 불러오기"를 눌렀을 때만 가져옵니다
  let openOrd = null;
  let filter = "all";
  let catFilter = "";
  let sub = "all";
  const isLow = (p) => Number(p.min_qty) > 0 && Number(p.qty) <= Number(p.min_qty);

  function setMsg(t) { $("#stock-msg").textContent = t; }

  async function load() {
    const all = await Store.list(T, { order: "name", ascending: true });
    cache = all.filter((p) => !p.hidden); hiddenList = all.filter((p) => p.hidden);
    await loadCj(); await loadExtraCats();
    if (window.VendorUse) await window.VendorUse.load(true).catch(() => {});
    if (ordersLoaded) orders = await listOrders();   // 이미 불러온 뒤에는 최신으로 유지
    return cache;
  }
  // 🛒 자동 담기 결과: 최근 24시간 안에 담음/실패/중복/품절/확인필요가 된 품목은 부족 목록에서 빼고 따로 모아 보여 줍니다.
  let cj = {}, cjShow = new Set(), ordInfo = {}, extraCats = [];   // extraCats: 상품 없이 미리 만들어 둔 분류 (store_settings.opts_json.extraCats)
  const catList = (arr) => [...new Set([...arr, ...extraCats])].sort((a, b) => a.localeCompare(b, "ko"));   // ordInfo[상품id] = {at: 가장 오래된 주문 시각, paid: 결제 여부}
  // 🔎 초성 검색: "ㄱㅊㄱㄹ" → 고추가루, "고ㅊ" 처럼 섞어도 됩니다
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  const choOf = (c) => { const n = c.charCodeAt(0) - 44032; return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : c; };
  const qMatch = (text, q) => {
    if (!q) return true;
    if (text.includes(q)) return true;
    if (!/[ㄱ-ㅎ]/.test(q)) return false;
    const t = [...text], k = [...q];
    for (let i = 0; i + k.length <= t.length; i++) { let ok = true; for (let j = 0; j < k.length; j++) { const a = t[i + j], b = k[j]; if (a !== b && !(/[ㄱ-ㅎ]/.test(b) && choOf(a) === b)) { ok = false; break; } } if (ok) return true; }
    return false;
  };
  const CJ_L = { ordered: "📥 입고대기", added: "✅ 담음", failed: "⚠️ 실패", skipped: "⏭️ 중복", soldout: "🚫 품절", review: "🔍 확인 필요" };
  async function loadCj() {
    try {
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { data } = await Store.shared("cj24", () => Store.client().from("cart_jobs").select("product_id,status,note,updated_at").gte("updated_at", since).in("status", ["added", "failed", "skipped", "soldout", "review"]).order("updated_at", { ascending: true }).limit(500));
      const m = {};
      (data || []).forEach((j) => { if (!j.product_id) return; if (j.status === "skipped" && /중지/.test(j.note || "")) return; m[j.product_id] = j; });
      try { // 물건이 아직 안 들어온 주문(결제 전·후 모두)이 있는 품목도 처리된 것으로 봅니다
        const od = await Store.shared("openOrders", () => Store.client().from("orders").select("product_id,amount,received_qty,created_at,paid").eq("cancelled", false).eq("received", false).limit(1000));
        const oi = {};
        (od.data || []).forEach((o) => { if (o.product_id && Number(o.amount) > Number(o.received_qty || 0)) { m[o.product_id] = { product_id: o.product_id, status: "ordered", note: "주문함·입고 기다리는 중" }; const x = oi[o.product_id]; oi[o.product_id] = { at: x && x.at < o.created_at ? x.at : o.created_at, paid: !!(x && x.paid) || !!o.paid }; } });
        ordInfo = oi;
      } catch (e) {}
      cj = m;
    } catch (e) { cj = {}; }
  }
  // 🛒 담기 1: 카드에서 한 개씩 직접 담은 품목은 부족 목록에 남겨 둡니다 (이 기기에서 24시간)
  let one = {};   // one[id] = {n: 담은 횟수, t: 시각}
  const oneRun = {};   // oneRun[id] = 지금 담는 중이거나 마지막 결과
  try { one = JSON.parse(localStorage.getItem("pcb_one") || "{}") || {}; } catch (e) {}
  const oneOf = (id) => (one[id] && Date.now() - one[id].t < 24 * 3600 * 1000 ? one[id] : null);
  const oneSave = () => { try { localStorage.setItem("pcb_one", JSON.stringify(Object.fromEntries(Object.entries(one).filter(([k]) => oneOf(k))))); } catch (e) {} };
  const cjHide = (p) => !!cj[p.id] && !cjShow.has(p.id) && !oneOf(p.id);
  function oneHtml(p) {
    // 새로고침해서 방금 결과가 없으면 서버 기록(cj)을 보고 표시합니다
    const j = cj[p.id], r = oneRun[p.id] || (j ? { st: j.status, label: CJ_L[j.status], note: ["added", "ordered"].includes(j.status) ? "" : String(j.note || "").slice(0, 60) } : {});
    const n = (oneOf(p.id) || {}).n || 0, noLink = !p.link && p.vendor !== "동원홈푸드";
    const bad = !r.busy && ["failed", "soldout", "review", "skipped"].includes(r.st);
    const text = noLink ? "링크 없음" : r.busy ? r.label || "⏳ 보내는 중" : bad ? `${r.label} · 다시` : n ? `✅ ${n}개 담음 · ${isF() ? "더 담기" : "1개 더"}` : ["added", "ordered"].includes(r.st) ? `✅ 담음 · ${isF() ? "더 담기" : "1개 더"}` : isF() ? "🛒 담기" : "🛒 담기 1";
    return `<div class="sc-one" data-onebox="${p.id}"><button type="button" class="sc-ed sc-onebtn${bad ? " bad" : !r.busy && (n || ["added", "ordered"].includes(r.st)) ? " ok" : ""}" data-one="${p.id}"${noLink || r.busy ? " disabled" : ""}>${esc(text)}</button>${r.note ? `<small>${esc(r.note)}</small>` : ""}</div>`;
  }
  const oneDraw = (p) => $$(`[data-onebox="${p.id}"]`).forEach((el) => (el.outerHTML = oneHtml(p)));
  async function addOne(id) {
    const p = cache.find((x) => String(x.id) === id); if (!p || !window.CartOne || (oneRun[p.id] || {}).busy) return;
    const done = (oneOf(p.id) || {}).n || (cj[p.id] && ["added", "ordered"].includes(cj[p.id].status));
    const qty = isF() ? lfQty.get(p.id) || 1 : 1;   // F 화면에서는 카드의 −/+ 로 고른 개수
    if (done && !confirm(`'${p.name}'\n\n이미 담았거나 주문한 상품이에요. ${qty}개 더 담을까요?`)) return;
    const prev = oneRun[p.id];
    oneRun[p.id] = { busy: true }; oneDraw(p);
    // 아직 담는 중인 작업이 있으면(새로고침·다른 기기) 한 번 더 물어봅니다
    try {
      const w = await Store.client().from("cart_jobs").select("id").eq("product_id", p.id).in("status", ["pending", "running"]).gte("created_at", new Date(Date.now() - 30 * 60000).toISOString()).limit(1);
      if (w.data && w.data.length && !confirm(`'${p.name}'\n\n아직 담는 중인 작업이 있어요. 그래도 ${qty}개 더 담을까요?`)) { oneRun[p.id] = prev; oneDraw(p); return; }
    } catch (e) {}
    one[p.id] = { n: (oneOf(p.id) || {}).n || 0, t: Date.now() }; oneSave();
    window.CartOne({ ...p, order_qty: qty }, (st, label, note) => {
      const busy = st === "pending" || st === "running";
      if (st === "added") { one[p.id] = { n: ((one[p.id] || {}).n || 0) + qty, t: Date.now() }; oneSave(); }
      oneRun[p.id] = { busy, st, label, note: st === "added" ? "" : String(note || "").slice(0, 60) };
      oneDraw(p);
    });
  }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-one]"); if (b) addOne(b.dataset.one); });
  // ── 스타일 F 전용 화면 (부족 재고 카드 · 입고 확인 업체 버튼). 다른 스타일은 그대로입니다 ──
  const isF = () => document.body.dataset.look === "f" || document.body.dataset.skin === "d";   // F·D 는 같은 카드 화면
  const lfQty = new Map(), lfSel = new Set();   // 다시 그려도 고른 개수·선택이 유지됩니다
  let lfPend = "전체", lfShown = [];
  const lfChips = (attr, list, cur) => `<div class="lf-chips">${list.map(([k, label]) => `<button type="button" class="lf-chip${k === cur ? " on" : ""}" ${attr}="${esc(k)}">${esc(label)}</button>`).join("")}</div>`;
  // 스타일 D: 거래처별 부족 품목 막대그래프 (막대를 누르면 그 거래처만)
  function ldChart(lows, vs) {
    if (document.body.dataset.skin !== "d") return "";
    const n = (v) => lows.filter((p) => lowKey(p) === v).length, max = Math.max(1, ...vs.map(n));
    const top = lowV === "전체" ? vs.reduce((m, v) => (n(v) > n(m) ? v : m), vs[0]) : lowV;   // 전체일 땐 가장 많은 거래처를 진하게
    return `<div class="ld-chart"><div class="ld-lb"><span>거래처별 부족 품목</span><span>전체 ${cache.length}개</span></div><div class="ld-num">${lows.length}<s>개</s></div>
      <div class="ld-bars">${vs.map((v) => `<button type="button" data-lfv="${esc(v)}" class="${v === top ? "on" : ""}" title="${esc(v)} ${n(v)}개"><em>${n(v)}</em><i style="height:${Math.max(3, Math.round((n(v) / max) * 40))}px"></i><span>${esc(v)}</span></button>`).join("")}</div></div>`;
  }
  // 🛒 선택한 구매처의 담기 버튼 줄 (D): 자동 담기가 되는 구매처는 「자동 담기」, 아니면 「링크 열기」. 실제 동작은 맨 아래 구매처 카드의 원래 버튼을 대신 눌러 줍니다.
  function vendBar(lows) {
    if (document.body.dataset.skin !== "d" || lowV === "전체") return "";
    const auto = MAIN3.includes(lowV), n = lows.filter((p) => lowKey(p) === lowV).length;
    return `<div class="ld-vbar"><div class="ld-vt"><b>${auto ? "📦" : "🔗"} ${esc(lowV)} · 부족 ${n}종</b><small>${auto ? "자동 담기가 연결된 구매처예요. 누르면 부족 품목이 장바구니에 담겨요" : "자동 담기가 없는 구매처예요. 링크로 열어서 담아 주세요"}</small></div>
      <button type="button" class="ld-vgo" data-vproxy="main">${auto ? `🛒 ${esc(lowV)} 자동 담기` : "🔗 링크 열기"}</button><button type="button" class="ld-vman" data-vproxy="man">✋ 수동 담기</button></div>`;
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-vproxy]"); if (!b) return;
    const card = [...document.querySelectorAll("#low-cards .vcard")].find((c) => c.dataset.lowv === lowV); if (!card) return;
    const t = card.querySelector(b.dataset.vproxy === "man" ? ".cbtn.man" : ".cbtn:not(.man)"); if (t) t.click();
  });
  const lfVendors = (lows) => vKeys().filter((v) => !vOff(v) && (lows.some((p) => lowKey(p) === v) || v === lowV));
  function lfLow(rows) {
    const lows = cache.filter((p) => isLow(p) && vOn(p) && !cjHide(p));
    const vs = lfVendors(lows);
    lfShown = rows.map((p) => p.id);
    const chips = lfChips("data-lfv", [["전체", "전체"], ...vs.map((v) => [v, v])], lowV) + vendBar(lows);
    if (!rows.length) return chips + `<p class="muted">보여줄 부족 품목이 없습니다. 아래 "먼저 확인"에 있는 품목은 세어 주면 여기에 나옵니다.</p>`;
    return chips + `<ul class="lf-list${curView() === "frame" ? " frame" : ""}">${rows.slice().sort((a, b) => a.name.localeCompare(b.name, "ko")).map((p) => `<li class="lf-card">
      <div class="lf-top"><button type="button" class="lf-ic${lfSel.has(p.id) ? " on" : ""}" data-lfsel="${p.id}" aria-pressed="${lfSel.has(p.id)}" title="눌러서 선택">${p.photo_url ? `<img src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<span class="sc-photo none">📦</span>`}</button>
        <div class="lf-nm"><b>${esc(p.name)}</b><small>${esc(p.cat || "분류 없음")} · 현재 ${p.qty} / 최소 ${p.min_qty || 0}</small></div>
        <span class="lf-sub"><button type="button" class="sc-ed" data-edit="${p.id}" title="품목 수정">✏️</button><button type="button" class="sc-ed hide-adm" data-hide="${p.id}" data-hname="${esc(p.name)}" title="이 매장에서 안 쓰는 상품 숨기기">🙈</button></span></div>
      <div class="lf-act"><span class="lf-q"><button type="button" data-lfq="-1" data-id="${p.id}" aria-label="줄이기">−</button><b>${lfQty.get(p.id) || 1}</b><button type="button" data-lfq="1" data-id="${p.id}" aria-label="늘리기">+</button></span>${oneHtml(p)}</div></li>`).join("")}</ul>
      <button type="button" class="lf-bulk" data-lfbulk${lfCount() ? "" : " disabled"}>${lfBulkText()}</button>${lfAllHtml()}`;
  }
  const lfCount = () => lfShown.filter((id) => lfSel.has(id)).length;
  const lfBulkText = () => (lfCount() ? `선택한 ${lfCount()}개 장바구니에 담기` : "아이콘을 눌러 담을 품목을 고르세요");
  // 담을 수 없는 것: 링크 없음(동원 제외)·담는 중·이미 담았거나 주문함
  const lfSkip = (p) => (!p.link && p.vendor !== "동원홈푸드") || (oneRun[p.id] || {}).busy || (oneOf(p.id) || {}).n || (cj[p.id] && ["added", "ordered"].includes(cj[p.id].status));
  // 🛒 지금 화면에 보이는 품목 전부를 고르지 않고 한 번에 담기
  function lfAllHtml() {
    const n = lfShown.map((id) => cache.find((p) => p.id === id)).filter((p) => p && !lfSkip(p)).length;
    return `<button type="button" class="lf-bulk" data-lfall${n ? "" : " disabled"}>🛒 전체 품목 담기 (${n}개)</button>`;
  }
  async function lfBulk(all) {
    const picked = lfShown.filter((id) => all || lfSel.has(id)).map((id) => cache.find((p) => p.id === id)).filter(Boolean);
    const go = picked.filter((p) => !lfSkip(p));
    if (!go.length) return alert("담을 수 있는 품목이 없어요. (링크가 없거나 이미 담은 품목)");
    if (!confirm(`${go.length}개 품목을 장바구니에 담을까요?\n\n${go.map((p) => `· ${p.name} × ${lfQty.get(p.id) || 1}`).join("\n")}${go.length < picked.length ? `\n\n링크가 없거나 이미 담은 ${picked.length - go.length}개는 뺍니다.` : ""}`)) return;
    for (const p of go) { await addOne(String(p.id)); lfSel.delete(p.id); }
    render();
  }
  document.addEventListener("click", (e) => {
    const q = e.target.closest("[data-lfq]");
    if (q) { const p = cache.find((x) => String(x.id) === q.dataset.id); if (!p) return; const n = Math.max(1, (lfQty.get(p.id) || 1) + Number(q.dataset.lfq)); lfQty.set(p.id, n); q.parentNode.querySelector("b").textContent = n; return; }
    const s = e.target.closest("[data-lfsel]");
    if (s) {
      const p = cache.find((x) => String(x.id) === s.dataset.lfsel); if (!p) return;
      lfSel.has(p.id) ? lfSel.delete(p.id) : lfSel.add(p.id); s.classList.toggle("on", lfSel.has(p.id)); s.setAttribute("aria-pressed", lfSel.has(p.id));
      const b = $("[data-lfbulk]"); if (b) { b.textContent = lfBulkText(); b.disabled = !lfCount(); } return;
    }
    if (e.target.closest("[data-lfbulk]")) return lfBulk();
    if (e.target.closest("[data-lfall]")) return lfBulk(true);
    const v = e.target.closest("[data-lfv]");
    if (v) {
      const fromChart = !!v.closest(".ld-chart");   // 그래프를 누르면 아래 품목 카드까지 내려감
      lowV = v.dataset.lfv; try { localStorage.setItem("pcb_lowv", lowV); } catch (x) {}
      return Promise.resolve(render()).then(() => { if (fromChart) $("#stock-list").scrollIntoView({ behavior: "smooth", block: "start" }); });
    }
    const pv = e.target.closest("[data-lfpv]");
    if (pv) { lfPend = pv.dataset.lfpv; render(); }
  });
  let lfWas = isF();
  window.addEventListener("skinchange", () => { if (isF() !== lfWas) { lfWas = isF(); if (cache.length) render(); } });

  function renderCj() {
    const box = $("#cj-box"); if (!box) return;
    const list = sub === "low" ? cache.filter((p) => isLow(p) && vOn(p) && cj[p.id] && cj[p.id].status !== "ordered" && !cjShow.has(p.id) && !oneOf(p.id) && (lowV === "전체" || lowKey(p) === lowV)) : [];
    box.hidden = !list.length; if (!list.length) { box.innerHTML = ""; return; }
    const bad = list.filter((p) => ["failed", "review", "soldout"].includes(cj[p.id].status)).length;
    box.innerHTML = `<details${bad ? " open" : ""}><summary>🛒 자동 담기 처리됨 <b class="cj-n">${list.length}</b>품목${bad ? ` · <span class="cj-bad">확인 필요 ${bad}</span>` : ""} <span class="muted">(이미 담았거나 주문해서 목록·개수에서 뺐어요)</span> <button type="button" class="btn small danger hide-adm cj-clr" data-cjclear="1">🗑 처리된 품목 전체 지우기</button></summary>
      <div class="cj-list">${list.map((p) => `<div class="cj-row"><b>${esc(p.name)}</b><span class="cj-st st-${cj[p.id].status}">${CJ_L[cj[p.id].status]}</span><small class="muted">${esc(/^FGPICK:/.test(cj[p.id].note || "") ? "푸드가이드 후보가 여러 개예요 — 「목록에 다시 올리기」 후 자동 담기를 다시 눌러 고르세요" : (cj[p.id].note || "").slice(0, 40))}</small><span class="cj-btns"><button type="button" class="btn small" data-cjback="${p.id}">목록에 다시 올리기</button><button type="button" class="btn small danger hide-adm" data-cjdel="${p.id}">🗑 목록에서 지우기</button></span></div>`).join("")}</div></details>`;
  }
  // 📥 주문하고 입고를 기다리는 중인 부족 품목: 부족 목록에서 빠져 있던 것을 따로 보여 주고, 잘못 빠진 건 다시 올릴 수 있게 합니다
  // 🔁 다시 담을 수 있는 것: 결제 전이고, 자동 담기가 되는 구매처이고, 링크가 있는 품목(동원은 링크 없어도 됨)
  const againList = (list) => list.filter((p) => !(ordInfo[p.id] || {}).paid && MAIN3.includes(p.vendor) && (p.link || p.vendor === "동원홈푸드"));
  function renderOrd() {
    const box = $("#ord-box"); if (!box) return;
    const list = sub === "low" ? cache.filter((p) => isLow(p) && vOn(p) && cj[p.id] && cj[p.id].status === "ordered" && !cjShow.has(p.id) && !oneOf(p.id) && (lowV === "전체" || lowKey(p) === lowV)).sort((a, b) => String((ordInfo[a.id] || {}).at || "").localeCompare(String((ordInfo[b.id] || {}).at || ""))) : [];
    box.hidden = !list.length; if (!list.length) { box.innerHTML = ""; return; }
    const age = (id) => { const at = (ordInfo[id] || {}).at; if (!at) return "주문 기록 있음"; const d = Math.floor((Date.now() - new Date(at)) / 864e5); return d < 1 ? "오늘 주문" : `${d}일 전 주문`; };
    box.innerHTML = `<details><summary>📥 주문하고 입고 기다리는 중 <b class="cj-n">${list.length}</b>품목 <span class="muted">(입고 확인을 하면 사라져요 · 잘못 빠진 건 「다시 올리기」)</span></summary>
      ${againList(list).length ? `<button type="button" class="btn primary" data-cartagain style="width:100%;margin:10px 0">🛒 전체 품목 다시 담기 (${againList(list).length}개)</button>` : ""}<div class="cj-list">${list.map((p) => `<div class="cj-row"><b>${esc(p.name)}</b><small class="muted">${esc(p.vendor || "미지정")} · 현재 ${p.qty} / 최소 ${p.min_qty || 0}</small><span class="cj-st st-ordered">${esc(age(p.id))} · ${(ordInfo[p.id] || {}).paid ? "결제 완료" : "결제 전"}</span><span class="cj-btns"><button type="button" class="btn small" data-cjback="${p.id}">다시 부족 목록에 올리기</button></span></div>`).join("")}</div></details>`;
  }
  // 🙈 숨기기 / 꺼내기 — 이 매장에서 안 쓰는 상품. 숨기면 재고 체크·부족 알림·발주·재고조사에서 빠지고, 수량은 그대로 둡니다.
  const isAdm = () => document.body.classList.contains("role-owner") || document.body.classList.contains("role-master");
  let hiddenOpen = false;
  function renderHidden() {
    let box = document.getElementById("hidden-box");
    if (!hiddenList.length) hiddenOpen = false;
    if (!hiddenOpen) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement("div"); box.id = "hidden-box"; box.className = "hidden-box"; const m = $("#stock-msg"); m.parentNode.insertBefore(box, m.nextSibling); }
    box.innerHTML = `<div class="hb-head"><b>🙈 숨긴 상품 ${hiddenList.length}개</b><span class="muted">재고 체크·부족 알림·발주·재고조사에서 빠져 있어요</span><button type="button" class="btn small" data-hidden-close="1">닫기</button></div>`
      + hiddenList.map((p) => `<div class="hb-row"><span><b>${esc(p.name)}</b> <span class="muted">${esc(p.cat || "")}</span></span><button type="button" class="btn small primary" data-unhide="${p.id}">꺼내기</button></div>`).join("");
  }
  async function setHidden(id, val, nm) {
    if (!isAdm()) return setMsg("숨기기는 관리자만 할 수 있어요.");
    const p = (val ? cache : hiddenList).find((x) => x.id === id) || (nm ? { id, name: nm } : null); if (!p) return;
    if (val && !confirm(`'${p.name}' 상품을 숨길까요?\n\n재고 체크, 부족 알림, 발주, 재고조사에서 빠져요.\n언제든 다시 꺼낼 수 있어요.`)) return;
    try { await Store.update(T, id, { hidden: val }); } catch (err) { return setMsg("저장 실패: " + err.message); }
    await load(); setMsg(val ? `'${p.name}' 숨김 처리했어요` : `'${p.name}' 다시 꺼냈어요`); render();
    try { window.dispatchEvent(new Event("pcb-cart-change")); } catch (e) {}
  }
  document.addEventListener("click", (e) => {
    const h = e.target.closest("[data-hide]"); if (h) { setHidden(h.dataset.hide, true, h.dataset.hname); return; }
    const u = e.target.closest("[data-unhide]"); if (u) { setHidden(u.dataset.unhide, false); return; }
    if (e.target.closest("#btn-hidden-open")) { hiddenOpen = !hiddenOpen; renderHidden(); return; }
    if (e.target.closest("[data-hidden-close]")) { hiddenOpen = false; renderHidden(); }
  });
  // 🗑 자동 담기 처리 기록 지우기: 담기 기록을 지우고, 아직 결제 전인 자동 담기 입고 대기 주문은 '취소' 처리합니다 (결제한 주문은 그대로 두고, 입고 확인하면 사라져요)
  async function clearCj(ids, what) {
    if (!isAdm()) return setMsg("지우기는 관리자만 할 수 있어요.");
    ids = [...new Set(ids)]; if (!ids.length) return;
    if (!confirm(`${what}\n\n· 자동 담기 처리 기록을 지워요\n· 아직 결제 전인 '입고 대기' 주문은 취소 처리해요\n· 지운 품목은 재고가 부족하면 부족 목록으로 다시 올라와요\n\n계속할까요?`)) return;
    const sb = Store.client(); let paid = 0;
    try {
      for (let i = 0; i < ids.length; i += 40) {
        const part = ids.slice(i, i + 40);
        const r1 = await sb.from("cart_jobs").delete().in("product_id", part).in("status", ["added", "failed", "skipped", "soldout", "review"]); if (r1.error) throw r1.error;
        const r2 = await sb.from("orders").update({ cancelled: true }).in("product_id", part).eq("cancelled", false).eq("received", false).eq("paid", false); if (r2.error) throw r2.error;
        const r3 = await sb.from("orders").select("id").in("product_id", part).eq("cancelled", false).eq("received", false).eq("paid", true); if (!r3.error) paid += (r3.data || []).length;
      }
    } catch (err) { return setMsg("지우기 실패: " + (err.message || err)); }
    ids.forEach((id) => { cjShow.delete(id); one[id] = null; oneRun[id] = null; }); oneSave();
    await new Promise((r) => setTimeout(r, 1600));
    try { window.dispatchEvent(new Event("pcb-cart-change")); } catch (x) {}
    setMsg(`${ids.length}품목을 목록에서 지웠어요` + (paid ? ` · 결제한 주문 ${paid}건은 입고 확인하면 사라져요` : ""));
  }
  document.addEventListener("click", (e) => {
    const d = e.target.closest("[data-cjdel]"); if (d) { const p = cache.find((x) => x.id === d.dataset.cjdel); clearCj([d.dataset.cjdel], `'${p ? p.name : "이 품목"}'을(를) 자동 담기 처리 목록에서 지울까요?`); return; }
    const a = e.target.closest("[data-cjclear]"); if (a) {
      e.preventDefault();
      const list = cache.filter((p) => isLow(p) && vOn(p) && cj[p.id] && !cjShow.has(p.id) && !oneOf(p.id) && (lowV === "전체" || lowKey(p) === lowV));
      clearCj(list.map((p) => p.id), `자동 담기 처리된 ${list.length}품목을 모두 지울까요?`);
    }
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-cartagain]") || !window.CartAgain) return;
    const ids = new Set([...document.querySelectorAll("#ord-box [data-cjback]")].map((b) => b.dataset.cjback));
    const go = againList(cache.filter((p) => ids.has(String(p.id))));
    if (!go.length) return alert("다시 담을 수 있는 품목이 없어요.");
    const names = go.slice(0, 10).map((p) => `· ${p.name}`).join("\n") + (go.length > 10 ? `\n… 외 ${go.length - 10}개` : "");
    if (!confirm(`${go.length}개 품목을 1개씩 장바구니에 다시 담을까요?\n장바구니에 아직 남아 있으면 수량이 두 배가 됩니다. (결제는 하지 않아요)\n\n${names}${ids.size > go.length ? `\n\n결제 완료·링크 없음 등 ${ids.size - go.length}개는 뺍니다.` : ""}`)) return;
    window.CartAgain(go);
  });
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-cjback]"); if (!b) return; cjShow.add(b.dataset.cjback); render(); });
  window.addEventListener("pcb-cart-change", async () => { await loadCj(); if (typeof render === "function") render(); });
  async function listOrders() {   // 최근 500건 + 아직 안 끝난 주문 전부 (오래된 미입고 주문이 목록에서 빠지지 않게)
    const a = await Store.list("orders", { order: "created_at", ascending: false, limit: 500 });
    try {
      const { data } = await Store.client().from("orders").select("*").eq("cancelled", false).eq("received", false).order("created_at", { ascending: false }).limit(1000);
      const have = new Set(a.map((o) => o.id)); (data || []).forEach((o) => { if (!have.has(o.id)) a.push(o); });
    } catch (e) {}
    return a;
  }
  async function loadOrders() {
    orders = await listOrders();
    ordersLoaded = true;
    const b = $("#btn-orders-load"); if (b) b.hidden = true;
  }
  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#btn-orders-load, [data-orders-load]")) return;
    try { setMsg("주문 내역을 불러오는 중…"); await loadOrders(); setMsg(""); render(); } catch (err) { setMsg("주문 내역 불러오기 실패: " + err.message); }
  });

  let vendorTab = "";
  let lowV = "전체", lowView = "", allV = "전체", allView = "frame", pendView = "frame", missView = "frame";
  try { lowV = localStorage.getItem("pcb_lowv") || "전체"; lowView = ["list", "frame"].includes(localStorage.getItem("pcb_lowview")) ? localStorage.getItem("pcb_lowview") : ""; allV = localStorage.getItem("pcb_allv") || "전체"; allView = localStorage.getItem("pcb_allview") === "list" ? "list" : "frame"; pendView = ["list", "text"].includes(localStorage.getItem("pcb_pendview")) ? localStorage.getItem("pcb_pendview") : "frame"; missView = localStorage.getItem("pcb_missview") === "list" ? "list" : "frame"; } catch (e) {}
  const curV = () => (sub === "low" ? lowV : allV), curView = () => (sub === "low" ? lowView || (isF() ? "list" : "frame") : allView), newUI = () => sub === "low" || sub === "all";
  const MAIN3 = ["쿠팡", "네이버", "식봄", "삼마몰", "빅푸드", "동원홈푸드"], LOWCOL = { 쿠팡: "#d9822b", 네이버: "#2e9e5b", 식봄: "#d6455d", 삼마몰: "#3f6fb5", 빅푸드: "#7b4fb3", 기타: "#777", 전체: "#e8741c" };
  const lowKey = (p) => vOf(p);   // 구매처마다 따로 (쿠팡·네이버·식봄·빅푸드 말고도 동원홈푸드·롯데칠성·지마켓 등 전부)
  const vKeys = () => [...MAIN3, ...vendorList().filter((v) => !MAIN3.includes(v))];   // 화면에 보일 구매처 전부
  const vColor = (k) => LOWCOL[k] || VCOL[Math.max(0, vKeys().indexOf(k)) % VCOL.length];
  const VORDER = () => [...DEFAULT_VENDORS];
  const vOf = (p) => p.vendor || "미지정";
  // 이 매장에서 꺼 둔 구매처(vendoruse.js)의 품목은 부족재고/발주에서 빼고, 주문 목록에서도 뺍니다
  const vOff = (v) => !!(window.VendorUse && window.VendorUse.isOff(v));
  const vOn = (p) => !vOff(vOf(p));
  function vendorList() {
    const set = new Set(cache.map(vOf));
    const known = VORDER().filter((v) => set.has(v));
    const rest = [...set].filter((v) => !known.includes(v) && v !== "미지정").sort((a, b) => a.localeCompare(b, "ko"));
    return [...known, ...rest, ...(set.has("미지정") ? ["미지정"] : [])];
  }
  const VCOL = ["#d9822b", "#2e9e5b", "#7b4fb3", "#3f6fb5", "#c4465f", "#b59a1f", "#4a8c8c", "#777"];

  const pqKeep = new Map();
  let cols = "auto"; try { cols = localStorage.getItem("pcb_cols") || "auto"; } catch (e) {}
  const collapsed = new Set();
  const SHIP = { "배송완료": "st-done", "배송중": "st-go", "배송준비": "st-prep", "결제완료": "st-pay" };
  const SHIPIC = { "배송완료": "📬", "배송중": "🚚", "배송준비": "📦" };
  const shipTag = (o) => { if (!o.paid && !o.ship_status) return `<b class="st-ord"><span class="st-ic">💳</span>결제 전</b>`; const s = o.ship_status || "", eta = s && s !== "배송완료" && o.ship_eta ? `<small class="st-eta">${esc(o.ship_eta)}</small>` : ""; const lab = s === "결제완료" || !s ? "주문" : s === "배송준비" ? "배송 준비중" : s; return `<b class="${SHIP[s] || "st-ord"}"><span class="st-ic">${SHIPIC[s] || "🛒"}</span>${lab}</b>${eta}`; };
  const fxCls = (o) => Number(o.received_qty) ? "" : " fx-" + ({ 배송완료: "done", 배송중: "go", 배송준비: "prep" }[o.ship_status] || "ord");
  // 사진을 누르면 그 상품의 구매처 페이지(저장된 링크)가 새 탭으로 열립니다 (링크가 없으면 그냥 그림)
  const phLink = (p, html) => (p.link && /^https?:\/\//i.test(p.link) ? `<a class="ph-link" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer" title="상품 페이지 열기">${html}</a>` : html);
  function card(p) {
    const low = isLow(p);
    const pend = pending().filter((o) => o.product_id === p.id).reduce((s, o) => s + Number(o.amount) - Number(o.received_qty || 0), 0);
    const unit = p.unit || "개";
    const need = low && Number(p.target_qty) > Number(p.qty) ? Number(p.target_qty) - Number(p.qty) : 0;
    const photo = phLink(p, p.photo_url ? `<img class="sc-photo" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<div class="sc-photo none">${window.UI.icon(p.cat)}</div>`);
    const qtyCell = sub === "low" && !auditMode && window.QtyStep ? window.QtyStep.html(p) : auditMode
      ? `<input type="number" min="0" data-count="${p.id}" value="${p.qty}" class="sc-input" />`
      : `<span class="sc-qty${low ? " low" : ""}">${p.qty}<small>${esc(unit)}</small></span>`;
    const mm = Number(p.min_qty) || Number(p.target_qty) ? `최소 ${p.min_qty || 0} / 목표 ${p.target_qty || 0}` : "최소·목표 미설정";
    const ro = sub === "low"; // 부족 재고 화면은 보기 전용 (수정은 전체 재고에서)
    return `<div class="scard${low ? " is-low" : ""}${ro ? " ro" : ""}">
      <div class="sc-top"><div class="sc-name"><b>${esc(p.name)}</b><div class="muted">${window.UI.icon(p.cat)} ${esc(p.cat || "분류 없음")}</div></div>${photo}</div>
      <div class="sc-mid">${qtyCell}${auditMode ? `<span class="sc-step"><button class="btn small" data-adec="${p.id}">−</button><button class="btn small" data-ainc="${p.id}">+</button></span>` : ro ? "" : `<span class="sc-step"><button class="btn small" data-dec="${p.id}">−</button><button class="btn small" data-inc="${p.id}">+</button></span>`}</div>
      <div class="sc-tags"><span class="badge ${low ? "low" : "ok"}">${low ? "보충 필요" : "확인 완료"}</span><span class="sc-mm">${mm}</span>${ro ? `<button type="button" class="sc-ed" data-edit="${p.id}" title="품목 수정">✏️ 수정</button><button type="button" class="sc-ed hide-adm" data-hide="${p.id}" data-hname="${esc(p.name)}" title="이 매장에서 안 쓰는 상품 숨기기">🙈 숨기기</button>` : ""}</div>
      ${ro && !auditMode ? oneHtml(p) : ""}
      ${p.audited_at ? `<div class="sc-aud">마지막 조사 ${p.audited_by ? esc(p.audited_by) + " · " : ""}${(() => { const d = new Date(p.audited_at); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); })()}</div>` : ""}
      ${need ? `<div class="sc-need">목표까지 ${need}${esc(unit)} 필요</div>` : ""}
      ${pend ? `<div class="sc-pend">📦 입고 대기 ${pend}${esc(unit)}</div>` : ""}
      ${ro ? "" : `      <div class="sc-foot">${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">🔗 ${esc(p.vendor || "상품")}에서 보기</a>` : `<span class="muted">링크 없음</span>`}<button class="sc-lnk" data-edit="${p.id}">${p.link ? "✏️ 수정" : "➕ 링크 등록"}</button><button type="button" class="sc-lnk sc-hide" data-hide="${p.id}" title="이 매장에서 안 쓰는 상품 숨기기">🙈 숨기기</button></div>
      <div class="sc-act">${auditMode ? `<button class="btn small primary" data-asave="${p.id}">저장</button>` : `<button class="btn small primary" data-qset="${p.id}">수량 입력</button>`}<button class="btn small" data-mmset="${p.id}">최소·목표</button><button class="btn small" data-ord="${p.id}" title="입고">📥</button><button class="btn small" data-del="${p.id}" title="삭제">🗑️</button></div>`}
      ${openOrd === p.id && !ro ? ordPanel(p) : ""}
    </div>`;
  }


  function listRow(p) {
    const unit = p.unit || "개", low = isLow(p), need = Number(p.target_qty) > Number(p.qty) ? Number(p.target_qty) - Number(p.qty) : 0;
    const ph = phLink(p, p.photo_url ? `<img class="lr-ph" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<span class="lr-ph none">${window.UI.icon(p.cat)}</span>`);
    const name = `<span class="ln"><b>${esc(p.name)}</b><small>${esc(p.cat || "")}</small></span>`;
    if (sub === "all") {
      return `<div class="lr fr">${ph}${name}<button type="button" class="lq${low ? " red" : ""}" data-qset="${p.id}" title="수량 입력">${p.qty}${esc(unit)}</button><span class="stp"><button type="button" class="btn small" data-dec="${p.id}">−</button><button type="button" class="btn small" data-inc="${p.id}">+</button></span><span class="lm">최소 ${p.min_qty || 0} / 목표 ${p.target_qty || 0}</span><span class="bd"><span class="badge ${low ? "low" : "ok"}">${low ? "보충 필요" : "확인 완료"}</span></span><span class="acts"><button type="button" class="sc-ed" data-edit="${p.id}">✏️ 수정</button><button type="button" class="sc-ed" data-ord="${p.id}" title="입고">📥 입고</button><button type="button" class="sc-ed sc-hide" data-hide="${p.id}" title="숨기기">🙈</button><button type="button" class="sc-ed" data-del="${p.id}" title="삭제">🗑</button></span></div>${openOrd === p.id ? `<div class="lr-ord">${ordPanel(p)}</div>` : ""}`;
    }
    return `<div class="lr">${ph}${name}<span class="lq">${p.qty}${esc(unit)}</span><span class="lm">최소 ${p.min_qty || 0} / 목표 ${p.target_qty || 0}</span><span class="ld">${need ? need + esc(unit) + " 필요" : "-"}</span><button type="button" class="sc-ed" data-edit="${p.id}">✏️ 수정</button><button type="button" class="sc-ed hide-adm" data-hide="${p.id}" data-hname="${esc(p.name)}" title="이 매장에서 안 쓰는 상품 숨기기">🙈 숨기기</button></div>`;
  }
  let allOpen = false;
  try { allOpen = localStorage.getItem("pcb_allopen") === "1"; } catch (e) {}
  function renderAllPills() {
    const el = $("#stock-vendors"); if (!el) return;
    const cnt = { 전체: cache.length }; vKeys().forEach((k) => (cnt[k] = 0));
    cache.forEach((p) => { cnt[lowKey(p)] = (cnt[lowKey(p)] || 0) + 1; });
    const keys = ["전체", ...vKeys()].filter((k) => k === "전체" || !vOff(k) || cnt[k] || allV === k);
    // 📱 휴대폰: 접으면 고른 구매처 하나만 보이고, 「펼쳐 보기」로 전부 봅니다 (펼친 상태는 이 폰에 기억)
    const phone = window.matchMedia("(max-width: 700px)").matches;
    el.innerHTML = (phone && !allOpen ? [allV] : keys).map((k) => `<button type="button" class="pill${allV === k ? " sel" : ""}" data-allv="${k}" style="--vc:${vColor(k)}">${k} <b>${cnt[k] || 0}</b></button>`).join("") + (phone ? `<button type="button" class="pill" data-allfold aria-expanded="${allOpen}">${allOpen ? "접기 ▴" : "펼쳐 보기 ▾"}</button>` : "");
  }
  const CART_GO = [["쿠팡", "https://cart.coupang.com/cartView.pang"], ["네이버", "https://shopping.naver.com/cart"], ["식봄", "https://www.foodspring.co.kr/cart"], ["삼마몰", "https://www.sammamall.com/mypage/cart"], ["빅푸드", "https://www.100woon.com/shop/cart.php"]];
  // 장바구니 가기 칸의 구매처 아이콘 (각 사이트의 파비콘, 못 불러오면 글자만 남음)
  const CART_ICON = { 쿠팡: "https://image7.coupangcdn.com/image/coupang/favicon/v2/favicon.ico", 네이버: "https://www.naver.com/favicon.ico", 식봄: "https://www.foodspring.co.kr/favicon.ico", 삼마몰: "https://www.google.com/s2/favicons?domain=sammamall.com&sz=64", 빅푸드: "https://www.google.com/s2/favicons?domain=100woon.com&sz=64" };
  // 휴대폰 구매처 칸의 이름 왼쪽 아이콘: 사이트 파비콘이 있으면 그것, 없으면 그림글자
  const V_ICON = Object.assign({ 동원홈푸드: "https://www.google.com/s2/favicons?domain=dongwon.com&sz=64", 삼마몰: CART_ICON.삼마몰, 식자재왕마트: "https://www.google.com/s2/favicons?domain=ewangmart.com&sz=64", 롯데칠성: "https://www.google.com/s2/favicons?domain=lottechilsung.co.kr&sz=64" }, CART_ICON);
  const V_EMOJI = { 커피존: "☕", 기타: "📦", 미지정: "❔" };
  const vIcon = (k) => `<span class="vc-ic" aria-hidden="true">${V_ICON[k] ? `<img src="${V_ICON[k]}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith('🏪')">` : V_EMOJI[k] || "🏪"}</span>`;
  // ✋ 수동 담기: 새 창에 부족 품목 정보와 상품 링크를 보여 줍니다 (사람이 직접 눌러 담기)
  function openManual(k) {
    const its = cache.filter((p) => isLow(p) && lowKey(p) === k).sort((a, b) => a.name.localeCompare(b.name, "ko"));
    let w = null, ifr = null;
    if (window.IS_MOBILE) {   // 폰: 새 창 대신 화면 안 창으로 (닫기 버튼으로 돌아옴)
      const ov = document.createElement("div"); ov.className = "pcb-sheet";
      ov.innerHTML = '<div class="pcb-sheet-bar"><button type="button" class="btn small">✕ 닫기</button></div><iframe title="수동 담기"></iframe>';
      document.body.appendChild(ov); ov.querySelector("button").addEventListener("click", () => ov.remove());
      ifr = ov.querySelector("iframe"); w = { document: ifr.contentDocument, focus() {} };
    } else w = window.open("", "pcb_manual_" + k, "width=560,height=800,left=80,top=40,resizable=yes,scrollbars=yes");
    if (!w) return setMsg("팝업이 막혔어요. 주소창 오른쪽에서 이 사이트의 팝업을 허용해 주세요.");
    const E = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const rows = its.map((p) => { const need = Math.max(0, Number(p.target_qty || 0) - Number(p.qty || 0)), u = E(p.unit || "개");
      return `<li><div class="ph">${p.photo_url ? `<img src="${E(p.photo_url)}" referrerpolicy="no-referrer" alt="">` : "📦"}</div><div class="in"><b>${E(p.name)}</b><div class="m">${E(p.cat || "")}</div><div class="q">현재 <b>${p.qty}${u}</b> · 최소 ${p.min_qty || 0} · 목표 ${p.target_qty || 0}${need ? ` · <span class="nd">${need}${u} 필요</span>` : ""}</div>${p.link ? `<div class="bt"><a class="lk" href="${E(p.link)}" target="_blank" rel="noopener">🔗 ${E(p.vendor || "상품")}에서 열기</a>${k !== "기타" && window.CartOne ? `<button type="button" class="ad" data-add="${E(p.id)}">🛒 장바구니 담기</button>` : ""}</div><div class="st" data-st="${E(p.id)}"></div>` : `<span class="nl">링크 없음</span>`}</div></li>`; }).join("");
    const cg = CART_GO.find((c) => c[0] === k);
    w.document.open();
    w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${E(k)} 수동 담기</title><style>body{font-family:system-ui,"Malgun Gothic",sans-serif;margin:0;background:#fff8ee;color:#2a2a2a}header{position:sticky;top:0;background:#fff;border-bottom:2px solid #f0c48a;padding:12px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}h1{font-size:18px;margin:0;flex:1}a.cart{background:#e8741f;color:#fff;padding:8px 12px;border-radius:10px;text-decoration:none;font-weight:700;font-size:14px}ul{list-style:none;margin:0;padding:12px 14px;display:grid;gap:10px}li{display:flex;gap:12px;background:#fff;border:1px solid #ecd7b8;border-radius:12px;padding:10px}.ph{width:72px;height:72px;flex:none;border-radius:8px;background:#f3e8d6;display:flex;align-items:center;justify-content:center;font-size:28px;overflow:hidden}.ph img{width:100%;height:100%;object-fit:cover}.in{min-width:0}.m{color:#888;font-size:12px}.q{font-size:14px;margin:4px 0}.nd{color:#c0392b;font-weight:700}.lk{display:inline-block;background:#2b6cd8;color:#fff;padding:6px 10px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:700}.nl{color:#aaa;font-size:13px}.bt{display:flex;gap:6px;flex-wrap:wrap}.ad{background:#e8741f;color:#fff;border:0;padding:6px 10px;border-radius:8px;font-size:14px;font-weight:700;font-family:inherit;cursor:pointer}.ad:disabled{opacity:.75}.ad.ok{background:#2e9e5b}.ad.bad{background:#c0392b}.st{font-size:12px;color:#888;margin-top:4px}.e{padding:30px;text-align:center;color:#888}</style></head><body><header><h1>✋ ${E(k)} 수동 담기 · ${its.length}종</h1>${cg ? `<a class="cart" href="${cg[1]}" target="_blank" rel="noopener">🛒 ${E(k)} 장바구니 가기</a>` : ""}</header>${its.length ? `<ul>${rows}</ul>` : `<p class="e">부족한 품목이 없어요.</p>`}</body></html>`);
    w.document.close(); w.focus();
    // 🛒 장바구니 담기: 누른 품목 하나만 자동 담기 작업으로 보냅니다
    w.document.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => {
      const p = its.find((x) => String(x.id) === b.dataset.add); if (!p || !window.CartOne) return;
      const st = w.document.querySelector(`[data-st="${b.dataset.add}"]`);
      b.disabled = true; b.className = "ad"; b.textContent = "⏳ 보내는 중";
      window.CartOne(p, (s, label, note) => {
        b.textContent = label; b.className = "ad" + (s === "added" ? " ok" : ["failed", "soldout", "review"].includes(s) ? " bad" : "");
        if (["failed", "soldout", "review", "skipped"].includes(s)) { b.disabled = false; b.textContent = label + " · 다시"; }
        if (st) st.textContent = note || "";
      });
    }));
    if (ifr) ifr.contentDocument.querySelectorAll('a[target="_blank"]').forEach((a) => { a.target = "_top"; a.addEventListener("click", () => { try { window.__pcbMarkOut && window.__pcbMarkOut(); } catch (e) {} }); });   // 폰: 링크는 지금 화면에서 열기
  }
  function renderLowHead() {
    const el = $("#low-cards"); if (!el) return;
    if (sub !== "low") {
      const cs = catList(cache.map((p) => p.cat).filter(Boolean));
      const sl = $("#low-cat"); if (sl) sl.innerHTML = `<option value="">분류 전체</option>` + cs.map((c) => `<option value="${esc(c)}"${catFilter === c ? " selected" : ""}>${esc(c)}</option>`).join("");
      $$("#low-seg [data-lview]").forEach((b) => b.classList.toggle("on", b.dataset.lview === curView()));
      return;
    }
    if (lowV !== "전체" && !vKeys().includes(lowV)) lowV = "전체";   // 예전에 고른 「기타」 같은 칸이 없어졌을 때
    if (allV !== "전체" && !vKeys().includes(allV)) allV = "전체";
    if (vOff(lowV)) lowV = "전체";
    const offLows = cache.filter((p) => isLow(p) && !vOn(p) && !cjHide(p));
    const lows = cache.filter((p) => isLow(p) && vOn(p) && !cjHide(p)), cnt = { 전체: lows.length }; vKeys().forEach((k) => (cnt[k] = 0));
    lows.forEach((p) => { cnt[lowKey(p)] = (cnt[lowKey(p)] || 0) + 1; });
    if (window.VendorUse) window.VendorUse.setList(vKeys());
    $("#low-n").textContent = lows.length;
    $("#low-meta").textContent = `전체 ${cache.length}종 · 미확인 ${missing().length}종` + (window.VendorUse ? window.VendorUse.off().map((v) => { const n = offLows.filter((p) => vOf(p) === v).length; return ` · ${v} 꺼짐${n ? ` (${n}종 숨김)` : ""}`; }).join("") : "");
    { const vb = $("#vu-box"); if (vb && window.VendorUse) vb.innerHTML = window.VendorUse.boxHtml(); }
    const btn = { 쿠팡: ["cp", "📦", "자동 담기"], 네이버: ["nv", "🛍️", "자동 담기"], 식봄: ["fs", "🥘", "자동 담기"], 삼마몰: ["sm", "🧊", "자동 담기"], 빅푸드: ["bf", "🚚", "자동 담기"], 동원홈푸드: ["dw", "🏭", "자동 담기"], 기타: ["gy", "🔗", "링크 열기"] };
    el.innerHTML = ["전체", ...vKeys()].filter((k) => !vOff(k)).map((k) => `<div class="vcard${lowV === k ? " sel" : ""}" data-lowv="${k}" style="--vc:${vColor(k)}"><div class="vc-t">${k === "전체" ? "" : vIcon(k)}<b>${k}</b></div><div class="vc-n">${cnt[k]}<small>종</small></div>${k === "전체" ? `<div class="vc-sub">장바구니 바로가기</div><div class="cartgo">${CART_GO.filter((c) => !vOff(c[0])).map(([n, u]) => `<a class="cg" href="${u}" target="_blank" rel="noopener" data-cg="1"><span class="cg-n">${CART_ICON[n] ? `<img class="cg-ic" src="${CART_ICON[n]}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}${n}</span><small>장바구니 가기</small></a>`).join("")}</div>` : `<button type="button" class="cbtn ${(btn[k] || btn.기타)[0]} mini" ${!MAIN3.includes(k) ? `data-lowlinks="${esc(k)}"` : `data-cart="${k}"`}><i class="ci">${(btn[k] || btn.기타)[1]}</i><span>${(btn[k] || btn.기타)[2].replace(/ (담기|열기)$/, `<em class="w-more"> $1</em>`)}</span></button><button type="button" class="cbtn gy mini man" data-manual="${esc(k)}"><i class="ci">✋</i><span>수동<em class="w-more"> 담기</em></span></button>`}</div>`).join("");
    const n = el.children.length; el.dataset.n = String(n - 1); el.classList.toggle("many", n > 5);   // 꺼 둔 구매처만큼 칸 수를 줄임
    const chart = ldChart(lows, lfVendors(lows)); if (chart && n) el.firstElementChild.insertAdjacentHTML("afterend", chart);   // 그래프는 「전체」 칸 바로 아래
    const cats = catList(cache.filter(isLow).map((p) => p.cat).filter(Boolean));
    const sel = $("#low-cat"); if (sel) { sel.innerHTML = `<option value="">분류 전체</option>` + cats.map((c) => `<option value="${esc(c)}"${catFilter === c ? " selected" : ""}>${esc(c)}</option>`).join(""); }
    $$("#low-seg [data-lview]").forEach((b) => b.classList.toggle("on", b.dataset.lview === curView()));
  }
  $("#low-cards").addEventListener("click", (e) => {
    if (e.target.closest("[data-cart]") || e.target.closest("[data-cg]")) return; // 자동 담기는 cart.js가 처리, 장바구니 가기는 링크
    const mn = e.target.closest("[data-manual]"); if (mn) return openManual(mn.dataset.manual);
    const lk = e.target.closest("[data-lowlinks]");
    if (lk) {
      const vk = lk.dataset.lowlinks, its = cache.filter((p) => isLow(p) && lowKey(p) === vk && p.link);
      if (!its.length) return setMsg(`링크가 등록된 '${vk}' 부족 품목이 없어요.`);
      if (!confirm(`'${vk}' 부족 품목 ${its.length}개의 링크를 새 탭으로 열까요?\n(팝업이 막히면 이 사이트의 팝업을 허용해 주세요)`)) return;
      its.forEach((p) => window.open(p.link, "_blank", "noopener"));
      return;
    }
    const c = e.target.closest("[data-lowv]"); if (!c) return;
    lowV = c.dataset.lowv; try { localStorage.setItem("pcb_lowv", lowV); } catch (x) {}
    Promise.resolve(render()).then(() => { if (lowV !== "전체") $("#stock-list").scrollIntoView({ behavior: "smooth", block: "start" }); });   // 구매처 줄을 누르면 아래 품목 카드까지 내려감
  });
  $("#pend-seg").addEventListener("click", (e) => { const b = e.target.closest("[data-pview]"); if (!b) return; pendView = b.dataset.pview; try { localStorage.setItem("pcb_pendview", pendView); } catch (x) {} render(); });
  $("#miss-seg").addEventListener("click", (e) => { const b = e.target.closest("[data-mview]"); if (!b) return; missView = b.dataset.mview; try { localStorage.setItem("pcb_missview", missView); } catch (x) {} render(); });
  $("#stock-vendors").addEventListener("click", (e) => { if (e.target.closest("[data-allfold]")) { allOpen = !allOpen; try { localStorage.setItem("pcb_allopen", allOpen ? "1" : "0"); } catch (x) {} renderAllPills(); return; } const b = e.target.closest("[data-allv]"); if (!b) return; allV = b.dataset.allv; try { localStorage.setItem("pcb_allv", allV); } catch (x) {} render(); });
  $("#btn-mgtools").addEventListener("click", () => { const t = $("#mg-tools"); t.hidden = !t.hidden; $("#btn-mgtools").textContent = t.hidden ? "⚙️ 관리 도구 ▾" : "⚙️ 관리 도구 ▴"; });
  $("#low-seg").addEventListener("click", (e) => { const b = e.target.closest("[data-lview]"); if (!b) return; if (sub === "low") { lowView = b.dataset.lview; try { localStorage.setItem("pcb_lowview", lowView); } catch (x) {} } else { allView = b.dataset.lview; try { localStorage.setItem("pcb_allview", allView); } catch (x) {} } render(); });
  // ＋ 분류 추가: 상품이 없어도 분류를 미리 만들어 둡니다 (매장별로 저장)
  async function loadExtraCats() {
    try { const { data } = await Store.client().from("store_settings").select("opts_json").maybeSingle(); const v = data && data.opts_json && data.opts_json.extraCats; extraCats = Array.isArray(v) ? v.filter((x) => typeof x === "string" && x) : []; } catch (e) {}
  }
  async function saveExtraCats(list) {
    const sb = Store.client();
    const { data: row } = await sb.from("store_settings").select("user_id,opts_json").maybeSingle();
    const all = Object.assign({}, (row && row.opts_json) || {}, { extraCats: list });
    let er;
    if (row) ({ error: er } = await sb.from("store_settings").update({ opts_json: all, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
    else { const { data: s2 } = await sb.auth.getSession(); ({ error: er } = await sb.from("store_settings").insert({ user_id: s2.session.user.id, opts_json: all })); }
    if (er) throw er;
    extraCats = list;
  }
  const addCatBtn = $("#cat-add");
  if (addCatBtn) addCatBtn.addEventListener("click", async () => {
    const n = (prompt("새 분류 이름") || "").trim(); if (!n) return;
    if (cache.some((p) => p.cat === n) || extraCats.includes(n)) return setMsg(`'${n}' 분류는 이미 있어요.`);
    try { await saveExtraCats([...extraCats, n]); } catch (err) { return setMsg("분류 추가 실패: " + (err.message || err)); }
    catFilter = ""; render(); setMsg(`'${n}' 분류를 추가했어요. 상품 수정에서 이 분류를 고르면 채워져요.`);
  });
  $("#low-cat").addEventListener("change", (e) => { catFilter = e.target.value; render(); });

  function renderStats() {
    const miss = cache.filter((p) => !Number(p.min_qty) && !Number(p.target_qty)).length;
    const box = $("#stock-stats");
    if (sub === "all" || sub === "audit") { box.className = "mstats"; box.innerHTML = `<span class="ms">전체 <b>${cache.length}</b>종</span><span class="ms warn" data-gosub="low">보충 필요 <b>${cache.filter(isLow).length}</b>종</span><span class="ms" data-gosub="missing">미확인 <b>${miss}</b>종</span>`; return; }
    box.className = "sstats";
    $("#stock-stats").innerHTML = `
      <div class="sstat a"><div class="t">전체 품목</div><div class="v">${cache.length}<small>종</small></div><div class="d">사용 중인 등록 품목</div></div>
      <div class="sstat b" data-gosub="low"><div class="t">보충이 필요한 품목</div><div class="v">${cache.filter(isLow).length}<small>종</small></div><div class="d">설정한 최소 재고 이하</div></div>
      <div class="sstat c" data-gosub="missing"><div class="t">아직 확인하지 않은 품목</div><div class="v">${miss}<small>종</small></div><div class="d">최소·목표 수량을 입력해 주세요</div></div>`;
  }

  // 🚨 먼저 확인: 재고조사 기록이 한 번도 없는데 부족으로 뜬 품목을 따로 모아 먼저 세어 입력하게 합니다.
  function renderUnaud(q) {
    const box = $("#unaud-box"); if (!box) return;
    const list = sub === "low" ? cache.filter((p) => isLow(p) && vOn(p) && !p.audited_at && !cjHide(p) && qMatch((p.name + " " + (p.cat || "") + " " + (p.vendor || "")).toLowerCase(), q) && (!catFilter || (p.cat || "") === catFilter)) : [];
    box.hidden = !list.length; if (!list.length) { box.innerHTML = ""; return; }
    box.innerHTML = `<div class="ua-h"><span class="ua-ic">🚨</span><b>먼저 확인</b><span class="ua-n">${list.length}품목</span><span class="ua-t">재고조사 기록이 없어서 정말 부족한지 몰라요. 먼저 세어서 입력해 주세요.</span></div>
      <div class="ua-list">${list.map((p) => `<div class="ua-row" data-uid="${p.id}">
        ${p.photo_url ? `<img class="ua-ph" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<div class="ua-ph none">${window.UI.icon(p.cat)}</div>`}
        <div class="ua-nm"><b>${esc(p.name)}</b> <span class="muted">${window.UI.icon(p.cat)} ${esc(p.cat || "")}</span><div class="muted">앱 수량 ${p.qty}${esc(p.unit || "개")} · 최소 ${p.min_qty || 0} / 목표 ${p.target_qty || 0} · ${esc(vOf(p))}</div></div>
        <div class="ua-in"><button type="button" class="ua-b" data-udec>−</button><input type="number" min="0" inputmode="numeric" class="ua-q" placeholder="?" /><button type="button" class="ua-b" data-uinc>+</button><span class="muted">${esc(p.unit || "개")}</span></div>
        <button type="button" class="btn primary ua-go" data-usave>✔ 조사 저장</button><button type="button" class="btn small hide-adm" data-hide="${p.id}" data-hname="${esc(p.name)}" title="이 매장에서 안 쓰는 상품 숨기기">🙈 숨기기</button></div>`).join("")}</div>`;
  }
  async function saveUnaud(row) {
    const p = findP(row.dataset.uid), inp = row.querySelector(".ua-q"); if (!p) return;
    if (inp.value === "") { inp.focus(); inp.classList.add("bad"); return; }
    row.classList.add("busy");
    try { await changeQty(p, Number(inp.value), "재고조사"); await render(); }
    catch (err) { row.classList.remove("busy"); setMsg("조사 저장 실패: " + err.message); }
  }
  document.addEventListener("click", (e) => {
    const row = e.target.closest("#unaud-box .ua-row"); if (!row) return; const inp = row.querySelector(".ua-q"); inp.classList.remove("bad");
    if (e.target.closest("[data-uinc]")) inp.value = Math.max(0, (Number(inp.value) || 0) + 1);
    else if (e.target.closest("[data-udec]")) inp.value = Math.max(0, (Number(inp.value) || 0) - 1);
    else if (e.target.closest("[data-usave]")) saveUnaud(row);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.classList && e.target.classList.contains("ua-q")) saveUnaud(e.target.closest(".ua-row")); });

  document.addEventListener("vendoruse", () => render());   // 구매처 체크를 바꾸면 바로 다시 그림
  async function render() {
    { const sl = $("#sv-list"); if (sl) sl.classList.toggle("cat-sel", !!catFilter); }
    try { await load(); } catch (e) { return setMsg("불러오기 실패: " + e.message); }
    const q = $("#stock-search").value.trim().toLowerCase();
    const rows = cache
      .filter((p) => qMatch((p.name + " " + (p.cat || "") + " " + (p.vendor || "")).toLowerCase(), q))
      .filter((p) => (sub === "low" ? isLow(p) && vOn(p) && (lowV === "전체" || lowKey(p) === lowV) : q ? true : sub === "all" ? (allV === "전체" || lowKey(p) === allV) : filter !== "low" || isLow(p)))   // 검색할 땐 구매처·부족만 필터와 상관없이 전체에서 찾습니다
      .filter((p) => (q && sub !== "low") || !catFilter || (p.cat || "") === catFilter)
      .filter((p) => !(sub === "low" && !p.audited_at && isLow(p)))
      .filter((p) => !(sub === "low" && cjHide(p)));   // 조사 기록이 없는 부족 품목은 위 「먼저 확인」 칸으로
    renderUnaud(q); renderCj(); renderOrd();
    const cats = catList(cache.map((p) => p.cat).filter(Boolean));
    $("#stock-cats").innerHTML = cats.length ? [`<button class="cat-tile${catFilter ? "" : " is-active"}" data-cat=""><span class="ci">🗂️</span><span class="cn">전체</span><span class="cc">${cache.length}</span></button>`, ...cats.map((c) => `<button class="cat-tile${catFilter === c ? " is-active" : ""}" data-cat="${esc(c)}"><span class="ci">${window.UI.icon(c)}</span><span class="cn">${esc(c)}</span><span class="cc">${cache.filter((p) => p.cat === c).length}</span></button>`)].join("") : "";
    // 구매처 책갈피 탭
    const vl = vendorList();
    $("#stock-vendors").innerHTML = [`<button class="vtab${vendorTab ? "" : " is-active"}" data-vt="" style="--vc:#5b2a86">전체<span class="vt-c">${cache.length}</span></button>`, ...vl.map((v, i) => `<button class="vtab${vendorTab === v ? " is-active" : ""}" data-vt="${esc(v)}" style="--vc:${VCOL[i % VCOL.length]}"><span class="vt-i">${i + 1}. </span>${vIcon(v)}${esc(v)}<span class="vt-c">${cache.filter((p) => vOf(p) === v).length}</span></button>`)].join("");
    placePcAudit();
    { const mp = $("#mg-photos"); if (mp) mp.innerHTML = vl.filter((v) => v !== "미지정").slice(0, 3).map((v) => `<button class="btn tool" data-photo-vendor="${esc(v)}">🖼️ ${esc(v)} 사진 가져오기</button>`).join("") + `<button class="btn tool primary" data-photo-vendor="*">🖼️ 링크 등록된 사진 모두 가져오기</button>`; }
    refreshCombos();
    if (sub === "all") renderAllPills();
    renderLowHead();
    renderBadges(); renderPending(); renderMissing(); renderStats();
    $("#stock-count").innerHTML = `${rows.length}개 · 부족 ${cache.filter((p) => isLow(p) && !cjHide(p)).length}개` + (hiddenList.length ? ` · <button type="button" class="sc-hidden-open" id="btn-hidden-open">🙈 숨긴 상품 ${hiddenList.length}개</button>` : "");
    renderHidden();
    if (isF() && sub === "low") { $("#stock-list").innerHTML = lfLow(rows); return; }
    if (!rows.length) { $("#stock-list").innerHTML = (sub === "low" && (($("#unaud-box") && !$("#unaud-box").hidden) || ($("#cj-box") && !$("#cj-box").hidden))) ? "" : '<p class="muted">해당하는 상품이 없습니다. "품목관리 → 상품 추가"에서 등록하세요.</p>'; return; }
    const groups = vl.map((v, i) => ({ v, i, items: rows.filter((p) => vOf(p) === v) })).filter((g) => g.items.length && (!vendorTab || g.v === vendorTab));
    if (newUI() && curView() === "list") {
      $("#stock-list").innerHTML = groups.map((g) => `<section class="vgroup lg" style="--vc:${VCOL[g.i % VCOL.length]}">
      <header class="vg-head" data-vg="${esc(g.v)}"><span class="vg-no">${g.i + 1}</span><h3>${esc(g.v)}</h3><span class="vg-tg">${collapsed.has(g.v) ? "▶" : "▼"}</span><span class="vg-cnt">${g.items.length}품목</span></header>
      <div class="lbody"${collapsed.has(g.v) ? " hidden" : ""}><div class="lhead${sub === "all" ? " fr" : ""}">${sub === "all" ? `<span></span><span>품목</span><span>현재</span><span>수량 조절</span><span>최소 / 목표</span><span>상태</span><span></span>` : `<span></span><span>품목</span><span>현재</span><span>최소 / 목표</span><span>필요</span><span></span>`}</div>${g.items.sort((a, b) => a.name.localeCompare(b.name, "ko")).map(listRow).join("")}</div></section>`).join("");
      return;
    }
    $("#stock-list").innerHTML = groups.map((g) => `<section class="vgroup" style="--vc:${VCOL[g.i % VCOL.length]}">
      <header class="vg-head" data-vg="${esc(g.v)}"><span class="vg-no">${g.i + 1}</span><h3>${esc(g.v)}</h3><span class="vg-tg">${collapsed.has(g.v) ? "▶" : "▼"}</span><span class="vg-cols" title="한 줄에 보일 카드 수">${["auto", 2, 3, 4, 5, 6].map((n) => `<button type="button" class="vc${String(n) === String(cols) ? " on" : ""}" data-cols="${n}">${n === "auto" ? "자동" : n}</button>`).join("")}</span><span class="vg-cnt">${g.items.length}품목${g.items.filter(isLow).length ? ` · 부족 ${g.items.filter(isLow).length}` : ""}</span></header>
      <div class="sgrid${cols !== "auto" ? " fixed" : ""}"${cols !== "auto" ? ` style="--cols:${cols}"` : ""}${collapsed.has(g.v) ? " hidden" : ""}>${g.items.sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || a.name.localeCompare(b.name, "ko")).map((p) => card(p)).join("")}</div></section>`).join("");
  }


  // 🔗 링크로 상품 추가: 링크만 붙여 넣으면 상품명·사진·구매처를 채워 줍니다 (분류는 팝업에서 선택)
  let addPhoto = "";
  function setAddPhoto(u) { addPhoto = u || ""; const b = $("#pl-photo"); b.hidden = !addPhoto; b.innerHTML = addPhoto ? `<img src="${esc(addPhoto)}" alt="" referrerpolicy="no-referrer" />` : ""; }
  const VENDOR_BY_HOST = [[/sammamall\.com/i, "삼마몰"], [/coupang\.com|coupa\.ng/i, "쿠팡"], [/naver\.com|naver\.me/i, "네이버"], [/foodspring/i, "식봄"], [/bigfood|bfmall/i, "빅푸드"], [/gmarket\.co/i, "지마켓"], [/dongwonmall|dongwon/i, "동원홈푸드"], [/lottechilsung|lotte/i, "롯데칠성"], [/sikbom|식봄/i, "식봄"]];
  const vendorOf = (u) => { try { const h = new URL(u).hostname; const f = VENDOR_BY_HOST.find((x) => x[0].test(h)); return f ? f[1] : ""; } catch (e) { return ""; } };
  const cleanTitle = (t) => String(t || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s*[|:\-–]\s*(쿠팡!?|네이버.*|.*스마트스토어.*|G?마켓.*|지마켓.*)$/i, "").trim();
  function setPlMode(m) {
    $$("#pn-add .pl-tab").forEach((b) => b.classList.toggle("is-active", b.dataset.pl === m));
    $("#pl-link").hidden = m !== "link";
    if (m !== "link") setAddPhoto("");
  }
  $("#pn-add .pl-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-pl]"); if (b) setPlMode(b.dataset.pl); });
  // ---- 링크 → 상품 정보 읽기 (이 PC 크롬의 확장 프로그램이 상품 페이지를 직접 읽음 → 안 되면 서버 방식) ----
  const normUrl = (t) => { t = String(t || "").trim().replace(/^[<(\["']+|[>)\]"',]+$/g, ""); if (!t) return ""; if (/^https?:\/\//i.test(t)) return t; if (/^[\w-]+(\.[\w-]+)+(\/|\?|$)/.test(t)) return "https://" + t; return ""; };
  const parseUrls = (s) => [...new Set(String(s || "").split(/\s+/).map(normUrl).filter(Boolean))].slice(0, 30);
  const keyOf = (u) => { const m = String(u).match(/coupang\.com\/vp\/products\/(\d+)/) || String(u).match(/sammamall\.com\/.*[?&]it_id=([\w-]+)/) || String(u).match(/foodspring\.co\.kr\/goods\/detail\/(\d+)/); return m ? m[0] : String(u).split(/[?#]/)[0]; };
  const dupOf = (u) => { const k = keyOf(u); return cache.find((p) => p.link && keyOf(p.link) === k); };
  function extLink(url) {
    return new Promise((resolve) => {
      const id = "lk" + Date.now() + Math.random().toString(36).slice(2, 6); let done = false, ready = false, to2 = null;
      const fin = (v) => { if (done) return; done = true; clearTimeout(to2); window.removeEventListener("message", on); resolve(v); };
      const on = (e) => {
        if (e.source !== window || !e.data || e.data.src !== "pcb-ext") return;
        if (e.data.type === "ready" && !ready) {
          ready = true; const v = String(e.data.version || "").split(".").map(Number);
          if (v[0] < 1 || (v[0] === 1 && (v[1] < 9 || (v[1] === 9 && v[2] < 17)))) return fin({ error: "확장 프로그램이 " + e.data.version + " 입니다(1.9.17 이상 필요)" });
          window.postMessage({ src: "pcb-app", type: "link-info", id, url }, location.origin);
        }
        if (e.data.type === "link-result" && e.data.id === id) fin(e.data.error ? { error: e.data.error } : { title: e.data.title, image: e.data.image });
      };
      window.addEventListener("message", on);
      window.postMessage({ src: "pcb-app", type: "ping" }, location.origin);
      setTimeout(() => { if (!ready) fin({ error: "확장 프로그램 응답 없음(이 크롬에 없거나 새로고침 필요)" }); }, 1200);
      to2 = setTimeout(() => fin({ error: "시간 초과(페이지가 너무 오래 걸려요)" }), 60000);
    });
  }
  async function readInfo(url) {
    const r = await extLink(url);
    if (r && (r.title || r.image)) return r;
    let why = (r && r.error) || "";
    if (/coupang\.com/i.test(url)) return { error: (why ? why + " — " : "") + "쿠팡은 서버로 읽을 수 없어요(차단). 확장 프로그램이 설치된 크롬에서 해 주세요" };   // 쿠팡은 서버 접속을 막으므로 서버 예비 경로를 쓰지 않음
    try {
      const { data, error } = await Store.client().functions.invoke("og-image", { body: { url } });
      if (error) throw error; if (data && data.error) throw new Error(data.error);
      if (data && (data.title || data.image)) return { title: data.title, image: data.image };
    } catch (e) { why = (why ? why + " / " : "") + (e.message || e); }
    return { error: why || "상품 정보를 찾지 못했어요" };
  }
  // 이미 등록된 비슷한 상품의 분류를 추천 (이름 단어가 겹치는 상품 기준)
  function catGuess(name) {
    const tk = String(name || "").split(/[^0-9A-Za-z가-힣]+/).filter((w) => w.length >= 2 && !/^\d+$/.test(w)); if (!tk.length) return "";
    const sc = new Map();
    cache.forEach((p) => { if (!p.cat || p.hidden) return; let n = 0; tk.forEach((w) => { if (p.name.includes(w)) n++; }); if (n) sc.set(p.cat, (sc.get(p.cat) || 0) + n); });
    let best = "", bv = 0; sc.forEach((v, k) => { if (v > bv) { bv = v; best = k; } }); return best;
  }
  const markNeed = () => ["#prod-min", "#prod-target"].forEach((q) => { const el = $(q); el.classList.toggle("need", !el.value); });
  ["#prod-min", "#prod-target"].forEach((q) => $(q).addEventListener("input", markNeed));

  async function fetchLink() {
    const msg = $("#pl-msg"), urls = parseUrls($("#pl-url").value);
    if (!urls.length) return (msg.textContent = "상품 링크를 붙여 넣어 주세요 (쿠팡·네이버·식봄·빅푸드…). 여러 개면 줄을 바꿔 한꺼번에 붙여 넣어도 돼요.");
    if (urls.length > 1) return multiLink(urls);
    clearMulti();
    const url = urls[0]; $("#pl-url").value = url; $("#prod-link").value = url;
    const v = vendorOf(url); if (v) { $("#prod-vendor").value = v; refreshCombo("prod-vendor"); }
    const dp = dupOf(url);
    msg.textContent = "상품 정보를 읽는 중… (몇 초 걸려요)";
    $("#pl-go").disabled = true;
    const r = await readInfo(url);
    $("#pl-go").disabled = false;
    const nm = cleanTitle(r.title), got = [];
    if (r.image) { setAddPhoto(r.image); got.push("사진"); }
    if (nm) { $("#prod-name").value = nm; got.unshift("상품명"); }
    if (v) got.push("구매처");
    let g = "";
    if (nm && !$("#prod-cat").value.trim()) { g = catGuess(nm); if (g) { $("#prod-cat").value = g; got.push("분류(추천)"); } }
    markNeed();
    msg.textContent = (dp ? `⚠️ 이미 등록된 상품이에요: ${dp.name} · ` : "") + (got.length ? `✅ ${got.join("·")}을(를) 채웠어요. ` : "") + (nm ? "노란 칸(최소·목표수량)만 적고 추가를 눌러 주세요." : `상품명을 못 읽었어요${r.error ? " (" + r.error + ")" : ""}. 상품명만 직접 적어 주세요.`);
    (nm ? $("#prod-min") : $("#prod-name")).focus();
  }

  // 여러 링크 한꺼번에: 줄마다 한 상품씩 읽어서 목록으로 보여 주고, 확인 후 전체 추가
  let multiBusy = false;
  function clearMulti() { const m = $("#pl-multi"); if (m) { m.hidden = true; m.innerHTML = ""; } }
  async function multiLink(urls) {
    if (multiBusy) return; multiBusy = true;
    const box = $("#pl-multi"), msg = $("#pl-msg"); box.hidden = false;
    $("#prod-name").value = ""; $("#prod-link").value = ""; setAddPhoto("");
    box.innerHTML = `<div class="pm-head"><b>🔗 링크 ${urls.length}개</b> <span class="muted" id="pm-prog">읽는 중 0/${urls.length}</span></div>
      <div class="pm-bulk"><span class="muted">한꺼번에 적용</span><input id="pm-bmin" type="number" min="0" placeholder="최소" /><input id="pm-btar" type="number" min="0" placeholder="목표" /><input id="pm-bcat" placeholder="분류" /><button type="button" class="btn small" id="pm-bapply">모두 적용</button></div>
      <div id="pm-rows"></div><button type="button" class="btn primary" id="pm-add" disabled>➕ 선택한 상품 모두 추가</button>`;
    const rowsEl = box.querySelector("#pm-rows"), els = [];
    urls.forEach((u, i) => {
      const r = document.createElement("div"); r.className = "pm-row loading";
      r.innerHTML = `<label class="pm-ck"><input type="checkbox" checked /></label><div class="pm-ph"></div><div class="pm-f"><input class="pm-name" placeholder="상품명" /><div class="pm-sub"><span class="muted pm-v">${esc(vendorOf(u) || "구매처?")}</span><input class="pm-cat" placeholder="분류" /><input class="pm-min need" type="number" min="0" placeholder="최소" /><input class="pm-tar need" type="number" min="0" placeholder="목표" /></div><div class="pm-st muted">대기 중…</div></div><button type="button" class="pm-x" aria-label="빼기">✕</button>`;
      r.querySelector(".pm-x").addEventListener("click", () => r.remove());
      ["pm-min", "pm-tar"].forEach((c) => r.querySelector("." + c).addEventListener("input", (e) => e.target.classList.toggle("need", !e.target.value)));
      rowsEl.appendChild(r); els.push({ u, r, img: "" });
    });
    box.querySelector("#pm-bapply").addEventListener("click", () => {
      const mi = $("#pm-bmin").value, ta = $("#pm-btar").value, ca = $("#pm-bcat").value.trim();
      els.forEach(({ r }) => { if (!r.isConnected) return; if (mi !== "") { const e = r.querySelector(".pm-min"); e.value = mi; e.classList.remove("need"); } if (ta !== "") { const e = r.querySelector(".pm-tar"); e.value = ta; e.classList.remove("need"); } if (ca) r.querySelector(".pm-cat").value = ca; });
    });
    msg.textContent = "여러 링크를 하나씩 읽는 중이에요. 창을 닫지 말고 기다려 주세요.";
    let n = 0;
    for (const o of els) {
      if (!o.r.isConnected) { n++; continue; }
      const st = o.r.querySelector(".pm-st"); st.textContent = "읽는 중…";
      const dp = dupOf(o.u), r = await readInfo(o.u), nm = cleanTitle(r.title);
      n++; const pg = $("#pm-prog"); if (pg) pg.textContent = `읽는 중 ${n}/${urls.length}`;
      o.r.classList.remove("loading");
      if (r.image) { o.img = r.image; o.r.querySelector(".pm-ph").innerHTML = `<img src="${esc(r.image)}" alt="" referrerpolicy="no-referrer" />`; }
      if (nm) { o.r.querySelector(".pm-name").value = nm; const g = catGuess(nm); if (g) o.r.querySelector(".pm-cat").value = g; }
      if (dp) { o.r.querySelector(".pm-ck input").checked = false; st.innerHTML = `⚠️ 이미 있어요: ${esc(dp.name)} (체크하면 또 추가)`; }
      else if (!nm) { o.r.classList.add("fail"); st.textContent = "상품명을 못 읽었어요" + (r.error ? " · " + r.error : "") + " — 직접 적어 주세요"; }
      else st.textContent = "✅ 읽었어요";
      await new Promise((rs) => setTimeout(rs, 900));
    }
    multiBusy = false; const addB = $("#pm-add"); if (!addB) return; addB.disabled = false;
    msg.textContent = "다 읽었어요. 노란 칸(최소·목표수량)을 적거나 위에서 한꺼번에 적용한 뒤 추가를 눌러 주세요.";
    addB.addEventListener("click", async () => {
      addB.disabled = true; let ok = 0, skip = 0;
      for (const o of els) {
        if (!o.r.isConnected || !o.r.querySelector(".pm-ck input").checked) continue;
        const name = o.r.querySelector(".pm-name").value.trim(); if (!name) { skip++; continue; }
        try {
          await Store.insert(T, { name, cat: o.r.querySelector(".pm-cat").value.trim(), min_qty: Number(o.r.querySelector(".pm-min").value) || 0, target_qty: Number(o.r.querySelector(".pm-tar").value) || 0, vendor: vendorOf(o.u), link: o.u, photo_url: o.img || "", qty: 0 });
          ok++; o.r.remove();
        } catch (e) { o.r.querySelector(".pm-st").textContent = "추가 실패: " + e.message; }
      }
      setMsg(`${ok}개 추가됨` + (skip ? ` · 상품명이 없어 ${skip}개는 건너뜀` : "")); await load(); render();
      if (!rowsEl.querySelector(".pm-row")) { clearMulti(); $("#pl-url").value = ""; msg.textContent = ""; } else addB.disabled = false;
    });
  }
  $("#pl-go").addEventListener("click", fetchLink);
  $("#pl-url").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); fetchLink(); } });
  $("#pl-url").addEventListener("paste", () => setTimeout(() => { if (parseUrls($("#pl-url").value).length) fetchLink(); }, 50));

  // 분류 선택 팝업: 지금 등록된 분류를 칸으로 보여 줍니다
  let pcSel = "", pcNew = "";
  function renderCatPick() {
    const q = ($("#pc-q").value || "").trim().toLowerCase();
    const cnt = new Map(); cache.forEach((p) => { if (p.cat) cnt.set(p.cat, (cnt.get(p.cat) || 0) + 1); });
    extraCats.forEach((c) => { if (!cnt.has(c)) cnt.set(c, 0); });
    if (pcNew && !cnt.has(pcNew)) cnt.set(pcNew, 0);
    const cats = [...cnt.keys()].sort((a, b) => a.localeCompare(b, "ko")).filter((c) => qMatch(c.toLowerCase(), q));
    $("#pc-grid").innerHTML = cats.map((c) => `<button type="button" class="pc-tile${c === pcSel ? " is-sel" : ""}" data-pc="${esc(c)}"><b>${esc(c)}</b><small>${cnt.get(c)}개</small></button>`).join("") + '<button type="button" class="pc-tile pc-newbtn" data-pcnew="1">＋ 새 분류</button>';
  }
  $("#pc-pick").addEventListener("click", () => { pcSel = $("#prod-cat").value.trim(); pcNew = ""; $("#pc-q").value = ""; renderCatPick(); $("#pc-dialog").showModal(); });
  $("#pc-q").addEventListener("input", renderCatPick);
  $("#pc-grid").addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.pcnew) { const n = (prompt("새 분류 이름") || "").trim(); if (n) { pcNew = n; pcSel = n; renderCatPick(); } return; }
    if (t.dataset.pc) { pcSel = t.dataset.pc; renderCatPick(); }
  });
  $("#pc-ok").addEventListener("click", () => { if (pcSel) { $("#prod-cat").value = pcSel; refreshCombo("prod-cat"); } $("#pc-dialog").close(); });
  $("#pc-cancel").addEventListener("click", () => $("#pc-dialog").close());
  $("#pc-x").addEventListener("click", () => $("#pc-dialog").close());

  // 🛠️ 품목관리: 등록된 품목을 한눈에 보고 바로 수정·삭제

  // 구매처 책갈피 / 사진 일괄 가져오기
  $("#mg-photos").addEventListener("click", (e) => { const t = e.target.closest("[data-photo-vendor]"); if (t) openPhotoDialog(t.dataset.photoVendor); });
  $("#stock-vendors").addEventListener("click", async (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.vt !== undefined) { vendorTab = t.dataset.vt; return render(); }
    if (t.dataset.photoVendor === undefined) return;
    openPhotoDialog(t.dataset.photoVendor);
  });

  // 사진 가져오기 팝업 (화면 가운데): 확인 → 진행 → 실패 목록
  let phTargets = [], phRunning = false;
  function openPhotoDialog(v) {
    phTargets = cache.filter((p) => p.link && !p.photo_url && (v === "*" || p.vendor === v));
    const d = $("#ph-dialog");
    $("#ph-title").textContent = `🖼️ ${v === "*" ? "링크 등록된 상품" : v} 사진 가져오기`;
    $("#ph-fail").innerHTML = ""; $("#ph-bar").hidden = true;
    $("#ph-go").hidden = !phTargets.length; $("#ph-go").disabled = false;
    $("#ph-text").textContent = phTargets.length ? `링크가 있고 사진이 비어 있는 ${phTargets.length}개 상품의 사진을 가져옵니다.` : "사진을 새로 가져올 상품이 없습니다. (링크가 있고 사진이 비어 있는 상품 기준)";
    d.showModal();
  }
  $("#ph-close").addEventListener("click", () => { if (!phRunning) { $("#ph-dialog").close(); render(); } });
  $("#ph-go").addEventListener("click", async () => {
    phRunning = true; $("#ph-go").disabled = true; $("#ph-close").disabled = true; $("#ph-bar").hidden = false;
    const fails = []; let ok = 0, i = 0;
    const upd = () => { $("#ph-text").textContent = `가져오는 중… ${ok + fails.length}/${phTargets.length} (성공 ${ok}, 실패 ${fails.length})`; $("#ph-bar i").style.width = ((ok + fails.length) / phTargets.length * 100) + "%"; };
    async function worker() {
      while (i < phTargets.length) {
        const p = phTargets[i++];
        try {
          const data = await readInfo(p.link);   // 이 PC 크롬의 확장 프로그램이 먼저 읽고, 안 되면 서버 방식 (쿠팡은 서버 접속을 막음)
          if (!data || data.error || !data.image) throw new Error((data && data.error) || "사진을 찾지 못함");
          await Store.update(T, p.id, { photo_url: data.image }); ok++;
        } catch (e) { fails.push({ p, why: e.message }); }
        upd();
      }
    }
    await Promise.all([worker(), worker()]);
    phRunning = false; $("#ph-close").disabled = false; $("#ph-go").hidden = true;
    $("#ph-text").textContent = `완료: 성공 ${ok}개, 실패 ${fails.length}개` + (fails.length ? " — 아래 상품은 ✏️ 수정에서 사진 주소를 직접 넣어 주세요." : "");
    $("#ph-fail").innerHTML = fails.map((f) => `<li class="prod"><span><b>${esc(f.p.name)}</b> <span class="muted">${esc(f.p.vendor || "")} · ${esc(f.why)}</span></span><span class="prod-actions"><a class="btn small" href="${esc(f.p.link)}" target="_blank" rel="noopener">🔗 링크</a><button class="btn small" data-ph-edit="${f.p.id}">✏️ 수정</button></span></li>`).join("");
    render();
  });
  $("#ph-fail").addEventListener("click", (e) => {
    const id = e.target.dataset.phEdit; if (!id) return;
    $("#ph-dialog").close(); editProduct(findP(id));
  });
  $("#stock-stats").addEventListener("click", (e) => { const g = e.target.closest("[data-gosub]"); if (g) setSub(g.dataset.gosub); });
  $("#stock-list").addEventListener("change", async (e) => {
    const id = e.target.dataset.vsel; if (!id) return;
    try { await Store.update(T, id, { vendor: e.target.value }); } catch (err) { setMsg("구매처 변경 실패: " + err.message); }
    render();
  });

  const findP = (id) => cache.find((x) => x.id === id);

  // ---- 서브 메뉴 (통합재고조사) ----
  const pending = () => orders.filter((o) => !o.cancelled && Number(o.amount) > Number(o.received_qty || 0));
  const missing = () => cache.filter((p) => !Number(p.min_qty) && !Number(p.target_qty));
  function renderBadges() {
    const set = (id, n) => { const el = $(id); el.textContent = n || ""; el.hidden = !n; };
    set("#sb-low", cache.filter((p) => isLow(p) && !cjHide(p)).length);
    set("#sb-unpaid", ordersLoaded ? pending().filter((o) => !o.paid).length : 0);
    set("#sb-paid", ordersLoaded ? pending().length : 0);
    set("#sb-missing", missing().length);
  }
  // PC 재고조사: 구매처 알약을 검색창 바로 아래에 두고, 그 아래 분류 카드는 접어 둡니다 (펼친 상태는 이 PC에 기억). 폰은 그대로.
  let catOpen = false;
  try { catOpen = localStorage.getItem("pcb_catopen") === "1"; } catch (e) {}
  function placePcAudit() {
    const sl = $("#sv-list"), v = $("#stock-vendors"), c = $("#stock-cats"); if (!sl || !v || !c) return;
    const pc = !sl.classList.contains("is-low") && !sl.classList.contains("is-all") && !window.matchMedia("(max-width: 900px)").matches;
    let bar = $("#cat-bar");
    if (!bar) {
      bar = document.createElement("div"); bar.id = "cat-bar"; c.before(bar);
      bar.addEventListener("click", (e) => { if (!e.target.closest("button")) return; catOpen = !catOpen; try { localStorage.setItem("pcb_catopen", catOpen ? "1" : "0"); } catch (x) {} placePcAudit(); $("#cat-bar button").focus(); });
    }
    if (pc) { if (v.nextElementSibling !== bar) bar.before(v); } else if (c.nextElementSibling !== v) c.after(v);
    sl.classList.toggle("pc-audit", pc);
    sl.classList.toggle("cat-closed", pc && !catOpen);
    bar.hidden = !pc || !c.innerHTML;
    const n = catFilter ? cache.filter((p) => p.cat === catFilter).length : cache.length;
    bar.innerHTML = `<b>분류</b><span class="cb-now">${esc(catFilter || "전체")} ${n}</span><button type="button" aria-expanded="${catOpen}">${catOpen ? "분류 접기 ▴" : "분류 펼치기 ▾"}</button>`;
  }
  const TITLES = { audit: "재고조사", all: "재고현황", low: "부족재고/발주" };
  // 🛒 자동 담기 버튼 줄: 부족 재고·결제 전 입고 대기 화면 맨 위로 옮겨 보여 주고, 다른 화면에서는 원래 자리(발주)로 돌려놓습니다.
  let cartHome = null;
  function placeCartBar(name) {
    const bar = document.getElementById("cart-bar"); if (!bar) return;
    if (!cartHome) cartHome = { parent: bar.parentNode, next: bar.nextSibling };
    const labs = ["cart-voice", "cart-force"].map((id) => { const i = document.getElementById(id); return i && i.closest("label"); }).filter(Boolean);
    if (name === "low") { const lo = document.getElementById("low-opts"); labs.forEach((l) => lo.appendChild(l)); if (bar.parentNode !== cartHome.parent) cartHome.parent.insertBefore(bar, cartHome.next); return; }
    labs.forEach((l) => { if (l.parentNode !== bar) bar.appendChild(l); });
    if (bar.parentNode !== cartHome.parent) cartHome.parent.insertBefore(bar, cartHome.next);
  }
  function setSub(name) {
    if (name === "unpaid") name = "paid";   // 입고대기/결제 완료 메뉴는 「상품 입고」로 합쳐짐
    const openTools = name === "manage"; if (openTools) name = "all";
    if (name === "audit" && sub !== "audit" && !window.matchMedia("(max-width: 900px)").matches && window.Common && window.Common.say) window.Common.say("재고 조사를 시작합니다");   // PC: 재고조사 화면을 열 때 (폰은 「재고조사 시작하기」를 누를 때)
    sub = name;
    { const sl = $("#sv-list"); if (sl) { sl.classList.toggle("is-low", name === "low"); sl.classList.toggle("is-all", name === "all"); } }
    if (openTools) { const t = $("#mg-tools"); if (t) { t.hidden = false; $("#btn-mgtools").textContent = "⚙️ 관리 도구 ▴"; } }
    $$("#stock-sub .sub").forEach((b) => b.classList.toggle("is-active", b.dataset.sub === name));
    const listish = ["audit", "all", "low"].includes(name);
    $("#sv-list").hidden = !listish;
    $("#sv-pend").hidden = !["unpaid", "paid"].includes(name);
    $("#sv-miss").hidden = name !== "missing";
    $("#sv-moves").hidden = name !== "moves";
    { const ir = $("#sv-ipgorec"); if (ir) ir.hidden = name !== "ipgorec"; }
    if (listish) {
      auditMode = name === "audit";
      $("#sv-title").textContent = TITLES[name];
      $("#btn-stock-audit").hidden = !auditMode;
      $("#stock-filter").hidden = true;
      setMsg(auditMode ? "실제 센 수량을 입력한 뒤 '조사 저장'을 누르세요." : "");
    }
    placeCartBar(name);
    if (name === "moves" && window.MovesModule) window.MovesModule.render();
    if (name === "ipgorec" && window.IpgoRec) window.IpgoRec.render();
    // 폰: 재고조사는 전체화면으로 (위 메뉴·상단 막대를 숨기고 '닫기'로 돌아옴)
    let wantFull = false; try { wantFull = localStorage.getItem("pcb_auditfull") === "1"; } catch (e) {}   // 기본은 일반 화면 (전체화면은 켜 둔 경우만)
    const full = wantFull && name === "audit" && window.matchMedia("(max-width: 900px)").matches && !document.body.classList.contains("ml-lock");
    document.body.classList.toggle("audit-full", full);
    if (full) { try { const r = document.documentElement; if (!document.fullscreenElement && r.requestFullscreen) r.requestFullscreen().catch(() => {}); } catch (e) {} window.scrollTo(0, 0); }
    else { try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} }
    render();
  }
  document.addEventListener("click", (e) => { if (e.target.closest("#audit-x")) { if (sub === "audit") window.Common && window.Common.say && window.Common.say("재고조사를 종료합니다", { force: true }); setSub("all"); } });
  $("#stock-sub").addEventListener("click", (e) => { const b = e.target.closest("[data-sub]"); if (b) setSub(b.dataset.sub); });

  function renderPending() {
    const paid = sub === "paid";   // 합쳐진 「상품 입고」: 결제 전·배송중·도착을 한 곳에서 (카드마다 결제 여부로 버튼을 정함)
    if (!["unpaid", "paid"].includes(sub)) return;
    const gate = $("#pend-gate"), ocBar = document.querySelector("#sv-pend .oc-bar");
    if (gate) gate.hidden = ordersLoaded; if (ocBar) ocBar.hidden = !ordersLoaded;
    { const T = paid ? { coupang: "쿠팡 주문 입고", naver: "네이버 주문 입고", bigfood: "빅푸드 주문 입고", all: "전체 주문 자동 입고", ttl: "📥 주문 입고" } : { coupang: "쿠팡 주문 확인", naver: "네이버 주문 확인", bigfood: "빅푸드 주문 확인", all: "전체 확인", ttl: "🔎 주문 확인" };
      ["coupang", "naver", "bigfood", "all"].forEach((k) => { const b = document.querySelector(`#sv-pend [data-ocgo="${k}"] b`); if (b) b.textContent = T[k]; });
      const tt = document.querySelector("#sv-pend .oc-ttl"); if (tt && tt.firstChild) tt.firstChild.textContent = T.ttl; }
    if (!ordersLoaded) { $("#pend-title").textContent = sub === "paid" ? "상품 입고" : "입고대기/결제 완료"; $("#pend-hint").textContent = ""; $("#pend-count").textContent = ""; $("#pend-list").innerHTML = ""; return; }
    const vo0 = (o) => { const p = findP(o.product_id); return (p && p.vendor) || o.supplier || "미지정"; };
    const RK = { 배송완료: 0, 배송중: 1, 배송준비: 2, 결제완료: 3 }, rk = (o) => (!o.paid && !o.ship_status ? 4 : RK[o.ship_status] ?? 3);
    const rows = pending().filter((o) => !vOff(vo0(o))).sort((a, b) => rk(a) - rk(b));
    ["coupang", "naver", "bigfood"].forEach((k) => { const b = document.querySelector(`#sv-pend [data-ocgo="${k}"]`); if (b) b.hidden = vOff(k); });
    $("#pend-title").textContent = "상품 입고";
    { const vb = $("#vu-box-p"); if (vb && window.VendorUse) { window.VendorUse.setList(vKeys()); vb.innerHTML = window.VendorUse.boxHtml(); } }
    $("#pend-hint").textContent = "도착한 것부터 위에 보여요. 물건이 오면 📥 입고를 누르세요. 쿠팡은 결제·배송 상태가 자동으로 바뀝니다. (결제 전 주문은 결제하면 자동으로 넘어가요. 다른 쇼핑몰은 💳 결제 완료를 눌러 주세요)";
    $("#pend-count").textContent = rows.length + "건";
    $("#pend-cols").innerHTML = ["auto", 2, 3, 4, 5, 6].map((n) => `<button type="button" class="vc${String(n) === String(cols) ? " on" : ""}" data-cols="${n}">${n === "auto" ? "자동" : n}</button>`).join("");
    const STAGES = ["결제완료", "상품준비중", "배송중", "배송완료"], STG = { 결제완료: 0, 배송준비: 1, 배송중: 2, 배송완료: 3 };
    const noteLine = (o) => {   // 메모 → 보기 좋은 한 줄 (쿠팡 주문명·주문 시각)
      const n = String(o.note || ""), cp = n.match(/⟦cp\|([^|⟧]*)\|([^⟧]*)⟧/), st = n.match(/⟦site\|coupang\|([^|⟧]*)\|([^|⟧]*)/);
      if (cp) return `쿠팡 주문명: ${cp[1]} (주문 ${cp[2]})`;
      if (st) return `쿠팡 주문명: ${st[2]} (주문 ${st[1].slice(5).replace("-", "/")})`;
      return n.replace(/⟦[^⟧]*⟧/g, "").replace(/^\s*사이트 주문 가져옴\s*/, "").trim();
    };
    const stepper = (o) => {
      const s = o.ship_status || "", cur = !o.paid && !s ? -1 : (STG[s] ?? 0);
      const IC = ["💳", "📦", "🚚", "📬"], arr = cur === 3 && !Number(o.received_qty);   // 시안1: 지난 단계는 ✔, 지금 단계는 아이콘(🚚 등), 도착하면 📬 초록 (깜빡임 없음)
      const WD = "일월화수목금토", fmt = (d) => `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]}) ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      const eta0 = String(o.ship_eta || "").trim(), eta = eta0 ? (/도착$/.test(eta0) ? eta0.replace(/\s*도착$/, "") + " 도착 예정" : eta0) : "";
      const tm = arr ? (o.ship_at ? `<span class="muted">도착 확인</span> ${fmt(new Date(o.ship_at))}` : "") : (cur >= 0 && cur < 3 && eta ? `<span class="muted">${esc(eta)}</span>` : "");
      return `<div class="stp${cur < 0 ? " none" : ""}${arr ? " arr" : ""}">${STAGES.map((l, k) => `<span class="stp-i${k < cur || (k === cur && arr) ? " done" : ""}${k === cur ? " cur" : ""}"><i>${k < cur ? "✔" : k === cur ? IC[k] : ""}</i><em>${l}</em></span>`).join("")}</div>${tm ? `<div class="stp-tm">${tm}</div>` : ""}`;
    };
    const cardOf = (o) => {   // pqKeep: 카드의 −/+ 로 맞춘 수량은 화면이 다시 그려져도 유지
      const p = findP(o.product_id) || { name: "(삭제된 상품)" };
      const left = Number(o.amount) - Number(o.received_qty || 0), unit = o.unit || p.unit || "개";
      const photo = p.photo_url ? `<img class="pc-photo" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<div class="pc-photo none">${window.UI.icon(p.cat)}</div>`;
      const photoGo = /^https?:\/\//i.test(p.link || "") ? `<a class="ph-go" href="${esc(p.link)}" target="_blank" rel="noopener" title="제품 페이지로 이동">${photo}</a>` : photo;
      const arrived = !Number(o.received_qty) && o.ship_status === "배송완료", eta = !arrived && o.ship_status !== "배송완료" && o.ship_eta ? esc(o.ship_eta) : "";
      const nl = noteLine(o);
      return `<li class="pcard pcs${fxCls(o)}"><div class="pcs-top">${photoGo}<div class="pcs-main"><div class="pc-name"><span>${esc(p.name)}</span>${p.id ? `<button class="sc-ed" data-pd-edit="${p.id}" title="상품 수정">✏️ 수정</button>` : ""}</div>
        <div class="pcs-meta">${isF() ? esc(vo(o)) + " · " : ""}주문 ${o.amount}${esc(unit)}${Number(o.received_qty) ? ` · 입고 ${o.received_qty} · 남은 ${left}` : ""}</div>${arrived ? `<span class="pcs-eta ok">입고 확인 대기</span>` : ""}</div></div>
        ${nl ? `<div class="pcs-cp muted">${esc(nl)}</div>` : ""}${stepper(o)}
        <div class="pcs-act">${o.paid ? "" : `<button class="btn small primary" data-pd-pay="${o.id}">💳 결제 완료</button>`}${o.paid ? `<button class="btn small${arrived || !o.ship_status ? " primary" : " dim"}" data-pd-recv="${o.id}">${isF() ? "✅" : "📥"} 입고</button>` : ""}<span class="pcs-q"><button type="button" class="qb" data-pd-q="-1" aria-label="줄이기">−</button><b data-pq="${left}">${pqKeep.has(o.id) ? Math.min(left, Math.max(1, pqKeep.get(o.id))) : left}</b><button type="button" class="qb" data-pd-q="1" aria-label="늘리기">+</button></span><button class="btn small pcs-x" data-pd-cancel="${o.id}">🚫 취소</button></div></li>`;
    };
    // 구매처별 묶음 (부족 재고와 같은 모양: 1 쿠팡 / 2 네이버 / 3 빅푸드 …)
    const vo = (o) => { const p = findP(o.product_id); return (p && p.vendor) || o.supplier || "미지정"; };
    const order = vendorList(); const seen = new Set(rows.map(vo));
    const names = [...vKeys().filter((v) => !vOff(v)), ...[...seen].filter((v) => !vKeys().includes(v))];
    $$("#pend-seg [data-pview]").forEach((b) => b.classList.toggle("on", b.dataset.pview === pendView));
    $("#pend-cols").hidden = pendView !== "frame";
    const rowOf = (o) => {
      const p = findP(o.product_id) || { name: "(삭제된 상품)" };
      const left = Number(o.amount) - Number(o.received_qty || 0), unit = o.unit || p.unit || "개";
      const ph0 = p.photo_url ? `<img class="lr-ph" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<span class="lr-ph none">${window.UI.icon(p.cat)}</span>`;
      const ph = /^https?:\/\//i.test(p.link || "") ? `<a class="ph-go" href="${esc(p.link)}" target="_blank" rel="noopener" title="제품 페이지로 이동">${ph0}</a>` : ph0;
      return `<div class="plr${fxCls(o)}">${ph}<span class="ln"><b>${esc(p.name)}</b><small>${new Date(o.created_at).toLocaleDateString("ko-KR")}${o.note ? " · " + esc(o.note) : ""}</small></span><span class="lq">${o.amount}${esc(unit)}</span><span class="lm">${Number(o.received_qty) ? `입고 ${o.received_qty} · 남은 ${left}` : shipTag(o)}</span><span class="acts">${o.paid ? "" : `<button class="btn small primary" data-pd-pay="${o.id}">💳 결제 완료</button>`}<button class="btn small${o.paid ? " primary" : ""}" data-pd-recv="${o.id}">📥 입고</button><button class="btn small" data-pd-cancel="${o.id}">🚫 취소</button>${p.id ? `<button class="sc-ed" data-pd-edit="${p.id}" title="상품 수정">✏️ 수정</button>` : ""}</span></div>`;
    };
    // 목록형: 사진·버튼 없이 상품명 · 상태 · 개수만 한 줄씩
    const textOf = (o) => {
      const p = findP(o.product_id) || { name: "(삭제된 상품)" };
      const left = Number(o.amount) - Number(o.received_qty || 0), unit = o.unit || p.unit || "개";
      return `<div class="ptx"><span class="tn">${esc(p.name)}</span><span class="ts">${Number(o.received_qty) ? `입고 ${o.received_qty} · 남은 ${left}` : shipTag(o)}</span><b class="tq">${o.amount}${esc(unit)}</b></div>`;
    };
    if (isF()) {   // F: 업체 고르는 버튼 + 카드 한 줄 목록
      const has = [...seen], cnt = (v) => rows.filter((o) => vo(o) === v).length;
      if (lfPend !== "전체" && !has.includes(lfPend)) lfPend = "전체";
      const list = rows.filter((o) => lfPend === "전체" || vo(o) === lfPend);
      $("#pend-list").innerHTML = rows.length ? lfChips("data-lfpv", [["전체", `전체 ${rows.length}`], ...names.filter((v) => has.includes(v)).map((v) => [v, `${v} ${cnt(v)}`])], lfPend) + `<ul class="pgrid">${list.map(cardOf).join("")}</ul>` : `<p class="muted">${paid ? "상품 입고 주문이 없습니다." : "입고대기/결제 완료 주문이 없습니다."}</p>`;
      return;
    }
    $("#pend-list").innerHTML = names.length ? names.map((v, i) => {
      const its = rows.filter((o) => vo(o) === v), key = "p:" + paid + ":" + v;
      if (!its.length) return `<section class="vgroup vg-empty" style="--vc:${VCOL[i % VCOL.length]}"><header class="vg-head"><span class="vg-no">${i + 1}</span><h3>${esc(v)}</h3><span class="vg-cnt">0건</span><span class="muted" style="margin-left:8px;font-size:12px">입고 기다리는 주문 없음</span></header></section>`;
      if (pendView !== "frame") return `<section class="vgroup" style="--vc:${VCOL[i % VCOL.length]}"><header class="vg-head" data-pvg="${esc(key)}"><span class="vg-no">${i + 1}</span><h3>${esc(v)}</h3><span class="vg-tg">${collapsed.has(key) ? "▶" : "▼"}</span><span class="vg-cnt">${its.length}건</span></header><div class="plist${pendView === "text" ? " ptxt" : ""}"${collapsed.has(key) ? " hidden" : ""}>${its.map(pendView === "text" ? textOf : rowOf).join("")}</div></section>`;
      return `<section class="vgroup" style="--vc:${VCOL[i % VCOL.length]}"><header class="vg-head" data-pvg="${esc(key)}"><span class="vg-no">${i + 1}</span><h3>${esc(v)}</h3><span class="vg-tg">${collapsed.has(key) ? "▶" : "▼"}</span><span class="vg-cnt">${its.length}건</span></header>
      <ul class="pgrid${cols !== "auto" ? " fixed" : ""}"${cols !== "auto" ? ` style="--cols:${cols}"` : ""}${collapsed.has(key) ? " hidden" : ""}>${its.map(cardOf).join("")}</ul></section>`;
    }).join("") : `<p class="muted">${paid ? "상품 입고 주문이 없습니다." : "입고대기/결제 완료 주문이 없습니다."}</p>`;
  }
  $("#pend-cols").addEventListener("click", (e) => { const b = e.target.closest("[data-cols]"); if (!b) return; cols = b.dataset.cols; try { localStorage.setItem("pcb_cols", cols); } catch (x) {} render(); });
  $("#pend-list").addEventListener("click", async (e) => {
    const t = e.target;
    const gh = t.closest("[data-pvg]");
    if (gh && !t.closest("button")) { const k = gh.dataset.pvg; collapsed.has(k) ? collapsed.delete(k) : collapsed.add(k); return render(); }
    const qb = t.closest("[data-pd-q]");
    if (qb) { const b = qb.parentNode.querySelector("[data-pq]"), mx = Number(b.dataset.pq) || 1; b.textContent = Math.min(mx, Math.max(1, (Number(b.textContent) || 1) + Number(qb.dataset.pdQ))); const rb = qb.closest(".pcard") && qb.closest(".pcard").querySelector("[data-pd-recv]"); if (rb) pqKeep.set(rb.dataset.pdRecv, Number(b.textContent)); return; }
    const ed = t.closest("[data-pd-edit]");
    if (ed) { const pp = findP(ed.dataset.pdEdit); if (pp) { editProduct(pp); render(); } return; }
    try {
      if (t.dataset.pdPay) await Store.update("orders", t.dataset.pdPay, { paid: true });
      if (t.dataset.pdCancel) { if (!confirm("이 주문을 취소할까요?")) return; await Store.update("orders", t.dataset.pdCancel, { cancelled: true }); }
      if (t.dataset.pdRecv) {
        const o = orders.find((x) => x.id === t.dataset.pdRecv), p = findP(o.product_id);
        const left = Number(o.amount) - Number(o.received_qty || 0); pqKeep.delete(o.id);
        const qel = t.closest(".pcard") && t.closest(".pcard").querySelector("[data-pq]");
        const v = qel ? qel.textContent : prompt(`입고 수량 (남은 ${left})`, left); if (v === null) return;
        const n = Math.min(left, Math.max(0, Number(v) || 0)); if (!n) return;
        const got = Number(o.received_qty || 0) + n;
        await Store.update("orders", o.id, { received_qty: got, received: got >= Number(o.amount), paid: true });
        if (p) await changeQty(p, Number(p.qty) + n, "입고");
        say(`${p ? p.name : "상품"} 입고 완료하였습니다`);
      }
    } catch (err) { return setMsg("처리 실패: " + err.message); }
    render();
  });

  function renderMissing() {
    if (sub !== "missing") return;
    const rows = missing();
    $$("#miss-seg [data-mview]").forEach((b) => b.classList.toggle("on", b.dataset.mview === missView));
    const ml = $("#miss-list"); ml.className = missView === "list" ? "list" : "list mgrid";
    const inputs = (p) => `${window.QtyStep ? '<span class="muted">현재</span> ' + window.QtyStep.html(p) : ""}<input type="number" min="0" placeholder="최소" data-ms-min="${p.id}" /><input type="number" min="0" placeholder="목표" data-ms-tg="${p.id}" /><button class="btn small primary" data-ms-save="${p.id}">저장</button><button class="sc-ed" data-edit="${p.id}">✏️ 수정</button>`;
    ml.innerHTML = rows.length ? rows.map((p) => missView === "list"
      ? `<li class="prod mlr">${p.photo_url ? `<img class="lr-ph" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<span class="lr-ph none">${window.UI.icon(p.cat)}</span>`}<span class="ln"><b>${esc(p.name)}</b><small>${esc(p.cat || "")} · 현재 ${p.qty}</small></span><span class="prod-actions">${inputs(p)}</span></li>`
      : `<li class="pcard mcard">${p.photo_url ? `<img class="pc-photo" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<div class="pc-photo none">${window.UI.icon(p.cat)}</div>`}<div class="pc-name">${esc(p.name)}</div><div class="muted pc-sub">${esc(p.cat || "")} · 현재 ${p.qty}</div><div class="mc-in">${inputs(p)}</div></li>`).join("") : '<li class="muted">모든 품목에 최소·목표 수량이 입력되어 있습니다. 👍</li>';
  }
  $("#miss-list").addEventListener("click", async (e) => {
    if (e.target.dataset.edit) { await editProduct(findP(e.target.dataset.edit)); return render(); }
    const id = e.target.dataset.msSave; if (!id) return;
    const min = Number(document.querySelector(`[data-ms-min="${id}"]`).value) || 0, tg = Number(document.querySelector(`[data-ms-tg="${id}"]`).value) || 0;
    if (!min && !tg) return setMsg("최소 또는 목표 수량을 입력해 주세요.");
    try { await Store.update(T, id, { min_qty: min, target_qty: tg }); } catch (err) { return setMsg("저장 실패: " + err.message); }
    render();
  });

  // 구매처·분류·단위: 이미 있는 값을 목록에서 고르고, 없으면 "새로 입력"
  const DEFAULT_VENDORS = ["쿠팡", "네이버", "식봄", "삼마몰", "빅푸드", "동원홈푸드", "롯데칠성", "지마켓"];
  const COMBO_IDS = ["pe-vendor", "pe-cat", "pe-unit", "prod-vendor", "prod-cat"];
  function comboValues(id) {
    const field = id.endsWith("vendor") ? "vendor" : id.endsWith("cat") ? "cat" : "unit";
    const vals = new Set(cache.map((p) => p[field]).filter(Boolean));
    if (field === "vendor") DEFAULT_VENDORS.forEach((v) => vals.add(v));
    return [...vals].sort((a, b) => a.localeCompare(b, "ko"));
  }
  function refreshCombo(id) {
    const input = $("#" + id);
    let sel = document.getElementById(id + "-sel");
    if (!sel) {
      sel = document.createElement("select");
      sel.id = id + "-sel";
      input.parentNode.insertBefore(sel, input);
      sel.addEventListener("change", () => {
        if (sel.value === "__new") { input.hidden = false; input.value = ""; input.focus(); }
        else { input.hidden = true; input.value = sel.value; }
      });
    }
    const vals = comboValues(id), cur = input.value.trim();
    if (cur && !vals.includes(cur)) vals.unshift(cur);
    sel.innerHTML = `<option value="">(선택 안 함)</option>` + vals.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("") + `<option value="__new">➕ 새로 입력…</option>`;
    sel.value = cur || "";
    input.hidden = true;
  }
  const refreshCombos = () => COMBO_IDS.forEach(refreshCombo);

  // 수량 변경 + 이력 기록 (판매 반영 등 다른 화면에서도 사용)
  async function changeQty(p, newQty, reason) {
    newQty = Math.max(0, Number(newQty) || 0);
    const delta = newQty - Number(p.qty);
    let actor = (window.Staff && window.Staff.name) || "";
    const audit = reason === "재고조사";
    if (audit) {   // 재고조사는 출근한 사람 이름으로만 저장
      actor = window.AuditWho ? await window.AuditWho.who() : actor;
      if (!actor) throw new Error("출근 확인이 안 돼서 저장하지 않았어요");
    }
    const patch = { qty: newQty };
    if (audit) { patch.audited_at = new Date().toISOString(); patch.audited_by = actor; }
    await Store.update(T, p.id, patch);
    if (delta !== 0) await Store.insert("stock_moves", { product_id: p.id, product_name: p.name, delta, qty_after: newQty, reason, actor });
    p.qty = newQty; if (audit) { p.audited_at = patch.audited_at; p.audited_by = actor; }
    return delta;
  }
  window.StockChange = { handled: (p) => !!cj[p.id] && !cjShow.has(p.id) && (!oneOf(p.id) || ["added", "ordered"].includes(cj[p.id].status)), changeQty, products: () => cache, reload: () => render() };

  function ordPanel(p) {
    const mine = orders.filter((o) => o.product_id === p.id && !o.cancelled).slice(0, 20);
    const hist = mine.length
      ? mine.map((o) => `<div class="muted">${new Date(o.created_at).toLocaleDateString("ko-KR")} · +${o.amount}${o.unit ? " " + esc(o.unit) : ""}${o.supplier ? " · " + esc(o.supplier) : ""}${o.note ? " · " + esc(o.note) : ""}</div>`).join("")
      : `<div class="muted">${ordersLoaded ? "입고 기록이 없습니다." : '입고 기록은 <button type="button" class="btn small" data-orders-load>📥 주문 내역 불러오기</button> 를 누르면 보여요.'}</div>`;
    return `<div class="prod-ord"><div class="row">
      <input id="ord-amt" type="number" min="1" placeholder="입고 수량" style="max-width:110px" />
      <input id="ord-sup" placeholder="공급처" value="${esc(p.vendor || "")}" />
      <input id="ord-note" placeholder="메모 (선택)" />
      <button class="btn primary small" data-ord-add="${p.id}">입고 추가</button>
    </div>${hist}</div>`;
  }

  $("#btn-prod-add").addEventListener("click", async () => {
    const name = $("#prod-name").value.trim();
    if (!name) return setMsg("상품명을 입력해 주세요.");
    try {
      await Store.insert(T, {
        name,
        cat: $("#prod-cat").value.trim(),
        min_qty: Number($("#prod-min").value) || 0,
        target_qty: Number($("#prod-target").value) || 0,
        vendor: $("#prod-vendor").value.trim(),
        link: $("#prod-link").value.trim(),
        photo_url: addPhoto || "",
        qty: 0,
      });
      ["#prod-name", "#prod-cat", "#prod-min", "#prod-target", "#prod-vendor", "#prod-link", "#pl-url"].forEach((s) => ($(s).value = ""));
      setAddPhoto(""); $("#pl-msg").textContent = ""; markNeed();
      setMsg(`'${name}' 추가됨`);
      render();
    } catch (e) { setMsg("추가 실패: " + e.message); }
  });

  $("#stock-search").addEventListener("input", render);
  $("#stock-cats").addEventListener("click", async (e) => { const b = e.target.closest("[data-cat]"); if (!b) return; catFilter = b.dataset.cat; await render();
    // 폰: 카테고리를 누르면 바로 아래 품목 목록(재고조사 카드)이 보이도록 내려갑니다
    if (window.matchMedia("(max-width: 900px)").matches) { const l = $("#stock-cats"); if (l) { const y = l.getBoundingClientRect().top + window.scrollY - 12; window.scrollTo({ top: Math.max(0, y), behavior: "smooth" }); } }
  });
  $("#stock-filter").addEventListener("click", (e) => {
    const f = e.target.dataset.filter;
    if (!f) return;
    filter = f;
    $$("#stock-filter .chip").forEach((c) => c.classList.toggle("is-active", c.dataset.filter === f));
    render();
  });

  // 최소·목표 수량 입력창: 화면 가운데에 뜨는 팝업 (엔터 = 저장, ESC·취소 = 닫기)
  function mmDialog(p) {
    return new Promise((res) => {
      const d = document.createElement("dialog"); d.className = "rep-dlg";
      d.innerHTML = `<form method="dialog"><h3>최소·목표 수량</h3><p class="muted"><b>${esc(p.name)}</b></p>
        <label>최소 수량 <span class="muted">(이하이면 부족)</span><input type="number" min="0" step="any" id="mm-min" value="${Number(p.min_qty) || 0}" /></label>
        <label>목표 수량 <span class="muted">(채울 양)</span><input type="number" min="0" step="any" id="mm-tg" value="${Number(p.target_qty) || 0}" /></label>
        <div class="row"><button type="button" class="btn" id="mm-c">취소</button><button type="submit" class="btn primary" id="mm-ok">저장</button></div></form>`;
      document.body.appendChild(d);
      const end = (v) => { try { d.close(); } catch (x) {} d.remove(); res(v); };
      d.addEventListener("cancel", () => end(null));
      d.querySelector("#mm-c").onclick = () => end(null);
      d.querySelector("form").addEventListener("submit", (ev) => { ev.preventDefault(); end({ min: d.querySelector("#mm-min").value, target: d.querySelector("#mm-tg").value }); });
      d.showModal(); const m = d.querySelector("#mm-min"); m.focus(); m.select();
    });
  }
  $("#stock-list").addEventListener("click", async (e) => {
    const cb = e.target.closest("[data-cols]");
    if (cb) { e.stopPropagation(); cols = cb.dataset.cols; try { localStorage.setItem("pcb_cols", cols); } catch (x) {} return render(); }
    const t = e.target.closest("button") || e.target;
    const hd = e.target.closest("[data-vg]");
    if (hd && !t.dataset.edit) { const v = hd.dataset.vg; collapsed.has(v) ? collapsed.delete(v) : collapsed.add(v); return render(); }
    if (t.dataset.qset) {
      const p = findP(t.dataset.qset), v = prompt(`'${p.name}' 현재 수량 (지금 ${p.qty})`, p.qty);
      if (v === null) return;
      try { await changeQty(p, Number(v) || 0, "수량 입력"); } catch (err) { setMsg("저장 실패: " + err.message); }
      return render();
    }
    if (t.dataset.mmset) {
      const p = findP(t.dataset.mmset), got = await mmDialog(p); if (!got) return;
      const mn = got.min, tg = got.target;
      try { await Store.update(T, p.id, { min_qty: Number(mn) || 0, target_qty: Number(tg) || 0 }); } catch (err) { setMsg("저장 실패: " + err.message); }
      return render();
    }
    if (t.dataset.ord) { openOrd = openOrd === t.dataset.ord ? null : t.dataset.ord; return render(); }
    if (t.dataset.ordAdd) {
      const p = findP(t.dataset.ordAdd);
      const amt = Number($("#ord-amt").value);
      if (!(amt > 0)) return setMsg("입고 수량을 입력해 주세요.");
      try {
        await Store.insert("orders", {
          product_id: p.id, amount: amt, unit: "", supplier: $("#ord-sup").value.trim(),
          actor: "", note: $("#ord-note").value.trim(), received: true, received_qty: amt, paid: true, cancelled: false,
        });
        await changeQty(p, Number(p.qty) + amt, "입고");
        setMsg(`'${p.name}' ${amt}개 입고 기록됨`);
        say(`${p.name} 입고 완료하였습니다`);
      } catch (err) { setMsg("입고 저장 실패: " + err.message); }
      return render();
    }
    try {
      if (t.dataset.inc) { const p = findP(t.dataset.inc); await changeQty(p, Number(p.qty) + 1, "수동 +1"); }
      if (t.dataset.dec) { const p = findP(t.dataset.dec); await changeQty(p, Number(p.qty) - 1, "수동 −1"); }
      if (t.dataset.del) {
        const p = findP(t.dataset.del);
        if (confirm(`'${p.name}' 상품을 삭제할까요?`)) await Store.remove(T, p.id);
      }
      if (t.dataset.edit) { await editProduct(findP(t.dataset.edit)); }
    } catch (err) { setMsg("처리 실패: " + err.message); }
    if (t.dataset.inc || t.dataset.dec || t.dataset.del || t.dataset.edit) render();
  });

  // 상품 수정 창: 링크·사진 주소도 여기서 바꿉니다 (상품을 바꿀 때 링크만 새로 넣으면 됨)
  let editing = null;
  function editProduct(p) {
    editing = p;
    const set = (id, v) => ($(id).value = v ?? "");
    set("#pe-name", p.name); set("#pe-cat", p.cat); set("#pe-vendor", p.vendor); set("#pe-unit", p.unit);
    set("#pe-min", p.min_qty); set("#pe-target", p.target_qty); set("#pe-link", p.link); set("#pe-photo", p.photo_url); set("#pe-option", p.option_hint);
    $("#pe-msg").textContent = "";
    ["pe-vendor", "pe-cat", "pe-unit"].forEach(refreshCombo);
    updatePhotoPreview();
    $("#pe-dialog").showModal();
  }
  function updatePhotoPreview() {
    const u = $("#pe-photo").value.trim();
    $("#pe-preview").innerHTML = u ? `<img src="${esc(u)}" alt="" referrerpolicy="no-referrer" />` : '<span class="muted">사진 없음</span>';
  }
  $("#pe-photo").addEventListener("input", updatePhotoPreview);
  let extWhy = "";
  function extImage(url) {
    extWhy = "";
    return new Promise((resolve) => {
      const id = "img" + Date.now(); let done = false, ready = false;
      const fin = (v) => { if (done) return; done = true; window.removeEventListener("message", on); resolve(v); };
      const on = (e) => {
        if (e.source !== window || !e.data || e.data.src !== "pcb-ext") return;
        if (e.data.type === "ready" && !ready) { ready = true; const v = String(e.data.version || "").split(".").map(Number); if (v[0] < 1 || (v[0] === 1 && v[1] < 9) || (v[0] === 1 && v[1] === 9 && v[2] < 6)) { extWhy = "확장 프로그램이 " + e.data.version + " 입니다(1.9.7 이상 필요)"; return fin(null); } window.postMessage({ src: "pcb-app", type: "img-fetch", id, url }, location.origin); setTimeout(() => { extWhy = extWhy || "확장 프로그램이 20초 안에 답하지 않음"; fin(null); }, 20000); }
        if (e.data.type === "img-result" && e.data.id === id) { if (!e.data.image) extWhy = "확장 프로그램: " + (e.data.error || "실패"); fin(e.data.image || null); }
      };
      window.addEventListener("message", on);
      window.postMessage({ src: "pcb-app", type: "ping" }, location.origin);
      setTimeout(() => { if (!ready) { extWhy = "확장 프로그램 응답 없음(이 크롬에 없거나 새로고침 필요)"; fin(null); } }, 1200);   // 확장 프로그램이 없는 PC·폰이면 바로 서버 방식으로
    });
  }
  $("#pe-fetch").addEventListener("click", async () => {
    const url = $("#pe-link").value.trim();
    if (!url) return ($("#pe-msg").textContent = "상품 링크를 먼저 넣어 주세요.");
    $("#pe-msg").textContent = "링크에서 이미지를 찾는 중...";
    // 1) 이 PC 크롬의 확장 프로그램(1.9.6 이상)이 상품 링크에 직접 들어가 읽기 — 쿠팡처럼 서버가 막히는 곳도 가능
    try {
      const img = await extImage(url);
      if (img) { $("#pe-photo").value = img; updatePhotoPreview(); $("#pe-msg").textContent = "상품 링크에서 이미지를 가져왔습니다. 저장을 눌러 주세요."; return; }
    } catch (x) {}
    // 2) 안 되면 서버로 시도
    try {
      const { data, error } = await Store.client().functions.invoke("og-image", { body: { url } });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      $("#pe-photo").value = data.image;
      updatePhotoPreview();
      $("#pe-msg").textContent = "이미지를 가져왔습니다. 저장을 눌러 주세요.";
    } catch (e) { const nm = $("#pe-name") ? $("#pe-name").value.trim() : ""; $("#pe-msg").textContent = "가져오기 실패: " + (extWhy ? extWhy + " / " : "") + e.message + " · 채팅으로 Claude에게 \"" + (nm || "이 상품") + " 이미지 가져와줘\"라고 말씀하시면 링크에 직접 들어가 다른 방법으로 받아 저장합니다."; }
  });
  $("#pe-go").addEventListener("click", () => {
    const url = $("#pe-link").value.trim();
    if (!/^https?:\/\//i.test(url)) return ($("#pe-msg").textContent = "상품 링크(https://…)를 먼저 넣어 주세요.");
    window.open(url, "_blank", "noopener");
  });
  $("#pe-cancel").addEventListener("click", () => $("#pe-dialog").close());
  $("#pe-del").addEventListener("click", async () => {
    if (!editing) return; const nm = editing.name;
    if (!confirm(`'${nm}' 상품을 삭제할까요?\n삭제하면 되돌릴 수 없어요. (재고·주문 기록도 함께 정리될 수 있어요)`)) return;
    try { await Store.remove(T, editing.id); $("#pe-dialog").close(); setMsg(`'${nm}' 삭제됨`); render(); }
    catch (e) { $("#pe-msg").textContent = "삭제 실패: " + e.message + " (주문 기록이 남아 있으면 지울 수 없을 수 있어요)"; }
  });
  $("#pe-save").addEventListener("click", async () => {
    const name = $("#pe-name").value.trim();
    if (!name) return ($("#pe-msg").textContent = "상품명을 입력해 주세요.");
    try {
      await Store.update(T, editing.id, {
        name, cat: $("#pe-cat").value.trim(), vendor: $("#pe-vendor").value.trim(), unit: $("#pe-unit").value.trim(),
        min_qty: Number($("#pe-min").value) || 0, target_qty: Number($("#pe-target").value) || 0,
        link: $("#pe-link").value.trim(), photo_url: $("#pe-photo").value.trim(), option_hint: $("#pe-option").value.trim(),
      });
      $("#pe-dialog").close();
      setMsg(`'${name}' 저장됨`);
      render();
    } catch (e) { $("#pe-msg").textContent = "저장 실패: " + e.message; }
  });

  // CSV 내보내기
  $("#btn-stock-csv").addEventListener("click", () => {
    const rows = [["상품명", "분류", "수량", "최소", "목표", "단위", "구매처", "링크"], ...cache.map((p) => [p.name, p.cat, p.qty, p.min_qty, p.target_qty, p.unit, p.vendor, p.link])];
    window.UI.downloadCsv(rows, `재고_${new Date().toISOString().slice(0, 10)}`);
  });

  // 재고조사: 실제 센 수량을 입력하고 한 번에 저장
  $("#btn-stock-audit").addEventListener("click", async () => {
    window.Common && window.Common.say && window.Common.say("재고조사를 일괄 저장합니다", { force: true });
    let changed = 0;
    try {
      for (const i of document.querySelectorAll("[data-count]")) {
        const p = findP(i.dataset.count);
        const after = Math.max(0, Number(i.value) || 0);
        if (p && Number(p.qty) !== after) {
          await changeQty(p, after, "재고조사");
          await Store.update(T, p.id, { audited_at: new Date().toISOString() });
          changed++;
        }
      }
    } catch (err) { return setMsg("저장 실패: " + err.message); }
    setMsg(`재고조사 저장 완료 (변경 ${changed}건, ${new Date().toLocaleString("ko-KR")})`);
    render();
  });

  // 재고조사 화면: −/+ 로 입력 칸 숫자만 바꾸고, '조사 저장'을 눌러야 반영됩니다
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ainc],[data-adec]"); if (!b) return;
    const id = b.dataset.ainc || b.dataset.adec, i = document.querySelector(`[data-count="${id}"]`); if (!i) return;
    i.value = Math.max(0, (Number(i.value) || 0) + (b.dataset.ainc ? 1 : -1));
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // 재고조사 카드의 '저장': 입력 칸에 있는 수량을 바로 재고에 반영 (다른 카드에 입력 중인 값은 그대로 둡니다)
  // 재고조사 카드 안내: 저장 전(노란 점) → 저장 중 → ✓ 저장되었습니다(초록) / 실패(빨강)
  function auditFlash(card, kind, text, ms) {
    if (!card) return;
    let f = card.querySelector(":scope > .sc-flash");
    if (!f) { f = document.createElement("div"); f.className = "sc-flash"; f.setAttribute("role", "status"); card.prepend(f); }
    clearTimeout(f._t); f.className = "sc-flash " + kind; f.textContent = text;
    if (ms) f._t = setTimeout(() => f.remove(), ms);
  }
  document.addEventListener("input", (e) => {   // 숫자를 바꾸거나 + − 를 누르면 「저장 전」 표시
    const i = e.target; if (!i.matches || !i.matches("input[data-count]")) return;
    const card = i.closest(".scard"), p = findP(i.dataset.count); if (!card || !p) return;
    const dirty = i.value !== "" && Number(i.value) !== Number(p.qty);
    card.classList.toggle("sc-dirty", dirty);
    if (dirty) auditFlash(card, "dirty", "● 저장 전 — 저장을 누르거나 엔터");
    else { const f = card.querySelector(":scope > .sc-flash.dirty"); if (f) f.remove(); }
  });
  // 재고조사 카드의 '저장': 입력 칸에 있는 수량을 바로 재고에 반영 (다른 카드에 입력 중인 값은 그대로 둡니다)
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-asave]"); if (!b) return;
    const p = findP(b.dataset.asave), i = document.querySelector(`[data-count="${b.dataset.asave}"]`); if (!p || !i) return;
    const card = b.closest(".scard");
    b.disabled = true; b.textContent = "저장 중…"; auditFlash(card, "busy", "저장 중…");
    try {
      await changeQty(p, Math.max(0, Number(i.value) || 0), "재고조사");
      await Store.update(T, p.id, { audited_at: new Date().toISOString() });
      i.value = p.qty; b.textContent = "저장됨 ✓"; setTimeout(() => { b.textContent = "저장"; }, 1500);
      if (card) {
        card.classList.remove("sc-dirty");
        const bd = card.querySelector(".badge"); if (bd) { const lo = isLow(p); bd.className = "badge " + (lo ? "low" : "ok"); bd.textContent = lo ? "보충 필요" : "확인 완료"; }
        i.classList.add("sc-saved"); setTimeout(() => i.classList.remove("sc-saved"), 1800);
      }
      auditFlash(card, "ok", "✓ 저장되었습니다", 2200);
    } catch (err) { b.textContent = "저장"; auditFlash(card, "bad", "저장 실패: " + (err.message || err)); setMsg("저장 실패: " + err.message); }
    b.disabled = false;
  });
  // 재고조사 숫자 칸에서 엔터 = 그 카드의 「저장」 버튼을 누른 것과 같게
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    const i = e.target; if (!i.matches || !i.matches("input[data-count]")) return;
    const b = document.querySelector(`[data-asave="${i.dataset.count}"]`); if (!b || b.disabled) return;
    e.preventDefault(); b.click();
  });
  // 재고조사 숫자 칸: 누르면 기존 숫자가 선택돼서 바로 덮어쓸 수 있게
  document.addEventListener("focusin", (e) => {
    const i = e.target; if (i.matches && i.matches(".sc-input, #mc-ov .mc-q input")) setTimeout(() => { try { i.select(); } catch (x) {} }, 0);
  });
  window.StockModule = { render, setSub };
  // 음성 안내 (설정에서 음성을 껐으면 말하지 않음)
  function say(text) {
    try { if (!("speechSynthesis" in window) || localStorage.getItem("pcb_voice") === "0") return; const u = new SpeechSynthesisUtterance(text); u.lang = "ko-KR"; speechSynthesis.speak(u); } catch (e) {}
  }
  async function receiveOrder(id, n, quiet, over) {   // over=true: 제목의 묶음(12개 등) 환산 수량이라 주문 수량을 넘어도 허용
    if (!ordersLoaded) await loadOrders();
    const o = orders.find((x) => x.id === id); if (!o) throw new Error("주문을 찾을 수 없습니다");
    const p = findP(o.product_id), left = Number(o.amount) - Number(o.received_qty || 0);
    const k = Math.min(over ? 9999 : left, Math.max(0, Number(n) || 0)); if (!k) return 0;
    const got = Number(o.received_qty || 0) + k;
    await Store.update("orders", o.id, { received_qty: got, received: over ? true : got >= Number(o.amount), paid: true });
    if (p) await changeQty(p, Number(p.qty) + k, "입고");
    if (!quiet) say(`${p ? p.name : "상품"} 입고 완료하였습니다`);
    return k;
  }
  // 상품 수정 창의 최소·목표 수량 − / +
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pestep]"); if (!b) return;
    const inp = $("#" + b.dataset.pestep); inp.value = Math.max(0, (Number(inp.value) || 0) + Number(b.dataset.d));
    inp.dispatchEvent(new Event("input", { bubbles: true }));
  });
  window.StockData = { qMatch, linkInfo: (u) => readInfo(u), receive: receiveOrder, say, get: () => ({ cache, orders, ordersLoaded }), ensureOrders: async () => { if (!ordersLoaded) await loadOrders(); }, reload: async () => { await load(); render(); }, sub: () => sub };
})();
