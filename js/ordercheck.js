// 주문내역으로 결제 확인: 확장 프로그램이 쿠팡·네이버·빅푸드 주문내역을 읽어 오면, 우리 주문과 맞춰서 결제 완료로 넘깁니다 (읽기만 함)
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const post = (m) => window.postMessage(Object.assign({ src: "pcb-app" }, m), location.origin);
  let extReady = false, timer = null, batch = null;
  window.addEventListener("message", (e) => { if (e.source === window && e.data && e.data.src === "pcb-ext" && e.data.type === "ready") extReady = true; });
  const VN = { coupang: "쿠팡", naver: "네이버", bigfood: "빅푸드" };
  const vkey = (v) => /쿠팡/.test(v || "") ? "coupang" : /네이버|naver|스마트스토어/i.test(v || "") ? "naver" : /빅푸드|백운|100woon/.test(v || "") ? "bigfood" : "";
  const norm = (s) => String(s || "").toLowerCase().replace(/[\s\[\]()\-_,./·*~!+]/g, "");
  const nameHit = (pname, iname) => {
    const a = norm(pname), b = norm(iname); if (!a || !b) return false;
    if (b.includes(a)) return true;
    const toks = String(pname).split(/[\s/]+/).map(norm).filter((t) => t.length >= 2);
    return toks.length >= 2 && toks.every((t) => b.includes(t));
  };
  async function sendSession() { const { data } = await Store.client().auth.getSession(); const s = data.session; if (s) post({ type: "session", access: s.access_token, refresh: s.refresh_token, exp: (s.expires_at || 0) * 1000 }); }
  const say = (t) => { const el = $("#oc-text"); if (el) el.textContent = t; };

  async function start() {
    const btn = $("#oc-btn"); btn.disabled = true; $("#oc-review").innerHTML = "";
    try {
      batch = crypto.randomUUID();
      const { error } = await Store.client().from("order_scans").insert(["coupang", "naver", "bigfood"].map((v) => ({ batch_id: batch, vendor: v })));
      if (error) throw error;
      post({ type: "ping" }); await new Promise((r) => setTimeout(r, 500));
      if (extReady) { await sendSession(); post({ type: "order-start" }); } else say("켜져 있는 PC 크롬의 확장 프로그램이 30초 안에 이어받습니다…");
      $("#oc-log").hidden = false; clearInterval(timer); const t0 = Date.now();
      const tick = async () => {
        const { data } = await Store.client().from("order_scans").select("vendor,status,note,log,result").eq("batch_id", batch).order("created_at");
        if (!data) return;
        const done = data.filter((x) => ["done", "failed"].includes(x.status)).length;
        say(`${done}/${data.length} 완료 · ` + data.map((x) => `${VN[x.vendor]} ${x.status === "done" ? "✅" : x.status === "failed" ? "⚠️" : x.status === "running" ? "🔄" : "⏳"}`).join("  "));
        $("#oc-log").textContent = data.map((x) => `[${VN[x.vendor]}] ${x.status === "pending" ? "대기 중" : (x.log || x.note || "").split("\n").slice(-4).join("\n  ")}`).join("\n");
        if (done === data.length || Date.now() - t0 > 6 * 60000) { clearInterval(timer); btn.disabled = false; review(data); }
        else if (Date.now() - t0 > 40000 && done === 0 && data.every((x) => x.status === "pending")) say("⚠️ 40초째 시작 안 됨 — PC가 켜져 있고 크롬에 확장 프로그램(1.7.0)이 있는지 확인하세요");
      };
      await tick(); timer = setInterval(tick, 2000);
    } catch (e) { say("시작 실패: " + (e.message || e)); btn.disabled = false; }
  }

  function review(scans) {
    const { cache, orders } = window.StockData.get();
    const pmap = new Map(cache.map((p) => [p.id, p]));
    const items = []; const fails = [];
    scans.forEach((s) => { if (s.status === "done" && s.result) (s.result.items || []).forEach((it, i) => items.push(Object.assign({ vendor: s.vendor, uid: s.vendor + i }, it))); else fails.push(s); });
    const pend = orders.filter((o) => !o.cancelled && Number(o.amount) > Number(o.received_qty || 0)).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    const used = new Set(), rows = [], miss = [];
    pend.forEach((o) => {
      const p = pmap.get(o.product_id); if (!p) return;
      const vk = vkey(p.vendor || o.supplier), d0 = new Date(new Date(o.created_at).getTime() - 24 * 3600 * 1000).toISOString().slice(0, 10);
      const cand = items.filter((it) => !used.has(it.uid) && (!vk || it.vendor === vk) && (!it.date || it.date >= d0) && nameHit(p.name, it.name)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      if (cand.length) { used.add(cand[0].uid); rows.push({ o, p, it: cand[0] }); } else miss.push({ o, p });
    });
    const unpaid = rows.filter((r) => !r.o.paid), paid = rows.filter((r) => r.o.paid);
    const missUnpaid = miss.filter((m) => !m.o.paid);
    let html = "";
    if (fails.length) html += `<div class="oc-warn">${fails.map((f) => `⚠️ <b>${VN[f.vendor]}</b>: ${esc(f.note || "읽지 못했습니다")}${f.status === "done" ? "" : ""}`).join("<br>")}</div>`;
    scans.filter((s) => s.status === "done" && !(s.result.items || []).length).forEach((s) => { html += `<div class="oc-warn">ℹ️ <b>${VN[s.vendor]}</b>: 주문내역에서 상품을 읽지 못했습니다. (화면 구조 확인 필요) ${s.result.sample ? `<details><summary>읽은 내용</summary><pre class="cart-log">${esc(s.result.sample)}</pre></details>` : ""}</div>`; });
    html += `<h3>💳 결제 전 → 결제 완료로 넘길 주문 (${unpaid.length}건)</h3>`;
    html += unpaid.length ? `<ul class="list">${unpaid.map((r, i) => {
      const ok = r.it.paid !== false, qtyOk = !r.it.qty || Number(r.it.qty) === Number(r.o.amount);
      return `<li class="prod"><label class="oc-row"><input type="checkbox" data-oc="${r.o.id}" ${ok ? "checked" : ""} /> <span><b>${esc(r.p.name)}</b> <span class="muted">${VN[r.it.vendor]} · 주문 ${r.o.amount}${esc(r.o.unit || "")} ↔ 확인 ${r.it.qty}개${qtyOk ? "" : " ⚠️수량 다름"} · ${esc(r.it.date || "")} · <b>${esc(r.it.status || "")}</b>${ok ? "" : " (아직 결제 전)"}</span><br><span class="muted oc-nm">${esc(r.it.name)}</span></span></label></li>`;
    }).join("")}</ul><button id="oc-apply" class="btn primary">✅ 선택한 주문을 결제 완료로 넘기기</button>` : `<p class="muted">주문내역에서 일치하는 결제 건을 찾지 못했습니다.</p>`;
    if (missUnpaid.length) html += `<details><summary class="muted">못 찾은 주문 ${missUnpaid.length}건 (아직 결제 안 했거나 이름이 다를 수 있음)</summary><ul class="list">${missUnpaid.map((m) => `<li class="muted">${esc(m.p.name)} · 주문 ${m.o.amount}${esc(m.o.unit || "")} · ${esc(m.p.vendor || "")}</li>`).join("")}</ul></details>`;
    if (paid.length) html += `<h3>📬 결제 완료 주문의 배송 상태</h3><ul class="list">${paid.map((r) => `<li class="prod"><span><b>${esc(r.p.name)}</b> <span class="muted">${VN[r.it.vendor]} · ${esc(r.it.date || "")}</span></span><span class="oc-st ${/배송완료/.test(r.it.status) ? "done" : ""}">${esc(r.it.status || "")}</span></li>`).join("")}</ul>`;
    $("#oc-review").innerHTML = html;
    const ap = $("#oc-apply");
    if (ap) ap.addEventListener("click", async () => {
      const ids = [...document.querySelectorAll("[data-oc]:checked")].map((c) => c.dataset.oc);
      if (!ids.length) return say("선택된 주문이 없습니다.");
      ap.disabled = true;
      try { for (const id of ids) await Store.update("orders", id, { paid: true }); say(`✅ ${ids.length}건을 결제 완료로 넘겼습니다.`); $("#oc-review").innerHTML = ""; await window.StockData.reload(); }
      catch (e) { say("처리 실패: " + e.message); ap.disabled = false; }
    });
  }
  document.addEventListener("click", (e) => { if (e.target.closest("#oc-btn")) start(); });
})();
