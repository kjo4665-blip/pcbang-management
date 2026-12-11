// 주문내역 확인(팝업): 확장 프로그램이 쿠팡·네이버·빅푸드 주문내역을 읽어 오면, 우리 주문과 맞춰서 결제 완료로 넘깁니다 (읽기만 함)
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = window.Common.esc;
  const post = (m) => window.postMessage(Object.assign({ src: "pcb-app" }, m), location.origin);
  let extReady = false, timer = null, days = 3, tab = "all", mode = "all"; // mode: paid(결제완료/입고확인 메뉴) · unpaid(결제 전 메뉴) · all
  const scan = {}; // vendor -> { status, note, log, items, at, days, sample }
  window.addEventListener("message", (e) => { if (e.source === window && e.data && e.data.src === "pcb-ext" && e.data.type === "ready") extReady = true; });
  const VN = { coupang: "쿠팡", naver: "네이버", bigfood: "빅푸드" }, VL = ["coupang", "naver", "bigfood"];
  const vkey = (v) => /쿠팡/.test(v || "") ? "coupang" : /네이버|naver|스마트스토어/i.test(v || "") ? "naver" : /빅푸드|백운|100woon/.test(v || "") ? "bigfood" : "";
  const norm = (s) => String(s || "").toLowerCase().replace(/[\s\[\]()\-_,./·*~!+]/g, "");
  const nameHit = (pname, iname) => {
    const a = norm(pname), b = norm(iname); if (!a || !b) return false;
    if (b.includes(a)) return true;
    const toks = String(pname).split(/[\s/]+/).map(norm).filter((t) => t.length >= 2);
    return toks.length >= 2 && toks.every((t) => b.includes(t));
  };
  async function sendSession() { const { data } = await Store.client().auth.getSession(); const s = data.session; if (s) post({ type: "session", access: s.access_token, refresh: s.refresh_token, exp: (s.expires_at || 0) * 1000 }); }

  function ensureDlg() {
    let d = $("#oc-dlg"); if (d) return d;
    d = document.createElement("div"); d.id = "oc-dlg"; d.className = "oc-dlg"; d.hidden = true;
    d.innerHTML = `<div class="oc-box"><div class="oc-head"><h2>🔎 주문내역 확인</h2><button class="btn small" id="oc-x">닫기 ✕</button></div>
      <div class="oc-ctl"><span class="muted">읽을 기간</span><span class="chips" id="oc-days">${[[0, "오늘"], [1, "1일 전부터"], [2, "2일 전부터"], [3, "3일 전부터"], [7, "7일 전부터"]].map(([n, t]) => `<button class="chip${n === 3 ? " is-active" : ""}" data-d="${n}">${t}</button>`).join("")}</span><label class="oc-cal">📅 날짜 선택 <input type="date" id="oc-date"></label><span class="muted" id="oc-range"></span></div>
      <p class="oc-warn" id="oc-lw" hidden>⚠️ 기간을 길게 잡으면 업체(특히 쿠팡)가 접속을 막을 수 있어요. 필요한 만큼만 고르세요.</p>
      <p class="muted" id="oc-hint">① 읽을 기간을 고르고 ② 아래에서 시작할 업체 버튼을 누르세요.</p>
      <div class="oc-ctl"><button class="btn primary" data-go="all">🔎 전체 확인</button>${VL.map((v) => `<button class="btn" data-go="${v}">${VN[v]}만</button>`).join("")}<span id="oc-text" class="muted"></span></div>
      <pre id="oc-log" class="cart-log" hidden></pre>
      <div class="chips oc-tabs" id="oc-tabs"></div>
      <div id="oc-body"></div></div>`;
    document.body.appendChild(d);
    $("#oc-x", d).addEventListener("click", () => (d.hidden = true));
    d.addEventListener("click", (e) => { if (e.target === d) d.hidden = true; });
    $("#oc-days", d).addEventListener("click", (e) => { const b = e.target.closest("[data-d]"); if (!b) return; days = Number(b.dataset.d); [...$("#oc-days", d).children].forEach((c) => c.classList.toggle("is-active", c === b)); $("#oc-date", d).value = ""; rangeInfo(); });
    const dt = $("#oc-date", d); const iso = (x) => x.toLocaleDateString("sv-SE");
    dt.max = iso(new Date()); dt.min = iso(new Date(Date.now() - 30 * 86400000));
    dt.addEventListener("change", () => {
      if (!dt.value) return rangeInfo();
      const n = Math.round((new Date(iso(new Date())) - new Date(dt.value)) / 86400000);
      days = Math.max(0, Math.min(30, n)); [...$("#oc-days", d).children].forEach((c) => c.classList.remove("is-active")); rangeInfo();
    });
    $("#oc-tabs", d).addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (b) { tab = b.dataset.t; draw(); } });
    d.addEventListener("click", (e) => { const g = e.target.closest("[data-go]"); if (g) start(g.dataset.go === "all" ? VL : [g.dataset.go]); });
    return d;
  }
  function rangeInfo() {
    const r = $("#oc-range"), w = $("#oc-lw"); if (!r) return;
    const from = new Date(Date.now() - days * 86400000).toLocaleDateString("sv-SE");
    r.textContent = `→ ${from} ~ 오늘 읽음`; if (w) w.hidden = days < 7;
  }
  const say = (t) => { const el = $("#oc-text"); if (el) el.textContent = t; };

  async function start(vendors) {
    const d = ensureDlg(); d.querySelectorAll("[data-go]").forEach((b) => (b.disabled = true));
    try {
      const batch = crypto.randomUUID();
      const { error } = await Store.client().from("order_scans").insert(vendors.map((v) => ({ batch_id: batch, vendor: v, note: "days=" + days })));
      if (error) throw error;
      vendors.forEach((v) => (scan[v] = { status: "pending", note: "대기 중", log: "" }));
      post({ type: "ping" }); await new Promise((r) => setTimeout(r, 500));
      if (extReady) { await sendSession(); post({ type: "order-start" }); } else say("켜져 있는 PC 크롬의 확장 프로그램이 30초 안에 이어받습니다…");
      $("#oc-log").hidden = false; clearInterval(timer); const t0 = Date.now();
      const tick = async () => {
        const { data } = await Store.client().from("order_scans").select("vendor,status,note,log,result").eq("batch_id", batch).order("created_at");
        if (!data) return;
        data.forEach((x) => { scan[x.vendor] = { status: x.status, note: x.note, log: x.log || "", items: x.result ? x.result.items || [] : (scan[x.vendor] || {}).items, sample: x.result ? x.result.sample : "", at: x.result ? x.result.at : "", days }; });
        const done = data.filter((x) => ["done", "failed"].includes(x.status)).length;
        say(`${done}/${data.length} 완료 · ` + data.map((x) => `${VN[x.vendor]} ${x.status === "done" ? "✅" : x.status === "failed" ? "⚠️" : x.status === "running" ? "🔄" : "⏳"}`).join("  "));
        $("#oc-log").textContent = data.map((x) => `[${VN[x.vendor]}] ${x.status === "pending" ? "대기 중" : (x.log || x.note || "").split("\n").slice(-4).join("\n  ")}`).join("\n");
        draw();
        if (done === data.length || Date.now() - t0 > 6 * 60000) { clearInterval(timer); d.querySelectorAll("[data-go]").forEach((b) => (b.disabled = false)); }
        else if (Date.now() - t0 > 40000 && done === 0 && data.every((x) => x.status === "pending")) say("⚠️ 40초째 시작 안 됨 — PC가 켜져 있고 크롬에 확장 프로그램(1.7.1)이 있는지 확인하세요");
      };
      await tick(); timer = setInterval(tick, 2000);
    } catch (e) { say("시작 실패: " + (e.message || e)); d.querySelectorAll("[data-go]").forEach((b) => (b.disabled = false)); }
  }

  function match() {
    const { cache, orders } = window.StockData.get();
    const pmap = new Map(cache.map((p) => [p.id, p]));
    const items = []; VL.forEach((v) => ((scan[v] && scan[v].items) || []).forEach((it, i) => items.push(Object.assign({ vendor: v, uid: v + i }, it))));
    const pend = orders.filter((o) => !o.cancelled && Number(o.amount) > Number(o.received_qty || 0) && (mode === "all" || (mode === "paid") === !!o.paid)).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    const used = new Set(), rows = [], miss = [];
    pend.forEach((o) => {
      const p = pmap.get(o.product_id); if (!p) return;
      const vk = vkey(p.vendor || o.supplier), d0 = new Date(new Date(o.created_at).getTime() - 24 * 3600 * 1000).toLocaleDateString("sv-SE");
      const cand = items.filter((it) => !used.has(it.uid) && (!vk || it.vendor === vk) && (!it.date || it.date >= d0) && nameHit(p.name, it.name)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      if (cand.length) { used.add(cand[0].uid); rows.push({ o, p, it: cand[0] }); } else miss.push({ o, p, vk });
    });
    return { rows, miss, items };
  }

  const autoBusy = new Set(); let autoDone = 0, doneBox = 0;
  function draw() {
    const d = $("#oc-dlg"); if (!d || d.hidden) return;
    if (!window.StockData) return;
    const { rows, miss, items } = match();
    // 자동 넘기기: 업체가 '결제됨'으로 확인한 주문은 선택 없이 바로 결제 완료로 바꿉니다 (입금확인중처럼 아직 결제 전인 건 상태가 바뀔 때까지 기다림)
    if (mode !== "paid") {
      const auto = rows.filter((r) => !r.o.paid && !autoBusy.has(r.o.id));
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
    $("#oc-tabs").innerHTML = [["all", "전체", rows.filter((r) => inMode(r.o)).length]].concat(VL.map((v) => [v, VN[v], cnt(v)])).map(([k, t, n]) => `<button class="chip${tab === k ? " is-active" : ""}" data-t="${k}">${t}${scan[k] ? (scan[k].status === "done" ? " ✅" : scan[k].status === "failed" ? " ⚠️" : scan[k].status ? " 🔄" : "") : ""} <b>${n}</b></button>`).join("");
    const show = (r) => tab === "all" || r.it.vendor === tab;
    const unpaid = rows.filter((r) => !r.o.paid && show(r)), paid = rows.filter((r) => r.o.paid && show(r));
    const missUnpaid = miss.filter((m) => inMode(m.o) && (tab === "all" || m.vk === tab || !m.vk));
    let html = doneBox ? `<div class="oc-done"><b>✅ 결제가 완료되어 입고확인 대기로 넘어갔습니다 (${doneBox}건)</b><p>확인 버튼을 눌러 종료해 주세요.</p><div class="row" style="gap:8px"><button class="btn primary big" data-ocdone="ok">✔ 확인</button><button class="btn big" data-ocdone="view">🔎 주문내역 확인</button></div></div>` : "";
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
        const qtyOk = !r.it.qty || Number(r.it.qty) === Number(r.o.amount);
        return `<li class="prod"><span><b>${esc(r.p.name)}</b> <span class="muted">${VN[r.it.vendor]} · 주문 ${r.o.amount}${esc(r.o.unit || "")} ↔ 확인 ${r.it.qty}개${qtyOk ? "" : " ⚠️수량 다름"} · ${esc(r.it.date || "")} · <b>${esc(r.it.status || "")}</b></span></span></li>`;
      }).join("")}</ul>` : (autoDone ? "" : `<p class="muted">넘길 결제 건이 없습니다. (위의 「전체 확인」이나 업체 버튼을 눌러 읽어 오세요)</p>`);
      if (missUnpaid.length) html += `<details><summary class="muted">못 찾은 주문 ${missUnpaid.length}건 (아직 결제 안 했거나 이름·기간이 다를 수 있음)</summary><ul class="list">${missUnpaid.map((m) => `<li class="muted">${esc(m.p.name)} · 주문 ${m.o.amount}${esc(m.o.unit || "")} · ${esc(m.p.vendor || "")}</li>`).join("")}</ul></details>`;
    }
    if (mode === "paid" && missUnpaid.length) html += `<details><summary class="muted">배송 상태를 못 찾은 주문 ${missUnpaid.length}건 (이름·기간이 다르거나 아직 주문내역에 없을 수 있음)</summary><ul class="list">${missUnpaid.map((m) => `<li class="muted">${esc(m.p.name)} · 주문 ${m.o.amount}${esc(m.o.unit || "")} · ${esc(m.p.vendor || "")}</li>`).join("")}</ul></details>`;
    const deliv = rows.filter((r) => show(r) && r.it.paid !== false && /배송완료/.test(r.it.status || ""));
    if (deliv.length) html += `<h3>📥 배송 도착 → 바로 입고 (${deliv.length}건)</h3><ul class="list">${deliv.map((r) => { const left = Number(r.o.amount) - Number(r.o.received_qty || 0); return `<li class="prod"><span><b>${esc(r.p.name)}</b> <span class="muted">${VN[r.it.vendor]} · 주문 ${r.o.amount}${esc(r.o.unit || "")} · 남은 ${left}</span></span><span class="prod-actions"><input type="number" min="1" max="${left}" value="${left}" data-rq="${r.o.id}" style="max-width:80px" /><button class="btn small primary" data-recv="${r.o.id}">📥 입고</button></span></li>`; }).join("")}</ul><button id="oc-recv-all" class="btn">📥 위 ${deliv.length}건 모두 주문 수량대로 입고</button>`;
    if (paid.length) html += `<h3>📬 결제 완료 주문의 배송 상태 (${paid.length}건)</h3><ul class="list">${paid.map((r) => `<li class="prod"><span><b>${esc(r.p.name)}</b> <span class="muted">${VN[r.it.vendor]} · ${esc(r.it.date || "")}</span></span><span class="oc-st ${/배송완료/.test(r.it.status) ? "done" : ""}">${esc(r.it.status || "")}</span></li>`).join("")}</ul>`;
    // 체크 상태 유지: 같은 목록이면 다시 그리지 않음
    const key = doneBox + "|" + html.length + "|" + unpaid.map((r) => r.o.id).join(",");
    if ($("#oc-body").dataset.k === key) return;
    $("#oc-body").dataset.k = key; $("#oc-body").innerHTML = html;
    $("#oc-body").querySelectorAll("[data-recv]").forEach((b) => b.addEventListener("click", async () => {
      const id = b.dataset.recv, n = $(`[data-rq="${id}"]`).value; b.disabled = true;
      try { const k = await window.StockData.receive(id, n); say(k ? `✅ ${k}개 입고했습니다. 재고에 더해졌어요.` : "입고 수량이 없습니다."); await window.StockData.reload(); $("#oc-body").dataset.k = ""; draw(); }
      catch (e) { say("입고 실패: " + e.message); b.disabled = false; }
    }));
    const ra = $("#oc-recv-all");
    if (ra) ra.addEventListener("click", async () => {
      const ids = [...$("#oc-body").querySelectorAll("[data-recv]")].map((b) => b.dataset.recv);
      if (!(window.OrderOpt && await window.OrderOpt.auto()) && !confirm(`배송 도착 ${ids.length}건을 주문 수량대로 모두 입고할까요? 재고 수량이 늘어납니다.`)) return;
      ra.disabled = true; let ok = 0;
      try { for (const id of ids) { const n = $(`[data-rq="${id}"]`).value; if (await window.StockData.receive(id, n, true)) ok++; } window.StockData.say(`${ok}건 입고 완료하였습니다`); say(`✅ ${ok}건 입고했습니다.`); await window.StockData.reload(); $("#oc-body").dataset.k = ""; draw(); }
      catch (e) { say("입고 실패: " + e.message); ra.disabled = false; }
    });
    const ap = $("#oc-apply");
    if (ap) ap.addEventListener("click", async () => {
      const ids = [...document.querySelectorAll("#oc-body [data-oc]:checked")].map((c) => c.dataset.oc);
      if (!ids.length) return say("선택된 주문이 없습니다.");
      ap.disabled = true;
      try { for (const id of ids) await Store.update("orders", id, { paid: true }); say(`✅ ${ids.length}건을 결제 완료로 넘겼습니다.`); await window.StockData.reload(); $("#oc-body").dataset.k = ""; draw(); }
      catch (e) { say("처리 실패: " + e.message); ap.disabled = false; }
    });
  }
  document.addEventListener("click", (e) => {
    const g = e.target.closest("[data-ocgo]"); if (!g) return;
    mode = window.StockData && window.StockData.sub && window.StockData.sub() === "paid" ? "paid" : "unpaid"; tab = "all";
    const d = ensureDlg(); d.hidden = false; $("#oc-body").dataset.k = ""; draw();
    const v = g.dataset.ocgo; if (v === "view") return;
    rangeInfo(); // 바로 시작하지 않고, 창에서 기간을 고른 뒤 시작 버튼을 누르게 합니다
    d.querySelectorAll("[data-go]").forEach((b) => b.classList.toggle("primary", b.dataset.go === v));
    const h = $("#oc-hint"); if (h) h.textContent = `① 읽을 기간을 고르고 ② ${v === "all" ? "「전체 확인」" : "「" + (VN[v] || v) + "만」"} 버튼을 누르면 시작합니다.`;
  });
  document.addEventListener("click", (e) => { if (e.target.closest("#oc-btn")) { const d = ensureDlg(); d.hidden = false; $("#oc-body").dataset.k = ""; draw(); } });
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ocdone]"); if (!b) return;
  doneBox = 0; autoDone = 0;
  const d = document.getElementById("oc-dlg"); if (d) d.hidden = true;
  const go = b.dataset.ocdone === "view";
  try { const m = document.getElementById("oc-body"); if (m) m.dataset.k = ""; } catch (er) {}
  if (go && window.StockModule) { window.StockModule.setSub("paid"); setTimeout(() => { const v = document.querySelector('[data-ocgo="view"]'); if (v) v.click(); }, 300); }
});
})();
