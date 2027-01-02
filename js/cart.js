// 자동 담기: 버튼을 누르면 곧바로 담기 작업(cart_jobs)을 만들고, PC 크롬의 확장 프로그램이 이어받아 담습니다.
// 폰에서 눌러도 같은 작업이 서버에 저장되고, 켜져 있는 PC의 확장 프로그램이 이어받습니다.
(function () {
  const { $, esc } = window.UI;
  const ST = { pending: "⏳ 대기", running: "🔄 진행 중", added: "✅ 담음", soldout: "🚫 품절", failed: "⚠️ 실패", review: "🔍 확인 필요", skipped: "⏭️ 건너뜀" };
  const DONE = ["added", "soldout", "failed", "skipped", "review"];
  let vendor = "", batch = null, rows = [], extReady = false, timer = null, startedAt = 0, noLink = [], finished = false;

  const post = (m) => window.postMessage(Object.assign({ src: "pcb-app" }, m), location.origin);
  async function sendSession() {
    const { data } = await Store.client().auth.getSession(); const s = data.session;
    if (s) post({ type: "session", access: s.access_token, refresh: s.refresh_token, exp: (s.expires_at || 0) * 1000 });
  }
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.src !== "pcb-ext") return;
    if (e.data.type === "ready") { extReady = true; sendSession(); }
    if (e.data.type === "progress" || e.data.type === "done") refresh();
    if (e.data.type === "error") { $("#cart-text").textContent = "확장 프로그램 오류: " + e.data.note; }
  });
  post({ type: "ping" });
  try { Store.client().auth.onAuthStateChange(() => setTimeout(() => post({ type: "ping" }), 300)); } catch (_) {}
  setInterval(() => post({ type: "ping" }), 20 * 60 * 1000);

  const lowItems = () => (window.StockChange ? window.StockChange.products() : []).filter((p) => Number(p.min_qty) > 0 && Number(p.qty) <= Number(p.min_qty)).filter((p) => { const f = document.getElementById("cart-force"); return (f && f.checked) || !(window.StockChange && window.StockChange.handled && window.StockChange.handled(p)); });


  // 음성 안내 + 팝업 알림 (폰·PC 공통). 음성은 버튼을 누른 순간(사용자 조작)에 한 번 열어 두어야 나중에도 재생됩니다.
  const voiceOn = () => { const el = document.getElementById("cart-voice"); return !el || el.checked; };
  function speak(t) {
    try {
      if (!voiceOn() || !("speechSynthesis" in window)) return;
      const go = () => {
        const u = new SpeechSynthesisUtterance(t); u.lang = "ko-KR"; u.rate = 1; u.volume = 1;
        const v = speechSynthesis.getVoices().find((x) => /^ko/i.test(x.lang)); if (v) u.voice = v;
        try { speechSynthesis.resume(); } catch (e) {}
        speechSynthesis.speak(u);
      };
      speechSynthesis.cancel();
      setTimeout(go, 80); // cancel 직후 바로 말하면 크롬이 소리를 빠뜨리는 경우가 있어 잠깐 쉽니다
    } catch (e) {}
  }
  try { if ("speechSynthesis" in window) speechSynthesis.getVoices(); } catch (e) {}
  function toast(t, tone) {
    let el = document.getElementById("cart-toast");
    if (!el) { el = document.createElement("div"); el.id = "cart-toast"; el.addEventListener("click", () => (el.hidden = true)); document.body.appendChild(el); }
    el.textContent = t; el.className = "cart-toast " + (tone || ""); el.hidden = false;
    clearTimeout(el._t); el._t = setTimeout(() => (el.hidden = true), 15000);
    try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
  }
  const voiceSaved = localStorage.getItem("pcb_voice"); const vb = document.getElementById("cart-voice");
  if (vb) { vb.checked = voiceSaved !== "0"; vb.addEventListener("change", () => localStorage.setItem("pcb_voice", vb.checked ? "1" : "0")); }

  // 쿠팡 새 방식(직접 요청)이 실패한 건은 맨 끝에 한 번만 묻고, 확인하면 예전 방식(상품 페이지 열고 버튼 클릭)으로 다시 담습니다
  const NEWFAIL = /^새 방식 실패/, OLD_TAG = "⟦old⟧"; let askGen = 0;
  // 푸드가이드(동원홈푸드): 링크가 없어도 이름으로 찾아 담습니다. 이름으로 하나로 정해지지 않으면 후보 목록(FGPICK)이 돌아옵니다.
  const FGHOME = "https://hffg.dwhf.co.kr/", FGV = (p) => (p.vendor || "") === "동원홈푸드";
  const fgPick = (r) => { if (r.status !== "review" || !/^FGPICK:/.test(r.note || "")) return null; try { return JSON.parse(r.note.slice(7)); } catch (e) { return null; } };
  const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
  async function choose(jobId, productId, code) {
    const sb = Store.client();
    if (!/^\d{3,10}$/.test(String(code))) return;
    // 작업을 먼저 대기로 돌려(이미 다른 후보를 골랐다면 0건이라 멈춤) 두 번 눌러도 상품 링크가 엇갈리지 않게 합니다
    const b = await sb.from("cart_jobs").update({ status: "pending", note: "", force: true, link: FGHOME + "?menuCd=36&itemCode=" + code, updated_at: new Date().toISOString() }).eq("id", jobId).eq("status", "review").select("id");
    if (b.error) { $("#cart-text").textContent = "담기 작업을 다시 만들지 못했습니다: " + b.error.message; return; }
    if (!b.data || !b.data.length) return;
    const a = await sb.from("products").update({ link: FGHOME + "?menuCd=36&itemCode=" + code }).eq("id", productId);
    if (a.error) { $("#cart-text").textContent = "상품 코드를 링크 칸에 저장하지 못했습니다(이번 담기는 진행됩니다): " + a.error.message; }
    try { if (window.StockChange) await window.StockChange.reload(); } catch (e) {}
    finished = false; startedAt = Date.now(); $("#cart-close").textContent = "닫기"; $("#cart-stop").hidden = false;
    await refresh();
    clearInterval(timer); timer = setInterval(() => { if (Date.now() - startedAt > 90 * 60000) return clearInterval(timer); refresh(); }, 3000);
    post({ type: "ping" }); await new Promise((r) => setTimeout(r, 600));
    if (extReady) { await sendSession(); post({ type: "cart-start" }); }
  }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-fgpick]"); if (b) choose(b.dataset.job, b.dataset.pid, b.dataset.fgpick); });
  async function requeueOld(ids) {
    const { error } = await Store.client().from("cart_jobs").update({ status: "pending", note: OLD_TAG, updated_at: new Date().toISOString() }).in("id", ids).eq("status", "failed");
    if (error) { $("#cart-text").textContent = "다시 담기 작업을 만들지 못했습니다: " + error.message; return false; }
    return true;
  }
  function oldBtn(nf) {
    let b = document.getElementById("cart-old");
    if (!b) { b = document.createElement("button"); b.type = "button"; b.id = "cart-old"; b.className = "btn small"; const anchor = $("#cart-redo"); anchor.parentNode.insertBefore(b, anchor.nextSibling); }
    b.hidden = !nf.length; b.textContent = `🔁 예전 방식으로 다시 담기 (${nf.length}개)`;
    b.onclick = () => askOld(nf, true);
  }
  async function askOld(nf, direct, gen) {
    if (gen !== undefined && gen !== askGen) return;   // 그사이 새 담기를 시작했으면 이전 배치 질문은 취소
    const names = nf.slice(0, 5).map((r) => "· " + r.product_name).join("\n") + (nf.length > 5 ? `\n… 외 ${nf.length - 5}개` : "");
    const maybe = nf.some((r) => /이미 담겼을 수/.test(r.note || "")) ? "\n※ 일부는 이미 담겼을 수 있어요. 쿠팡 장바구니에서 수량을 꼭 확인해 주세요." : "";
    if (!direct && !confirm(`새 방식(바로 담기)으로 ${nf.length}개가 담기지 않았어요.\n\n${names}\n\n예전 방식(상품 페이지를 열고 버튼을 누르는 방식)으로 다시 담아 볼까요?\n쿠팡 페이지를 여러 번 열어서 시간이 더 걸립니다.${maybe}`)) return;
    if (!(await requeueOld(nf.map((r) => r.id)))) return;
    finished = false; startedAt = Date.now(); $("#cart-title").textContent = `🛒 ${vendor} 자동 담기 (예전 방식으로 다시)`; $("#cart-close").textContent = "닫기"; $("#cart-stop").hidden = false;
    const b = document.getElementById("cart-old"); if (b) b.hidden = true;
    await refresh();
    clearInterval(timer); timer = setInterval(() => { if (Date.now() - startedAt > 90 * 60000) return clearInterval(timer); refresh(); }, 3000);
    post({ type: "ping" }); await new Promise((r) => setTimeout(r, 600));
    if (extReady) { await sendSession(); post({ type: "cart-start" }); }
  }

  function render() {
    const c = (s) => rows.filter((r) => r.status === s).length;
    const total = rows.length, done = rows.filter((r) => DONE.includes(r.status)).length;
    $("#cart-bar2 i").style.width = total ? (done / total * 100) + "%" : "0";
    const waitSec = Math.round((Date.now() - startedAt) / 1000);
    const allDone = total > 0 && done === total;
    let head = `${vendor} ${total}건 · 담음 ${c("added")} · 품절 ${c("soldout")} · 실패 ${c("failed")} · 확인 필요 ${c("review")} · 건너뜀·중복확인 ${c("skipped")} · 남음 ${total - done}`;
    if (!allDone && !rows.some((r) => r.status !== "pending") && waitSec > 60) head += `\n⚠️ ${waitSec}초째 시작되지 않았습니다. PC가 켜져 있는지, 크롬에 '자동 담기' 확장 프로그램이 설치돼 있는지, 확장 아이콘의 프로필 이름이 이 매장(까치산/천안)으로 저장돼 있는지 확인하세요.`;
    if (noLink.length) head += `\n링크가 없어 제외: ${noLink.join(", ")}`;
    $("#cart-text").style.whiteSpace = "pre-line";
    $("#cart-text").textContent = head;
    $("#cart-list").innerHTML = rows.map((r) => {
      const prob = ["failed", "soldout", "review"].includes(r.status) || /지연|초과|재시도/.test(r.log || "");
      const pk = fgPick(r);
      const pickHtml = pk ? `<div class="fgpick"><div class="muted">푸드가이드에서 후보를 찾았어요. 맞는 상품을 한 번만 눌러 주세요 (고른 상품은 저장돼서 다음부터 자동으로 담겨요)</div>${(pk.c || []).map((x) => `<button type="button" class="btn small" data-fgpick="${esc(x[0])}" data-job="${esc(r.id)}" data-pid="${esc(r.product_id)}">${x[4] ? "★ " : ""}${esc(x[1])}${x[2] ? " · " + esc(x[2]) : ""} · ${won(x[3])}</button>`).join("")}${Number(pk.m) ? `<div class="muted">… 외 ${Number(pk.m)}개 (이름을 더 구체적으로 바꾸면 줄어요)</div>` : ""}</div>` : "";
      return `<li class="prod"><span><b>${esc(r.product_name)}</b> <span class="muted">× ${r.qty}${r.note && !pk ? " · " + esc(r.note) : ""}</span>${pickHtml}${prob && r.log && !pk ? `<details open><summary class="muted">기록</summary><pre class="cart-log">${esc(r.log)}</pre></details>` : ""}</span><span class="badge ${r.status === "added" ? "ok" : ["pending", "running"].includes(r.status) ? "" : "low"}">${r.status === "skipped" && /24시간/.test(r.note || "") ? "⏭️ 중복확인" : ST[r.status] || r.status}</span></li>`;
    }).join("");
    $("#cart-stop").hidden = allDone;
    if (allDone && !finished) {
      finished = true; clearInterval(timer);
      const msg = `${vendor} 자동 담기를 종료하였습니다. 담음 ${c("added")}건` + (c("review") ? `, 확인 필요 ${c("review")}건` : "") + (c("soldout") ? `, 품절 ${c("soldout")}건` : "") + (c("failed") ? `, 실패 ${c("failed")}건` : "") + (c("skipped") ? `, 중복 ${c("skipped")}건` : "") + "입니다.";
      const dupIds = rows.filter((r) => r.status === "skipped" && /24시간/.test(r.note || "") && r.product_id).map((r) => r.product_id);
      if (dupIds.length) { $("#cart-redo").hidden = false; $("#cart-redo").onclick = () => open(vendor, { onlyIds: dupIds, force: true }); }
      const nf = rows.filter((r) => r.status === "failed" && NEWFAIL.test(r.note || ""));
      oldBtn(nf);
      speak(msg); toast("✅ " + msg, c("failed") || c("review") ? "warn" : "ok");
      { const g = askGen; if (nf.length) setTimeout(() => askOld(nf, false, g), 500); }
      $("#cart-title").textContent = "✅ 자동 담기 완료 — 결과 확인";
      $("#cart-close").textContent = "확인";
      $("#cart-list").querySelectorAll("details").forEach((d) => (d.open = true));
    }
  }

  async function refresh() {
    try { window.dispatchEvent(new Event("pcb-cart-change")); } catch (_) {}
    if (!batch) return;
    const { data, error } = await Store.client().from("cart_jobs").select("*").eq("batch_id", batch).order("created_at");
    if (error) { $("#cart-text").textContent = "상태를 불러오지 못했습니다: " + error.message; return; }
    rows = data; render();
  }

  async function open(v, opt) {
    opt = opt || {};
    vendor = v; batch = null; rows = []; finished = false; noLink = []; startedAt = Date.now(); askGen++; { const ob = document.getElementById("cart-old"); if (ob) ob.hidden = true; }
    $("#cart-title").textContent = `🛒 ${vendor} 자동 담기`; $("#cart-close").textContent = "닫기"; $("#cart-stop").hidden = false;
    $("#cart-text").textContent = "작업을 만드는 중…"; $("#cart-list").innerHTML = ""; $("#cart-bar2 i").style.width = "0";
    $("#cart-redo").hidden = true; $("#cart-dialog").classList.remove("mini"); if (!$("#cart-dialog").open) $("#cart-dialog").show();
    speak(`${vendor} 자동 담기를 시작합니다.`); toast(`🛒 ${vendor} 자동 담기를 시작했습니다`);
    const sb = Store.client();
    if (window.StockChange) await window.StockChange.reload();
    // 30분 안에 시작한 미완료 작업이 있으면 새로 만들지 않고 이어서 봅니다 (중복 방지)
    const since = new Date(Date.now() - 30 * 60000).toISOString();
    const ex = await sb.from("cart_jobs").select("batch_id").eq("vendor", vendor).gte("created_at", since).in("status", ["pending", "running"]).limit(1);
    if (ex.data && ex.data.length) batch = ex.data[0].batch_id;
    else {
      const c = (opt.onlyIds ? (window.StockChange ? window.StockChange.products() : []).filter((p) => opt.onlyIds.includes(p.id)) : lowItems()).filter((p) => (p.vendor || "") === vendor);
      noLink = c.filter((p) => !p.link && !FGV(p)).map((p) => p.name);
      const ok = c.filter((p) => p.link || FGV(p));
      if (!ok.length) { $("#cart-text").textContent = `${vendor}에서 링크가 등록된 부족 상품이 없습니다.` + (noLink.length ? `\n링크가 없어 제외: ${noLink.join(", ")}` : ""); $("#cart-stop").hidden = true; return; }
      batch = crypto.randomUUID();
      const { error } = await sb.from("cart_jobs").insert(ok.map((p) => ({ batch_id: batch, vendor, product_id: p.id, product_name: p.name, link: p.link || FGHOME, qty: 1, status: "pending", force: !!(opt.force || (document.getElementById("cart-force") || {}).checked), option_hint: p.option_hint || (/몬스터/.test(p.name) ? "단품" : "") })));
      if (error) { $("#cart-text").textContent = "작업 생성 실패: " + error.message; return; }
    }
    await refresh();
    clearInterval(timer); timer = setInterval(() => { if (Date.now() - startedAt > 90 * 60000) return clearInterval(timer); refresh(); }, 3000);
    // 이 PC에 확장 프로그램이 있으면 곧바로 시작시키고, 없으면(폰 등) 켜져 있는 PC가 이어받습니다
    post({ type: "ping" }); await new Promise((r) => setTimeout(r, 600));
    if (extReady) { await sendSession(); post({ type: "cart-start" }); }
    else $("#cart-text").textContent += "\n📱 이 기기에는 확장 프로그램이 없습니다. 켜져 있는 PC 크롬이 이어받아 담습니다 (최대 30초 후 시작).";
  }

  // 🔁 「주문하고 입고 기다리는 중」 품목을 장바구니에 한 번에 다시 담기 (구매처가 섞여 있어도 작업 하나로 묶고, 1개씩)
  window.CartAgain = async function (items) {
    vendor = "다시 담기"; batch = null; rows = []; finished = false; noLink = []; startedAt = Date.now(); askGen++; { const ob = document.getElementById("cart-old"); if (ob) ob.hidden = true; }
    $("#cart-title").textContent = "🛒 전체 품목 다시 담기"; $("#cart-close").textContent = "닫기"; $("#cart-stop").hidden = false;
    $("#cart-text").textContent = "작업을 만드는 중…"; $("#cart-list").innerHTML = ""; $("#cart-bar2 i").style.width = "0";
    $("#cart-redo").hidden = true; $("#cart-dialog").classList.remove("mini"); if (!$("#cart-dialog").open) $("#cart-dialog").show();
    speak("전체 품목 다시 담기를 시작합니다.");
    const sb = Store.client();
    // 방금(30분 안) 눌러서 아직 담는 중인 품목은 또 만들지 않습니다
    const ex = await sb.from("cart_jobs").select("batch_id,product_id").in("status", ["pending", "running"]).gte("created_at", new Date(Date.now() - 30 * 60000).toISOString()).limit(1000);
    const busy = new Set(((ex.data) || []).map((j) => j.product_id)), go = items.filter((p) => !busy.has(p.id));
    if (!go.length) batch = ex.data[0].batch_id;   // 전부 담는 중이면 그 작업을 이어서 보여 줍니다
    else {
      batch = crypto.randomUUID();
      const { error } = await sb.from("cart_jobs").insert(go.map((p) => ({ batch_id: batch, vendor: p.vendor, product_id: p.id, product_name: p.name, link: p.link || FGHOME, qty: 1, status: "pending", force: true, option_hint: p.option_hint || (/몬스터/.test(p.name) ? "단품" : "") })));
      if (error) { $("#cart-text").textContent = "작업 생성 실패: " + error.message; return; }
    }
    await refresh();
    clearInterval(timer); timer = setInterval(() => { if (Date.now() - startedAt > 90 * 60000) return clearInterval(timer); refresh(); }, 3000);
    post({ type: "ping" }); await new Promise((r) => setTimeout(r, 600));
    if (extReady) { await sendSession(); post({ type: "cart-start" }); }
    else $("#cart-text").textContent += "\n📱 이 기기에는 확장 프로그램이 없습니다. 켜져 있는 PC 크롬이 이어받아 담습니다 (최대 30초 후 시작).";
  };

  // ✋ 수동 담기 창의 「장바구니 담기」: 한 품목만 담기 작업으로 만들어 확장 프로그램에 맡깁니다 (폰이면 켜져 있는 PC가 이어받음)
  const ONE_LABEL = { pending: "⏳ 대기 중", running: "🔄 담는 중", added: "✅ 담음", soldout: "🚫 품절", failed: "⚠️ 실패", review: "🔍 확인 필요", skipped: "⏭️ 건너뜀" };
  window.CartOne = async function (p, onStatus) {
    const say = (st, note) => { try { onStatus && onStatus(st, ONE_LABEL[st] || st, note || ""); } catch (_) {} };
    if (!p || (!p.link && !FGV(p))) return say("failed", "링크 없음");
    const sb = Store.client(), id = crypto.randomUUID();
    const { data, error } = await sb.from("cart_jobs").insert({ batch_id: id, vendor: p.vendor, product_id: p.id, product_name: p.name, link: p.link || FGHOME, qty: Math.max(1, Number(p.order_qty) || 1), status: "pending", force: true, option_hint: p.option_hint || (/몬스터/.test(p.name) ? "단품" : "") }).select("id").single();
    if (error) return say("failed", error.message);
    say("pending", extReady ? "" : "PC 크롬이 이어받습니다 (최대 30초)");
    post({ type: "ping" }); await new Promise((r) => setTimeout(r, 600));
    if (extReady) { await sendSession(); post({ type: "cart-start" }); }
    const t0 = Date.now();
    const tick = async () => {
      const r = await sb.from("cart_jobs").select("status,note").eq("id", data.id).maybeSingle();
      const st = (r.data && r.data.status) || "pending";
      if (DONE.includes(st)) {
        say(st, /^FGPICK:/.test(r.data.note || "") ? "푸드가이드 후보가 여러 개예요. 부족재고/발주의 「자동 담기」에서 맞는 상품을 골라 주세요" : r.data.note); try { window.dispatchEvent(new Event("pcb-cart-change")); } catch (_) {}
        if (st === "failed" && NEWFAIL.test(r.data.note || "") && confirm(`새 방식(바로 담기)으로 담지 못했어요.\n(${r.data.note})\n\n예전 방식(상품 페이지를 열고 버튼을 누르는 방식)으로 다시 담아 볼까요?`)) {
          if (await requeueOld([data.id])) { say("pending", "예전 방식으로 다시 담는 중"); post({ type: "ping" }); await new Promise((x) => setTimeout(x, 600)); if (extReady) { await sendSession(); post({ type: "cart-start" }); } setTimeout(tick, 3000); }
        }
        return;
      }
      say(st, st === "pending" && Date.now() - t0 > 60000 ? "1분째 대기 — PC·크롬 확장이 켜져 있는지 확인" : "");
      if (Date.now() - t0 < 15 * 60000) setTimeout(tick, 3000);
    };
    setTimeout(tick, 2000);
  };

  document.addEventListener("click", (e) => { const b = e.target.closest("[data-cart]"); if (!b) return; let ids = null; try { ids = b.dataset.ids ? JSON.parse(b.dataset.ids) : null; } catch (x) {} open(b.dataset.cart, ids && ids.length ? { onlyIds: ids } : undefined); });
  $("#cart-close").addEventListener("click", () => { $("#cart-dialog").close(); });
  $("#cart-min").addEventListener("click", () => { const d = $("#cart-dialog"); d.classList.toggle("mini"); $("#cart-min").textContent = d.classList.contains("mini") ? "▢ 펼치기" : "─ 접기"; });
    $("#cart-stop").addEventListener("click", async () => {
    post({ type: "cart-stop" });
    await Store.client().from("cart_jobs").update({ status: "skipped", note: "중지됨" }).eq("batch_id", batch).eq("status", "pending");
    $("#cart-text").textContent = "중지했습니다. 진행 중인 상품까지만 처리하고 멈춥니다."; refresh();
  });
})();
