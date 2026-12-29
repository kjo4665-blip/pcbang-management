// 주문내역 확인(팝업): 확장 프로그램이 쿠팡·네이버·빅푸드 주문내역을 읽어 오면, 우리 주문과 맞춰서 결제 완료로 넘깁니다 (읽기만 함)
(function () {
  let pw = null; // 주문내역 확인 새 창(열려 있으면)
  const DOC = () => (pw && !pw.closed ? pw.document : document);
  const $ = (s, r) => (r || DOC()).querySelector(s);
  const esc = window.Common.esc;
  const post = (m) => window.postMessage(Object.assign({ src: "pcb-app" }, m), location.origin);
  let extReady = false, timer = null, days = 3, tab = "all", pick = "all", mode = "all"; // mode: paid(결제완료/입고확인 메뉴) · unpaid(결제 전 메뉴) · all
  const scan = {}; // vendor -> { status, note, log, items, at, days, sample }
  // ---- 음성 안내: "쿠팡 입고 확인합니다" → "쿠팡 입고 확인 완료되었습니다" (설정에서 음성을 끄면 조용) ----
  const speak = (t) => {
    try {
      if (window.StockData && window.StockData.say) return window.StockData.say(t);
      if (!("speechSynthesis" in window) || localStorage.getItem("pcb_voice") === "0") return;
      const u = new SpeechSynthesisUtterance(t); u.lang = "ko-KR"; speechSynthesis.speak(u);
    } catch (e) {}
  };
  let act = "주문내역 확인", said = {}, warnSaid = false;   // act: 화면에 맞는 말 (입고 확인 / 결제 확인)
  const sayOnce = (v, k, t) => { const o = (said[v] = said[v] || {}); if (o[k]) return; o[k] = 1; speak(t); };
  window.addEventListener("message", (e) => { if (e.source === window && e.data && e.data.src === "pcb-ext" && e.data.type === "ready") extReady = true; });
  const VN = { coupang: "쿠팡", naver: "네이버", bigfood: "빅푸드" }, VL = ["coupang", "naver", "bigfood"];
  const vkey = (v) => /쿠팡/.test(v || "") ? "coupang" : /네이버|naver|스마트스토어/i.test(v || "") ? "naver" : /빅푸드|백운|100woon/.test(v || "") ? "bigfood" : "";
  const norm = (s) => String(s || "").toLowerCase().replace(/[\s\[\]()\-_,./·*~!+]/g, "");
  const nameHit = (pname, iname) => {
    const a0 = norm(pname), a1 = norm(String(pname).replace(/\([^)]*\)/g, "")), b0 = norm(iname);
    if (a1 && a1 !== a0 && a1.length >= 3 && b0.includes(a1)) return true;   // "회돌이감자(회오리감자)" ↔ "회돌이감자"
    const a = norm(pname), b = norm(iname); if (!a || !b) return false;
    if (b.includes(a)) return true;
    const toks = String(pname).split(/[\s/]+/).map(norm).filter((t) => t.length >= 2);
    return toks.length >= 2 && toks.every((t) => b.includes(t));
  };
  async function sendSession() { const { data } = await Store.client().auth.getSession(); const s = data.session; if (s) post({ type: "session", access: s.access_token, refresh: s.refresh_token, exp: (s.expires_at || 0) * 1000 }); }

  const VOFF = (v) => !!(window.VendorUse && window.VendorUse.isOff(v));   // 이 매장에서 꺼 둔 구매처
  const PICKS = () => [["all", "🔎 전체 확인"]].concat(VL.filter((v) => !VOFF(v)).map((v) => [v, VN[v] + "만"]));
  function refreshPick() {
    const d = $("#oc-dlg"); if (!d) return;
    d.querySelectorAll("[data-go]").forEach((b) => { b.classList.toggle("primary", b.dataset.go === pick); b.classList.toggle("sel", b.dataset.go === pick); });
    const nm = pick === "all" ? "전체" : VN[pick] + "만";
    const run = $("#oc-run", d); if (run && !run.disabled) run.textContent = `🔎 주문내역 확인 (${nm})`;
    const h = $("#oc-hint", d); if (h) h.textContent = `① 읽을 기간 → ② 확인할 곳(${nm}) 선택 → ③ 아래 「🔎 주문내역 확인」 버튼을 누르면 시작합니다.`;
  }
  function closeDlg() { if (pw && !pw.closed) { try { pw.close(); } catch (e) {} pw = null; return; } const d = $("#oc-dlg"); if (d) d.hidden = true; }
  const stepOf = (st) => {   // 결제완료 → 상품준비중 → 배송중 → 배송완료 단계선
    const cur = /배송완료|구매확정/.test(st || "") ? 3 : /배송중|배송시작/.test(st || "") ? 2 : /준비|발송대기/.test(st || "") ? 1 : 0;
    return `<div class="stp oc-stp">${["결제완료", "상품준비중", "배송중", "배송완료"].map((l, k) => `<span class="stp-i${k < cur ? " done" : ""}${k === cur ? " cur" : ""}"><i></i><em>${l}</em></span>`).join("")}</div>`;
  };
  function openDlg() {
    let d = $("#oc-dlg");
    if (d && pw && !pw.closed) { try { pw.focus(); } catch (e) {} return d; }
    if (d && !pw) { d.hidden = false; return d; }
    pw = null; let w = null;
    try { if (!window.IS_MOBILE) w = window.open("", "pcb_orderchk", `width=980,height=900,left=${Math.max(0, Math.round((screen.width - 980) / 2))},top=30`); } catch (e) {}
    if (w && w.document) {
      pw = w;
      w.document.open(); w.document.write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>주문내역 확인</title></head><body class="oc-winbody"></body></html>'); w.document.close();
      // 스타일은 이 페이지의 CSS를 그대로 복사해 넣습니다 (새 창에서 따로 내려받지 않아 바로 적용됨)
      try {
        const st = w.document.createElement("style");
        st.textContent = [...document.styleSheets].map((ss) => { try { return [...ss.cssRules].map((r) => r.cssText).join("\n"); } catch (e) { return ""; } }).join("\n");
        w.document.head.appendChild(st);
      } catch (e) {
        [...document.querySelectorAll('link[rel="stylesheet"]')].forEach((l) => { const k = w.document.createElement("link"); k.rel = "stylesheet"; k.href = l.href; w.document.head.appendChild(k); });
      }
      try { w.document.body.dataset.theme = document.body.dataset.theme || ""; } catch (e) {}
      if (document.body.dataset.look) w.document.body.dataset.look = document.body.dataset.look;
      if (document.body.dataset.skin) w.document.body.dataset.skin = document.body.dataset.skin;
      try { if (document.body.dataset.tone) w.document.body.dataset.tone = document.body.dataset.tone; } catch (e) {}
    }
    d = buildDlg(pw ? pw.document : document);
    try { if (pw) pw.focus(); } catch (e) {}
    return d;
  }
  function buildDlg(doc) {
    const win = doc !== document;
    const d = doc.createElement("div"); d.id = "oc-dlg"; d.className = "oc-dlg" + (win ? " oc-win" : ""); d.hidden = false;
    d.innerHTML = `<div class="oc-box"><div class="oc-head"><h2>🔎 주문내역 확인</h2><button class="btn small" id="oc-x">닫기 ✕</button></div>
      <div class="oc-ctl"><span class="muted">① 읽을 기간</span><span class="chips" id="oc-days">${[[0, "오늘"], [1, "1일 전부터"], [2, "2일 전부터"], [3, "3일 전부터"], [7, "7일 전부터"]].map(([n, t]) => `<button class="chip${n === days ? " is-active" : ""}" data-d="${n}">${t}</button>`).join("")}</span><label class="oc-cal">📅 날짜 선택 <input type="date" id="oc-date"></label><span class="muted" id="oc-range"></span></div>
      <p class="oc-warn" id="oc-lw" hidden>⚠️ 기간을 길게 잡으면 업체(특히 쿠팡)가 접속을 막을 수 있어요. 필요한 만큼만 고르세요.</p>
      <div class="oc-ctl" id="oc-pick"><span class="muted">② 확인할 곳</span>${PICKS().map(([k, t]) => `<button class="btn" data-go="${k}">${t}</button>`).join("")}</div>
      <p class="muted" id="oc-hint"></p>
      <div class="oc-ctl"><button class="btn primary big" id="oc-run">🔎 주문내역 확인</button><span id="oc-text" class="muted"></span></div>
      <pre id="oc-log" class="cart-log" hidden></pre>
      <div class="chips oc-tabs" id="oc-tabs"></div>
      <div id="oc-body"></div><div id="oc-finbar" class="oc-finbar" hidden><button type="button" class="btn primary big" data-ocfin="result">🔎 결과 확인</button><button type="button" class="btn big" data-ocfin="close">✔ 완료·닫기</button></div></div>`;
    doc.body.appendChild(d);
    $("#oc-x", d).addEventListener("click", closeDlg);
    if (!win) d.addEventListener("click", (e) => { if (e.target === d) d.hidden = true; });
    $("#oc-days", d).addEventListener("click", (e) => { const b = e.target.closest("[data-d]"); if (!b) return; days = Number(b.dataset.d); [...$("#oc-days", d).children].forEach((c) => c.classList.toggle("is-active", c === b)); $("#oc-date", d).value = ""; rangeInfo(); });
    const dt = $("#oc-date", d); const iso = (x) => x.toLocaleDateString("sv-SE");
    dt.max = iso(new Date()); dt.min = iso(new Date(Date.now() - 30 * 86400000));
    dt.addEventListener("change", () => {
      if (!dt.value) return rangeInfo();
      const n = Math.round((new Date(iso(new Date())) - new Date(dt.value)) / 86400000);
      days = Math.max(0, Math.min(30, n)); [...$("#oc-days", d).children].forEach((c) => c.classList.remove("is-active")); rangeInfo();
    });
    $("#oc-tabs", d).addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (b) { tab = b.dataset.t; draw(); } });
    // 업체 버튼은 고르기만 하고, 아래 「주문내역 확인」을 눌러야 시작합니다
    d.addEventListener("click", (e) => {
      const g = e.target.closest("[data-go]"); if (g) { pick = g.dataset.go; refreshPick(); return; }
      if (e.target.closest("#oc-run")) { start(pick === "all" ? VL : [pick]); return; }
      if (fin && fin.auto) { fin.auto = false; stopFin(); const c = $("#of-cnt"); if (c) c.remove(); }
      const of = e.target.closest("[data-ocfin]");
      if (of) {
        if (of.dataset.ocfin === "close") { stopFin(); fin = null; closeDlg(); return; }
        stopFin(); if (fin) fin.auto = false; fin = { ack: true }; const m = $("#oc-body"); if (m) m.dataset.k = ""; draw();
        const t = $("#oc-body h3, #oc-body .oc-done, #oc-body .list"); if (t && t.scrollIntoView) t.scrollIntoView({ behavior: "smooth", block: "start" }); return;
      }
      const od = e.target.closest("[data-ocdone]");
      if (od) {
        doneBox = 0; autoDone = 0; const m = $("#oc-body"); if (m) m.dataset.k = ""; draw();
        if (od.dataset.ocdone === "view" && window.StockModule) { window.StockModule.setSub("paid"); try { window.focus(); } catch (er) {} }
      }
    });
    rangeInfo(); refreshPick();
    return d;
  }
  function rangeInfo() {
    const r = $("#oc-range"), w = $("#oc-lw"); if (!r) return;
    const from = new Date(Date.now() - days * 86400000).toLocaleDateString("sv-SE");
    r.textContent = `→ ${from} ~ 오늘 읽음`; if (w) w.hidden = days < 7;
  }
  const say = (t) => { const el = $("#oc-text"); if (el) el.textContent = t; };

  // ---- 끝났을 때: 큰 숫자 요약 · 결과 확인/완료·닫기 · 소리·진동·알림 ----
  let fin = null, stat = { deliv: 0, paidNow: 0, miss: 0, unpaid: 0 }, finTimer = 0, finBatch = "";
  const stopFin = () => { clearInterval(finTimer); finTimer = 0; };
  function beepDone() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.resume) ctx.resume();
      [0, 0.28].forEach((t, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.connect(g); g.connect(ctx.destination); o.frequency.value = i ? 1175 : 880; g.gain.value = 0.18; o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2); });
    } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate([250, 120, 250]); } catch (e) {}
  }
  async function finish(batch) {
    if (finBatch === batch) return; finBatch = batch;
    await importExtras();
    draw(); const nothing = !stat.deliv && !stat.paidNow && !stat.unpaid;
    fin = { auto: nothing, n: 10 }; const k = $("#oc-body"); if (k) k.dataset.k = ""; draw();
    const bar = $("#oc-finbar"); if (bar) bar.hidden = false;
    beepDone();
    { const parts = []; if (stat.deliv) parts.push(`배송 도착 ${stat.deliv}건`); if (stat.paidNow) parts.push(`결제 확인 ${stat.paidNow}건`); speak(parts.length ? parts.join(", ") + "입니다" : "새로 확인된 내용은 없습니다"); }
    const body = `배송 도착 ${stat.deliv}건 · 결제 확인 ${stat.paidNow}건`;
    try { if ("Notification" in window && Notification.permission === "granted") new Notification("🔎 주문내역 확인 끝났어요", { body }); } catch (e) {}
    try { await Store.client().functions.invoke("send-push", { body: { msgs: [{ key: "ordchk:" + batch, title: "🔎 주문내역 확인 끝났어요", body }] } }); } catch (e) {}   // 화면이 꺼진 폰에도 알림
    if (fin && fin.auto) {
      stopFin(); finTimer = setInterval(() => { if (!fin) return stopFin(); fin.n--; const c = $("#of-cnt"); if (c) c.textContent = `볼 결과가 없어서 ${Math.max(fin.n, 0)}초 뒤 자동으로 닫혀요 (화면을 누르면 멈춰요)`; if (fin.n <= 0) { stopFin(); closeDlg(); } }, 1000);
    }
  }

  async function start(vendors) {
    vendors = vendors.filter((v) => !VOFF(v));
    if (!vendors.length) { say("켜 둔 구매처가 없어서 확인할 곳이 없어요. 부족재고/발주 맨 위에서 구매처를 켜 주세요."); return; }
    imported = 0; stopFin(); fin = null; { const fb = $("#oc-finbar"); if (fb) fb.hidden = true; }
    act = mode === "paid" ? "입고 확인" : mode === "unpaid" ? "결제 확인" : "주문내역 확인"; said = {}; warnSaid = false;
    if (vendors[0]) sayOnce(vendors[0], "s", `${VN[vendors[0]]} ${act}합니다`);   // 버튼을 누른 바로 그 순간 말해요
    const d = $("#oc-dlg"); if (!d) return; const lock = (v) => d.querySelectorAll("[data-go], #oc-run").forEach((b) => (b.disabled = v)); lock(true);
    try {
      const batch = crypto.randomUUID();
      const { error } = await Store.client().from("order_scans").insert(vendors.map((v) => ({ batch_id: batch, vendor: v, note: "days=" + days + ";manual" })));   // 사장님이 직접 누른 확인 → 확장프로그램이 업체 간격 제한을 1분으로 줄임
      if (error) throw error;
      vendors.forEach((v) => (scan[v] = { status: "pending", note: "대기 중", log: "" }));
      post({ type: "ping" }); await new Promise((r) => setTimeout(r, 500));
      if (extReady) { await sendSession(); post({ type: "order-start" }); } else say("켜져 있는 PC 크롬의 확장 프로그램이 30초 안에 이어받습니다…");
      $("#oc-log").hidden = false; clearInterval(timer); const t0 = Date.now();
      const tick = async () => {
        const { data } = await Store.client().from("order_scans").select("vendor,status,note,log,result").eq("batch_id", batch).order("created_at");
        if (!data) return;
        data.forEach((x) => { scan[x.vendor] = { status: x.status, note: x.note, log: x.log || "", items: x.result ? x.result.items || [] : (scan[x.vendor] || {}).items, sample: x.result ? x.result.sample : "", at: x.result ? x.result.at : "", days }; });
        data.forEach((x) => {   // 업체 차례가 되면 "…합니다", 끝나면 "…완료되었습니다"
          if (["running", "done", "failed"].includes(x.status)) sayOnce(x.vendor, "s", `${VN[x.vendor]} ${act}합니다`);
          if (x.status === "done") sayOnce(x.vendor, "d", `${VN[x.vendor]} ${act} 완료되었습니다`);
          else if (x.status === "failed") sayOnce(x.vendor, "d", `${VN[x.vendor]} ${act}에 실패했습니다`);
        });
        const done = data.filter((x) => ["done", "failed"].includes(x.status)).length;
        say(`${done}/${data.length} 완료 · ` + data.map((x) => `${VN[x.vendor]} ${x.status === "done" ? "✅" : x.status === "failed" ? "⚠️" : x.status === "running" ? "🔄" : "⏳"}`).join("  "));
        $("#oc-log").textContent = data.map((x) => `[${VN[x.vendor]}] ${x.status === "pending" ? "대기 중" : (x.log || x.note || "").split("\n").slice(-4).join("\n  ")}`).join("\n");
        draw();
        if (done === data.length || Date.now() - t0 > 6 * 60000) { clearInterval(timer); lock(false); refreshPick(); finish(batch); }
        else if (Date.now() - t0 > 40000 && done === 0 && data.every((x) => x.status === "pending")) { if (!warnSaid) { warnSaid = true; speak("40초가 지나도 시작되지 않았습니다. PC와 확장 프로그램을 확인해 주세요"); } say("⚠️ 40초째 시작 안 됨 — PC가 켜져 있고 크롬에 확장 프로그램(1.7.1)이 있는지 확인하세요"); }
      };
      await tick(); timer = setInterval(tick, 2000);
    } catch (e) { say("시작 실패: " + (e.message || e)); lock(false); refreshPick(); }
  }

  function match() {
    const { cache, orders } = window.StockData.get();
    const pmap = new Map(cache.map((p) => [p.id, p]));
    const items = []; VL.forEach((v) => ((scan[v] && scan[v].items) || []).forEach((it, i) => items.push(Object.assign({ vendor: v, uid: v + i }, it))));
    const pend = orders.filter((o) => !o.cancelled && Number(o.amount) > Number(o.received_qty || 0) && (mode !== "unpaid" || !o.paid)).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    const used = new Set(), rows = [], miss = [];
    pend.forEach((o) => {
      const p = pmap.get(o.product_id); if (!p) return;
      const vk = vkey(p.vendor || o.supplier), d0 = new Date(o.created_at).toLocaleDateString("sv-SE");   // 담은 날짜 이후 내역만 매칭
      const cand = items.filter((it) => !used.has(it.uid) && (!vk || it.vendor === vk) && (!it.date || it.date >= d0) && nameHit(p.name, it.name)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      if (cand.length) { used.add(cand[0].uid); rows.push({ o, p, it: cand[0] }); } else miss.push({ o, p, vk });
    });
    return { rows, miss, items };
  }

  // ---- 사이트엔 있는데 앱엔 주문 기록이 없는 품목: 자동 등록(이름이 하나로 맞을 때) + 직접 고르기 ----
  // 직접 고른 이름 연결 기억: 사이트 상품명 → 앱 상품 (store_settings.opts_json.nameMap, 폰·PC 공통)
  // ---- 이름 학습: ① 수량(", 1개")을 뺀 이름으로 기억 ② 직접 고른 이름의 핵심 단어를 상품에 학습(비슷하면 같은 상품으로 인식) ----
  const NM_LS = "pcb_namemap", AM_LS = "pcb_aliasmap";
  const coreOf = (name) => { let t = String(name || "").trim(); for (let i = 0; i < 3; i++) t = t.replace(/[,，]\s*\d+\s*(개|팩|세트|병|박스|봉|입|ea|EA|통|캔|포)\s*$/, "").replace(/\s+\d+\s*(개|팩|세트|박스)\s*$/, ""); return t; };
  // 상품명(제목)에서 '묶음 개수'를 읽는다: "곰곰 데일리 우유, 900ml, 12개" → 12. 용량(ml·g·L)은 제외. 표기가 둘 이상으로 갈리면(예: 5개입 x 8) 헷갈리니 1(곱하지 않음)
  const packOf = (name) => {
    const t = String(name || "").replace(/\d+(?:\.\d+)?\s*(?:kg|㎏|㎖|ml|ℓ|리터|g|l)(?![a-z가-힣])/gi, " ");
    const v = new Set(); let m; const re = /(?:^|[^\d.])(\d{1,3})\s*(?:개입|개|입|팩|병|캔|봉지|봉|통|포|ea)(?![가-힣a-z])|[x×*]\s*(\d{1,3})(?!\d)/gi;
    while ((m = re.exec(t))) v.add(Number(m[1] || m[2]));
    return v.size === 1 && [...v][0] >= 2 ? [...v][0] : 1;
  };
  // 쿠팡에서 들어올 낱개 수 = 제목 속 묶음 개수 (사이트 구매 수량이 2 이상이면 그만큼 곱함). 앱에 저장된 주문 수량은 쓰지 않음
  const arriveQty = (it) => (Number(it.qty) || 1) * packOf(it.name);
  const packNote = (it) => { const k = packOf(it.name), q = Number(it.qty) || 1; return `제목 기준 ${k}개${q > 1 ? ` × ${q}` : ""} = ${k * q}`; };
  // 🔍 「상품 고르기」 검색: 띄어쓰기·대소문자 무시, 초성 가능. 화면이 다시 그려져도 검색어·선택은 그대로 둡니다.
  const xqKeep = new Map(), xpKeep = new Map();
  const xqNorm = (t) => String(t || "").toLowerCase().replace(/\s+/g, "");
  function xqFilter(sel, all, q) {
    const k = xqNorm(q), hit = k ? all.filter((o) => window.StockData.qMatch(xqNorm(o.name), k)) : all;
    const keep = hit.some((o) => o.id === sel.value) ? sel.value : hit.length === 1 && k ? hit[0].id : "";
    const head = !k ? "상품 고르기…" : hit.length ? `검색 결과 ${hit.length}개 — 골라 주세요` : "검색 결과 없음";
    sel.innerHTML = "";
    [{ id: "", name: head }, ...hit].forEach((o) => { const el = sel.ownerDocument.createElement("option"); el.value = o.id; el.textContent = o.name; sel.appendChild(el); });
    sel.value = keep;
  }
  const rqKeep = new Map();   // 입고 수량 칸: 사용자가 −/+ 또는 직접 입력으로 맞춘 값을 기억 (화면이 다시 그려져도 원래 값으로 돌아가지 않게)
  const nmKey = (it) => (it.vendor || "") + "|" + norm(coreOf(it.name));
  const nmKeyOld = (it) => (it.vendor || "") + "|" + norm(it.name);
  const toks = (name) => [...new Set(String(coreOf(name)).toLowerCase().split(/[^0-9a-z가-힣.]+/).map((t) => t.replace(/^\.+|\.+$/g, "")).filter((t) => t.length >= 2 || /\d/.test(t)))];
  const sim = (a, b) => { const A = new Set(a), B = new Set(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach((t) => { if (B.has(t)) n++; }); return n < 2 ? 0 : n / (A.size + B.size - n); };
  const jget = (k) => { try { return JSON.parse(localStorage.getItem(k) || "{}"); } catch (e) { return {}; } };
  let nameMap = jget(NM_LS), aliasMap = jget(AM_LS);   // aliasMap: 상품 id → 학습한 사이트 이름 목록
  const saveLocal = () => { try { localStorage.setItem(NM_LS, JSON.stringify(nameMap)); localStorage.setItem(AM_LS, JSON.stringify(aliasMap)); } catch (e) {} };
  (async () => { try { const { data } = await Store.client().from("store_settings").select("opts_json").maybeSingle(); const o = data && data.opts_json; if (o && o.nameMap) nameMap = Object.assign({}, nameMap, o.nameMap); if (o && o.aliasMap) aliasMap = Object.assign({}, aliasMap, o.aliasMap); saveLocal(); } catch (e) {} })();
  async function saveMaps() {
    saveLocal();
    try {
      const sb = Store.client(), { data: row } = await sb.from("store_settings").select("user_id,opts_json").maybeSingle();
      const all = Object.assign({}, (row && row.opts_json) || {}); all.nameMap = nameMap; all.aliasMap = aliasMap;
      if (row) await sb.from("store_settings").update({ opts_json: all, updated_at: new Date().toISOString() }).eq("user_id", row.user_id);
      else { const { data: ss } = await sb.auth.getSession(); await sb.from("store_settings").insert({ user_id: ss.session.user.id, opts_json: all }); }
    } catch (e) {}
  }
  async function rememberName(it, p) {
    nameMap[nmKey(it)] = p.id;
    const list = (aliasMap[p.id] = aliasMap[p.id] || []), c = it.vendor + "|" + toks(it.name).join(" ");
    if (toks(it.name).length >= 2 && !list.includes(c)) list.push(c);
    if (list.length > 6) list.shift();
    await saveMaps();
  }
  // 학습한 이름과 비슷한 앱 상품 찾기 (핵심 단어가 75% 이상 겹치면 같은 상품)
  function learnedProduct(it, cache) {
    const t = toks(it.name); if (t.length < 2) return null;
    let best = null, bs = 0;
    cache.forEach((p) => (aliasMap[p.id] || []).forEach((c) => { const i = c.indexOf("|"); if (c.slice(0, i) !== it.vendor) return; const sc = sim(t, c.slice(i + 1).split(" ")); if (sc >= 0.75 && sc > bs) { bs = sc; best = p; } }));
    return best;
  }
  async function forgetName(key, pid) {
    Object.keys(nameMap).forEach((k) => { if (nameMap[k] === pid && (key === "*" || k === key)) delete nameMap[k]; });
    if (key === "*") delete aliasMap[pid]; else if (aliasMap[pid]) { aliasMap[pid] = aliasMap[pid].filter((c) => c !== key); if (!aliasMap[pid].length) delete aliasMap[pid]; }
    await saveMaps();
  }
  const iKey = (it) => ["site", it.vendor, it.date || "", String(it.name || "").replace(/\s+/g, "").slice(0, 40), it.price || ""].join("|");
  const DAY = 86400000;
  let extraMap = new Map(), extraOpts = new Map(), imported = 0, impBusy = new Set();
  function findExtras(items, used) {
    const { cache, orders } = window.StockData.get();
    const today = Date.now(), res = [];
    items.forEach((it) => {
      if (used.has(it.uid) || impBusy.has(iKey(it))) return;
      if (it.date && new Date(it.date).getTime() < today - Math.max(days, 2) * DAY) return;
      const key = iKey(it);
      if (orders.some((o) => (o.note || "").includes("⟦" + key + "⟧"))) return;   // 이미 가져옴
      // 같은 이름·같은 업체로 중복 등록된 상품은 하나로 봅니다 (열린 주문이 있는 쪽을 우선)
      const all = cache.filter((p) => (!vkey(p.vendor) || vkey(p.vendor) === it.vendor) && nameHit(p.name, it.name)), grp = new Map();
      all.forEach((p) => { const g = norm(p.name) + "|" + vkey(p.vendor); (grp.get(g) || grp.set(g, []).get(g)).push(p); });
      const mid = nameMap[nmKey(it)] || nameMap[nmKeyOld(it)], mp = (mid && cache.find((p) => p.id === mid)) || learnedProduct(it, cache);
      const cands = mp ? [mp] : [...grp.values()].map((arr) => arr.find((p) => orders.some((o) => o.product_id === p.id && !o.cancelled && !o.received)) || arr[0]);
      const groupIds = (p) => (grp.get(norm(p.name) + "|" + vkey(p.vendor)) || [p]).map((q) => q.id);
      const idate = it.date ? new Date(it.date).getTime() : today;
      // 같은 상품으로 이미 받았거나 최근 주문한 기록이 있으면 같은 구매일 수 있어 건드리지 않음
      if (cands.length === 1 && orders.some((o) => groupIds(cands[0]).includes(o.product_id) && new Date(o.created_at).getTime() >= idate - 3 * DAY)) return;
      res.push({ it, key, cands });
    });
    return res;
  }
  async function addOrderFrom(it, p) {
    const key = iKey(it); impBusy.add(key);
    try {
      await Store.insert("orders", { product_id: p.id, amount: arriveQty(it), unit: p.unit || "", supplier: VN[it.vendor] || p.vendor || "", actor: "", note: `사이트 주문 가져옴 ⟦${key}⟧`, received: false, received_qty: 0, paid: it.paid !== false, cancelled: false });
      return true;
    } catch (e) { impBusy.delete(key); throw e; }
  }
  async function importExtras() {
    try {
      await window.StockData.ensureOrders();
      const { items } = match();
      const used = new Set(match().rows.map((r) => r.it.uid));
      const auto = findExtras(items, used).filter((x) => x.cands.length === 1);
      let n = 0;
      for (const x of auto) { try { if (await addOrderFrom(x.it, x.cands[0])) n++; } catch (e) {} }
      if (n) { imported += n; say(`📥 사이트 주문 ${n}건을 앱에 새로 등록했습니다.`); try { await window.StockData.reload(); } catch (e) {} const k = $("#oc-body"); if (k) k.dataset.k = ""; }
    } catch (e) {}
  }

  const autoBusy = new Set(); let autoDone = 0, doneBox = 0;
  function draw() {
    const d = $("#oc-dlg"); if (!d || d.hidden) return;
    if (!window.StockData) return;
    const { rows, miss, items } = match();
    // 자동 넘기기: 업체가 '결제됨'으로 확인한 주문은 선택 없이 바로 결제 완료로 바꿉니다 (입금확인중처럼 아직 결제 전인 건 상태가 바뀔 때까지 기다림)
    {   // 입고 확인에서도 결제 전 주문이 사이트에서 결제됨으로 확인되면 자동으로 결제 완료로 넘김
      const auto = rows.filter((r) => !r.o.paid && !autoBusy.has(r.o.id) && (mode !== "paid" || r.it.paid !== false));
      if (auto.length) {
        auto.forEach((r) => autoBusy.add(r.o.id));
        (async () => {
          let n = 0, bad = 0;
          for (const r of auto) { try { await Store.update("orders", r.o.id, { paid: true }); n++; } catch (e) { bad++; autoBusy.delete(r.o.id); } }
          if (n) { autoDone += n; doneBox += n; say(`✅ ${n}건을 자동으로 결제 완료로 넘겼습니다.` + (bad ? ` (${bad}건 실패)` : "")); try { await window.StockData.reload(); } catch (e) {} $("#oc-body").dataset.k = ""; draw(); }
          else if (bad) say("자동 넘기기 실패: 잠시 뒤 다시 시도합니다.");
        })();
      }
    }
    const inMode = (o) => (mode === "paid" ? !!o.paid : !o.paid);
    const cnt = (v) => rows.filter((r) => r.it.vendor === v && inMode(r.o)).length;
    $("#oc-tabs").innerHTML = [["all", "전체", rows.filter((r) => inMode(r.o)).length]].concat(VL.filter((v) => !VOFF(v)).map((v) => [v, VN[v], cnt(v)])).map(([k, t, n]) => `<button class="chip${tab === k ? " is-active" : ""}" data-t="${k}">${t}${scan[k] ? (scan[k].status === "done" ? " ✅" : scan[k].status === "failed" ? " ⚠️" : scan[k].status ? " 🔄" : "") : ""} <b>${n}</b></button>`).join("");
    const show = (r) => tab === "all" || r.it.vendor === tab;
    const unpaid = rows.filter((r) => !r.o.paid && show(r)), paid = rows.filter((r) => r.o.paid && show(r));
    const missUnpaid = miss.filter((m) => inMode(m.o) && (tab === "all" || m.vk === tab || !m.vk));
    let html = doneBox ? `<div class="oc-done"><b>✅ 결제가 완료되어 입고확인 대기로 넘어갔습니다 (${doneBox}건)</b><p>「확인」을 누르면 이 창에서 결과를 바로 볼 수 있어요.</p><div class="row" style="gap:8px"><button class="btn primary big" data-ocdone="ok">✔ 확인 (결과 보기)</button><button class="btn big" data-ocdone="view">📥 상품 입고 화면 열기</button></div></div>` : "";
    VL.filter((v) => (tab === "all" || tab === v) && scan[v]).forEach((v) => {
      const s = scan[v];
      if (s.status === "failed") html += `<div class="oc-warn">⚠️ <b>${VN[v]}</b>: ${esc(s.note || "읽지 못했습니다")}</div>`;
      else if (s.status === "done" && !(s.items || []).length) html += `<div class="oc-warn">ℹ️ <b>${VN[v]}</b>: 최근 ${s.days}일 주문에서 상품을 읽지 못했습니다. ${s.sample ? `<details><summary>읽은 화면 글자(화면 구조 확인용)</summary><pre class="cart-log">${esc(s.sample)}</pre></details>` : ""}</div>`;
      else if (s.status === "done") html += `<div class="muted oc-sub">${VN[v]}: 최근 ${s.days}일 상품 ${(s.items || []).length}개 읽음 · ${s.at ? new Date(s.at).toLocaleTimeString("ko-KR") : ""}</div>`;
    });
    if (mode !== "paid") {
      const waiting = unpaid.filter((r) => r.it.paid === false);
      html += `<h3>💳 결제 전 → 결제 완료 <small class="muted">(자동으로 넘어가요)</small></h3>`;
      if (autoDone) html += `<p class="oc-sub">✅ 이번에 자동으로 결제 완료로 넘긴 주문 ${autoDone}건</p>`;
      html += waiting.length ? `<p class="muted oc-sub">⏳ 업체에서 아직 결제 확인 중인 ${waiting.length}건 — 확인되면 자동으로 넘어갑니다.</p><ul class="list">${waiting.map((r) => {
        const qtyOk = !r.it.qty || Number(r.it.qty) === Number(r.o.amount) || arriveQty(r.it) === Number(r.o.amount);
        return `<li class="prod"><span><b>${esc(r.p.name)}</b> <span class="muted">${VN[r.it.vendor]} · 주문 ${r.o.amount}${esc(r.o.unit || "")} ↔ 확인 ${packOf(r.it.name) > 1 ? arriveQty(r.it) : r.it.qty}개${qtyOk ? "" : " ⚠️수량 다름"} · ${esc(r.it.date || "")} · <b>${esc(r.it.status || "")}</b></span></span></li>`;
      }).join("")}</ul>` : (autoDone ? "" : `<p class="muted">넘길 결제 건이 없습니다. (위에서 확인할 곳을 고르고 「주문내역 확인」 버튼을 누르세요)</p>`);
      if (missUnpaid.length) html += `<details><summary class="muted">못 찾은 주문 ${missUnpaid.length}건 (아직 결제 안 했거나 이름·기간이 다를 수 있음)</summary><ul class="list">${missUnpaid.map((m) => `<li class="muted">${esc(m.p.name)} · 주문 ${m.o.amount}${esc(m.o.unit || "")} · ${esc(m.p.vendor || "")}</li>`).join("")}</ul></details>`;
    }
    if (mode === "paid" && missUnpaid.length) html += `<details><summary class="muted">배송 상태를 못 찾은 주문 ${missUnpaid.length}건 (이름·기간이 다르거나 아직 주문내역에 없을 수 있음)</summary><ul class="list">${missUnpaid.map((m) => `<li class="muted">${esc(m.p.name)} · 주문 ${m.o.amount}${esc(m.o.unit || "")} · ${esc(m.p.vendor || "")}</li>`).join("")}</ul></details>`;
    { const used = new Set(rows.map((r) => r.it.uid)); const ex = findExtras(items, used).filter((x) => show({ it: x.it })); extraMap = new Map(ex.map((x) => [x.it.uid, x]));
      if (imported) html += `<p class="oc-sub">📥 사이트 주문 <b>${imported}건</b>을 앱에 새로 등록했어요. (결제 완료된 건은 「상품 입고」에서 볼 수 있어요)</p>`;
      if (ex.length) { const { cache } = window.StockData.get(); const opts = (x) => { const first = x.cands.length ? x.cands : cache.filter((p) => !vkey(p.vendor) || vkey(p.vendor) === x.it.vendor); const rest = cache.filter((p) => !first.includes(p)); const list = first.concat(rest); extraOpts.set(x.it.uid, list.map((p) => ({ id: String(p.id), name: p.name }))); return `<option value="">상품 고르기…</option>` + list.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join(""); };
        html += `<h3>🧾 사이트엔 있는데 앱에 없는 주문 (${ex.length}건)</h3><p class="muted oc-sub">이름이 달라서 자동으로 못 맞춘 품목이에요. 상품을 고르고 「주문으로 등록」을 누르면 상품 입고로 넘어가요. 앱에 아예 없는 상품이면 「새 상품으로 등록」을 누르세요.</p><ul class="list">${ex.map((x) => `<li class="prod xr"><span><b>${esc(x.it.name)}</b> <span class="muted">${VN[x.it.vendor]} · ${x.it.qty}개 · ${Number(x.it.price || 0).toLocaleString()}원 · ${esc(x.it.date || "")} · ${esc(x.it.status || "")}</span></span><input type="search" class="oc-xq" data-xq="${x.it.uid}" placeholder="🔍 상품 이름 검색 (초성 가능)" autocomplete="off" /><span class="prod-actions"><select data-xp="${x.it.uid}">${opts(x)}</select><button type="button" class="btn small primary" data-xreg="${x.it.uid}">주문으로 등록</button>${x.it.vendor === "coupang" ? `<button type="button" class="btn small" data-xnew="${x.it.uid}">➕ 새 상품으로 등록</button>` : ""}</span></li>`).join("")}</ul>`; } }
    const deliv = rows.filter((r) => show(r) && r.it.paid !== false && /배송완료/.test(r.it.status || ""));
    if (deliv.length) html += `<h3>📥 배송 도착 → 바로 입고 (${deliv.length}건)</h3><ul class="list">${deliv.map((r) => { const pk = packOf(r.it.name), left = pk > 1 ? Math.max(1, arriveQty(r.it) - Number(r.o.received_qty || 0)) : Number(r.o.amount) - Number(r.o.received_qty || 0); return `<li class="prod"><span><b>${esc(r.p.name)}</b> <span class="muted">${VN[r.it.vendor]} · ${pk > 1 ? `${packNote(r.it)}${esc(r.o.unit || "개")} · 남은 ${left}` : `주문 ${r.o.amount}${esc(r.o.unit || "")} · 남은 ${left}`}</span></span><span class="prod-actions"><span class="rq-step"><button type="button" class="btn small" data-rqm="${r.o.id}" aria-label="수량 줄이기">−</button><input type="number" min="1" max="${pk > 1 ? 9999 : left}" value="${left}" data-rq="${r.o.id}"${pk > 1 ? ' data-over="1"' : ""} /><button type="button" class="btn small" data-rqp="${r.o.id}" aria-label="수량 늘리기">+</button></span><button class="btn small primary" data-recv="${r.o.id}">📥 입고</button></span></li>`; }).join("")}</ul><button id="oc-recv-all" class="btn">📥 위 ${deliv.length}건 모두 주문 수량대로 입고</button>`;
    if (paid.length) html += `<h3>📬 결제 완료 주문의 배송 상태 (${paid.length}건)</h3><ul class="list">${paid.map((r) => `<li class="prod"><span><b>${esc(r.p.name)}</b> <span class="muted">${VN[r.it.vendor]} · ${esc(r.it.date || "")}</span></span><span class="oc-st ${/배송완료/.test(r.it.status) ? "done" : ""}">${esc(r.it.status || "")}</span>${stepOf(r.it.status)}</li>`).join("")}</ul>`;
    stat = { deliv: deliv.length, paidNow: (doneBox || autoDone) + imported, miss: missUnpaid.length, unpaid: unpaid.length };
    if (fin && !fin.ack) html = `<div class="oc-fin"><div class="of-h">✅ 확인 끝났어요</div><div class="of-big">배송 도착 ${stat.deliv}건</div><div class="of-sub">결제 확인 ${stat.paidNow}건 · 못 찾음 ${stat.miss}건</div>${fin.auto ? '<div class="of-cnt" id="of-cnt">볼 결과가 없어서 10초 뒤 자동으로 닫혀요 (화면을 누르면 멈춰요)</div>' : ""}</div>` + html;
    // 🧠 학습한 이름 (잘못 연결된 건 지울 수 있음)
    { const { cache } = window.StockData.get(), ids = Object.keys(aliasMap).filter((id) => cache.some((q) => q.id === id) && (aliasMap[id] || []).length);
      if (ids.length) html += `<details class="oc-learn"><summary class="muted">🧠 학습한 이름 ${ids.length}개 상품 (잘못 연결됐으면 지우세요)</summary><ul class="list">${ids.map((id) => { const q = cache.find((x) => x.id === id); return `<li class="prod"><span><b>${esc(q.name)}</b><br /><small class="muted">${aliasMap[id].map((c) => esc(c.split("|")[1])).join(" / ")}</small></span><button type="button" class="btn small" data-forget="${id}">🗑 학습 지우기</button></li>`; }).join("")}</ul></details>`; }
    // 체크 상태 유지: 같은 목록이면 다시 그리지 않음
    const key = (fin ? (fin.ack ? "a" : "f") : "") + "|" + doneBox + "|" + html.length + "|" + unpaid.map((r) => r.o.id).join(",");
    if ($("#oc-body").dataset.k === key) return;
    $("#oc-body").dataset.k = key; $("#oc-body").innerHTML = html;
    $("#oc-body").querySelectorAll("[data-rq]").forEach((i) => {
      const kv = rqKeep.get(i.dataset.rq); if (kv != null) i.value = String(Math.min(Number(i.max) || Infinity, Math.max(1, kv)));
      i.addEventListener("input", () => rqKeep.set(i.dataset.rq, Number(i.value) || 1));
    });
    $("#oc-body").querySelectorAll("[data-xq]").forEach((i) => {
      const uid = i.dataset.xq, sel = $(`[data-xp="${uid}"]`), all = extraOpts.get(uid); if (!sel || !all) return;
      i.value = xqKeep.get(uid) || ""; if (i.value) xqFilter(sel, all, i.value);
      if (xpKeep.has(uid) && [...sel.options].some((o) => o.value === xpKeep.get(uid))) sel.value = xpKeep.get(uid);
      i.addEventListener("input", () => { xqKeep.set(uid, i.value); xqFilter(sel, all, i.value); xpKeep.set(uid, sel.value); });
      sel.addEventListener("change", () => xpKeep.set(uid, sel.value));
    });
    $("#oc-body").querySelectorAll("[data-xnew]").forEach((b) => b.addEventListener("click", async () => {
      const x = extraMap.get(b.dataset.xnew); if (!x) return;
      const p = await window.NewProduct.open(DOC(), x.it, { name: coreOf(x.it.name), arrive: arriveQty(x.it), pack: packOf(x.it.name) });
      if (!p) return;
      try { await window.StockData.reload(); await addOrderFrom(x.it, p); await rememberName(x.it, p); imported++; say(`✅ '${p.name}' 상품을 새로 만들고 주문까지 등록했습니다.`); await window.StockData.reload(); $("#oc-body").dataset.k = ""; draw(); }
      catch (e) { say("주문 등록 실패: " + e.message); }
    }));
    $("#oc-body").querySelectorAll("[data-forget]").forEach((b) => b.addEventListener("click", async () => {
      const q = window.StockData.get().cache.find((x) => x.id === b.dataset.forget);
      if (!confirm(`'${q ? q.name : "이 상품"}'에 학습된 이름을 모두 지울까요?\n(다음부터는 이름이 달라도 자동으로 못 맞추고, 직접 고르면 다시 학습해요)`)) return;
      b.disabled = true; await forgetName("*", b.dataset.forget); $("#oc-body").dataset.k = ""; draw();
    }));
    $("#oc-body").querySelectorAll("[data-xreg]").forEach((b) => b.addEventListener("click", async () => {
      const x = extraMap.get(b.dataset.xreg), sel = $(`[data-xp="${b.dataset.xreg}"]`), pid = sel && sel.value; if (!x) return;
      if (!pid) { say("먼저 오른쪽에서 상품을 고르세요."); return; }
      const p = window.StockData.get().cache.find((q) => q.id === pid); if (!p) return;
      { const amt = arriveQty(x.it), t0 = x.it.date ? new Date(x.it.date).getTime() : Date.now();   // 이미 같은 주문을 등록했는지 확인 (중복 등록 방지)
        const dup = window.StockData.get().orders.find((o) => o.product_id === p.id && !o.cancelled && Number(o.amount) === amt && Math.abs(new Date(o.created_at).getTime() - t0) <= 3 * DAY);
        if (dup && !confirm(`'${p.name}' ${amt}개 주문이 ${new Date(dup.created_at).toLocaleDateString("ko-KR")}에 이미 등록돼 있어요.\n같은 주문이면 중복이에요. 그래도 또 등록할까요?`)) return; }
      b.disabled = true;
      try { await addOrderFrom(x.it, p); rememberName(x.it, p); imported++; say(`✅ ${p.name} 주문으로 등록했습니다.`); await window.StockData.reload(); $("#oc-body").dataset.k = ""; draw(); }
      catch (e) { say("등록 실패: " + e.message); b.disabled = false; }
    }));
    $("#oc-body").querySelectorAll("[data-rqm],[data-rqp]").forEach((b) => b.addEventListener("click", () => {   // − / + 로 입고 수량 맞추기 (1 ~ 남은 수량)
      const id = b.dataset.rqm || b.dataset.rqp, inp = $(`[data-rq="${id}"]`); if (!inp) return;
      const max = Number(inp.max) || Infinity, v = Number(inp.value) || 0;
      inp.value = String(Math.min(max, Math.max(1, v + (b.dataset.rqm ? -1 : 1)))); rqKeep.set(id, Number(inp.value));
    }));
    $("#oc-body").querySelectorAll("[data-recv]").forEach((b) => b.addEventListener("click", async () => {
      const id = b.dataset.recv, qi = $(`[data-rq="${id}"]`), n = qi.value; b.disabled = true; rqKeep.delete(id);
      try { const k = await window.StockData.receive(id, n, false, !!qi.dataset.over); say(k ? `✅ ${k}개 입고했습니다. 재고에 더해졌어요.` : "입고 수량이 없습니다."); await window.StockData.reload(); $("#oc-body").dataset.k = ""; draw(); }
      catch (e) { say("입고 실패: " + e.message); b.disabled = false; }
    }));
    const ra = $("#oc-recv-all");
    if (ra) ra.addEventListener("click", async () => {
      const ids = [...$("#oc-body").querySelectorAll("[data-recv]")].map((b) => b.dataset.recv);
      if (!(window.OrderOpt && await window.OrderOpt.auto()) && !confirm(`배송 도착 ${ids.length}건을 주문 수량대로 모두 입고할까요? 재고 수량이 늘어납니다.`)) return;
      ra.disabled = true; let ok = 0;
      try { for (const id of ids) { const qi = $(`[data-rq="${id}"]`), n = qi.value; rqKeep.delete(id); if (await window.StockData.receive(id, n, true, !!qi.dataset.over)) ok++; } window.StockData.say(`${ok}건 입고 완료하였습니다`); say(`✅ ${ok}건 입고했습니다.`); await window.StockData.reload(); $("#oc-body").dataset.k = ""; draw(); }
      catch (e) { say("입고 실패: " + e.message); ra.disabled = false; }
    });
    const ap = $("#oc-apply");
    if (ap) ap.addEventListener("click", async () => {
      const ids = [...DOC().querySelectorAll("#oc-body [data-oc]:checked")].map((c) => c.dataset.oc);
      if (!ids.length) return say("선택된 주문이 없습니다.");
      ap.disabled = true;
      try { for (const id of ids) await Store.update("orders", id, { paid: true }); say(`✅ ${ids.length}건을 결제 완료로 넘겼습니다.`); await window.StockData.reload(); $("#oc-body").dataset.k = ""; draw(); }
      catch (e) { say("처리 실패: " + e.message); ap.disabled = false; }
    });
  }
  document.addEventListener("click", (e) => {
    const g = e.target.closest("[data-ocgo]"); if (!g) return;
    mode = window.StockData && window.StockData.sub && window.StockData.sub() === "paid" ? "paid" : "unpaid"; tab = "all";
    const v = g.dataset.ocgo;
    if (v !== "view") pick = v; // 누른 업체를 미리 골라 두기만 하고, 창에서 「주문내역 확인」을 눌러야 시작
    const d = openDlg(); $("#oc-body").dataset.k = ""; draw(); refreshPick(); rangeInfo();
  });
  document.addEventListener("click", (e) => { if (e.target.closest("#oc-btn")) { openDlg(); $("#oc-body").dataset.k = ""; draw(); } });
})();
