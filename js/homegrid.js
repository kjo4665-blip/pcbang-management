// 첫 화면 카드 배치: 가로 3칸 x 세로 4줄(12칸). 관리자 모드에서 칸을 눌러 카드를 고르면 store_settings.home_json 에 저장 → 모든 기기 공통.
(function () {
  const NAMES = { todo: "✅ 오늘 할일", moves: "📦 최근 입고·재고 변동", low: "⚠️ 재고 보충 필요", att: "🕒 오늘 출퇴근", notice: "📢 인수인계 · 공지 · 고장 PC" };
  const KEYS = Object.keys(NAMES), N = 12, COLS = 3;
  const DEF = ["todo", "moves", "low", "att", "notice", "", "", "", "", "", "", ""];
  let layout = DEF.slice(), openIdx = -1;
  const sb = () => window.Store.client();
  const board = () => document.getElementById("hm-board"), pool = () => document.getElementById("hm-pool");
  const isAdm = () => !document.body.classList.contains("pc-normal") && !document.body.classList.contains("ml-lock");
  const norm = (a) => { const l = Array.isArray(a) ? a.slice(0, N).map((k) => (KEYS.includes(k) ? k : "")) : DEF.slice(); while (l.length < N) l.push(""); const seen = new Set(); return l.map((k) => (k && !seen.has(k) ? (seen.add(k), k) : "")); };

  function build() {
    const b = board(), p = pool(); if (!b || !p) return;
    document.querySelectorAll("[data-card]").forEach((c) => p.appendChild(c));   // 카드를 보관함으로 돌려놓고 다시 배치
    b.innerHTML = "";
    const adm = isAdm();
    for (let r = 0; r < N / COLS; r++) {
      const rowEmpty = layout.slice(r * COLS, r * COLS + COLS).every((k) => !k);
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c, k = layout[i], cell = document.createElement("div");
        cell.className = "hm-cell" + (k ? "" : " empty") + (rowEmpty && !adm ? " rowhide" : ""); cell.dataset.i = i;
        if (k) { const card = document.querySelector(`[data-card="${k}"]`); if (card) cell.appendChild(card); }
        if (adm) {
          const btn = document.createElement("button"); btn.type = "button"; btn.className = k ? "hm-pick" : "hm-pick hm-pick-empty"; btn.dataset.pick = i;
          btn.textContent = k ? "⇄ 바꾸기" : "＋ 이 칸에 카드 넣기"; cell.appendChild(btn);
          if (openIdx === i) cell.appendChild(menu(i));
        }
        b.appendChild(cell);
      }
    }
  }
  function menu(i) {
    const m = document.createElement("div"); m.className = "hm-menu";
    const opt = (k, t) => `<button type="button" data-set="${k}" class="${layout[i] === k ? "on" : ""}">${layout[i] === k ? "✓ " : ""}${t}</button>`;
    m.innerHTML = `<div class="hm-menu-h">이 칸에 보여줄 카드</div>` + opt("", "빈칸") + KEYS.map((k) => opt(k, NAMES[k])).join("") + `<div class="hm-menu-n">이미 다른 칸에 있는 카드는 서로 자리가 바뀝니다.</div>`;
    return m;
  }
  async function save() {
    try {
      const { data: s } = await sb().auth.getSession();
      const { error } = await sb().from("store_settings").upsert({ user_id: s.session.user.id, home_json: layout, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) throw error;
    } catch (e) { alert("배치를 저장하지 못했어요: " + (e.message || e)); }
  }
  async function load() {
    try { const { data } = await sb().from("store_settings").select("home_json").maybeSingle(); if (data && data.home_json) layout = norm(data.home_json); } catch (e) {}
    build();
  }
  document.addEventListener("click", (e) => {
    const v = document.getElementById("view-home"); if (!v) return;
    const pk = e.target.closest("[data-pick]"), st = e.target.closest("[data-set]");
    if (st) {
      const i = openIdx, k = st.dataset.set, j = k ? layout.indexOf(k) : -1;
      if (j >= 0 && j !== i) { layout[j] = layout[i]; }
      layout[i] = k; openIdx = -1; build(); save(); return;
    }
    if (pk) { const i = Number(pk.dataset.pick); openIdx = openIdx === i ? -1 : i; build(); return; }
    if (openIdx >= 0 && !e.target.closest(".hm-menu")) { openIdx = -1; build(); }
  });
  new MutationObserver(() => build()).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); load(); };
  build();
})();
