// 모바일 재고조사: 전체화면 · 검색 · 카테고리 · +/- · 저장(재고에 바로 반영)
(function () {
  const { esc } = window.UI;
  const saving = new Set(); // 응답 대기 중인 품목은 기존 수량으로 되돌린 입력도 보존
  let bulk = false;
  let ov = null, prods = [], cat = "", q = "", photo = false, staleMode = 0;   // staleMode: 0 = 일반, N = "N일 넘게 안 센 품목"만
  const LK = "pcbang.mc.layout";
  const getLay = () => { try { return localStorage.getItem(LK) === "rail" ? "rail" : "btn"; } catch (e) { return "btn"; } };
  const setLay = (v) => { try { localStorage.setItem(LK, v); } catch (e) {} };
  const pend = new Map(); // id -> 입력 중인 수량

  function lock(on) { document.documentElement.style.overflow = on ? "hidden" : ""; }
  const THK = "pcbang.mc.thumb";
  const thumbOn = () => { try { return localStorage.getItem(THK) !== "0"; } catch (e) { return true; } };
  // ---- 오래 안 센 품목: 기준 일수는 관리자가 팝업에서 고르고 store_settings.opts_json.staleDays 에 저장 ----
  const DAY = 86400000;
  let staleDays = 3;
  const isAdm = () => document.body.classList.contains("role-owner") || document.body.classList.contains("role-master");
  const isStale = (p, d) => !p.audited_at || Date.now() - new Date(p.audited_at).getTime() >= d * DAY;
  const staleOf = (list, d) => list.filter((p) => !p.hidden && isStale(p, d)).sort((a, b) => (a.audited_at ? new Date(a.audited_at).getTime() : 0) - (b.audited_at ? new Date(b.audited_at).getTime() : 0) || String(a.name).localeCompare(String(b.name), "ko"));
  async function loadDays() {
    try { const { data } = await Store.client().from("store_settings").select("opts_json").maybeSingle(); const n = Number(data && data.opts_json && data.opts_json.staleDays); if (n >= 1 && n <= 60) staleDays = Math.round(n); } catch (e) {}
    return staleDays;
  }
  async function saveDays(n) {
    const sb = Store.client();
    const { data: row } = await sb.from("store_settings").select("user_id,opts_json").maybeSingle();
    const v = Object.assign({}, (row && row.opts_json) || {}, { staleDays: n });
    let er;
    if (row) ({ error: er } = await sb.from("store_settings").update({ opts_json: v, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
    else { const { data: s } = await sb.auth.getSession(); ({ error: er } = await sb.from("store_settings").insert({ user_id: s.session.user.id, opts_json: v })); }
    if (er) throw er;
    staleDays = n;
  }
  const ymd = (d) => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
  function daysPopup(done) {
    if (!isAdm()) return;
    const old = document.getElementById("mc-stale-pop"); if (old) old.remove();
    let n = staleDays;
    const el = document.createElement("div"); el.id = "mc-stale-pop"; el.className = "mc-pop";
    const paint = () => {
      const cut = new Date(Date.now() - n * DAY);
      el.innerHTML = `<div class="mc-pop-bg" data-x="1"></div><div class="mc-pop-box"><b>며칠 넘게 안 센 품목을 모을까요?</b>
        <div class="mc-pop-chips">${[1, 2, 3, 5, 7, 14].map((d) => `<button type="button" class="${n === d ? "on" : ""}" data-d="${d}">${d}일</button>`).join("")}</div>
        <div class="mc-pop-row"><span>직접 입력</span><button type="button" data-step="-1" aria-label="하루 줄이기">−</button><input type="number" min="1" max="60" id="mcp-n" value="${n}" /><span>일</span><button type="button" data-step="1" aria-label="하루 늘리기">+</button></div>
        <div class="mc-pop-row"><span>날짜로 고르기</span><input type="date" id="mcp-date" value="${ymd(cut)}" max="${ymd(new Date(Date.now() - DAY))}" /></div>
        <p class="mc-pop-hint">${ymd(cut)} 이전에 조사했거나 한 번도 안 센 품목이 모여요.</p>
        <div class="mc-pop-act"><button type="button" data-x="1">취소</button><button type="button" class="on" id="mcp-ok">저장</button></div></div>`;
    };
    paint(); document.body.appendChild(el);
    const clamp = (v) => Math.max(1, Math.min(60, Math.round(Number(v) || 1)));
    el.addEventListener("click", async (e) => {
      if (e.target.closest("[data-x]")) { el.remove(); return; }
      const d = e.target.closest("[data-d]"); if (d) { n = Number(d.dataset.d); paint(); return; }
      const s = e.target.closest("[data-step]"); if (s) { n = clamp(n + Number(s.dataset.step)); paint(); return; }
      if (e.target.closest("#mcp-ok")) {
        const b = e.target.closest("#mcp-ok"); b.disabled = true; b.textContent = "저장 중…";
        try { await saveDays(n); el.remove(); done && done(n); } catch (err) { b.disabled = false; b.textContent = "저장 실패 · 다시"; }
      }
    });
    el.addEventListener("change", (e) => {
      if (e.target.id === "mcp-n") { n = clamp(e.target.value); paint(); }
      if (e.target.id === "mcp-date" && e.target.value) { const t = new Date(e.target.value + "T00:00:00"); n = clamp((Date.now() - t.getTime()) / DAY); paint(); }
    });
  }

  async function open(withPhoto, startCat, stale) {
    if (window.Common && window.Common.say) window.Common.say("재고 조사를 시작합니다");   // 시작할 때만 (버튼을 누른 경우)
    photo = !!withPhoto; staleMode = Number(stale) || 0;
    try { if (window.StockChange) await window.StockChange.reload(); } catch (e) {}
    prods = window.StockChange ? window.StockChange.products().slice() : [];
    if (staleMode) prods = staleOf(prods, staleMode); else prods.sort((a, b) => String(a.name).localeCompare(String(b.name), "ko"));
    pend.clear(); cat = startCat || ""; q = "";
    ov = document.createElement("div"); ov.id = "mc-ov"; ov.className = photo ? "mc-photo" : "";
    ov.innerHTML = `<div class="mc-top"><b>${staleMode ? `🕒 ${staleMode}일 넘게 안 센 품목` : photo ? "📷 모바일 재고조사(사진)" : "📱 모바일 재고조사"}</b><span class="mc-sum" id="mc-sum"></span><button class="mc-x mc-thb" id="mc-thb"></button><button class="mc-x" id="mc-x">✕ 닫기</button></div>
      <div class="mc-lay"><span>분류 보기</span><div class="mc-seg"><button data-lay="btn">▦ 버튼형</button><button data-lay="rail">▤ 세로바형</button></div></div>
      <div class="mc-srch"><input id="mc-q" type="search" placeholder="🔍 품목명 검색" autocomplete="off" /><button class="mc-catbtn" id="mc-catbtn">▦ 분류 · 전체 ▾</button></div>
      <div class="mc-body">
        <div class="mc-cats" id="mc-cats"></div>
        <div class="mc-main">
          ${photo ? "" : `<div class="mc-cols"><span>품목명</span><span>수량</span><span>저장</span></div>`}
          <div class="mc-list" id="mc-list"></div>
        </div>
      </div>
      <div class="mc-bulk"><button id="mc-all" class="mc-all">일괄 저장</button></div>
      <div class="mc-sheet" id="mc-sheet" hidden><div class="mc-sheet-bg" id="mc-sheet-bg"></div><div class="mc-sheet-box"><i class="mc-grip"></i><b>분류 선택</b><div class="mc-grid" id="mc-grid"></div></div></div>`;
    document.body.appendChild(ov); lock(true);
    try { if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {}); } catch (e) {}
    const thb = ov.querySelector("#mc-thb");
    const paintThb = () => { thb.textContent = thumbOn() ? "🖼 사진 끄기" : "🖼 사진 켜기"; };
    paintThb(); thb.onclick = () => { try { localStorage.setItem(THK, thumbOn() ? "0" : "1"); } catch (e) {} paintThb(); paintList(); };
    ov.querySelector("#mc-x").onclick = close;
    ov.querySelector("#mc-all").onclick = saveAll;
    ov.querySelector("#mc-q").oninput = (e) => { q = e.target.value.trim().toLowerCase(); paintList(); };
    const pick = (e) => { const b = e.target.closest("[data-c]"); if (!b) return; cat = b.dataset.c; paintCats(); paintList(); ov.querySelector("#mc-list").scrollTop = 0; ov.querySelector("#mc-sheet").hidden = true; };
    ov.querySelector("#mc-cats").onclick = pick; ov.querySelector("#mc-grid").onclick = pick;
    ov.querySelector("#mc-catbtn").onclick = () => { ov.querySelector("#mc-sheet").hidden = false; };
    ov.querySelector("#mc-sheet-bg").onclick = () => { ov.querySelector("#mc-sheet").hidden = true; };
    ov.querySelector(".mc-seg").onclick = (e) => { const b = e.target.closest("[data-lay]"); if (!b) return; setLay(b.dataset.lay); applyLay(); };
    applyLay();
    ov.querySelector("#mc-list").addEventListener("click", onClick);
    ov.querySelector("#mc-list").addEventListener("input", onInput);
    paintCats(); paintList();
  }
  function close() {
    if (bulk || saving.size) return;
    if (pend.size && !confirm("저장하지 않은 수량이 " + pend.size + "개 있어요. 닫을까요?")) return;
    window.Common && window.Common.say && window.Common.say("재고조사를 종료합니다", { force: true });
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
    if (ov) ov.remove(); ov = null; lock(false);
    if (window.StockChange) window.StockChange.reload();
  }
  document.addEventListener("fullscreenchange", () => { if (ov && !document.fullscreenElement) { /* 전체화면만 풀려도 화면은 유지 */ } });

  function applyLay() {
    const l = getLay();
    ov.classList.toggle("mc-lay-rail", l === "rail"); ov.classList.toggle("mc-lay-btn", l !== "rail");
    ov.querySelectorAll(".mc-seg button").forEach((b) => b.classList.toggle("on", b.dataset.lay === l));
  }
  function catName() { return cat === "" ? "전체" : cat === "__none" ? "분류 없음" : cat; }
  function paintCats() {
    const cats = [...new Set(prods.map((p) => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
    const has = prods.some((p) => !p.cat);
    const chip = (c, label, n, last) => `<button class="mc-cat${cat === c ? " on" : ""}" data-c="${esc(c)}">${label} <i>${n}</i>${last ? `<em>${last}</em>` : ""}</button>`;
    const html = chip("", "전체", prods.length) + cats.map((c) => chip(c, esc(window.UI.icon(c) + " " + c), prods.filter((p) => p.cat === c).length, catLast(prods.filter((p) => p.cat === c)))).join("") + (has ? chip("__none", "분류 없음", prods.filter((p) => !p.cat).length, catLast(prods.filter((p) => !p.cat))) : "");
    ov.querySelector("#mc-cats").innerHTML = html; ov.querySelector("#mc-grid").innerHTML = html;
    ov.querySelector("#mc-catbtn").textContent = "▦ 분류 · " + catName() + " ▾";
  }
  function shown() {
    return prods.filter((p) => (!cat || (cat === "__none" ? !p.cat : p.cat === cat)) && (!q || window.StockData.qMatch((p.name + " " + (p.cat || "")).toLowerCase(), q)));
  }
  const two = (n) => String(n).padStart(2, "0");
  const audTxt = (p) => { if (!p.audited_at) return "조사 기록 없음"; const d = new Date(p.audited_at); return (p.audited_by ? `<span>${esc(p.audited_by)}</span> ` : "") + `<span>${d.getMonth() + 1}/${d.getDate()} ${two(d.getHours())}:${two(d.getMinutes())}</span>`; };   // 마지막 조사자 · 날짜
  const catLast = (list) => { let m = 0; list.forEach((p) => { const t = p.audited_at ? new Date(p.audited_at).getTime() : 0; if (t > m) m = t; }); if (!m) return "조사 전"; const d = new Date(m); return (d.getMonth() + 1) + "/" + d.getDate(); };   // 분류에서 가장 최근 조사일
  function row(p) {
    const cur = pend.has(p.id) ? pend.get(p.id) : Number(p.qty);
    const dirty = pend.has(p.id);
    const th = photo || !thumbOn() ? "" : (p.photo_url ? `<img class="mc-th" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<span class="mc-th none">${esc(window.UI.icon(p.cat))}</span>`);
    const info = `<div class="mc-nm${th ? " has-th" : ""}">${th}<div class="mc-nt"><b>${esc(p.name)}</b><small>현재 ${p.qty}${esc(p.unit || "개")} · ${esc(p.cat || "분류 없음")}</small></div><span class="mc-au${p.audited_at ? "" : " none"}">${audTxt(p)}</span></div>`;
    const ctl = `<div class="mc-q"><button data-d="-1" aria-label="빼기">−</button><input type="number" inputmode="numeric" min="0" value="${cur}" /><button data-d="1" aria-label="더하기">+</button></div>`;
    const sv = `<button class="mc-sv${dirty ? " on" : ""}" data-save ${bulk || saving.has(p.id) ? "disabled" : ""}>${saving.has(p.id) ? "저장 중…" : "저장"}</button>`;
    if (!photo) return `<div class="mc-row" data-id="${p.id}">${info}${ctl}${sv}</div>`;
    const img = p.photo_url ? `<img class="mc-ph" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<div class="mc-ph none">${esc(window.UI.icon(p.cat))}</div>`;
    return `<div class="mc-row mc-prow" data-id="${p.id}">${img}<div class="mc-pr">${info}<div class="mc-pl">${ctl}${sv}</div></div></div>`;
  }
  document.addEventListener("keydown", (e) => {   // 숫자 칸에서 엔터 = 그 줄의 「저장」
    if (e.key !== "Enter" || e.isComposing) return;
    const i = e.target; if (!i.matches || !i.matches("#mc-ov .mc-q input")) return;
    const b = i.closest(".mc-row") && i.closest(".mc-row").querySelector("[data-save]"); if (!b || b.disabled) return;
    e.preventDefault(); b.click();
  });
  function paintList() {
    const rows = shown();
    ov.querySelector("#mc-list").innerHTML = rows.length ? rows.map(row).join("") : `<div class="mc-empty">해당하는 품목이 없어요.</div>`;
    sum();
  }
  function sum() {
    const el = ov && ov.querySelector("#mc-sum"); if (el) el.textContent = pend.size ? `미저장 ${pend.size}` : "";
    const b = ov && ov.querySelector("#mc-all"); if (b && !b.dataset.busy) { b.textContent = pend.size ? `일괄 저장 (${pend.size}개)` : "일괄 저장"; b.classList.toggle("on", pend.size > 0); }
  }
  function syncLocks() {
    ov.querySelector("#mc-x").disabled = bulk || saving.size > 0;
    ov.querySelector("#mc-all").disabled = bulk || saving.size > 0;
    for (const r of ov.querySelectorAll(".mc-row")) {
      r.querySelector("[data-save]").disabled = bulk || saving.has(r.dataset.id);
    }
  }
  async function saveOne(p, v) {
    const id = p.id;
    if (saving.has(id) || !Number.isFinite(v)) return false;
    saving.add(id);
    if (!bulk) syncLocks();
    const currentRow = () => ov.querySelector('.mc-row[data-id="' + CSS.escape(id) + '"]');
    const initial = currentRow();
    if (initial) initial.querySelector(".mc-sv").textContent = "저장 중…";
    let ok = false;
    try {
      // changeQty가 조사자와 조사 시각도 함께 기록한다.
      await window.StockChange.changeQty(p, v, "재고조사");
      if (pend.get(id) === v) pend.delete(id);
      ok = true;
    } catch (err) {
      if (!pend.has(id)) pend.set(id, v);
    } finally {
      saving.delete(id);
      if (!bulk) syncLocks();
      sum();
    }
    const r = currentRow();
    if (r) {
      const btn = r.querySelector(".mc-sv");
      const dirty = pend.has(id);
      btn.className = "mc-sv " + (dirty ? "on" : "done");
      btn.textContent = !ok ? "실패 · 다시" : dirty ? "미저장" : "저장됨";
      if (ok) {
        r.querySelector(".mc-nm small").textContent = `현재 ${p.qty}${p.unit || "개"} · ${p.cat || "분류 없음"}`;
        const au = r.querySelector(".mc-au");
        if (au) { au.innerHTML = audTxt(p); au.classList.remove("none"); }
      }
    }
    return ok;
  }
  async function saveAll() {
    if (bulk || saving.size) return;
    const b = ov.querySelector("#mc-all");
    if (!pend.size) { b.textContent = "저장할 변경이 없어요"; setTimeout(sum, 1500); return; }
    window.Common && window.Common.say && window.Common.say("재고조사를 일괄 저장합니다", { force: true });
    const batch = [...pend];
    bulk = true; b.dataset.busy = "1"; syncLocks();
    let ok = 0, fail = 0, index = 0;
    try {
      for (const [id, v] of batch) {
        b.textContent = `저장 중… ${++index}/${batch.length}`;
        // 대기 중 수정되거나 취소한 품목은 다음 저장으로 넘긴다.
        if (pend.get(id) !== v) continue;
        const p = prods.find((x) => x.id === id);
        if (p && await saveOne(p, v)) ok++; else fail++;
      }
    } finally {
      bulk = false; delete b.dataset.busy; syncLocks(); sum();
    }
    b.textContent = fail ? `${ok}개 저장, ${fail}개 실패 · 다시 누르세요` :
      pend.size ? `${ok}개 저장 · 미저장 ${pend.size}개` : `${ok}개 저장 완료`;
    setTimeout(sum, 2500);
    if (ok && !fail && !pend.size) showDone(ok);
  }
  // 저장 완료 화면: 다음 분류로 / 메인으로
  function catList() { return [...new Set(prods.map((p) => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko")); }
  async function showDone(n) {
    if (!ov) return;
    const owner = ov;
    const bt = document.getElementById("sb-low"), bn = bt ? parseInt(bt.textContent, 10) : NaN;
    let low = Number.isFinite(bn) ? bn : 0; if (!Number.isFinite(bn)) { try { if (window.LowCount) low = (await window.LowCount.list(prods)).length; } catch (e) {} }
    if (ov !== owner || pend.size || bulk || saving.size) return;
    const cl = catList(), i = cl.indexOf(cat), nx = cat && i >= 0 && i < cl.length - 1 ? cl[i + 1] : "";
    const d = document.createElement("div"); d.className = "mc-done"; d.id = "mc-done";
    d.innerHTML = `<div class="mc-done-box"><div class="mc-done-ic">✅</div><b>${n}개 저장했어요</b><p>${cat && cat !== "__none" ? esc(cat) + " · " : ""}부족 재고 ${low}개</p><div class="mc-done-btns">${nx ? `<button class="mc-go" data-next>다음 분류로<small>${esc(nx)}</small></button>` : ""}<button class="${nx ? "mc-bk" : "mc-go"}" data-back>${nx ? "계속 조사하기" : "계속 조사하기"}</button><button class="mc-bk" data-home>메인으로</button></div></div>`;
    ov.appendChild(d);
    d.addEventListener("click", (e) => {
      if (e.target.closest("[data-next]")) { cat = nx; paintCats(); paintList(); ov.querySelector("#mc-list").scrollTop = 0; d.remove(); }
      else if (e.target.closest("[data-back]")) d.remove();
      else if (e.target.closest("[data-home]")) { d.remove(); close(); }
    });
  }
  function setQ(r, v) {
    const p = prods.find((x) => x.id === r.dataset.id); if (!p) return;
    v = Math.max(0, Math.floor(Number(v) || 0));
    if (!saving.has(p.id) && v === Number(p.qty)) pend.delete(p.id); else pend.set(p.id, v);
    const inp = r.querySelector("input"); if (document.activeElement !== inp) inp.value = v;
    const btn = r.querySelector(".mc-sv");
    btn.className = pend.has(p.id) ? "mc-sv on" : "mc-sv";
    btn.textContent = saving.has(p.id) ? "저장 중…" : "저장";
    sum();
  }
  function onInput(e) { if (e.target.tagName === "INPUT") setQ(e.target.closest(".mc-row"), e.target.value); }
  async function onClick(e) {
    const r = e.target.closest(".mc-row"); if (!r) return;
    const d = e.target.closest("[data-d]");
    if (d) { const inp = r.querySelector("input"); const nv = Math.max(0, (Number(inp.value) || 0) + Number(d.dataset.d)); inp.value = nv; setQ(r, nv); return; }
    if (e.target.closest("[data-save]")) {
      const p = prods.find((x) => x.id === r.dataset.id); if (!p) return;
      const v = pend.has(p.id) ? pend.get(p.id) : Number(p.qty);
      if (bulk || saving.has(p.id)) return;
      if (!await saveOne(p, v) || pend.has(p.id) || !r.isConnected) return;
      if (document.activeElement && document.activeElement.matches("#mc-ov input") && !r.contains(document.activeElement)) return;
      const nx = r.nextElementSibling;
      if (nx && nx.classList.contains("mc-row")) {
        nx.scrollIntoView({ block: "nearest", behavior: "smooth" });
        nx.classList.add("mc-next"); setTimeout(() => nx.classList.remove("mc-next"), 1600);
      }
    }
  }

  // 재고조사 화면에서만 버튼을 보여줍니다 (조사 저장 버튼과 같은 때)
  // 폰에서는 큰 시작 버튼 + 분류별 바로가기 + 부족 재고 바로가기를 보여줍니다 (사진 전용 버튼은 없앰: 이제 사진이 기본으로 같이 나옴)
  const isPhone = () => window.matchMedia("(max-width: 900px)").matches;
  const staleRow = (days, nStale) => `<div class="mch-stale-row"><button type="button" class="mch-low mch-stale${nStale ? " has" : ""}" data-mc-stale><span>🕒 ${days}일 넘게 안 센 품목 <b>${nStale}</b>개</span><span>조사하기 ›</span></button><button type="button" class="mch-cfg" data-mc-stale-cfg aria-label="기준 일수 바꾸기">⚙</button></div>`;
  async function paintHome(box) {
    const prs = window.StockChange ? window.StockChange.products() : [];
    const cats = [...new Set(prs.map((p) => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
    const badge = () => { const t = document.getElementById("sb-low"); const n = t ? parseInt(t.textContent, 10) : NaN; return Number.isFinite(n) ? n : null; };   // 부족재고 메뉴에 붙는 숫자와 항상 같게
    let low = badge();
    if (low === null) { low = 0; try { if (window.LowCount) low = (await window.LowCount.list(prs)).length; } catch (e) {} }
    const days = await loadDays(), nStale = staleOf(prs, days).length;
    box.innerHTML = `${staleRow(days, nStale)}<div class="mch-t">분류별로 골라서 조사</div><div class="mch-grid">${cats.map((c) => `<button type="button" class="mch-c" data-mc-cat="${esc(c)}"><span>${esc(window.UI.icon(c) + " " + c)}</span><i>${prs.filter((p) => p.cat === c).length}</i></button>`).join("")}</div>` +
      `<button type="button" class="mch-low" data-mc-low><span>⚠️ 부족 재고 <b>${low}</b>개</span><span>발주 목록 ›</span></button>`;
  }
  function mount() {
    const head = document.querySelector("#sv-list .card-head"), a = document.getElementById("btn-stock-audit");
    if (!head || !a || document.getElementById("btn-mcount")) return;
    const b = document.createElement("button"); b.id = "btn-mcount"; b.className = "btn"; b.textContent = "📱 모바일재고조사"; b.hidden = a.hidden;
    const home = document.createElement("div"); home.id = "mc-home"; home.className = "mc-home"; home.hidden = true;
    const hbody = document.createElement("div"); home.appendChild(hbody);
    a.after(b); b.addEventListener("click", () => open(false));
    // PC: 재고조사 화면 버튼 줄 바로 아래에 '며칠 넘게 안 센 품목' 줄
    const pc = document.createElement("div"); pc.id = "mc-stale-pc"; pc.hidden = true;
    const paintPc = () => { if (!pc.hidden && window.StockChange) pc.innerHTML = staleRow(staleDays, staleOf(window.StockChange.products(), staleDays).length); };
    pc.addEventListener("click", (e) => {
      if (e.target.closest("[data-mc-stale-cfg]")) { daysPopup(paintPc); return; }
      if (e.target.closest("[data-mc-stale]")) open(false, "", staleDays);
    });
    const card = document.getElementById("sv-list"); const sib = head.nextElementSibling;
    head.after(home);
    head.after(pc);
    const list = document.getElementById("stock-list");   // 목록을 다시 그릴 때(저장·조사 후) 숫자도 새로
    if (list) new MutationObserver(paintPc).observe(list, { childList: true });
    home.addEventListener("click", (e) => {
      const c = e.target.closest("[data-mc-cat]"); if (c) { open(false, c.dataset.mcCat); return; }
      if (e.target.closest("[data-mc-stale-cfg]")) { daysPopup(() => paintHome(hbody)); return; }
      if (e.target.closest("[data-mc-stale]")) { open(false, "", staleDays); return; }
      if (e.target.closest("[data-mc-low]")) { const t = document.querySelector('#stock-sub .sub[data-sub="low"]'); if (t) t.click(); }
    });
    const sbl = document.getElementById("sb-low");
    if (sbl) new MutationObserver(() => { const n = parseInt(sbl.textContent, 10); const el = home.querySelector(".mch-low b"); if (el && Number.isFinite(n)) el.textContent = n; }).observe(sbl, { childList: true, characterData: true, subtree: true });
    const sync = () => {
      b.hidden = a.hidden;
      const ph = isPhone() && !a.hidden;
      b.classList.toggle("mc-big", ph); home.hidden = !ph;
      pc.hidden = isPhone() || a.hidden;
      if (!pc.hidden) loadDays().then(paintPc);
      if (ph) home.prepend(b); else if (b.parentNode === home) a.after(b);
      const mg = document.getElementById("stock-msg"); if (mg) mg.style.display = ph ? "none" : "";
      b.textContent = ph ? "📱 재고조사 시작하기" : "📱 모바일재고조사";
      if (ph) { try { window.StockChange && window.StockChange.reload().catch(() => {}).then(() => paintHome(hbody)); } catch (e) { paintHome(hbody); } }
    };
    new MutationObserver(sync).observe(a, { attributes: true, attributeFilter: ["hidden"] });
    window.matchMedia("(max-width: 900px)").addEventListener("change", sync);
    sync();
  }
  mount();
})();
