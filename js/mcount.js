// 모바일 재고조사: 전체화면 · 검색 · 카테고리 · +/- · 저장(재고에 바로 반영)
(function () {
  const { esc } = window.UI;
  const T = "products";
  let ov = null, prods = [], cat = "", q = "", photo = false;
  const LK = "pcbang.mc.layout";
  const getLay = () => { try { return localStorage.getItem(LK) === "rail" ? "rail" : "btn"; } catch (e) { return "btn"; } };
  const setLay = (v) => { try { localStorage.setItem(LK, v); } catch (e) {} };
  const pend = new Map(); // id -> 입력 중인 수량

  function lock(on) { document.documentElement.style.overflow = on ? "hidden" : ""; }
  async function open(withPhoto) {
    photo = !!withPhoto;
    try { if (window.StockChange) await window.StockChange.reload(); } catch (e) {}
    prods = window.StockChange ? window.StockChange.products().slice() : [];
    prods.sort((a, b) => String(a.name).localeCompare(String(b.name), "ko"));
    pend.clear(); cat = ""; q = "";
    ov = document.createElement("div"); ov.id = "mc-ov"; ov.className = photo ? "mc-photo" : "";
    ov.innerHTML = `<div class="mc-top"><b>${photo ? "📷 모바일 재고조사(사진)" : "📱 모바일 재고조사"}</b><span class="mc-sum" id="mc-sum"></span><button class="mc-x" id="mc-x">✕ 닫기</button></div>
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
    if (pend.size && !confirm("저장하지 않은 수량이 " + pend.size + "개 있어요. 닫을까요?")) return;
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
    const chip = (c, label, n) => `<button class="mc-cat${cat === c ? " on" : ""}" data-c="${esc(c)}">${label} <i>${n}</i></button>`;
    const html = chip("", "전체", prods.length) + cats.map((c) => chip(c, esc(window.UI.icon(c) + " " + c), prods.filter((p) => p.cat === c).length)).join("") + (has ? chip("__none", "분류 없음", prods.filter((p) => !p.cat).length) : "");
    ov.querySelector("#mc-cats").innerHTML = html; ov.querySelector("#mc-grid").innerHTML = html;
    ov.querySelector("#mc-catbtn").textContent = "▦ 분류 · " + catName() + " ▾";
  }
  function shown() {
    return prods.filter((p) => (!cat || (cat === "__none" ? !p.cat : p.cat === cat)) && (!q || (p.name + " " + (p.cat || "")).toLowerCase().includes(q)));
  }
  function row(p) {
    const cur = pend.has(p.id) ? pend.get(p.id) : Number(p.qty);
    const dirty = pend.has(p.id) && pend.get(p.id) !== Number(p.qty);
    const info = `<div class="mc-nm"><b>${esc(p.name)}</b><small>현재 ${p.qty}${esc(p.unit || "개")} · ${esc(p.cat || "분류 없음")}</small></div>`;
    const ctl = `<div class="mc-q"><button data-d="-1" aria-label="빼기">−</button><input type="number" inputmode="numeric" min="0" value="${cur}" /><button data-d="1" aria-label="더하기">+</button></div>`;
    const sv = `<button class="mc-sv${dirty ? " on" : ""}" data-save>저장</button>`;
    if (!photo) return `<div class="mc-row" data-id="${p.id}">${info}${ctl}${sv}</div>`;
    const img = p.photo_url ? `<img class="mc-ph" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<div class="mc-ph none">${esc(window.UI.icon(p.cat))}</div>`;
    return `<div class="mc-row mc-prow" data-id="${p.id}">${img}<div class="mc-pr">${info}<div class="mc-pl">${ctl}${sv}</div></div></div>`;
  }
  function paintList() {
    const rows = shown();
    ov.querySelector("#mc-list").innerHTML = rows.length ? rows.map(row).join("") : `<div class="mc-empty">해당하는 품목이 없어요.</div>`;
    sum();
  }
  function sum() {
    const el = ov && ov.querySelector("#mc-sum"); if (el) el.textContent = pend.size ? `미저장 ${pend.size}` : "";
    const b = ov && ov.querySelector("#mc-all"); if (b && !b.dataset.busy) { b.textContent = pend.size ? `일괄 저장 (${pend.size}개)` : "일괄 저장"; b.classList.toggle("on", pend.size > 0); }
  }
  async function saveOne(p, v) {
    await window.StockChange.changeQty(p, v, "재고조사");
    await Store.update(T, p.id, { audited_at: new Date().toISOString() });
    pend.delete(p.id);
  }
  async function saveAll() {
    const b = ov.querySelector("#mc-all");
    if (!pend.size) { b.textContent = "저장할 변경이 없어요"; setTimeout(sum, 1500); return; }
    b.dataset.busy = "1"; b.disabled = true;
    const ids = [...pend.keys()]; let ok = 0, fail = 0;
    for (const id of ids) {
      const p = prods.find((x) => x.id === id); if (!p) continue;
      b.textContent = `저장 중… ${ok + fail}/${ids.length}`;
      try { await saveOne(p, pend.get(id)); ok++; } catch (e) { fail++; }
    }
    delete b.dataset.busy; b.disabled = false;
    paintList();
    b.textContent = fail ? `${ok}개 저장, ${fail}개 실패 · 다시 누르세요` : `${ok}개 저장 완료`;
    setTimeout(sum, 2500);
  }
  function setQ(r, v) {
    const p = prods.find((x) => x.id === r.dataset.id); if (!p) return;
    v = Math.max(0, Math.floor(Number(v) || 0));
    if (v === Number(p.qty)) pend.delete(p.id); else pend.set(p.id, v);
    const inp = r.querySelector("input"); if (document.activeElement !== inp) inp.value = v;
    r.querySelector(".mc-sv").classList.toggle("on", pend.has(p.id)); r.querySelector(".mc-sv").textContent = "저장";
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
      const btn = r.querySelector(".mc-sv"); btn.disabled = true; btn.textContent = "저장 중…";
      try {
        await saveOne(p, v);
        btn.className = "mc-sv done"; btn.textContent = "저장됨";
        r.querySelector(".mc-nm small").textContent = `현재 ${p.qty}${p.unit || "개"} · ${p.cat || "분류 없음"}`;
        sum();
      } catch (err) { btn.textContent = "실패 · 다시"; btn.classList.add("on"); }
      btn.disabled = false;
    }
  }

  // 재고조사 화면에서만 버튼을 보여줍니다 (조사 저장 버튼과 같은 때)
  function mount() {
    const head = document.querySelector("#sv-list .card-head"), a = document.getElementById("btn-stock-audit");
    if (!head || !a || document.getElementById("btn-mcount")) return;
    const b = document.createElement("button"); b.id = "btn-mcount"; b.className = "btn"; b.textContent = "📱 모바일재고조사"; b.hidden = a.hidden;
    const b2 = document.createElement("button"); b2.id = "btn-mcount-photo"; b2.className = "btn"; b2.textContent = "📷 모바일재고조사(사진)"; b2.hidden = a.hidden;
    a.after(b); b.after(b2); b.addEventListener("click", () => open(false)); b2.addEventListener("click", () => open(true));
    new MutationObserver(() => { b.hidden = b2.hidden = a.hidden; }).observe(a, { attributes: true, attributeFilter: ["hidden"] });
  }
  mount();
})();
