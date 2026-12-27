// 메뉴 편집: 끌어서 순서를 바꾸고, 다른 묶음으로 옮기고, 묶음을 만들고, 안 쓰는 메뉴는 숨깁니다.
// 저장하면 store_settings.nav_json 에 한 줄 목록으로 들어가 모든 기기·같은 매장에 똑같이 적용됩니다.
//   "t:탭이름" = 메뉴, "g:번호" = 기본 묶음 제목, "g:c:이름" = 직접 만든 묶음, "x:t:탭이름" = 숨김 표시
// 묶음에 속하는 메뉴는 "바로 앞의 묶음 제목" 으로 정합니다 (첫 묶음 앞의 메뉴 = 맨 위 줄에 바로 보이는 메뉴).
(function () {
  const nav = document.getElementById("tabs");
  if (!nav) return;
  const sb = () => window.Store.client();
  const items = () => [...nav.querySelectorAll(".tab, .tab-grp")].filter((el) => !el.classList.contains("tab-fold"));
  const isGrp = (el) => el.classList.contains("tab-grp");
  const keyOf = (el) => (isGrp(el) ? (el.dataset.custom ? "g:c:" + el.dataset.custom : "g:" + el.dataset.o0) : "t:" + (el.dataset.tab || el.dataset.copy || el.id));
  const num = (el) => Number(el.style.getPropertyValue("--o")) || 0;
  items().forEach((el) => { el.dataset.o0 = String(num(el)); });   // 기본 순서 기억
  const sorted = () => items().map((el, i) => ({ el, i })).sort((a, b) => num(a.el) - num(b.el) || a.i - b.i).map((x) => x.el);
  const renumber = (seq) => seq.forEach((el, i) => el.style.setProperty("--o", String((i + 1) * 10)));
  const esc = (s) => window.Common.esc(s);

  const st = document.createElement("style");
  st.textContent = "#tabs .ns-off{display:none!important}";
  document.head.appendChild(st);

  function mkGroup(name) {
    const g = document.createElement("span");
    g.className = "tab-grp"; g.dataset.custom = name; g.dataset.ic = "📁"; g.textContent = name; g.dataset.o0 = "99999";
    nav.appendChild(g); return g;
  }
  // 저장된 배치 적용 (새로 생긴 메뉴는 원래 묶음의 맨 끝에 끼워 넣음)
  function apply(list) {
    items().forEach((el) => el.classList.remove("ns-off"));
    nav.querySelectorAll(".tab-grp[data-custom]").forEach((g) => { if (!(list || []).includes("g:c:" + g.dataset.custom)) g.remove(); });
    if (!Array.isArray(list) || !list.length) return;
    list.forEach((k) => { if (k.indexOf("g:c:") === 0 && !items().some((el) => keyOf(el) === k)) mkGroup(k.slice(4)); });
    const all = items(), map = new Map(all.map((el) => [keyOf(el), el]));
    const hidden = new Set(list.filter((k) => k.indexOf("x:") === 0).map((k) => k.slice(2)));
    const seq = list.filter((k) => map.has(k)).map((k) => map.get(k));
    const have = new Set(seq);
    all.filter((el) => !have.has(el)).sort((a, b) => Number(a.dataset.o0) - Number(b.dataset.o0)).forEach((el) => {
      const base = Math.floor(Number(el.dataset.o0) / 10) * 10;
      let at = seq.length;
      for (let i = 0; i < seq.length; i++) {   // 다음 묶음 제목 바로 앞
        if (isGrp(seq[i]) && !seq[i].dataset.custom && Number(seq[i].dataset.o0) > base) { at = i; break; }
      }
      seq.splice(at, 0, el);
    });
    if (!list.includes("t:tab-ipgo") && !hidden.has("t:tab-ipgo")) {   // 「입고 확인」 새 메뉴: 재고·구매 묶음을 통째로 맨 위 묶음 바로 아래로 올리고, 입고 확인을 그 묶음 맨 위에 둠
      const ip = map.get("t:tab-ipgo"), gi = seq.findIndex((e) => keyOf(e) === "g:30");
      if (ip && gi >= 0) {
        let ge = seq.findIndex((e, i) => i > gi && isGrp(e)); if (ge < 0) ge = seq.length;
        const blk = seq.splice(gi, ge - gi), bi = blk.indexOf(ip);
        if (bi > 1) { blk.splice(bi, 1); blk.splice(1, 0, ip); }
        const first = seq.findIndex((e) => isGrp(e));
        seq.splice(first < 0 ? seq.length : first, 0, ...blk);
      }
    }
    renumber(seq);
    all.forEach((el) => { if (!isGrp(el) && hidden.has(keyOf(el))) el.classList.add("ns-off"); });
  }
  function reset() {
    nav.querySelectorAll(".tab-grp[data-custom]").forEach((g) => g.remove());
    items().forEach((el) => { el.style.setProperty("--o", el.dataset.o0); el.classList.remove("ns-off"); });
  }
  async function load() {
    try { const { data } = await sb().from("store_settings").select("nav_json").maybeSingle(); if (data && data.nav_json) apply(data.nav_json); } catch (e) {}
  }
  async function save(list) {
    const { data: s } = await sb().auth.getSession();
    const { error } = await sb().from("store_settings").upsert({ user_id: s.session.user.id, nav_json: list, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw error;
  }

  // ---- 편집 화면 ----
  let S = null;   // { top:[{k}], groups:[{k,name,tabs:[{k,hide}]}], fixed:[k], info:{k:{ic,tl}} }
  function readState() {
    const info = {}, top = [], groups = [], fixed = []; let cur = null;
    sorted().forEach((el) => {
      const k = keyOf(el);
      if (isGrp(el)) { cur = { k, name: el.textContent.replace(/\s+/g, " ").trim(), custom: !!el.dataset.custom, tabs: [] }; groups.push(cur); return; }
      const ti = el.querySelector(".ti"), tl = el.querySelector(".tl");
      info[k] = { ic: ti ? ti.textContent.trim() : "", tl: tl ? tl.textContent.trim() : (el.textContent || "").trim() };
      if (num(el) >= 500) { fixed.push(k); return; }
      const it = { k, hide: el.classList.contains("ns-off") };
      (cur ? cur.tabs : top).push(it);
    });
    return { top, groups, fixed, info };
  }
  const label = (k) => { const i = S.info[k] || { ic: "", tl: k }; return (i.ic ? i.ic + " " : "") + i.tl; };
  const findTab = (k) => { const a = [{ arr: S.top }, ...S.groups.map((g) => ({ arr: g.tabs, g }))]; for (const z of a) { const i = z.arr.findIndex((x) => x.k === k); if (i >= 0) return { ...z, i }; } return null; };
  const chip = (it) => `<div class="ne-c" draggable="true" data-chip="${esc(it.k)}"><span class="d">⠿</span>${esc(label(it.k))}<button class="x" data-hide="${esc(it.k)}" title="숨기기">✕</button></div>`;
  function paint() {
    const root = document.getElementById("nav-edit"); if (!root) return;
    const vis = (arr) => arr.filter((x) => !x.hide);
    const hid = [...S.top.filter((x) => x.hide), ...S.groups.flatMap((g) => g.tabs.filter((x) => x.hide))];
    const prev = [...vis(S.top).map((x) => `<span class="t">${esc(label(x.k))}</span>`), ...S.groups.filter((g) => vis(g.tabs).length).map((g) => `<span class="t">${g.custom ? "📁" : ""}${esc(g.name)} ▾</span>`)].join("");
    root.querySelector(".ne-body").innerHTML = `
      <div class="ne-cap">미리보기 (저장하면 이렇게 보여요)</div><div class="ne-bar">${prev}</div>
      <div class="ne-cap">맨 위 줄에 바로 보이는 메뉴</div><div class="ne-g ne-top" data-zone="top">${vis(S.top).map(chip).join("") || '<span class="ne-empty">여기로 끌어 놓으면 맨 위 줄에 바로 보여요</span>'}</div>
      <div class="ne-cap">묶음 (묶음 이름을 눌러 펼쳐 보는 메뉴들) — 묶음 제목도 끌어서 순서를 바꿀 수 있어요</div>
      <div class="ne-cols">${S.groups.map((g) => `<div class="ne-g" data-gcard="${esc(g.k)}" data-zone="${esc(g.k)}"><div class="ne-gh" draggable="true" data-gh="${esc(g.k)}"><span class="h">⠿</span>${esc(g.name)}<small>${vis(g.tabs).length}개</small>${g.custom ? `<button class="x" data-gdel="${esc(g.k)}" title="묶음 지우기">✕</button>` : ""}</div>${vis(g.tabs).map(chip).join("") || '<span class="ne-empty">비어 있어요</span>'}</div>`).join("")}
        <div class="ne-add" data-gadd="1">＋ 새 묶음 만들기</div>
        <div class="ne-hide" data-zone="hide"><div class="ne-gh2">🙈 숨긴 메뉴 (메뉴바에 안 보임)</div>${hid.map((it) => `<div class="ne-c off" draggable="true" data-chip="${esc(it.k)}"><span class="d">⠿</span>${esc(label(it.k))}<button class="x" data-show="${esc(it.k)}">다시 보이기</button></div>`).join("") || '<span class="ne-empty">없음</span>'}</div>
      </div>`;
  }
  function build() {
    if (document.getElementById("nav-edit")) return;
    const css = document.createElement("style");
    css.textContent = `#nav-edit{position:fixed;inset:0;z-index:10000;background:linear-gradient(#FCD535,#FCCE2B);overflow:auto;padding:26px 40px;font-family:inherit;color:#222}
#nav-edit h2{margin:0 0 4px;font-size:26px;font-weight:900}#nav-edit .ne-sub{font-size:14px;color:#5b4a1e;margin-bottom:14px}
#nav-edit .ne-btns{position:absolute;right:40px;top:26px;display:flex;gap:8px}#nav-edit .ne-btns button{padding:10px 18px;border-radius:12px;font-weight:900;font-size:14px;background:#fff;border:1px solid #ddd;cursor:pointer}#nav-edit .ne-btns .p{background:#222;color:#FCD535;border-color:#222}
#nav-edit .ne-cap{font-size:12px;font-weight:800;color:#5b4a1e;margin:14px 2px 6px}
#nav-edit .ne-bar{background:#fff;border-radius:16px;padding:10px 14px;display:flex;gap:6px;flex-wrap:wrap}#nav-edit .ne-bar .t{font-size:13px;font-weight:800;color:#6B7684;padding:6px 10px}
#nav-edit .ne-cols{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
#nav-edit .ne-g{background:#fff;border-radius:16px;padding:12px;min-height:80px}#nav-edit .ne-top{display:flex;gap:8px;flex-wrap:wrap;min-height:56px}
#nav-edit .ne-gh{display:flex;align-items:center;gap:6px;font-weight:900;font-size:15px;margin-bottom:8px;cursor:grab}#nav-edit .ne-gh .h{color:#bbb}#nav-edit .ne-gh small{margin-left:auto;font-weight:600;color:#999;font-size:11px}
#nav-edit .ne-c{display:flex;align-items:center;gap:8px;background:#FFF7DA;border:1px solid #F1DFA0;border-radius:10px;padding:8px 10px;margin-bottom:6px;font-size:14px;font-weight:700;cursor:grab;user-select:none}#nav-edit .ne-top .ne-c{margin-bottom:0}
#nav-edit .ne-c .d{color:#c9b97a}#nav-edit .x{margin-left:auto;border:0;background:transparent;color:#999;font-size:12px;font-weight:700;cursor:pointer}
#nav-edit .ne-c.dragging{opacity:.35}#nav-edit .over{outline:2px dashed #E0A000}
#nav-edit .ne-hide{background:#EEE;border-radius:16px;padding:12px;min-height:80px}#nav-edit .ne-hide .ne-c{background:#fafafa;border-color:#ddd;color:#999}#nav-edit .ne-gh2{font-weight:900;font-size:15px;margin-bottom:8px;color:#666}
#nav-edit .ne-add{border:2px dashed #E0C25A;border-radius:16px;display:flex;align-items:center;justify-content:center;font-weight:800;color:#8a6d00;min-height:80px;cursor:pointer}
#nav-edit .ne-empty{font-size:12px;color:#aaa}#nav-edit .ne-msg{margin-top:12px;font-size:13px;font-weight:700}`;
    document.head.appendChild(css);
    const root = document.createElement("div");
    root.id = "nav-edit";
    root.innerHTML = `<div class="ne-btns"><button id="ne-reset">기본 배치로 되돌리기</button><button id="ne-cancel">취소</button><button id="ne-save" class="p">저장</button></div><h2>메뉴 편집</h2><div class="ne-sub">메뉴를 마우스로 끌어서 순서를 바꾸거나 다른 묶음으로 옮기세요. 저장하면 모든 기기에 적용돼요.</div><div class="ne-body"></div><div class="ne-msg" id="ne-msg"></div>`;
    document.body.appendChild(root);
    let drag = null;   // {type:"chip"|"grp", k}
    const msg = (t) => { document.getElementById("ne-msg").textContent = t || ""; };
    const zoneOf = (e) => e.target.closest("[data-zone]");
    root.addEventListener("dragstart", (e) => {
      const c = e.target.closest("[data-chip]"), h = e.target.closest("[data-gh]");
      if (c) drag = { type: "chip", k: c.dataset.chip }; else if (h) drag = { type: "grp", k: h.dataset.gh }; else return;
      try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", drag.k); } catch (x) {}
      (c || h.closest("[data-gcard]")).classList.add("dragging");
    });
    root.addEventListener("dragend", () => { drag = null; root.querySelectorAll(".dragging,.over").forEach((x) => x.classList.remove("dragging", "over")); });
    root.addEventListener("dragover", (e) => {
      if (!drag) return;
      const tgt = drag.type === "chip" ? zoneOf(e) : e.target.closest("[data-gcard]");
      if (!tgt) return; e.preventDefault();
      root.querySelectorAll(".over").forEach((x) => x.classList.remove("over")); tgt.classList.add("over");
    });
    root.addEventListener("drop", (e) => {
      if (!drag) return; e.preventDefault();
      if (drag.type === "grp") {
        const card = e.target.closest("[data-gcard]"); if (!card || card.dataset.gcard === drag.k) return;
        const gi = S.groups.findIndex((g) => g.k === drag.k), g = S.groups.splice(gi, 1)[0];
        let ti = S.groups.findIndex((x) => x.k === card.dataset.gcard); const r = card.getBoundingClientRect();
        if (e.clientX > r.left + r.width / 2) ti++;
        S.groups.splice(ti, 0, g); paint(); return;
      }
      const z = zoneOf(e); if (!z) return;
      const f = findTab(drag.k); if (!f) return; const it = f.arr.splice(f.i, 1)[0];
      if (z.dataset.zone === "hide") { it.hide = true; f.arr.splice(Math.min(f.i, f.arr.length), 0, it); paint(); return; }   // 숨김: 원래 묶음에 남겨 둠
      it.hide = false;
      const dest = z.dataset.zone === "top" ? S.top : (S.groups.find((g) => g.k === z.dataset.zone) || {}).tabs; if (!dest) { f.arr.splice(f.i, 0, it); return; }
      const over = e.target.closest("[data-chip]"); let at = dest.length;
      if (over && over.dataset.chip === drag.k) { f.arr.splice(f.i, 0, it); it.hide = false; paint(); return; }
      if (over && over.dataset.chip !== drag.k) { const oi = dest.findIndex((x) => x.k === over.dataset.chip); if (oi >= 0) { const r = over.getBoundingClientRect(), horiz = z.dataset.zone === "top"; at = oi + ((horiz ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2) ? 1 : 0); } }
      dest.splice(at, 0, it); paint();
    });
    root.addEventListener("click", async (e) => {
      const b = e.target.closest("button, [data-gadd]"); if (!b) return;
      if (b.dataset.hide) { const f = findTab(b.dataset.hide); if (f) { f.arr[f.i].hide = true; paint(); } return; }
      if (b.dataset.show) { const f = findTab(b.dataset.show); if (f) { f.arr[f.i].hide = false; paint(); } return; }
      if (b.dataset.gdel) { const g = S.groups.find((x) => x.k === b.dataset.gdel); if (!g) return; if (g.tabs.length && !confirm("이 묶음에 있는 메뉴는 맨 위 줄로 옮겨져요. 지울까요?")) return; S.top.push(...g.tabs); S.groups = S.groups.filter((x) => x !== g); paint(); return; }
      if (b.dataset.gadd) { const n = (prompt("새 묶음 이름 (10글자까지)", "") || "").trim().slice(0, 10).replace(/[|]/g, ""); if (!n) return; if (S.groups.some((g) => g.name === n)) return alert("같은 이름의 묶음이 있어요."); S.groups.push({ k: "g:c:" + n, name: n, custom: true, tabs: [] }); paint(); return; }
      if (b.id === "ne-cancel") return close();
      if (b.id === "ne-reset") { if (!confirm("메뉴를 처음(기본) 배치로 되돌릴까요? 숨긴 메뉴와 만든 묶음도 모두 없어져요.")) return; try { msg("저장 중…"); reset(); await save(null); S = readState(); paint(); msg("기본 배치로 되돌렸어요."); } catch (er) { msg("저장 실패: " + (er.message || er)); } return; }
      if (b.id === "ne-save") {
        try {
          msg("저장 중…");
          const list = [], hid = [];
          const put = (arr) => arr.forEach((x) => { list.push(x.k); if (x.hide) hid.push("x:" + x.k); });
          put(S.top); S.groups.forEach((g) => { list.push(g.k); put(g.tabs); }); S.fixed.forEach((k) => list.push(k));
          const out = list.concat(hid);
          await save(out); apply(out); msg("저장했어요."); setTimeout(close, 500);
        } catch (er) { msg("저장 실패: " + (er.message || er)); }
      }
    });
    function close() { root.remove(); document.body.style.overflow = ""; }
  }
  async function open() {
    if (!(await window.Common.askAdmin({ key: "navsort", text: "메뉴를 편집하려면 관리자 비밀번호가 필요해요." }))) return;
    S = readState(); build(); paint(); document.body.style.overflow = "hidden";
  }

  // ---- 열기 버튼: 왼쪽 메뉴 아래(기존 위치) + 맨 위 오른쪽 (가로 메뉴 스타일에서도 보이게) ----
  const btn = document.createElement("button");
  btn.id = "nav-sort"; btn.className = "nav-sort"; btn.style.setProperty("--o", "9999");
  btn.innerHTML = '<span class="ti">↕</span><span class="tl">메뉴 편집</span>';
  nav.appendChild(btn); btn.addEventListener("click", open);
  const tr = document.querySelector(".top-right");
  if (tr) { const b2 = document.createElement("button"); b2.id = "nav-edit-open"; b2.className = "btn small"; b2.textContent = "☰ 메뉴 편집"; b2.addEventListener("click", open); tr.appendChild(b2); }

  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); load(); };
})();
