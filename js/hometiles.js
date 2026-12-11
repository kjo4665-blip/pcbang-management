// 첫 화면 위쪽 칸: 한 줄 5칸 x 2줄(10칸). 관리자 모드에서 칸을 눌러 숫자 칸·메뉴 바로가기를 고르면 store_settings.tiles_json 에 저장 → 모든 기기 공통.
(function () {
  const COLS = 5, N = 10;
  const BUILT = { cash: "💰 시재 정산", notice: "📢 공지사항", att: "🟢 오늘 출근", repair: "🖥️ 고장 중 PC", low: "⚠️ 부족 재고", audit: "📋 재고조사", order: "🛒 주문하기", recv: "🚚 입고확인" };
  const DEF = ["cash", "notice", "att", "repair", "low", "audit", "order", "recv", "", ""];
  let layout = DEF.slice(), data = {}, openIdx = -1;
  const sb = () => window.Store.client();
  const box = () => document.getElementById("hm-tiles");
  const isAdm = () => !document.body.classList.contains("pc-normal") && !document.body.classList.contains("ml-lock");
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // 왼쪽 메뉴에서 메뉴 목록을 읽는다 (묶음 제목 → 그 아래 메뉴들)
  function menus() {
    const nav = document.getElementById("tabs"); if (!nav) return [];
    const o = (el) => Number(el.style.getPropertyValue("--o")) || 0;
    const grps = [...nav.querySelectorAll(".tab-grp")].map((g) => ({ name: g.textContent.trim(), o: o(g), items: [] })).sort((a, b) => a.o - b.o);
    [...nav.querySelectorAll(".tab[data-tab]")].forEach((b) => {
      if (b.id === "ml-admin" || b.id === "pc-admin") return;
      const ti = b.querySelector(".ti"), tl = b.querySelector(".tl"); if (!tl) return;
      let g = null; grps.forEach((x) => { if (x.o <= o(b)) g = x; });
      (g || grps[0] || { items: [] }).items.push({ key: "go:" + b.dataset.tab, tab: b.dataset.tab, ico: ti ? ti.textContent.trim() : "", label: tl.textContent.trim(), o: o(b) });
    });
    grps.forEach((g) => g.items.sort((a, b) => a.o - b.o));
    return grps.filter((g) => g.items.length);
  }
  const shortcut = (key) => {
    const tab = key.slice(3), b = document.querySelector(`.tab[data-tab="${tab}"]`); if (!b) return null;
    const ti = b.querySelector(".ti"), tl = b.querySelector(".tl");
    return { go: tab, tone: "btn", html: `<span class="hm-ico">${ti ? esc(ti.textContent.trim()) : ""}</span><div class="hm-tb"><div class="hm-n hm-nb">${tl ? esc(tl.textContent.trim()) : tab}</div></div>` };
  };
  const label = (key) => (BUILT[key] || (() => { const b = document.querySelector(`.tab[data-tab="${key.slice(3)}"]`); return b ? ((b.querySelector(".ti") || {}).textContent || "").trim() + " " + ((b.querySelector(".tl") || {}).textContent || "").trim() : key; })());
  const valid = (k) => !!BUILT[k] || (k.startsWith("go:") && !!document.querySelector(`.tab[data-tab="${k.slice(3)}"]`));
  const norm = (a) => { const l = Array.isArray(a) ? a.slice(0, N).map((k) => (typeof k === "string" && k && valid(k) ? k : "")) : DEF.slice(); while (l.length < N) l.push(""); const seen = new Set(); return l.map((k) => (k && !seen.has(k) ? (seen.add(k), k) : "")); };

  function menuEl(i) {
    const m = document.createElement("div"); m.className = "hm-menu hm-tmenu" + (i % COLS >= 3 ? " r" : "");
    const opt = (k, t) => `<button type="button" data-tset="${esc(k)}" class="${layout[i] === k ? "on" : ""}">${layout[i] === k ? "✓ " : ""}${esc(t)}</button>`;
    let h = `<div class="hm-menu-h">이 칸에 넣을 것</div>` + opt("", "빈칸으로 두기");
    h += `<div class="hm-menu-g">숫자 칸 · 버튼</div>` + Object.keys(BUILT).map((k) => opt(k, BUILT[k])).join("");
    menus().forEach((g) => { h += `<div class="hm-menu-g">${esc(g.name)} (바로가기)</div>` + g.items.map((x) => opt(x.key, `${x.ico} ${x.label}`)).join(""); });
    h += `<div class="hm-menu-n">이미 다른 칸에 있으면 두 칸의 자리가 서로 바뀝니다.</div>`;
    m.innerHTML = h; return m;
  }

  function render(map) {
    if (map) data = map;
    const b = box(); if (!b) return;
    const adm = isAdm();
    b.innerHTML = "";
    for (let r = 0; r < N / COLS; r++) {
      const rowEmpty = layout.slice(r * COLS, r * COLS + COLS).every((k) => !k);
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c, k = layout[i], cell = document.createElement("div");
        cell.className = "hm-tcell" + (k ? "" : " empty") + (rowEmpty && !adm ? " rowhide" : "");
        const t = k ? (k.startsWith("go:") ? shortcut(k) : data[k]) : null;
        if (t) {
          cell.innerHTML = `<div class="hm-tile ${t.tone || ""}" data-key="${esc(k)}" data-go="${esc(t.go)}"${t.sub ? ` data-sub="${esc(t.sub)}"` : ""}>${t.html}</div>`;
          if (adm) cell.insertAdjacentHTML("beforeend", `<button type="button" class="hm-tpick" data-tpick="${i}" title="이 칸 바꾸기">⇄</button>`);
        } else if (adm && !k) {
          cell.innerHTML = `<button type="button" class="hm-tempty" data-tpick="${i}">＋ 빈칸<br><small>눌러서 메뉴 고르기</small></button>`;
        }
        if (adm && openIdx === i) cell.appendChild(menuEl(i));
        b.appendChild(cell);
      }
    }
  }
  async function save() {
    try {
      const { data: s } = await sb().auth.getSession();
      const { error } = await sb().from("store_settings").upsert({ user_id: s.session.user.id, tiles_json: layout, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) throw error;
    } catch (e) { alert("칸 배치를 저장하지 못했어요: " + (e.message || e)); }
  }
  async function load() {
    try { const { data: d } = await sb().from("store_settings").select("tiles_json").maybeSingle(); if (d && d.tiles_json) { layout = norm(d.tiles_json); render(); } } catch (e) {}
  }
  document.addEventListener("click", (e) => {
    const st = e.target.closest("[data-tset]"), pk = e.target.closest("[data-tpick]");
    if (st) {
      const i = openIdx, k = st.dataset.tset, j = k ? layout.indexOf(k) : -1;
      if (j >= 0 && j !== i) layout[j] = layout[i];
      layout[i] = k; openIdx = -1; render(); save(); return;
    }
    if (pk) { const i = Number(pk.dataset.tpick); openIdx = openIdx === i ? -1 : i; render(); return; }
    if (openIdx >= 0 && !e.target.closest(".hm-tmenu")) { openIdx = -1; render(); }
  });
  new MutationObserver(() => render()).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); load(); };
  window.HomeTiles = { render };
})();
