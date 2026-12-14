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
  const THK = "pcbang.mc.thumb";
  const thumbOn = () => { try { return localStorage.getItem(THK) !== "0"; } catch (e) { return true; } };
  async function open(withPhoto, startCat) {
    photo = !!withPhoto;
    try { if (window.StockChange) await window.StockChange.reload(); } catch (e) {}
    prods = window.StockChange ? window.StockChange.products().slice() : [];
    prods.sort((a, b) => String(a.name).localeCompare(String(b.name), "ko"));
    pend.clear(); cat = startCat || ""; q = "";
    ov = document.createElement("div"); ov.id = "mc-ov"; ov.className = photo ? "mc-photo" : "";
    ov.innerHTML = `<div class="mc-top"><b>${photo ? "📷 모바일 재고조사(사진)" : "📱 모바일 재고조사"}</b><span class="mc-sum" id="mc-sum"></span><button class="mc-x mc-thb" id="mc-thb"></button><button class="mc-x" id="mc-x">✕ 닫기</button></div>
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
    const chip = (c, label, n, last) => `<button class="mc-cat${cat === c ? " on" : ""}" data-c="${esc(c)}">${label} <i>${n}</i>${last ? `<em>${last}</em>` : ""}</button>`;
    const html = chip("", "전체", prods.length) + cats.map((c) => chip(c, esc(window.UI.icon(c) + " " + c), prods.filter((p) => p.cat === c).length, catLast(prods.filter((p) => p.cat === c)))).join("") + (has ? chip("__none", "분류 없음", prods.filter((p) => !p.cat).length, catLast(prods.filter((p) => !p.cat))) : "");
    ov.querySelector("#mc-cats").innerHTML = html; ov.querySelector("#mc-grid").innerHTML = html;
    ov.querySelector("#mc-catbtn").textContent = "▦ 분류 · " + catName() + " ▾";
  }
  function shown() {
    return prods.filter((p) => (!cat || (cat === "__none" ? !p.cat : p.cat === cat)) && (!q || (p.name + " " + (p.cat || "")).toLowerCase().includes(q)));
  }
  const two = (n) => String(n).padStart(2, "0");
  const audTxt = (p) => { if (!p.audited_at) return "조사 기록 없음"; const d = new Date(p.audited_at); return (p.audited_by ? `<span>${esc(p.audited_by)}</span> ` : "") + `<span>${d.getMonth() + 1}/${d.getDate()} ${two(d.getHours())}:${two(d.getMinutes())}</span>`; };   // 마지막 조사자 · 날짜
  const catLast = (list) => { let m = 0; list.forEach((p) => { const t = p.audited_at ? new Date(p.audited_at).getTime() : 0; if (t > m) m = t; }); if (!m) return "조사 전"; const d = new Date(m); return (d.getMonth() + 1) + "/" + d.getDate(); };   // 분류에서 가장 최근 조사일
  function row(p) {
    const cur = pend.has(p.id) ? pend.get(p.id) : Number(p.qty);
    const dirty = pend.has(p.id) && pend.get(p.id) !== Number(p.qty);
    const th = photo || !thumbOn() ? "" : (p.photo_url ? `<img class="mc-th" src="${esc(p.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<span class="mc-th none">${esc(window.UI.icon(p.cat))}</span>`);
    const info = `<div class="mc-nm${th ? " has-th" : ""}">${th}<div class="mc-nt"><b>${esc(p.name)}</b><small>현재 ${p.qty}${esc(p.unit || "개")} · ${esc(p.cat || "분류 없음")}</small></div><span class="mc-au${p.audited_at ? "" : " none"}">${audTxt(p)}</span></div>`;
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
    if (ok && !fail) showDone(ok);
  }
  // 저장 완료 화면: 다음 분류로 / 메인으로
  function catList() { return [...new Set(prods.map((p) => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko")); }
  async function showDone(n) {
    if (!ov) return;
    const bt = document.getElementById("sb-low"), bn = bt ? parseInt(bt.textContent, 10) : NaN;
    let low = Number.isFinite(bn) ? bn : 0; if (!Number.isFinite(bn)) { try { if (window.LowCount) low = (await window.LowCount.list(prods)).length; } catch (e) {} }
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
        { const au = r.querySelector(".mc-au"); if (au) { au.innerHTML = audTxt(p); au.classList.remove("none"); } }
        sum();
      } catch (err) { btn.textContent = "실패 · 다시"; btn.classList.add("on"); }
      btn.disabled = false;
    }
  }

  // 재고조사 화면에서만 버튼을 보여줍니다 (조사 저장 버튼과 같은 때)
  // 폰에서는 큰 시작 버튼 + 분류별 바로가기 + 부족 재고 바로가기를 보여줍니다 (사진 전용 버튼은 없앰: 이제 사진이 기본으로 같이 나옴)
  const isPhone = () => window.matchMedia("(max-width: 900px)").matches;
  async function paintHome(box) {
    const prs = window.StockChange ? window.StockChange.products() : [];
    const cats = [...new Set(prs.map((p) => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
    const badge = () => { const t = document.getElementById("sb-low"); const n = t ? parseInt(t.textContent, 10) : NaN; return Number.isFinite(n) ? n : null; };   // 부족재고 메뉴에 붙는 숫자와 항상 같게
    let low = badge();
    if (low === null) { low = 0; try { if (window.LowCount) low = (await window.LowCount.list(prs)).length; } catch (e) {} }
    box.innerHTML = `<div class="mch-t">분류별로 골라서 조사</div><div class="mch-grid">${cats.map((c) => `<button type="button" class="mch-c" data-mc-cat="${esc(c)}"><span>${esc(window.UI.icon(c) + " " + c)}</span><i>${prs.filter((p) => p.cat === c).length}</i></button>`).join("")}</div>` +
      `<button type="button" class="mch-low" data-mc-low><span>⚠️ 부족 재고 <b>${low}</b>개</span><span>발주 목록 ›</span></button>`;
  }
  function mount() {
    const head = document.querySelector("#sv-list .card-head"), a = document.getElementById("btn-stock-audit");
    if (!head || !a || document.getElementById("btn-mcount")) return;
    const b = document.createElement("button"); b.id = "btn-mcount"; b.className = "btn"; b.textContent = "📱 모바일재고조사"; b.hidden = a.hidden;
    const home = document.createElement("div"); home.id = "mc-home"; home.className = "mc-home"; home.hidden = true;
    const hbody = document.createElement("div"); home.appendChild(hbody);
    a.after(b); b.addEventListener("click", () => open(false));
    const card = document.getElementById("sv-list"); const sib = head.nextElementSibling;
    head.after(home);
    home.addEventListener("click", (e) => {
      const c = e.target.closest("[data-mc-cat]"); if (c) { open(false, c.dataset.mcCat); return; }
      if (e.target.closest("[data-mc-low]")) { const t = document.querySelector('#stock-sub .sub[data-sub="low"]'); if (t) t.click(); }
    });
    const sbl = document.getElementById("sb-low");
    if (sbl) new MutationObserver(() => { const n = parseInt(sbl.textContent, 10); const el = home.querySelector(".mch-low b"); if (el && Number.isFinite(n)) el.textContent = n; }).observe(sbl, { childList: true, characterData: true, subtree: true });
    const sync = () => {
      b.hidden = a.hidden;
      const ph = isPhone() && !a.hidden;
      b.classList.toggle("mc-big", ph); home.hidden = !ph;
      if (ph) home.prepend(b); else if (b.parentNode === home) a.after(b);
      const mg = document.getElementById("stock-msg"); if (mg) mg.style.display = ph ? "none" : "";
      b.textContent = ph ? "📱 재고조사 시작하기" : "📱 모바일재고조사";
      if (ph) { try { window.StockChange && window.StockChange.reload().catch(() => {}).then(() => paintHome(hbody)); } catch (e) { paintHome(hbody); } }
    };
    new MutationObserver(sync).observe(a, { attributes: true, attributeFilter: ["hidden"] });
    sync();
  }
  mount();
})();
