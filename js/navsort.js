// PC 왼쪽 메뉴 순서 바꾸기: 끌어서 옮기고 "완료"를 누르면 store_settings.nav_json 에 저장 → 모든 기기 공통.
(function () {
  const nav = document.getElementById("tabs");
  if (!nav) return;
  const sb = () => window.Store.client();
  const items = () => [...nav.querySelectorAll(".tab, .tab-grp")];
  const keyOf = (el) => (el.classList.contains("tab") ? "t:" + (el.dataset.tab || el.dataset.copy || el.id) : "g:" + el.dataset.o0);
  const num = (el) => Number(el.style.getPropertyValue("--o")) || 0;
  items().forEach((el) => { el.dataset.o0 = String(num(el)); });   // 기본 순서 기억
  const sorted = () => items().map((el, i) => ({ el, i })).sort((a, b) => num(a.el) - num(b.el) || a.i - b.i).map((x) => x.el);
  const renumber = (seq) => seq.forEach((el, i) => el.style.setProperty("--o", String((i + 1) * 10)));

  // 저장된 순서 적용 (새로 생긴 메뉴는 원래 묶음의 맨 끝에 끼워 넣음)
  function apply(list) {
    if (!Array.isArray(list) || !list.length) return;
    const all = items(), map = new Map(all.map((el) => [keyOf(el), el]));
    const seq = list.filter((k) => map.has(k)).map((k) => map.get(k));
    const have = new Set(seq);
    all.filter((el) => !have.has(el)).sort((a, b) => Number(a.dataset.o0) - Number(b.dataset.o0)).forEach((el) => {
      const base = Math.floor(Number(el.dataset.o0) / 10) * 10;
      let at = seq.length;
      for (let i = 0; i < seq.length; i++) {   // 다음 묶음 제목 바로 앞
        if (seq[i].classList.contains("tab-grp") && Number(seq[i].dataset.o0) > base) { at = i; break; }
      }
      seq.splice(at, 0, el);
    });
    if (!list.includes("t:tab-ipgo")) {   // 「입고 확인」 새 메뉴: 재고·구매 묶음을 통째로 맨 위 묶음 바로 아래로 올리고, 입고 확인을 그 묶음 맨 위에 둠
      const ip = map.get("t:tab-ipgo"), gi = seq.findIndex((e) => keyOf(e) === "g:30");
      if (ip && gi >= 0) {
        let ge = seq.findIndex((e, i) => i > gi && e.classList.contains("tab-grp")); if (ge < 0) ge = seq.length;
        const blk = seq.splice(gi, ge - gi), bi = blk.indexOf(ip);
        if (bi > 1) { blk.splice(bi, 1); blk.splice(1, 0, ip); }
        const first = seq.findIndex((e) => e.classList.contains("tab-grp"));
        seq.splice(first < 0 ? seq.length : first, 0, ...blk);
      }
    }
    renumber(seq);
  }
  function reset() { items().forEach((el) => el.style.setProperty("--o", el.dataset.o0)); }

  async function load() {
    try { const { data } = await sb().from("store_settings").select("nav_json").maybeSingle(); if (data && data.nav_json) apply(data.nav_json); } catch (e) {}
  }
  async function save(list) {
    const { data: s } = await sb().auth.getSession();
    const { error } = await sb().from("store_settings").upsert({ user_id: s.session.user.id, nav_json: list, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw error;
  }

  // ---- 버튼 / 안내줄 ----
  const btn = document.createElement("button");
  btn.id = "nav-sort"; btn.className = "nav-sort"; btn.style.setProperty("--o", "9999");
  btn.innerHTML = '<span class="ti">↕</span><span class="tl">메뉴 순서 바꾸기</span>';
  nav.appendChild(btn);
  const bar = document.createElement("div");
  bar.id = "nav-sort-bar"; bar.className = "nav-sort-bar"; bar.hidden = true; bar.style.setProperty("--o", "1");
  bar.innerHTML = '<div>끌어서 놓으세요 ↕</div><div class="r"><button id="ns-done" class="btn primary">완료</button><button id="ns-reset" class="btn">기본 순서</button></div><div id="ns-msg" class="muted"></div>';
  nav.appendChild(bar);

  let editing = false, drag = null, before = null;
  function askAdmin() { return window.Common.askAdmin({ key: "navsort", text: "메뉴 순서를 바꾸려면 관리자 비밀번호가 필요해요." }); }

  function mark() { nav.querySelectorAll(".ns-before,.ns-after").forEach((e) => e.classList.remove("ns-before", "ns-after")); }
  function setEdit(on) {
    editing = on; nav.classList.toggle("ns-edit", on); bar.hidden = !on; btn.hidden = on;
    document.body.classList.remove("navfold");
    items().filter((el) => el.classList.contains("tab")).forEach((el) => { el.draggable = on; });
    mark();
  }
  const ns = (t) => { const m = document.getElementById("ns-msg"); if (m) m.textContent = t || ""; };

  btn.addEventListener("click", async () => { if (await askAdmin()) setEdit(true); });
  // 편집 중에는 메뉴를 눌러도 화면이 바뀌지 않게 막음
  nav.addEventListener("click", (e) => { if (editing && e.target.closest(".tab")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

  nav.addEventListener("dragstart", (e) => {
    const t = e.target.closest && e.target.closest(".tab");
    if (!editing || !t) return;
    drag = t; t.classList.add("ns-drag");
    try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", t.dataset.tab); } catch (x) {}
  });
  nav.addEventListener("dragover", (e) => {
    if (!editing || !drag) return;
    const t = e.target.closest(".tab, .tab-grp");
    if (!t || t === drag) return;
    e.preventDefault();
    const r = t.getBoundingClientRect();
    before = e.clientY < r.top + r.height / 2;
    mark(); t.classList.add(before ? "ns-before" : "ns-after");
    nav._over = t;
  });
  nav.addEventListener("drop", (e) => {
    if (!editing || !drag) return;
    e.preventDefault();
    const t = nav._over; mark();
    if (!t || t === drag) return;
    const seq = sorted().filter((x) => x !== drag);
    const at = seq.indexOf(t) + (before ? 0 : 1);
    seq.splice(at, 0, drag);
    renumber(seq);
    ns("");
  });
  nav.addEventListener("dragend", () => { if (drag) drag.classList.remove("ns-drag"); drag = null; nav._over = null; mark(); });

  document.getElementById("ns-done").addEventListener("click", async () => {
    try { ns("저장 중…"); await save(sorted().map(keyOf)); setEdit(false); ns(""); }
    catch (e) { ns("저장 실패: " + (e.message || e)); }
  });
  document.getElementById("ns-reset").addEventListener("click", async () => {
    if (!confirm("메뉴 순서를 처음(기본) 순서로 되돌릴까요?")) return;
    try { ns("저장 중…"); reset(); await save(null); setEdit(false); ns(""); }
    catch (e) { ns("저장 실패: " + (e.message || e)); }
  });

  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); load(); };
})();
