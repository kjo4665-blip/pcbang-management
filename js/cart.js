// 자동 담기: 부족 재고 중 링크가 있는 상품을 구매처별로 담기 작업(cart_jobs)으로 만듭니다.
// 실제 장바구니 담기는 로그인된 PC 크롬에서 Claude가 작업을 읽어 실행하고, 결과(담음/품절/실패)를 여기에 기록합니다.
(function () {
  const { $, esc } = window.UI;
  const ST = { pending: "⏳ 대기", added: "✅ 담음", soldout: "🚫 품절", failed: "⚠️ 실패", skipped: "⏭️ 건너뜀" };
  let vendor = "", batch = null, rows = [], extReady = false, timer = null;
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.src !== "pcb-ext") return;
    if (e.data.type === "ready") extReady = true;
    if (e.data.type === "progress" || e.data.type === "done") refresh();
    if (e.data.type === "error") { $("#cart-text").textContent = "확장 프로그램 오류: " + e.data.note; }
  });
  const ping = () => window.postMessage({ src: "pcb-app", type: "ping" }, location.origin);
  async function startExt() {
    extReady = false; ping(); await new Promise((r) => setTimeout(r, 700));
    if (!extReady) {
      $("#cart-text").textContent = `작업 ${rows.length}건이 만들어졌지만, 이 크롬에 '팝콘 PC CAFE 자동 담기' 확장 프로그램이 연결되어 있지 않습니다. 확장 프로그램을 설치한 뒤 이 화면을 새로고침하고 ▶ 담기 시작을 누르세요.`;
      return false;
    }
    const { data } = await Store.client().auth.getSession(); const ses = data.session;
    window.postMessage({ src: "pcb-app", type: "cart-start", batch, access: ses.access_token, refresh: ses.refresh_token }, location.origin);
    return true;
  }

  const lowItems = () => (window.StockChange ? window.StockChange.products() : []).filter((p) => Number(p.min_qty) > 0 && Number(p.qty) <= Number(p.min_qty));

  function candidates() {
    return lowItems().filter((p) => (p.vendor || "") === vendor);
  }

  function renderPrep() {
    const c = candidates(), ok = c.filter((p) => p.link), noLink = c.filter((p) => !p.link);
    $("#cart-text").textContent = ok.length
      ? `${vendor}에서 부족한 ${c.length}개 중 링크가 있는 ${ok.length}개를 장바구니에 담습니다. 수량은 등록한 링크 그대로(기본 1세트)이며, 품절이면 건너뛰고 표시합니다. 결제는 하지 않습니다.`
      : `${vendor}에서 담을 부족 상품이 없습니다.`;
    $("#cart-list").innerHTML = ok.map((p) => `<li class="prod"><label><input type="checkbox" checked data-cp="${p.id}" /> <b>${esc(p.name)}</b> <span class="muted">현재 ${p.qty} / 최소 ${p.min_qty}</span></label>
      <span class="prod-actions">수량 <input type="number" min="1" value="1" data-cq="${p.id}" style="max-width:70px" /></span></li>`).join("")
      + (noLink.length ? `<li class="muted">링크가 없어 제외: ${noLink.map((p) => esc(p.name)).join(", ")}</li>` : "");
    $("#cart-make").hidden = !ok.length; $("#cart-refresh").hidden = true;
  }

  function renderJobs() {
    $("#cart-text").textContent = `담기 작업 ${rows.length}건: 담음 ${rows.filter((r) => r.status === "added").length} · 품절 ${rows.filter((r) => r.status === "soldout").length} · 실패 ${rows.filter((r) => r.status === "failed").length} · 대기 ${rows.filter((r) => r.status === "pending").length}. 작업이 만들어졌습니다. 확장 프로그램이 새 탭을 열어 차례로 담습니다 (결제는 하지 않습니다).`;
    $("#cart-list").innerHTML = rows.map((r) => `<li class="prod"><span><b>${esc(r.product_name)}</b> <span class="muted">× ${r.qty}${r.note ? " · " + esc(r.note) : ""}</span></span><span class="badge ${r.status === "added" ? "ok" : r.status === "pending" ? "" : "low"}">${ST[r.status] || r.status}</span></li>`).join("");
    $("#cart-make").hidden = true; $("#cart-refresh").hidden = false;
    $("#cart-start").hidden = !rows.some((r) => r.status === "pending");
  }

  async function refresh() {
    const { data, error } = await Store.client().from("cart_jobs").select("*").eq("batch_id", batch).order("created_at");
    if (error) { $("#cart-text").textContent = "상태를 불러오지 못했습니다: " + error.message; return; }
    rows = data; renderJobs();
  }

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-cart]"); if (!b) return;
    vendor = b.dataset.cart; batch = null; rows = [];
    if (window.StockChange) await window.StockChange.reload();
    $("#cart-title").textContent = `🛒 ${vendor} 자동 담기`;
    renderPrep(); $("#cart-dialog").showModal();
  });
  $("#cart-close").addEventListener("click", () => { clearInterval(timer); $("#cart-dialog").close(); });
  $("#cart-start").addEventListener("click", startExt);
  $("#cart-stop").addEventListener("click", () => { window.postMessage({ src: "pcb-app", type: "cart-stop" }, location.origin); $("#cart-text").textContent = "중지를 요청했습니다. 진행 중인 상품까지만 처리하고 멈춥니다."; });
  $("#cart-refresh").addEventListener("click", refresh);
  $("#cart-make").addEventListener("click", async () => {
    const picks = [...document.querySelectorAll("[data-cp]:checked")].map((i) => i.dataset.cp);
    if (!picks.length) return ($("#cart-text").textContent = "담을 상품을 선택해 주세요.");
    batch = crypto.randomUUID();
    const prods = window.StockChange.products();
    const payload = picks.map((id) => {
      const p = prods.find((x) => x.id === id);
      return { batch_id: batch, vendor, product_id: p.id, product_name: p.name, link: p.link, qty: Math.max(1, Number(document.querySelector(`[data-cq="${id}"]`).value) || 1), status: "pending" };
    });
    const { error } = await Store.client().from("cart_jobs").insert(payload);
    if (error) return ($("#cart-text").textContent = "작업 생성 실패: " + error.message);
    await refresh();
    clearInterval(timer); timer = setInterval(() => { if ($("#cart-dialog").open && batch) refresh(); }, 4000);
    startExt();
  });
})();
