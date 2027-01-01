// 메뉴 편집: 끌어서 순서 바꾸기·묶음 옮기기, 이름·아이콘 바꾸기, 메뉴·묶음 추가, 삭제(숨기기), 기본 배치 복원.
// 저장하면 store_settings.nav_json 에 한 줄 목록으로 들어가 같은 매장의 모든 기기에 똑같이 적용됩니다.
//   "t:탭이름" 메뉴 · "g:번호" 기본 묶음 · "g:c:이름" 직접 만든 묶음 · "t:c:ID" 직접 만든 메뉴
//   "x:키" 숨김(삭제) · "n:키=아이콘|이름" 이름·아이콘 바꿈 · "c:ID=아이콘|이름|종류|연결" 직접 만든 메뉴의 정의
// 묶음에 속하는 메뉴는 "바로 앞의 묶음 제목"으로 정합니다 (첫 묶음 앞의 메뉴 = 맨 위 줄에 바로 보이는 메뉴).
(function () {
  const nav = document.getElementById("tabs");
  if (!nav) return;
  const sb = () => window.Store.client();
  const items = () => [...nav.querySelectorAll(".tab, .tab-grp")].filter((el) => !el.classList.contains("tab-fold"));
  const isGrp = (el) => el.classList.contains("tab-grp");
  const keyOf = (el) => (isGrp(el) ? (el.dataset.custom ? "g:c:" + el.dataset.custom : "g:" + el.dataset.o0) : el.dataset.nsc ? "t:c:" + el.dataset.nsc : "t:" + (el.dataset.tab || el.dataset.copy || el.id));
  const num = (el) => Number(el.style.getPropertyValue("--o")) || 0;
  const GICON = { "홈·소통": "🏠", "매장운영": "🏪", "재고·구매": "📦", "정산": "💰", "원가·레시피": "🍳", "매장관리": "🛠️" };
  items().forEach((el) => {   // 기본 순서·기본 이름·기본 아이콘 기억
    el.dataset.o0 = String(num(el));
    if (isGrp(el)) { el.dataset.t0 = el.textContent.replace(/\s+/g, " ").trim(); el.dataset.ic0 = GICON[el.textContent.replace(/\s/g, "")] || "📁"; }
    else { const ti = el.querySelector(".ti"), tl = el.querySelector(".tl"); el.dataset.ti0 = ti ? ti.textContent : ""; el.dataset.tl0 = tl ? tl.textContent : ""; }
  });
  const sorted = () => items().map((el, i) => ({ el, i })).sort((a, b) => num(a.el) - num(b.el) || a.i - b.i).map((x) => x.el);
  const renumber = (seq) => seq.forEach((el, i) => el.style.setProperty("--o", String((i + 1) * 10)));
  const esc = (s) => window.Common.esc(s);

  const st = document.createElement("style");
  st.textContent = "#tabs .ns-off{display:none!important}";
  document.head.appendChild(st);

  function setLabel(el, ic, tl) {
    if (isGrp(el)) { el.textContent = tl; if (ic) el.dataset.ic = ic; if (el.dataset.custom) el.dataset.custom = tl; return; }
    const ti = el.querySelector(".ti"), tle = el.querySelector(".tl"); if (ti && ic !== undefined && ic !== null) ti.textContent = ic; if (tle) tle.textContent = tl;
  }
  function restoreNames() { items().forEach((el) => { if (el.dataset.nsc || el.dataset.custom) return; if (isGrp(el)) setLabel(el, el.dataset.ic0, el.dataset.t0); else setLabel(el, el.dataset.ti0, el.dataset.tl0); }); }
  function mkGroup(name) {
    const g = document.createElement("span");
    g.className = "tab-grp"; g.dataset.custom = name; g.dataset.ic = "📁"; g.textContent = name; g.dataset.o0 = "99999";
    nav.appendChild(g); return g;
  }
  // 직접 만든 메뉴: 기존 화면으로 가는 바로가기("tab") 또는 인터넷 주소("url")
  function mkTab(id, ic, tl, type, target) {
    let b = nav.querySelector('.tab[data-nsc="' + id + '"]');
    if (!b) { b = document.createElement("button"); b.className = "tab"; b.dataset.nsc = id; b.dataset.o0 = "99999"; b.innerHTML = '<span class="ti"></span><span class="tl"></span>'; nav.appendChild(b); }
    b.dataset.nstype = type; b.dataset.nstarget = target; setLabel(b, ic, tl); syncAlias(b); return b;
  }
  function syncAlias(b) { if (b.dataset.nstype === "tab") { const o = nav.querySelector('.tab[data-tab="' + b.dataset.nstarget + '"]'); b.hidden = !o || o.hidden; } }
  nav.addEventListener("click", (e) => {
    const b = e.target.closest(".tab[data-nsc]"); if (!b) return;
    e.preventDefault();
    if (b.dataset.nstype === "url") { try { const u = new URL(b.dataset.nstarget); if (/^https?:$/.test(u.protocol)) window.open(u.href, "_blank", "noopener"); } catch (x) {} return; }
    const o = nav.querySelector('.tab[data-tab="' + b.dataset.nstarget + '"]');
    if (o && !o.hidden) o.click(); else alert("이 메뉴는 지금 권한으로는 열 수 없어요.");
  });
  new MutationObserver(() => nav.querySelectorAll(".tab[data-nsc]").forEach(syncAlias)).observe(nav, { subtree: true, attributes: true, attributeFilter: ["hidden"] });

  // 저장된 배치 적용 (새로 생긴 메뉴는 원래 묶음의 맨 끝에 끼워 넣음)
  function apply(list) {
    list = Array.isArray(list) ? list : [];
    restoreNames();
    items().forEach((el) => el.classList.remove("ns-off"));
    const keep = new Set(list);
    nav.querySelectorAll(".tab-grp[data-custom]").forEach((g) => { if (!keep.has("g:c:" + g.dataset.custom)) g.remove(); });
    nav.querySelectorAll(".tab[data-nsc]").forEach((b) => { if (!keep.has("t:c:" + b.dataset.nsc)) b.remove(); });
    list.forEach((k) => { if (k.indexOf("g:c:") === 0 && !items().some((el) => keyOf(el) === k)) mkGroup(k.slice(4)); });
    list.filter((k) => k.indexOf("c:") === 0).forEach((s) => { const m = s.match(/^c:([^=]+)=(.*?)\|(.*?)\|(tab|url)\|(.*)$/); if (m) mkTab(m[1], m[2], m[3], m[4], m[5]); });
    if (!list.length) return;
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
    if (!list.includes("t:tab-ipgo") && !hidden.has("t:tab-ipgo")) {   // 「입고 확인」 새 메뉴: 재고·구매 묶음을 통째로 맨 위 묶음 바로 아래로 올리고, 입고 확인은 발주 다음(재고 → 발주 → 입고 확인)에 둠
      const ip = map.get("t:tab-ipgo"), gi = seq.findIndex((e) => keyOf(e) === "g:30");
      if (ip && gi >= 0) {
        let ge = seq.findIndex((e, i) => i > gi && isGrp(e)); if (ge < 0) ge = seq.length;
        const blk = seq.splice(gi, ge - gi), bi = blk.indexOf(ip);
        if (bi >= 0) { blk.splice(bi, 1); const oi = blk.indexOf(map.get("t:order")); blk.splice(oi >= 0 ? oi + 1 : blk.length, 0, ip); }
        const first = seq.findIndex((e) => isGrp(e));
        seq.splice(first < 0 ? seq.length : first, 0, ...blk);
      }
    }
    renumber(seq);
    all.forEach((el) => { if (hidden.has(keyOf(el))) el.classList.add("ns-off"); });
    list.filter((k) => k.indexOf("n:") === 0).forEach((s) => { const m = s.match(/^n:(.+?)=(.*?)\|(.*)$/), el = m && map.get(m[1]); if (el && !el.dataset.nsc) setLabel(el, m[2], m[3]); });
  }
  function reset() {
    nav.querySelectorAll(".tab-grp[data-custom], .tab[data-nsc]").forEach((g) => g.remove());
    items().forEach((el) => { el.style.setProperty("--o", el.dataset.o0); el.classList.remove("ns-off"); });
    restoreNames();
  }
  async function load() {
    try { const { data } = await sb().from("store_settings").select("nav_json").maybeSingle(); if (data && data.nav_json) apply(data.nav_json); } catch (e) {}
  }
  async function save(list) {
    const { data: s } = await sb().auth.getSession();
    const { error } = await sb().from("store_settings").upsert({ user_id: s.session.user.id, nav_json: list, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw error;
  }

  // ---- 아이콘 모음 ----
  const ICONS = {
    "자주 쓰는": "🏠 🏪 📋 📝 📅 🗓 ⏱️ ⏰ 💰 💵 💳 🧾 📦 🛒 ✅ ☑️ 📢 📣 💬 💡 📮 📖 📚 🧮 🍳 🥣 🖼 👥 👤 🛠 ⚙️ 🔧 🔔 ⭐ ❤️ 📌 📍 🔒 🔑",
    "음식·음료": "🍳 🥣 🍜 🍲 🍚 🍙 🍱 🍔 🍟 🌭 🍕 🥪 🌮 🍗 🍖 🥓 🥩 🍤 🍣 🍢 🍡 🥟 🍰 🎂 🍪 🍩 🍫 🍿 🥤 🧃 ☕ 🍵 🍺 🍻 🥛 🧊 🍎 🍊 🍋 🍌 🍇 🍓 🥬 🥕 🌽 🥚 🧀 🍞",
    "매장·사람": "🏪 🏬 🏢 🏠 🏡 🖥️ 💻 🖱️ ⌨️ 🎮 🕹️ 🎧 📺 🪑 🚪 🚚 📦 👥 👤 🧑‍🍳 🧑‍💼 👨‍💻 🙋 🤝 👍 🙌 📞 ☎️ 📱",
    "업무·문서": "📋 📝 📄 📃 📑 📊 📈 📉 🗂 📁 📂 🗃 📎 📌 🔖 🏷 ✏️ ✒️ 🖊 🖋 🔍 🔎 🧾 📖 📚 📰 🗒 📓 📒 📅 🗓 📆 ⏱️ ⏰ ⌛ 🕐",
    "돈·정산": "💰 💵 💴 💶 💷 💳 🧾 🏦 💹 📈 📉 🪙 💲 🧮 🏷 🎁 🛍️ 🛒",
    "도구·설정": "🛠 ⚙️ 🔧 🔨 🧰 🔩 🪛 🔌 🔋 💡 🔦 🧹 🧽 🧴 🪣 🔒 🔓 🔑 🛡️ 🚨 ⚠️ ❗ ❓ ℹ️ 🔔 🔕",
    "기호·표시": "⭐ 🌟 ✨ ❤️ 🧡 💛 💚 💙 💜 🖤 🔥 💯 ✅ ❌ ➕ ➖ ➡️ ⬅️ ⬆️ ⬇️ 🔄 🔁 ▶️ ⏸ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 📍 🚩 🏁 🎯 🎉 🎊 🏆 🥇"
  };

  // ---- 편집 화면 ----
  let S = null;   // { top, groups, fixed, info, orig, defs, dead }
  function readState() {
    const info = {}, orig = {}, defs = {}, top = [], groups = [], fixed = [], dead = []; let cur = null;
    sorted().forEach((el) => {
      const k = keyOf(el);
      if (isGrp(el)) {
        if (el.classList.contains("ns-off")) { dead.push(k); return; }
        cur = { k, name: el.textContent.replace(/\s+/g, " ").trim(), ic: el.dataset.ic || el.dataset.ic0 || "📁", custom: !!el.dataset.custom, tabs: [] }; groups.push(cur);
        orig[k] = el.dataset.custom ? null : { ic: el.dataset.ic0, tl: el.dataset.t0 }; return;
      }
      const ti = el.querySelector(".ti"), tl = el.querySelector(".tl");
      info[k] = { ic: ti ? ti.textContent.trim() : "", tl: tl ? tl.textContent.trim() : (el.textContent || "").trim() };
      if (el.dataset.nsc) { orig[k] = null; defs[k] = { id: el.dataset.nsc, type: el.dataset.nstype, target: el.dataset.nstarget }; }
      else orig[k] = { ic: (el.dataset.ti0 || "").trim(), tl: (el.dataset.tl0 || "").trim() };
      if (num(el) >= 500 && !el.dataset.nsc) { fixed.push(k); return; }
      (cur ? cur.tabs : top).push({ k, hide: el.classList.contains("ns-off") });
    });
    return { top, groups, fixed, info, orig, defs, dead };
  }
  const label = (k) => { const i = S.info[k] || { ic: "", tl: k }; return (i.ic ? i.ic + " " : "") + i.tl; };
  const glabel = (g) => (g.ic ? g.ic + " " : "") + g.name;
  const findTab = (k) => { const a = [{ arr: S.top }, ...S.groups.map((g) => ({ arr: g.tabs, g }))]; for (const z of a) { const i = z.arr.findIndex((x) => x.k === k); if (i >= 0) return { ...z, i }; } return null; };
  const chip = (it) => `<div class="ne-c" draggable="true" data-chip="${esc(it.k)}"><span class="d">⠿</span>${esc(label(it.k))}<button class="pen" data-ren="${esc(it.k)}" title="이름·아이콘 바꾸기">✎</button><button class="x" data-del="${esc(it.k)}" title="삭제">🗑</button></div>`;
  function paint() {
    const root = document.getElementById("nav-edit"); if (!root) return;
    const vis = (arr) => arr.filter((x) => !x.hide);
    const hid = [...S.top.filter((x) => x.hide), ...S.groups.flatMap((g) => g.tabs.filter((x) => x.hide))];
    const prev = [...vis(S.top).map((x) => `<span class="t" draggable="true" data-chip="${esc(x.k)}" data-zone="top">${esc(label(x.k))}</span>`), ...S.groups.filter((g) => vis(g.tabs).length).map((g) => `<span class="t" draggable="true" data-gh="${esc(g.k)}" data-gcard="${esc(g.k)}" data-zone="${esc(g.k)}">${esc(glabel(g))} ▾</span>`), `<span class="t add" data-add="top">＋ 메뉴 추가</span>`].join("");
    root.querySelector(".ne-body").innerHTML = `
      <div class="ne-cap">미리보기 (저장하면 이렇게 보여요) — 끌어서 순서를 바꾸고, ＋로 메뉴를 추가해요</div><div class="ne-bar">${prev}</div>
      <div class="ne-cap">맨 위 줄에 바로 보이는 메뉴</div><div class="ne-g ne-top" data-zone="top">${vis(S.top).map(chip).join("") || '<span class="ne-empty">여기로 끌어 놓으면 맨 위 줄에 바로 보여요</span>'}</div>
      <div class="ne-cap">묶음 (묶음 이름을 눌러 펼쳐 보는 메뉴들) — 묶음 제목도 끌어서 순서를 바꿀 수 있어요</div>
      <div class="ne-cols">${S.groups.map((g) => `<div class="ne-g" data-gcard="${esc(g.k)}" data-zone="${esc(g.k)}"><div class="ne-gh" draggable="true" data-gh="${esc(g.k)}"><span class="h">⠿</span>${esc(glabel(g))}<small>${vis(g.tabs).length}개</small><button class="pen" data-ren="${esc(g.k)}" title="이름·아이콘 바꾸기">✎</button><button class="x" data-gdel="${esc(g.k)}" title="묶음 삭제">🗑</button></div>${vis(g.tabs).map(chip).join("") || '<span class="ne-empty">비어 있어요</span>'}<button class="ne-addin" data-add="${esc(g.k)}">＋ 메뉴 추가</button></div>`).join("")}
        <div class="ne-add" data-gadd="1">＋ 새 묶음 만들기</div>
        <div class="ne-hide" data-zone="hide"><div class="ne-gh2">🙈 삭제한 메뉴 (메뉴바에 안 보임 · 「다시 보이기」로 되돌려요)</div>${hid.map((it) => `<div class="ne-c off" draggable="true" data-chip="${esc(it.k)}"><span class="d">⠿</span>${esc(label(it.k))}<button class="x" data-show="${esc(it.k)}">다시 보이기</button></div>`).join("") || '<span class="ne-empty">없음</span>'}</div>
      </div>`;
  }

  // ---- 팝업(이름·아이콘·연결 입력 / 네·아니오) ----
  function popup(o) {
    return new Promise((resolve) => {
      const root = document.getElementById("nav-edit"), ov = document.createElement("div"); ov.className = "ne-ov";
      let ic = o.ic || "";
      const tabs = o.link ? Object.keys(S.info).filter((k) => !S.defs[k] && k.indexOf("t:") === 0).map((k) => [k.slice(2), label(k)]) : [];
      ov.innerHTML = `<div class="ne-pop"><h3>${esc(o.title)}</h3>${o.text ? `<p class="ne-pt">${o.text}</p>` : ""}
        ${o.yesno ? "" : `<div class="ne-f"><label>이름</label><input id="ne-nm" maxlength="${o.max || 20}" value="${esc(o.name || "")}" placeholder="메뉴 이름"></div>
        <div class="ne-f"><label>아이콘 <b id="ne-icv">${esc(ic)}</b></label><div class="ne-ics">${Object.keys(ICONS).map((c) => `<div class="ne-ich">${esc(c)}</div><div class="ne-icg">${ICONS[c].split(/\s+/).map((x) => `<button type="button" data-ic="${esc(x)}">${esc(x)}</button>`).join("")}</div>`).join("")}</div><input id="ne-ic" maxlength="8" value="${esc(ic)}" placeholder="직접 입력 (이모지)" style="margin-top:6px"></div>
        ${o.link ? `<div class="ne-f"><label>연결</label><select id="ne-lt"><option value="tab">사이트 안의 화면으로 이동</option><option value="url">인터넷 주소(링크) 열기</option></select><select id="ne-ltab" style="margin-top:6px">${tabs.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("")}</select><input id="ne-lurl" placeholder="https://..." style="margin-top:6px;display:none"></div>` : ""}`}
        <div class="ne-pb"><button type="button" id="ne-no">${o.yesno ? "아니오" : "취소"}</button><button type="button" id="ne-yes" class="p">${o.yesno ? "네" : "확인"}</button></div></div>`;
      root.appendChild(ov);
      const q = (s) => ov.querySelector(s), done = (v) => { ov.remove(); resolve(v); };
      ov.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-ic]"); if (b) { ic = b.dataset.ic; q("#ne-icv").textContent = ic; q("#ne-ic").value = ic; return; }
        if (e.target === ov || e.target.id === "ne-no") return done(null);
        if (e.target.id === "ne-yes") {
          if (o.yesno) return done(true);
          const nm = q("#ne-nm").value.replace(/[|=]/g, "").trim(); if (!nm) { q("#ne-nm").focus(); return; }
          const out = { tl: nm, ic: q("#ne-ic").value.trim() || ic };
          if (o.link) { out.type = q("#ne-lt").value; out.target = out.type === "url" ? q("#ne-lurl").value.trim() : q("#ne-ltab").value; if (out.type === "url" && !/^https?:\/\//i.test(out.target)) { alert("인터넷 주소는 https:// 로 시작해야 해요."); return; } if (!out.target) { alert("연결할 곳을 골라 주세요."); return; } }
          done(out);
        }
      });
      if (o.link) q("#ne-lt").addEventListener("change", () => { const u = q("#ne-lt").value === "url"; q("#ne-ltab").style.display = u ? "none" : ""; q("#ne-lurl").style.display = u ? "" : "none"; });
      const inp = q("#ne-nm"); if (inp) setTimeout(() => inp.focus(), 50);
    });
  }
  async function rename(k) {
    const g = S.groups.find((x) => x.k === k), inf = g ? { ic: g.ic, tl: g.name } : S.info[k]; if (!inf) return;
    const r = await popup({ title: "이름·아이콘 바꾸기", name: inf.tl, ic: inf.ic }); if (!r) return;
    if (g) { if (g.custom) { if (S.groups.some((x) => x !== g && x.name === r.tl)) return alert("같은 이름의 묶음이 있어요."); g.k = "g:c:" + r.tl; } g.name = r.tl; g.ic = r.ic; }
    else S.info[k] = { ic: r.ic, tl: r.tl };
    paint();
  }
  async function addMenu(zone) {
    const r = await popup({ title: "메뉴 추가", name: "", ic: "⭐", link: true }); if (!r) return;
    const id = Date.now().toString(36), k = "t:c:" + id;
    S.info[k] = { ic: r.ic, tl: r.tl }; S.defs[k] = { id, type: r.type, target: r.target }; S.orig[k] = null;
    (zone === "top" ? S.top : (S.groups.find((g) => g.k === zone) || { tabs: S.top }).tabs).push({ k, hide: false }); paint();
  }
  async function delTab(k) {
    const f = findTab(k); if (!f) return;
    const custom = !!S.defs[k];
    if (!(await popup({ yesno: true, title: "삭제하시겠습니까?", text: esc(label(k)) + (custom ? " 메뉴를 완전히 지워요." : " 메뉴가 메뉴바에서 사라져요. 아래 「삭제한 메뉴」에서 다시 꺼낼 수 있어요.") }))) return;
    if (custom) { f.arr.splice(f.i, 1); delete S.defs[k]; delete S.info[k]; } else f.arr[f.i].hide = true;
    paint();
  }
  async function delGroup(k) {
    const g = S.groups.find((x) => x.k === k); if (!g) return;
    if (!(await popup({ yesno: true, title: "삭제하시겠습니까?", text: esc(glabel(g)) + " 묶음을 지워요. 안에 있던 메뉴는 맨 위 줄로 옮겨져요." }))) return;
    S.top.push(...g.tabs); S.groups = S.groups.filter((x) => x !== g); if (!g.custom) S.dead.push(g.k); paint();
  }

  function build() {
    if (document.getElementById("nav-edit")) return;
    const css = document.createElement("style");
    css.textContent = `#nav-edit{position:fixed;inset:0;z-index:10000;background:linear-gradient(#FCD535,#FCCE2B);overflow:auto;padding:26px 40px;font-family:inherit;color:#222}
#nav-edit h2{margin:0 0 4px;font-size:26px;font-weight:900}#nav-edit .ne-sub{font-size:14px;color:#5b4a1e;margin-bottom:14px}
#nav-edit .ne-btns{position:absolute;right:40px;top:26px;display:flex;gap:8px}#nav-edit .ne-btns button{padding:10px 18px;border-radius:12px;font-weight:900;font-size:14px;background:#fff;border:1px solid #ddd;cursor:pointer}#nav-edit .ne-btns .p{background:#222;color:#FCD535;border-color:#222}
#nav-edit .ne-cap{font-size:12px;font-weight:800;color:#5b4a1e;margin:14px 2px 6px}
#nav-edit .ne-bar{background:#fff;border-radius:16px;padding:10px 14px;display:flex;gap:6px;flex-wrap:wrap}#nav-edit .ne-bar .t{font-size:13px;font-weight:800;color:#6B7684;padding:6px 10px;border-radius:9px;cursor:grab;user-select:none}#nav-edit .ne-bar .t:hover{background:#FFF1C2}#nav-edit .ne-bar .t.add{color:#8a6d00;border:1px dashed #E0C25A;cursor:pointer}
#nav-edit .ne-cols{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
#nav-edit .ne-g{background:#fff;border-radius:16px;padding:12px;min-height:80px}#nav-edit .ne-top{display:flex;gap:8px;flex-wrap:wrap;min-height:56px}
#nav-edit .ne-gh{display:flex;align-items:center;gap:6px;font-weight:900;font-size:15px;margin-bottom:8px;cursor:grab}#nav-edit .ne-gh .h{color:#bbb}#nav-edit .ne-gh small{margin-left:auto;font-weight:600;color:#999;font-size:11px}
#nav-edit .ne-c{display:flex;align-items:center;gap:8px;background:#FFF7DA;border:1px solid #F1DFA0;border-radius:10px;padding:8px 10px;margin-bottom:6px;font-size:14px;font-weight:700;cursor:grab;user-select:none}#nav-edit .ne-top .ne-c{margin-bottom:0}
#nav-edit .ne-c .d{color:#c9b97a}#nav-edit .x,#nav-edit .pen{border:0;background:transparent;color:#999;font-size:13px;font-weight:700;cursor:pointer;padding:0 3px}#nav-edit .ne-c .pen{margin-left:auto}#nav-edit .ne-gh .pen{margin-left:4px}#nav-edit .x:hover{color:#d33}
#nav-edit .ne-c.dragging{opacity:.35}#nav-edit .over{outline:2px dashed #E0A000}
#nav-edit .ne-hide{background:#EEE;border-radius:16px;padding:12px;min-height:80px}#nav-edit .ne-hide .ne-c{background:#fafafa;border-color:#ddd;color:#999}#nav-edit .ne-hide .x{margin-left:auto;color:#555}#nav-edit .ne-gh2{font-weight:900;font-size:14px;margin-bottom:8px;color:#666}
#nav-edit .ne-add{border:2px dashed #E0C25A;border-radius:16px;display:flex;align-items:center;justify-content:center;font-weight:800;color:#8a6d00;min-height:80px;cursor:pointer}
#nav-edit .ne-addin{width:100%;border:1px dashed #E0C25A;background:transparent;border-radius:10px;padding:6px;font-weight:800;font-size:12px;color:#8a6d00;cursor:pointer}
#nav-edit .ne-empty{font-size:12px;color:#aaa;display:block;margin-bottom:6px}#nav-edit .ne-msg{margin-top:12px;font-size:13px;font-weight:700}
#nav-edit .ne-ov{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:10001}
#nav-edit .ne-pop{background:#fff;border-radius:18px;padding:22px;width:min(520px,92vw);max-height:88vh;overflow:auto}#nav-edit .ne-pop h3{margin:0 0 10px;font-size:20px;font-weight:900}#nav-edit .ne-pt{font-size:14px;color:#444;margin:0 0 6px}
#nav-edit .ne-f{margin:10px 0}#nav-edit .ne-f label{display:block;font-size:12px;font-weight:800;color:#666;margin-bottom:4px}#nav-edit .ne-f input,#nav-edit .ne-f select{width:100%;padding:9px 10px;border:1px solid #ddd;border-radius:10px;font-size:14px}
#nav-edit .ne-ics{max-height:210px;overflow:auto;border:1px solid #eee;border-radius:10px;padding:6px}#nav-edit .ne-ich{font-size:11px;font-weight:800;color:#999;margin:6px 2px 2px}#nav-edit .ne-icg{display:flex;flex-wrap:wrap;gap:2px}#nav-edit .ne-icg button{width:36px;height:36px;font-size:20px;border:0;background:transparent;border-radius:8px;cursor:pointer}#nav-edit .ne-icg button:hover{background:#FFF1C2}
#nav-edit .ne-pb{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}#nav-edit .ne-pb button{padding:10px 20px;border-radius:12px;font-weight:900;font-size:14px;border:1px solid #ddd;background:#fff;cursor:pointer}#nav-edit .ne-pb .p{background:#222;color:#FCD535;border-color:#222}`;
    document.head.appendChild(css);
    const root = document.createElement("div");
    root.id = "nav-edit";
    root.innerHTML = `<div class="ne-btns"><button id="ne-reset">기본 배치로 되돌리기</button><button id="ne-cancel">취소</button><button id="ne-save" class="p">저장</button></div><h2>메뉴 편집</h2><div class="ne-sub">메뉴를 마우스로 끌어서 순서를 바꾸거나 다른 묶음으로 옮기세요. ✎ 이름·아이콘 바꾸기 · 🗑 삭제 · ＋ 추가. 저장하면 모든 기기에 적용돼요.</div><div class="ne-body"></div><div class="ne-msg" id="ne-msg"></div>`;
    document.body.appendChild(root);
    let drag = null;   // {type:"chip"|"grp", k}
    const msg = (t) => { document.getElementById("ne-msg").textContent = t || ""; };
    const zoneOf = (e) => e.target.closest("[data-zone]");
    root.addEventListener("dragstart", (e) => {
      const c = e.target.closest("[data-chip]"), h = e.target.closest("[data-gh]");
      if (c) drag = { type: "chip", k: c.dataset.chip }; else if (h) drag = { type: "grp", k: h.dataset.gh }; else return;
      try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", drag.k); } catch (x) {}
      (c || h.closest("[data-gcard]") || h).classList.add("dragging");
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
      if (z.dataset.zone === "hide") { it.hide = true; f.arr.splice(Math.min(f.i, f.arr.length), 0, it); paint(); return; }   // 삭제(숨김): 원래 묶음에 남겨 둠
      it.hide = false;
      const dest = z.dataset.zone === "top" ? S.top : (S.groups.find((g) => g.k === z.dataset.zone) || {}).tabs; if (!dest) { f.arr.splice(f.i, 0, it); return; }
      const over = e.target.closest("[data-chip]"); let at = dest.length;
      if (over && over.dataset.chip === drag.k) { f.arr.splice(f.i, 0, it); paint(); return; }
      if (over) { const oi = dest.findIndex((x) => x.k === over.dataset.chip); if (oi >= 0) { const r = over.getBoundingClientRect(), horiz = z.dataset.zone === "top"; at = oi + ((horiz ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2) ? 1 : 0); } }
      dest.splice(at, 0, it); paint();
    });
    root.addEventListener("click", async (e) => {
      const b = e.target.closest("button, [data-gadd], [data-add]"); if (!b) return;
      if (b.dataset.ren) return rename(b.dataset.ren);
      if (b.dataset.del) return delTab(b.dataset.del);
      if (b.dataset.show) { const f = findTab(b.dataset.show); if (f) { f.arr[f.i].hide = false; paint(); } return; }
      if (b.dataset.gdel) return delGroup(b.dataset.gdel);
      if (b.dataset.add) return addMenu(b.dataset.add);
      if (b.dataset.gadd) {
        const r = await popup({ title: "새 묶음 만들기", name: "", ic: "📁", max: 10 }); if (!r) return;
        if (S.groups.some((g) => g.name === r.tl)) return alert("같은 이름의 묶음이 있어요.");
        S.groups.push({ k: "g:c:" + r.tl, name: r.tl, ic: r.ic || "📁", custom: true, tabs: [] }); paint(); return;
      }
      if (b.id === "ne-cancel") return close();
      if (b.id === "ne-reset") {
        if (!(await popup({ yesno: true, title: "기본 배치로 되돌릴까요?", text: "이름·아이콘 바꾼 것, 삭제한 메뉴, 직접 만든 메뉴와 묶음이 모두 처음 상태로 돌아가요." }))) return;
        try { msg("저장 중…"); reset(); await save(null); S = readState(); paint(); msg("기본 배치로 되돌렸어요."); } catch (er) { msg("저장 실패: " + (er.message || er)); } return;
      }
      if (b.id === "ne-save") {
        try {
          msg("저장 중…");
          const list = [], hid = [], ren = [], defs = [];
          const put = (arr) => arr.forEach((x) => { list.push(x.k); if (x.hide) hid.push("x:" + x.k); });
          put(S.top); S.groups.forEach((g) => { list.push(g.k); put(g.tabs); }); S.fixed.forEach((k) => list.push(k));
          S.dead.forEach((k) => { list.push(k); hid.push("x:" + k); });
          S.groups.forEach((g) => { const o = S.orig[g.k]; if (g.custom ? (g.ic && g.ic !== "📁") : (o && (o.tl !== g.name || o.ic !== g.ic))) ren.push("n:" + g.k + "=" + (g.ic || "") + "|" + g.name); });
          Object.keys(S.info).forEach((k) => {
            const d = S.defs[k], i = S.info[k], o = S.orig[k];
            if (d) defs.push("c:" + d.id + "=" + i.ic + "|" + i.tl + "|" + d.type + "|" + d.target);
            else if (o && (o.tl !== i.tl || o.ic !== i.ic)) ren.push("n:" + k + "=" + i.ic + "|" + i.tl);
          });
          const out = list.concat(hid, ren, defs);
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
