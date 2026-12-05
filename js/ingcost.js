// 재료 원가 계산기: 구매가·구매 개수·1개당 내용량 → 총 구매량 / 구매 1개당 원가 / 단위당 원가
(function () {
  const { $, $$, esc } = window.UI;
  const T = "ingredient_costs";
  const UNITS = ["개", "g", "kg", "ml", "L", "봉", "팩", "통", "알", "장"];
  let rows = [], prods = [], filter = "all", vtab = "", timers = {};
  const VCOL = ["#d9822b", "#2e9e5b", "#7b4fb3", "#3f6fb5", "#c4465f", "#b59a1f", "#4a8c8c", "#777"];
  const ORDER = ["쿠팡", "네이버", "빅푸드", "동원홈푸드", "롯데칠성", "식봄", "지마켓"];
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

  async function startPrice(list) {
    const targets = list.filter((r) => r.link);
    if (!targets.length) return say2("링크가 등록된 재료가 없습니다. 상품 링크를 먼저 등록해 주세요.");
    pBatch = crypto.randomUUID();
    const { error } = await Store.client().from("price_jobs").insert(targets.map((r) => ({ batch_id: pBatch, ic_id: r.id, product_name: r.name, link: r.link })));
    if (error) return say2("작업 생성 실패: " + error.message);
    speak(`가격 자동 계산을 시작했습니다. ${targets.length}개입니다.`);
    say2(`🔍 ${targets.length}개 가격을 읽는 중… (PC 크롬에서 상품 페이지를 차례로 열어 확인합니다)`);
    post({ type: "ping" }); await new Promise((r) => setTimeout(r, 500));
    if (extReady) { await sendSession(); post({ type: "price-start" }); }
    else say2(`🔍 ${targets.length}개 작업을 만들었습니다. 켜져 있는 PC 크롬의 확장 프로그램이 30초 안에 이어받습니다.`);
    clearInterval(pTimer); const t0 = Date.now();
    pTimer = setInterval(async () => {
      const { data } = await Store.client().from("price_jobs").select("status,note,product_name").eq("batch_id", pBatch);
      if (!data) return;
      const c = (s2) => data.filter((x) => x.status === s2).length, done = data.length - c("pending") - c("running");
      say2(`🔍 가격 읽는 중 ${done}/${data.length} · 성공 ${c("done")} · 실패 ${c("failed")} · 품절 ${c("soldout")}`);
      await load(); render();
      if (done === data.length || Date.now() - t0 > 60 * 60000) {
        clearInterval(pTimer); const m = `가격 자동 계산이 완료되었습니다. 성공 ${c("done")}건, 실패 ${c("failed")}건, 품절 ${c("soldout")}건입니다.`;
        say2("✅ " + m + " 용량·개수는 제목에서 추정한 값이니 확인해 주세요."); speak(m);
      }
    }, 2500);
  }

  async function load() {
    rows = await Store.list(T, { order: "name", ascending: true });
    prods = await Store.list("products", { order: "name", ascending: true });
  }

  function ph(r) { const p = prods.find((x) => x.id === r.product_id); return p && p.photo_url ? `<img class="ic-photo" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : window.UI.icon(r.category); }

  function rowHtml(r) {
    const c = calc(r);
    return `<div class="ic-row${c ? "" : " todo"}" data-id="${r.id}">
      <div class="ic-prod" data-label="상품"><span class="ic-ico">${ph(r)}</span><div><b>${esc(r.name)}</b><div class="muted">${esc(r.category || "")}${r.vendor ? " · " + esc(r.vendor) : ""}</div>
        <div class="ic-links">${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">🔗 상품 보기</a>` : ""}<button class="ic-btn" data-act="link">${r.link ? "✏️ 링크 수정" : "➕ 링크 등록"}</button><button class="ic-btn" data-act="del">🗑️</button></div></div></div>
      <label data-label="구매가 (총 결제금액)"><input type="number" min="0" step="any" data-f="price" value="${r.price || ""}" placeholder="0" /><em>원</em></label>
      <label data-label="구매 개수"><input type="number" min="0" step="any" data-f="buy_count" value="${r.buy_count ?? 1}" /><em>${r.unit === "g" || r.unit === "kg" || r.unit === "ml" || r.unit === "L" ? "봉·통" : "묶음"}</em></label>
      <label data-label="구매 1개당 내용량"><input type="number" min="0" step="any" data-f="per_qty" value="${r.per_qty ?? 1}" /><select data-f="unit">${UNITS.map((u) => `<option${u === (r.unit || "개") ? " selected" : ""}>${u}</option>`).join("")}</select></label>
      <div class="ic-out" data-label="총 구매량">${c ? `<b>${num(c.totalShown)}</b> ${esc(c.unitShown)}` : "—"}</div>
      <div class="ic-out" data-label="구매 1개당 원가 (박스·봉지)">${c ? `<b>${won(c.perBuy)}</b>` : "—"}</div>
      <div class="ic-out main" data-label="개당 원가">${c ? `<b>${won(c.perUnit)}</b><small>/ ${esc(c.unit)}</small>` : '<span class="muted">가격을 입력하세요</span>'}</div>
      <div class="ic-auto" data-label="자동 계산"><button class="btn small" data-act="auto"${r.link ? "" : " disabled title='링크를 먼저 등록하세요'"}>🔍 자동 계산</button>${r.auto_at ? `<div class="muted ic-at">${esc(new Date(r.auto_at).toLocaleDateString("ko-KR"))} 갱신${r.auto_note ? "<br>" + esc(r.auto_note) : ""}</div>` : ""}</div>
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
    const base = rows.filter((r) => (!q || (r.name + " " + (r.category || "") + " " + (r.vendor || "")).toLowerCase().includes(q)) && (filter === "all" || (filter === "done") === !!calc(r)));
    const list = base.filter((r) => !vtab || (r.vendor || "미지정") === vtab);
    const done = rows.filter(calc).length;
    $("#ic-stats").innerHTML = `<div class="sstat a"><div class="t">등록한 재료</div><div class="v">${rows.length}<small>종</small></div><div class="d">원가 계산기에 있는 상품</div></div>
      <div class="sstat b"><div class="t">계산 완료</div><div class="v">${done}<small>종</small></div><div class="d">구매가·개수·내용량이 모두 입력됨</div></div>
      <div class="sstat c"><div class="t">가격 미입력</div><div class="v">${rows.length - done}<small>종</small></div><div class="d">구매가를 입력해 주세요</div></div>`;
    const have = new Set(rows.map((r) => r.product_id).filter(Boolean));
    $("#ic-pick").innerHTML = '<option value="">재고 품목에서 선택…</option>' + prods.filter((p) => !have.has(p.id)).map((p) => `<option value="${p.id}">${esc(p.name)}${p.vendor ? " (" + esc(p.vendor) + ")" : ""}</option>`).join("");
    // 업체 책갈피 (쿠팡 / 네이버 / 빅푸드 …)
    const cnt = (v) => base.filter((r) => (r.vendor || "미지정") === v).length;
    $("#ic-vendors").innerHTML = `<button class="vtab${vtab ? "" : " is-active"}" data-vt="" style="--vc:#5b2a86">전체 <span class="vt-n">${base.length}</span></button>` + vl.map((v, i) => `<button class="vtab${vtab === v ? " is-active" : ""}" data-vt="${esc(v)}" style="--vc:${VCOL[i % VCOL.length]}">${i + 1}. ${esc(v)} <span class="vt-n">${cnt(v)}</span></button>`).join("");
    if (!list.length) { $("#ic-list").innerHTML = '<p class="muted" style="padding:16px">표시할 재료가 없습니다.</p>'; return; }
    // 업체별로 크게 묶어서 보여줍니다 (쿠팡 → 네이버 → 빅푸드 …)
    const groups = vl.map((v, i) => ({ v, i, items: list.filter((r) => (r.vendor || "미지정") === v) })).filter((g) => g.items.length);
    $("#ic-list").innerHTML = groups.map((g) => `<section class="ic-group" style="--vc:${VCOL[g.i % VCOL.length]}"><div class="ic-ghead"><span class="vg-no">${g.i + 1}</span><h3>${esc(g.v)}</h3><span class="vg-cnt">${g.items.length}개</span><button class="btn small ic-gauto" data-gauto="${esc(g.v)}">🤖 ${esc(g.v)} 전체 자동 계산</button></div>${g.items.map(rowHtml).join("")}</section>`).join("");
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
    r[f] = f === "unit" ? e.target.value : e.target.value === "" ? null : Number(e.target.value);
    const tmp = document.createElement("div"); tmp.innerHTML = rowHtml(r);
    const n = tmp.firstElementChild;
    rowEl.querySelectorAll(".ic-out").forEach((o, i) => (o.innerHTML = n.querySelectorAll(".ic-out")[i].innerHTML));
    rowEl.classList.toggle("todo", !calc(r));
    clearTimeout(timers[r.id]); timers[r.id] = setTimeout(() => save(r.id, { price: r.price || 0, buy_count: r.buy_count ?? 1, per_qty: r.per_qty ?? 1, unit: r.unit || "개" }), 600);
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
  $("#ic-auto-all").addEventListener("click", () => { const l = rows.filter((r) => r.link); if (!l.length) return say2("링크가 등록된 재료가 없습니다."); if (confirm(`링크가 있는 ${l.length}개 재료의 가격을 자동으로 읽을까요?\nPC 크롬에서 상품 페이지를 차례로 열며 약 ${Math.ceil(l.length * 0.1)}~${Math.ceil(l.length * 0.1) + 5}분 걸립니다.`)) startPrice(l); });
  $("#ic-vendors").addEventListener("click", (e) => { const b = e.target.closest("[data-vt]"); if (!b) return; vtab = b.dataset.vt; render(); });
  $("#ic-list").addEventListener("click", (e) => { const b = e.target.closest("[data-gauto]"); if (!b) return; const v = b.dataset.gauto, l = rows.filter((r) => (r.vendor || "미지정") === v && r.link); if (!l.length) return say2(`${v}에 링크가 등록된 재료가 없습니다.`); if (confirm(`${v}의 링크 있는 재료 ${l.length}개 가격을 자동으로 읽을까요?`)) startPrice(l); });
  $("#ic-search").addEventListener("input", render);
  document.querySelector('.tab[data-tab="ingcost"]').addEventListener("click", () => window.IngCostModule.render());
  $("#ic-filter").addEventListener("click", (e) => { const f = e.target.dataset.f; if (!f) return; filter = f; $$("#ic-filter .chip").forEach((c) => c.classList.toggle("is-active", c.dataset.f === f)); render(); });

  window.IngCostModule = { render: async () => { try { await load(); if (!rows.length && prods.length) await importMissing(true); else render(); } catch (e) { $("#ic-msg").textContent = "불러오기 실패: " + e.message; } } };
})();
