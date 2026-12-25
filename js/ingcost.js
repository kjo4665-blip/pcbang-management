// 재료 원가 계산기: 구매가·구매 개수·1개당 내용량 → 총 구매량 / 구매 1개당 원가 / 단위당 원가
(function () {
  const { $, $$, esc } = window.UI;
  const T = "ingredient_costs";
  const UNITS = ["개", "g", "kg", "ml", "L", "봉", "봉지", "팩", "박스", "통", "병", "알", "장"];
  const BUY_UNITS = ["묶음", "박스", "봉", "봉지", "통", "팩", "병", "개"]; // 구매 개수 옆 이름표 (계산에는 영향 없음)
  let rows = [], prods = [], filter = "all", vtab = "", timers = {};
  let sumAll = localStorage.getItem("pcb_ic_sumall") === "1"; const sumV = new Set(JSON.parse(localStorage.getItem("pcb_ic_sumv") || "[]")); // 요약 보기(그림·이름·가격만)
  const VCOL = ["#d9822b", "#2e9e5b", "#7b4fb3", "#3f6fb5", "#c4465f", "#b59a1f", "#4a8c8c", "#777"];
  const ORDER = ["쿠팡", "네이버", "식봄", "삼마유통", "빅푸드", "동원홈푸드", "롯데칠성", "지마켓"];
  const FACT = { kg: [1000, "g"], L: [1000, "ml"] };
  const won = (n) => (Math.round(n * 100) / 100).toLocaleString("ko-KR", { maximumFractionDigits: 2 }) + "원";
  const num = (n) => (Math.round(n * 100) / 100).toLocaleString("ko-KR", { maximumFractionDigits: 2 });

  function calc(r) {
    const price = Number(r.price) || 0, cnt = Number(r.buy_count) || 0, per = Number(r.per_qty) || 0;
    if (!(price > 0) || !(cnt > 0) || !(per > 0)) return null;
    const f = FACT[r.unit] || [1, r.unit || "개"];
    const total = cnt * per * f[0];
    const base = f[1] === "g" || f[1] === "ml" ? 100 : 1; // g·ml는 100g / 100ml 기준
    return { total, unit: base === 100 ? "100" + f[1] : f[1], perBuy: price / cnt, perUnit: (price / total) * base, totalShown: cnt * per, unitShown: r.unit || "개" };
  }

  // ---- 링크 가격 자동 읽기 (PC 크롬 확장 프로그램이 처리) ----
  let pBatch = null, pTimer = null, extReady = false;
  const post = (m) => window.postMessage(Object.assign({ src: "pcb-app" }, m), location.origin);
  async function sendSession() { const { data } = await Store.client().auth.getSession(); const s2 = data.session; if (s2) post({ type: "session", access: s2.access_token, refresh: s2.refresh_token, exp: (s2.expires_at || 0) * 1000 }); }
  window.addEventListener("message", (e) => { if (e.source === window && e.data && e.data.src === "pcb-ext" && e.data.type === "ready") extReady = true; });
  const say2 = (t) => { const m = $("#ic-msg"); if (m) m.textContent = t; };
  const speak = (t) => { try { if (!("speechSynthesis" in window) || localStorage.getItem("pcb_voice") === "0") return; const u = new SpeechSynthesisUtterance(t); u.lang = "ko-KR"; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} };

  const PST = { pending: "⏳ 대기", running: "🔄 읽는 중", done: "✅ 완료", failed: "⚠️ 실패", soldout: "🚫 품절" };
  let lastDone = -1;
  async function startPrice(list, mode) {
    // mode: "new" 가격 없는 것만 / "refresh" 가격 있는 것만 / (없음) 선택한 것 그대로
    let targets = list.filter((r) => r.link);
    if (mode === "new") targets = targets.filter((r) => !(Number(r.price) > 0));
    if (mode === "refresh") targets = targets.filter((r) => Number(r.price) > 0);
    if (!targets.length) return say2(mode === "new" ? "자동 계산할 재료가 없습니다. (링크가 없거나 이미 가격이 등록됨 — 갱신은 「등록된 가격 갱신」을 누르세요)" : mode === "refresh" ? "갱신할 재료가 없습니다. (가격이 등록되고 링크가 있는 재료만 갱신됩니다)" : "링크가 등록된 재료가 없습니다.");
    // 이전에 남은 대기·진행 작업은 먼저 취소해야 새 작업이 곧바로 시작됩니다 (확장 프로그램은 한 번에 하나씩 순서대로 처리)
    await Store.client().from("price_jobs").update({ status: "failed", note: "새 작업 시작으로 취소", updated_at: new Date().toISOString() }).in("status", ["pending", "running"]);
    const newBatch = crypto.randomUUID(); pBatch = newBatch; lastDone = -1; dismissed = null;
    const { error } = await Store.client().from("price_jobs").insert(targets.map((r) => ({ batch_id: newBatch, ic_id: r.id, product_name: r.name, link: r.link, overwrite: !mode })));
    if (error) return say2("작업 생성 실패: " + error.message);
    speak(`가격 ${mode === "refresh" ? "갱신" : "자동 계산"}을 시작했습니다. ${targets.length}개입니다.`);
    $("#ic-prog").hidden = false; $("#ic-ptext").textContent = `🔍 ${targets.length}개 준비 중…`; $("#ic-plist").innerHTML = "";
    say2("");
    post({ type: "ping" }); await new Promise((r) => setTimeout(r, 500));
    if (extReady) { await sendSession(); post({ type: "price-start" }); }
    else $("#ic-ptext").textContent += " · 켜져 있는 PC 크롬의 확장 프로그램이 30초 안에 이어받습니다.";
    await watch(newBatch, mode);
  }

  // 진행 상황 감시 — 이 기기에서 시작한 작업이든, 폰/다른 PC에서 시작한 작업이든 똑같이 보여줍니다
  async function watch(batchId, mode) {
    pBatch = batchId; lastDone = -1;
    $("#ic-prog").hidden = false;
    clearInterval(pTimer); const t0 = Date.now();
    const tick = async () => {
      const { data } = await Store.client().from("price_jobs").select("product_name,status,price,title,note,log,updated_at").eq("batch_id", batchId).order("created_at");
      if (!data) return;
      const c = (s2) => data.filter((x) => x.status === s2).length, done = data.length - c("pending") - c("running");
      const run = data.find((x) => x.status === "running");
      $("#ic-ptext").textContent = `${done}/${data.length} 진행 · 완료 ${c("done")} · 실패 ${c("failed")} · 품절 ${c("soldout")}` + (run ? ` · 지금: ${run.product_name}` : done < data.length ? (Date.now() - t0 > 25000 && done === 0 ? " · ⚠️ 25초째 시작 안 됨 — PC가 켜져 있고 크롬에 확장 프로그램(1.6.3)이 있는지 확인하세요" : " · 시작 대기 중…") : "");
      $("#ic-prog .ic-pbar i").style.width = (data.length ? (done / data.length) * 100 : 0) + "%";
      const order = [...data.filter((x) => x.status === "running"), ...data.filter((x) => !["pending", "running"].includes(x.status)).sort((p, q) => new Date(q.updated_at) - new Date(p.updated_at)), ...data.filter((x) => x.status === "pending")];
      $("#ic-plist").innerHTML = order.slice(0, 150).map((x) => `<li class="ic-pi ${x.status}"><span class="ic-ps">${PST[x.status] || x.status}</span><span class="ic-pn"><b>${esc(x.product_name)}</b>${x.title && x.status === "done" ? `<span class="muted"> · ${esc(x.title.slice(0, 40))}</span>` : ""}${x.note ? `<span class="muted"> · ${esc(x.note)}${x.status === "running" ? " (" + Math.max(0, Math.round((Date.now() - new Date(x.updated_at)) / 1000)) + "초 전)" : ""}</span>` : ""}</span><span class="ic-pp">${x.price ? Number(x.price).toLocaleString("ko-KR") + "원" : ""}</span>${x.status === "failed" && x.log ? `<details><summary>기록</summary><pre class="cart-log">${esc(x.log)}</pre></details>` : ""}</li>`).join("");
      const feed = [...data].filter((x) => x.log).sort((p, q) => new Date(q.updated_at) - new Date(p.updated_at)).slice(0, 4).reverse().flatMap((x) => x.log.split("\n").slice(-6).map((l) => l + "  · " + x.product_name.slice(0, 16)));
      $("#ic-plive").textContent = (extReady ? "🟢 이 PC의 확장 프로그램 연결됨\n" : "📱 이 기기에는 확장 프로그램이 없습니다 — 켜져 있는 PC 크롬이 처리합니다\n") + (feed.slice(-14).join("\n") || "(아직 기록 없음)");
      const pl = $("#ic-plive"); pl.scrollTop = pl.scrollHeight;
      if (done !== lastDone) { lastDone = done; await load(); render(); }
      if (done === data.length || Date.now() - t0 > 90 * 60000) {
        clearInterval(pTimer); pTimer = null; const m = `가격 ${mode === "refresh" ? "갱신" : mode === "new" ? "자동 계산" : "계산"}이 완료되었습니다. 완료 ${c("done")}건, 실패 ${c("failed")}건, 품절 ${c("soldout")}건입니다.`;
        $("#ic-ptext").textContent = "✅ " + m + " (용량·개수는 제목 추정이니 확인해 주세요)"; speak(m);
      }
    };
    await tick(); pTimer = setInterval(tick, 2000);
  }

  // (예전에는 다른 기기에서 시작한 작업을 4초마다 찾았지만, 속도를 위해 뺐어요. 갱신/계산 버튼을 누를 때만 확인합니다.)
  let dismissed = null;

  async function load() {
    rows = await Store.list(T, { order: "name", ascending: true });
    prods = await Store.list("products", { order: "name", ascending: true });
    try { const hs = await Store.list("price_history", { order: "bought_at", ascending: false, limit: 500 }); hist = new Map(); hs.forEach((h) => { if (h.product_id && !hist.has(h.product_id) && Number(h.price) > 0) hist.set(h.product_id, h); }); } catch (e) { hist = new Map(); }
  }
  let hist = new Map(); // product_id -> 가장 최근 실제 결제(주문내역에서 읽음)
  const histHtml = (r) => { const h = r.product_id && hist.get(r.product_id); if (!h || Math.round(Number(h.price)) === Math.round(Number(r.price))) return ""; return `<div class="ic-hist">💳 실결제 <b>${Number(h.price).toLocaleString("ko-KR")}원</b>${Number(h.qty) > 1 ? ` ×${h.qty}` : ""} <span class="muted">${esc(String(h.bought_at || "").slice(5))}</span> ${(() => { const a = Number(h.price), b = Number(r.price); return b > 0 && (a < b * 0.55 || a > b * 1.8) ? ' <span class="muted" title="주문한 구성(묶음 수)이 등록한 상품과 다를 수 있어요">⚠️ 구성 확인</span>' : ""; })()} <button class="btn small" data-act="applyhist">적용</button></div>`; };

  function ph(r) { const p = prods.find((x) => x.id === r.product_id); return p && p.photo_url ? `<img class="ic-photo" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : window.UI.icon(r.category); }

  // 수량 확인: 사람이 확인(또는 직접 수정)한 수량은 잠가서 자동 갱신이 가격만 바꿉니다 (DB 트리거)
  const needCheck = (r) => !r.qty_locked && /추정|직접 입력/.test(r.auto_note || "");
  const passFilter = (r) => filter === "all" || (filter === "check" ? needCheck(r) : (filter === "done") === !!calc(r));
  const lockHtml = (r) => r.qty_locked
    ? `<div class="ic-lock on">🔒 수량 확인됨 <button type="button" class="ic-btn" data-act="unlock">해제</button></div>`
    : `<div class="ic-lock${needCheck(r) ? " need" : ""}">${needCheck(r) ? `<div>⚠️ ${esc(r.auto_note)}</div>` : ""}<button type="button" class="ic-ok" data-act="lock">✔ 수량 맞아요</button></div>`;

  const buyUnit = (r) => r.buy_unit || (["g", "kg", "ml", "L"].includes(r.unit) ? "봉" : "묶음");

  // 요약 카드: 그림 + 이름 + 단위당 원가만
  function sumCard(r) {
    const c = calc(r);
    return `<div class="ic-scard${c ? "" : " todo"}"><div class="ic-sph">${ph(r)}</div><div class="ic-sname">${esc(r.name)}</div>${c ? `<div class="ic-sprice"><b>${won(c.perUnit)}</b><small> / ${esc(c.unit)}</small></div>` : '<div class="ic-sprice muted">가격 미입력</div>'}</div>`;
  }

  function rowHtml(r) {
    const c = calc(r);
    return `<div class="ic-row${c ? "" : " todo"}" data-id="${r.id}">
      <div class="ic-prod" data-label="상품"><span class="ic-ico">${ph(r)}</span><div><b>${esc(r.name)}</b><div class="muted">${esc(r.category || "")}${r.vendor ? " · " + esc(r.vendor) : ""}</div>
        <div class="ic-links">${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">🔗 상품 보기</a>` : ""}<button class="ic-btn" data-act="link">${r.link ? "✏️ 링크 수정" : "➕ 링크 등록"}</button><button class="ic-btn" data-act="del">🗑️</button></div></div></div>
      <label data-label="구매가 (총 결제금액)"><input type="number" min="0" step="any" data-f="price" value="${r.price || ""}" placeholder="0" /><em>원</em></label>
      <label data-label="구매 개수"><input type="number" min="0" step="any" data-f="buy_count" value="${r.buy_count ?? 1}" /><select data-f="buy_unit" class="ic-bu" aria-label="구매 단위">${BUY_UNITS.map((u) => `<option${u === buyUnit(r) ? " selected" : ""}>${u}</option>`).join("")}</select></label>
      <label data-label="구매 1개당 내용량"><input type="number" min="0" step="any" data-f="per_qty" value="${r.per_qty ?? 1}" /><select data-f="unit">${UNITS.map((u) => `<option${u === (r.unit || "개") ? " selected" : ""}>${u}</option>`).join("")}</select></label>
      <div class="ic-out" data-label="총 구매량">${c ? `<b>${num(c.totalShown)}</b> ${esc(c.unitShown)}` : "—"}</div>
      <div class="ic-out" data-label="구매 1개당 원가 (박스·봉지)">${c ? `<b>${won(c.perBuy)}</b>` : "—"}</div>
      <div class="ic-out main" data-label="개당 원가">${c ? `<b>${won(c.perUnit)}</b><small>/ ${esc(c.unit)}</small>` : '<span class="muted">가격을 입력하세요</span>'}</div>
      <div class="ic-auto" data-label="자동 계산"><button class="btn small" data-act="auto"${r.link ? "" : " disabled title='링크를 먼저 등록하세요'"}>${Number(r.price) > 0 ? "🔄 갱신" : "🔍 자동 계산"}</button>${r.auto_at ? `<div class="muted ic-at">${esc(new Date(r.auto_at).toLocaleDateString("ko-KR"))} 갱신</div>` : ""}${lockHtml(r)}${histHtml(r)}</div>
    </div>`;
  }

  function vendors() {
    const set = [...new Set(rows.map((r) => r.vendor || "미지정"))];
    return set.sort((x, y) => { const i = ORDER.indexOf(x), j = ORDER.indexOf(y); if (x === "미지정") return 1; if (y === "미지정") return -1; return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || x.localeCompare(y, "ko"); });
  }
  function render() {
    if (!$("#ic-list")) return;
    const q = $("#ic-search").value.trim().toLowerCase();
    const vl = vendors();
    if (vtab && !vl.includes(vtab)) vtab = "";
    const base = rows.filter((r) => (!q || window.StockData.qMatch((r.name + " " + (r.category || "") + " " + (r.vendor || "")).toLowerCase(), q)) && passFilter(r));
    const list = base.filter((r) => !vtab || (r.vendor || "미지정") === vtab);
    const done = rows.filter(calc).length;
    $("#ic-stats").innerHTML = `<div class="sstat a"><div class="t">등록한 재료</div><div class="v">${rows.length}<small>종</small></div><div class="d">원가 계산기에 있는 상품</div></div>
      <div class="sstat b"><div class="t">계산 완료</div><div class="v">${done}<small>종</small></div><div class="d">구매가·개수·내용량이 모두 입력됨</div></div>
      <div class="sstat c"><div class="t">가격 미입력</div><div class="v">${rows.length - done}<small>종</small></div><div class="d">구매가를 입력해 주세요</div></div>`;
    const ck = $('#ic-filter [data-f="check"]'); if (ck) ck.textContent = `⚠️ 확인 필요 ${rows.filter(needCheck).length}`;
    const have = new Set(rows.map((r) => r.product_id).filter(Boolean));
    $("#ic-pick").innerHTML = '<option value="">재고 품목에서 선택…</option>' + prods.filter((p) => !have.has(p.id)).map((p) => `<option value="${p.id}">${esc(p.name)}${p.vendor ? " (" + esc(p.vendor) + ")" : ""}</option>`).join("");
    // 업체 책갈피 (쿠팡 / 네이버 / 빅푸드 …)
    const cnt = (v) => base.filter((r) => (r.vendor || "미지정") === v).length;
    $("#ic-vendors").innerHTML = `<button class="vtab${vtab ? "" : " is-active"}" data-vt="" style="--vc:#5b2a86">전체 <span class="vt-n">${base.length}</span></button>` + vl.map((v, i) => `<button class="vtab${vtab === v ? " is-active" : ""}" data-vt="${esc(v)}" style="--vc:${VCOL[i % VCOL.length]}">${i + 1}. ${esc(v)} <span class="vt-n">${cnt(v)}</span></button>`).join("") + `<button class="vtab ic-sumall${sumAll ? " is-active" : ""}" data-sumall="1" style="--vc:#e07b1f">${sumAll ? "📋 전체 자세히 보기" : "🖼️ 전체 요약 보기"}</button>`;
    if (!list.length) { $("#ic-list").innerHTML = '<p class="muted" style="padding:16px">표시할 재료가 없습니다.</p>'; return; }
    // 업체별로 크게 묶어서 보여줍니다 (쿠팡 → 네이버 → 빅푸드 …)
    const groups = vl.map((v, i) => ({ v, i, items: list.filter((r) => (r.vendor || "미지정") === v) })).filter((g) => g.items.length);
    $("#ic-list").innerHTML = groups.map((g) => `<section class="ic-group" style="--vc:${VCOL[g.i % VCOL.length]}"><div class="ic-ghead"><span class="vg-no">${g.i + 1}</span><h3>${esc(g.v)}</h3><span class="vg-cnt">${g.items.length}개</span><button class="btn small ic-gsum${sumAll || sumV.has(g.v) ? " on" : ""}" data-sumv="${esc(g.v)}">${sumAll || sumV.has(g.v) ? "📋 자세히 보기" : "🖼️ 요약 보기"}</button><button class="btn small ic-gauto" data-gauto="${esc(g.v)}" data-gm="new">🤖 ${esc(g.v)} 자동 계산</button><button class="btn small ic-gref" data-gauto="${esc(g.v)}" data-gm="refresh">🔄 갱신</button></div>${sumAll || sumV.has(g.v) ? `<div class="ic-sgrid">${g.items.map(sumCard).join("")}</div>` : g.items.map(rowHtml).join("")}</section>`).join("");
  }

  function say(t) { $("#ic-saved").textContent = t; }

  async function save(id, patch) {
    try { await Store.update(T, id, Object.assign({ updated_at: new Date().toISOString() }, patch)); say("💾 저장됨 " + new Date().toLocaleTimeString("ko-KR")); }
    catch (e) { say("저장 실패: " + e.message); }
  }

  // 입력 즉시 계산(화면 갱신 없이 해당 줄만), 잠시 뒤 저장
  $("#ic-list").addEventListener("input", (e) => {
    const f = e.target.dataset.f, rowEl = e.target.closest(".ic-row"); if (!f || !rowEl) return;
    const r = rows.find((x) => x.id === rowEl.dataset.id);
    if (f === "buy_unit") { r.buy_unit = e.target.value; save(r.id, { buy_unit: r.buy_unit }); return; } // 이름표만 바꿈: 수량 잠금과 무관
    r[f] = f === "unit" ? e.target.value : e.target.value === "" ? null : Number(e.target.value);
    const tmp = document.createElement("div"); tmp.innerHTML = rowHtml(r);
    const n = tmp.firstElementChild;
    rowEl.querySelectorAll(".ic-out").forEach((o, i) => (o.innerHTML = n.querySelectorAll(".ic-out")[i].innerHTML));
    rowEl.classList.toggle("todo", !calc(r));
    if (f !== "price") { // 수량을 직접 고쳤으면 확인한 것으로 보고 잠급니다
      r.qty_locked = true; r.auto_note = "확인함";
      const lk = rowEl.querySelector(".ic-lock"); if (lk) lk.outerHTML = lockHtml(r);
    }
    clearTimeout(timers[r.id]); timers[r.id] = setTimeout(() => save(r.id, Object.assign({ price: r.price || 0, buy_count: r.buy_count ?? 1, per_qty: r.per_qty ?? 1, unit: r.unit || "개" }, r.qty_locked ? { qty_locked: true, auto_note: "확인함" } : {})), 600);
    if (f === "unit") { clearTimeout(timers["rd" + r.id]); timers["rd" + r.id] = setTimeout(render, 700); }
  });
  $("#ic-list").addEventListener("click", async (e) => {
    const act = e.target.dataset.act, rowEl = e.target.closest(".ic-row"); if (!act || !rowEl) return;
    const r = rows.find((x) => x.id === rowEl.dataset.id);
    if (act === "link") {
      const v = prompt(`'${r.name}' 상품 링크`, r.link || ""); if (v === null) return;
      r.link = v.trim(); await save(r.id, { link: r.link });
      if (r.product_id) await Store.update("products", r.product_id, { link: r.link }).catch(() => {});
      render();
    }
    if (act === "auto") { return startPrice([r]); }
    if (act === "lock" || act === "unlock") {
      const on = act === "lock";
      clearTimeout(timers[r.id]);
      r.qty_locked = on; r.auto_note = on ? "확인함" : "추정(확인 해제) — 확인하세요";
      await save(r.id, { qty_locked: on, auto_note: r.auto_note, price: r.price || 0, buy_count: r.buy_count ?? 1, per_qty: r.per_qty ?? 1, unit: r.unit || "개" });
      render(); return;
    }
    if (act === "applyhist") { const h = hist.get(r.product_id); if (!h) return; r.price = Number(h.price); await save(r.id, { price: r.price }); say("실제 결제 금액으로 바꿨습니다. (구매 1개당 금액이 맞는지 확인하세요)"); render(); return; }
    if (act === "del") { if (!confirm(`'${r.name}'을(를) 원가 계산기에서 뺄까요? (재고 품목은 그대로 둡니다)`)) return; await Store.remove(T, r.id); rows = rows.filter((x) => x.id !== r.id); render(); }
  });

  async function addRow(o) {
    try { const row = await Store.insert(T, o); rows.push(row); rows.sort((a, b) => a.name.localeCompare(b.name, "ko")); render(); say("✅ 추가했습니다"); }
    catch (e) { $("#ic-msg").textContent = "추가 실패: " + e.message; }
  }
  $("#ic-add").addEventListener("click", async () => {
    const pid = $("#ic-pick").value, name = $("#ic-name").value.trim(), link = $("#ic-link").value.trim();
    if (pid) {
      const p = prods.find((x) => x.id === pid);
      await addRow({ product_id: p.id, name: p.name, category: p.cat || "", vendor: p.vendor || "", link: link || p.link || "", unit: p.unit || "개" });
    } else if (name) await addRow({ name, link });
    else return ($("#ic-msg").textContent = "재고 품목을 고르거나 상품명을 입력해 주세요.");
    $("#ic-name").value = ""; $("#ic-link").value = ""; $("#ic-msg").textContent = "";
  });
  async function importMissing(auto) {
    await load();
    const have = new Set(rows.map((r) => r.product_id).filter(Boolean));
    const add = prods.filter((p) => !have.has(p.id)).map((p) => ({ product_id: p.id, name: p.name, category: p.cat || "", vendor: p.vendor || "", link: p.link || "", unit: p.unit || "개" }));
    if (!add.length) { if (!auto) $("#ic-msg").textContent = "재고 품목이 모두 이미 들어 있습니다. (새 품목 없음)"; return 0; }
    if (!auto && !confirm(`재고 품목 ${add.length}개를 원가 계산기에 추가할까요?`)) return 0;
    for (let i = 0; i < add.length; i += 100) { const { error } = await Store.client().from(T).insert(add.slice(i, i + 100)); if (error) throw error; }
    await load(); render(); $("#ic-msg").textContent = `재고 품목 ${add.length}개를 가져왔습니다. 이제 구매가·개수·내용량만 입력하면 원가가 자동 계산됩니다.`;
    return add.length;
  }
  $("#ic-import").addEventListener("click", async () => { try { await importMissing(false); } catch (e) { $("#ic-msg").textContent = "가져오기 실패: " + e.message; } });
  $("#ic-import-old").addEventListener("click", async () => {
    const have = new Set(rows.map((r) => r.product_id).filter(Boolean));
    const add = prods.filter((p) => !have.has(p.id)).map((p) => ({ product_id: p.id, name: p.name, category: p.cat || "", vendor: p.vendor || "", link: p.link || "", unit: p.unit || "개" }));
    if (!add.length) return ($("#ic-msg").textContent = "가져올 새 품목이 없습니다.");
    if (!confirm(`재고 품목 ${add.length}개를 원가 계산기에 추가할까요?`)) return;
    try { for (let i = 0; i < add.length; i += 100) { const { error } = await Store.client().from(T).insert(add.slice(i, i + 100)); if (error) throw error; } await load(); render(); $("#ic-msg").textContent = `${add.length}개를 가져왔습니다. 이제 구매가만 입력하면 됩니다.`; }
    catch (e) { $("#ic-msg").textContent = "가져오기 실패: " + e.message; }
  });
  const bulk = (mode, list, label) => { const n = list.filter((r) => r.link && (mode === "new" ? !(Number(r.price) > 0) : Number(r.price) > 0)).length; if (!n) return say2(mode === "new" ? "자동 계산할 재료가 없습니다. (링크가 없거나 이미 가격이 등록됨)" : "갱신할 재료가 없습니다. (가격이 등록된 재료가 없음)"); if (confirm(`${label} ${n}개의 가격을 ${mode === "new" ? "읽을까요? (이미 가격이 있는 재료는 건너뜁니다)" : "다시 읽어 갱신할까요?"}`)) startPrice(list, mode); };
  $("#ic-auto-all").addEventListener("click", () => bulk("new", rows, "전체"));
  $("#ic-refresh-all").addEventListener("click", () => bulk("refresh", rows, "등록된"));
  $("#ic-pclose").addEventListener("click", () => { $("#ic-prog").hidden = true; dismissed = pBatch; });
  $("#ic-pstop").addEventListener("click", async () => { post({ type: "price-stop" }); if (pBatch) await Store.client().from("price_jobs").update({ status: "failed", note: "중지됨" }).eq("batch_id", pBatch).eq("status", "pending"); });
  $("#ic-vendors").addEventListener("click", (e) => { const sa = e.target.closest("[data-sumall]"); if (sa) { sumAll = !sumAll; localStorage.setItem("pcb_ic_sumall", sumAll ? "1" : "0"); return render(); } const b = e.target.closest("[data-vt]"); if (!b) return; vtab = b.dataset.vt; render(); });
  $("#ic-list").addEventListener("click", (e) => { const sv = e.target.closest("[data-sumv]"); if (sv) { const v = sv.dataset.sumv; if (sumAll) { sumAll = false; localStorage.setItem("pcb_ic_sumall", "0"); rows.forEach((r) => sumV.add(r.vendor || "미지정")); } sumV.has(v) ? sumV.delete(v) : sumV.add(v); localStorage.setItem("pcb_ic_sumv", JSON.stringify([...sumV])); return render(); } const b = e.target.closest("[data-gauto]"); if (!b) return; const v = b.dataset.gauto; bulk(b.dataset.gm, rows.filter((r) => (r.vendor || "미지정") === v), v); });
  $("#ic-search").addEventListener("input", render);
  document.querySelector('.tab[data-tab="ingcost"]').addEventListener("click", () => window.IngCostModule.render());
  window.LazyTab && window.LazyTab("ingcost", () => window.IngCostModule.render());
  $("#ic-filter").addEventListener("click", (e) => { const f = e.target.dataset.f; if (!f) return; filter = f; $$("#ic-filter .chip").forEach((c) => c.classList.toggle("is-active", c.dataset.f === f)); render(); });

  window.IngCostModule = { render: async () => { try { await load(); if (!rows.length && prods.length) await importMissing(true); else render(); } catch (e) { $("#ic-msg").textContent = "불러오기 실패: " + e.message; } } };
})();
