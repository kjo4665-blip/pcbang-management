// 📖 레시피 북 — 구글시트(2026RECIPE) 내용을 앱 DB(recipe_menus / recipe_extras)에 담아 보여줍니다.
// PC: 위쪽 카테고리 탭 + 왼쪽 목록/오른쪽 상세. 폰: 카테고리 한 줄(누르면 격자) + 목록, 메뉴를 누르면 팝업(✕ 닫기).
(function () {
  const root = document.getElementById("rb-root");
  if (!root) return;
  const sb = () => Store.client();
  const esc = (s) => window.Common.esc(s);
  const CATS = ["전체", "신메뉴", "식사", "일식", "면류", "사이드", "카페", "음료", "블렌디드", "소분표", "사입표"];
  const MENU_CATS = ["식사", "일식", "면류", "사이드", "카페", "음료", "블렌디드"];
  const ICON = { 전체: "🍽", 신메뉴: "✨", 식사: "🍚", 일식: "🍤", 면류: "🍜", 사이드: "🍟", 카페: "☕", 음료: "🥤", 블렌디드: "🧋", 소분표: "⚖️", 사입표: "🧾" };
  const TINT = { 식사: "#ffe9c7", 일식: "#ffd9d4", 면류: "#fff0b8", 사이드: "#ffe0b0", 카페: "#e6d5c3", 음료: "#d3f0ea", 블렌디드: "#f4d9f0" };
  const LS_BIG = "pcbang.rb.big";
  let menus = [], extras = [], loaded = false, cat = "전체", q = "", openKey = null, vIdx = 0, gridOpen = false, editId = null;
  let big = false; try { big = localStorage.getItem(LS_BIG) === "1"; } catch (e) {}
  const isAdmin = () => document.body.classList.contains("role-owner") || document.body.classList.contains("role-master");
  const narrow = () => window.matchMedia("(max-width: 899px)").matches;
  const LS_STY = "pcbang.rb.style";
  let sty = "A"; try { sty = localStorage.getItem(LS_STY) || "A"; } catch (e) {}
  if (!["A", "B", "C", "T"].includes(sty)) sty = "A";
  const pop = () => narrow() || sty === "B" || sty === "T";   // B(카드 갤러리)는 PC에서도 누르면 팝업
  const url = (p) => (p ? sb().storage.from("recipes").getPublicUrl(p).data.publicUrl : "");
  const hl = (s) => esc(s).replace(/(\d+(?:\.\d+)?\s?(?:펌프|스푼|샷|ml|g|개|봉|캔|병|분|초|바퀴|조각|큰술|인분)|\d\/\d)/g, "<b>$1</b>");

  // 시트 사진 일괄 가져오기: 크롬 창 이름(window.name)에 실려 온 사진을 한 번만 올림
  async function importPhotos() {
    if (!isAdmin() || !menus.length || String(window.name).indexOf("RBIMG:") !== 0) return;
    let arr; try { arr = JSON.parse(window.name.slice(6)); } catch (e) { return; }
    window.name = "";
    const nk = (x) => String(x || "").replace(/\s+/g, ""), done = new Set(); let ok = 0, miss = [];
    for (const it of arr) {
      const rows = menus.filter((r) => r.cat === it.cat && nk(r.name) === nk(it.name));
      if (!rows.length) { miss.push(it.cat + "/" + it.name); continue; }
      if (done.has(rows[0].id)) continue;
      try {
        const blob = await (await fetch(it.d)).blob(), path = `${rows[0].user_id}/${rows[0].id}-${Date.now()}.jpg`;
        const { error } = await sb().storage.from("recipes").upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw error;
        for (const r of rows) { await Store.update("recipe_menus", r.id, { photo_path: path }); done.add(r.id); }
        ok++;
      } catch (e) { miss.push(it.name + "(" + (e.message || e) + ")"); }
    }
    console.log("[recipebook] photos", ok, "miss", miss);
    window.__rbImport = { ok, miss };
    await load();
  }

  async function load() {
    try {
      menus = await Store.list("recipe_menus", { order: "sort" });
      extras = await Store.list("recipe_extras", { order: "sort" });
      loaded = true;
    } catch (e) { root.innerHTML = `<div class="card"><p class="muted">불러오기 실패: ${esc(e.message || e)}</p></div>`; return; }
    render();
    importPhotos();
  }
  // 같은 메뉴(HOT/ICE)는 한 묶음
  function groups() {
    const m = new Map();
    const seen = new Set();
    menus.forEach((r) => {
      const k = r.cat + "|" + r.name, vk = k + "|" + (r.variant || "");
      if (seen.has(vk)) return; seen.add(vk);   // 같은 메뉴가 겹쳐 들어가 있어도 한 번만
      if (!m.has(k)) m.set(k, { key: k, cat: r.cat, name: r.name, items: [], isNew: false, sort: r.sort, photo: "" });
      const g = m.get(k); g.items.push(r); g.isNew = g.isNew || r.is_new; g.sort = Math.min(g.sort, r.sort); if (r.photo_path && !g.photo) g.photo = r.photo_path;
    });
    m.forEach((g) => g.items.sort((a, b) => (a.variant === "HOT" ? -1 : b.variant === "HOT" ? 1 : 0)));
    return [...m.values()].sort((a, b) => a.sort - b.sort);
  }
  const countOf = (c, gs) => (c === "전체" ? gs.length : c === "신메뉴" ? gs.filter((g) => g.isNew).length : c === "소분표" || c === "사입표" ? extras.filter((e) => e.kind === "table" && e.cat === c).length : gs.filter((g) => g.cat === c).length);
  function visible(gs) {
    const s = q.trim().toLowerCase();
    if (s) return gs.filter((g) => window.StockData.qMatch(g.name.toLowerCase(), s) || g.items.some((r) => window.StockData.qMatch((r.steps || []).join(" ").toLowerCase(), s)));
    if (cat === "전체") return gs;
    if (cat === "신메뉴") return gs.filter((g) => g.isNew);
    return gs.filter((g) => g.cat === cat);
  }
  const thumb = (g, n) => g.photo ? `<img class="rb-th" src="${url(g.photo)}" alt="" loading="lazy" style="width:${n}px;height:${n}px">` : `<span class="rb-th ph" style="width:${n}px;height:${n}px;background:${TINT[g.cat] || "#e6f1f4"};font-size:${Math.round(n * 0.5)}px">${ICON[g.cat] || "🍽"}</span>`;

  function detail(g, inPop) {
    const r = g.items[Math.min(vIdx, g.items.length - 1)];
    const note = extras.find((e) => e.kind === "note" && e.cat === g.cat);
    const steps = (r.steps || []).map((s, i) => `<div class="rb-st"><span class="rb-n">${i + 1}</span><p>${hl(s)}</p></div>`).join("");
    const vt = g.items.length > 1 ? `<div class="rb-var">${g.items.map((x, i) => `<button type="button" class="rb-vb${i === vIdx ? " on" : ""}" data-v="${i}">${x.variant === "HOT" ? "🔥 HOT" : x.variant === "ICE" ? "🧊 ICE" : esc(x.variant || "기본")}</button>`).join("")}</div>` : "";
    const photo = g.photo ? `<div class="rb-pic"><img src="${url(g.photo)}" alt="${esc(g.name)}"></div>` : (isAdmin() ? `<div class="rb-pic empty" data-act="photo">📷 사진 올리기</div>` : "");
    const adm = isAdmin() ? `<div class="rb-adm"><button class="btn small" data-act="photo">📷 사진 ${g.photo ? "바꾸기" : "올리기"}</button>${g.photo ? `<button class="btn small" data-act="photo-del">사진 삭제</button>` : ""}<button class="btn small" data-act="edit">✏ 수정</button></div>` : "";
    return `${inPop ? `<div class="rb-pophd"><span class="rb-x" data-act="close">✕ 닫기</span></div>` : ""}
      <div class="rb-dt"><span class="rb-tag">${esc(g.cat)}</span>${g.isNew ? `<span class="rb-tag new">NEW</span>` : ""}<h2>${esc(g.name)}</h2>${vt}${photo}
      <h3>👨‍🍳 조리 순서</h3>${steps || `<p class="muted">등록된 조리 순서가 없어요.</p>`}
      ${note ? `<div class="rb-note"><h4>${esc(note.title)}</h4><ol>${(note.data.lines || []).map((l) => `<li>${hl(l)}</li>`).join("")}</ol></div>` : ""}${adm}${inPop ? `<button class="rb-close" data-act="close">닫기</button>` : ""}</div>`;
  }
  // ---- 태블릿 모드: A~Z → ㄱㄴㄷ 순, 누르면 꽉 찬 전체화면 ----
  const J19 = ["ㄱ", "ㄱ", "ㄴ", "ㄷ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅂ", "ㅅ", "ㅅ", "ㅇ", "ㅈ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
  function initial(n) {
    const c = String(n).trim().charAt(0), u = c.toUpperCase(), code = c.charCodeAt(0);
    if (/[A-Z]/.test(u)) return u;
    if (/[0-9]/.test(c)) return "0-9";
    if (code >= 0xAC00 && code <= 0xD7A3) return J19[Math.floor((code - 0xAC00) / 588)];
    return "#";
  }
  const irank = (i) => /^[A-Z]$/.test(i) ? 0 : i === "0-9" ? 1 : i === "#" ? 3 : 2;
  const ordered = (vs) => [...vs].sort((a, b) => { const ia = initial(a.name), ib = initial(b.name), ra = irank(ia), rb = irank(ib); return ra !== rb ? ra - rb : a.name.localeCompare(b.name, ra === 0 ? "en" : "ko"); });
  function tabletList(vs) {
    const secs = []; ordered(vs).forEach((g) => { const i = initial(g.name); let sc = secs[secs.length - 1]; if (!sc || sc.i !== i) { sc = { i, items: [] }; secs.push(sc); } sc.items.push(g); });
    if (!secs.length) return `<p class="muted" style="padding:18px">메뉴가 없어요.</p>`;
    return `<div class="rb-tw2"><div class="rb-tlist">${secs.map((sc) => `<div class="rb-sec" id="rb-s-${esc(sc.i)}">${esc(sc.i)}</div><div class="rb-cards">${sc.items.map((g) => `<div class="rb-it" data-k="${esc(g.key)}">${thumb(g, 50)}<div><b>${esc(g.name)}</b><small>${esc(g.cat)}${g.items.length > 1 ? " · HOT/ICE" : ""}${g.isNew ? " · NEW" : ""}</small></div></div>`).join("")}</div>`).join("")}</div><div class="rb-idx">${secs.map((sc) => `<i data-act="jump" data-id="rb-s-${esc(sc.i)}">${esc(sc.i)}</i>`).join("")}</div></div>`;
  }
  function fullDetail(g) {
    const r = g.items[Math.min(vIdx, g.items.length - 1)], note = extras.find((e) => e.kind === "note" && e.cat === g.cat);
    const steps = (r.steps || []).map((x, i) => `<div class="rbf-st"><span>${i + 1}</span><p>${hl(x)}</p></div>`).join("");
    const vt = g.items.length > 1 ? `<div class="rbf-var">${g.items.map((x, i) => `<button type="button" class="rbf-vb${i === vIdx ? " on" : ""}" data-v="${i}">${x.variant === "HOT" ? "🔥 HOT" : x.variant === "ICE" ? "🧊 ICE" : esc(x.variant || "기본")}</button>`).join("")}</div>` : "";
    const photo = g.photo ? `<img src="${url(g.photo)}" alt="${esc(g.name)}">` : `<div class="rbf-no"${isAdmin() ? ` data-act="photo"` : ""}>${isAdmin() ? "📷 사진 올리기" : "🍽"}</div>`;
    const adm = isAdmin() ? `<div class="rbf-adm"><button data-act="photo">📷 사진 ${g.photo ? "바꾸기" : "올리기"}</button><button data-act="edit">✎ 수정</button></div>` : "";
    return `<div class="rbf"><div class="rbf-l"><div class="rbf-ph">${photo}</div><div class="rbf-nm">${esc(g.name)}</div><div class="rbf-tg"><span>${esc(g.cat)}</span>${g.isNew ? `<span class="n">NEW</span>` : ""}</div>${vt}${adm}</div>
      <div class="rbf-r"><div class="rbf-h">👨‍🍳 조리 순서</div>${steps || `<p class="rbf-mu">등록된 조리 순서가 없어요.</p>`}${note ? `<div class="rbf-note"><b>⚠ ${esc(note.title)}</b><ol>${(note.data.lines || []).map((l) => `<li>${hl(l)}</li>`).join("")}</ol></div>` : ""}</div>
      <button class="rbf-x" data-act="close">✕</button><button class="rbf-a pv" data-act="prev">‹</button><button class="rbf-a nx" data-act="next">›</button></div>`;
  }
  const popHtml = (g) => sty === "T" ? fullDetail(g) : detail(g, true);
  function stepMenu(dir) {
    const o = ordered(visible(groups())), i = o.findIndex((x) => x.key === openKey); if (!o.length) return;
    openKey = o[(i + dir + o.length) % o.length].key; vIdx = 0;
    const g = groups().find((x) => x.key === openKey), d = document.getElementById("rb-dlg"); if (d && g) { d.innerHTML = popHtml(g); const r = d.querySelector(".rbf-r"); if (r) r.scrollTop = 0; }
  }

  function tables() {
    const s = q.trim().toLowerCase();
    return extras.filter((e) => e.kind === "table" && e.cat === cat).map((e) => {
      const rows = (e.data.rows || []).filter((r) => !s || window.StockData.qMatch(r.join(" ").toLowerCase(), s));
      return `<div class="rb-tbl"><h3>${esc(e.title)}</h3><div class="rb-tw"><table><thead><tr>${(e.data.header || []).map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="9" class="muted">없음</td></tr>`}</tbody></table></div></div>`;
    }).join("") || `<p class="muted">표가 없어요.</p>`;
  }
  const DEF_SRC = "https://docs.google.com/spreadsheets/d/1UinVILtYQ2M2DKktHiDOHyehsfdiIBysASkDx8nfYEA/edit";
  const srcRow = () => extras.find((e) => e.kind === "link");
  const srcUrl = () => { const r = srcRow(); return (r && r.data && r.data.url) || DEF_SRC; };
  async function editSrc() {
    const v = prompt("레시피 원본(구글 시트 등) 주소를 넣어 주세요", srcUrl()); if (v === null) return;
    const url = v.trim(); if (!/^https?:\/\//i.test(url)) return alert("https:// 로 시작하는 주소를 넣어 주세요.");
    try { const r = srcRow(); if (r) await Store.update("recipe_extras", r.id, { data: { url } }); else await Store.insert("recipe_extras", { kind: "link", cat: "", title: "원본 링크", data: { url }, sort: 0 }); await load(); } catch (err) { alert("저장 실패: " + err.message); }
  }
  function render() {
    if (!loaded) return;
    const gs = groups(), vs = visible(gs), isTbl = (cat === "소분표" || cat === "사입표") && !q.trim();
    if (!isTbl && !pop() && (!openKey || !vs.some((g) => g.key === openKey))) { openKey = vs[0] ? vs[0].key : null; vIdx = 0; }
    const cur = gs.find((g) => g.key === openKey);
    const tabs = CATS.map((c) => `<button type="button" class="rb-tab${c === cat ? " on" : ""}" data-cat="${c}">${ICON[c]} ${c}<i>${countOf(c, gs)}</i></button>`).join("");
    const grid = CATS.map((c) => `<button type="button" class="rb-gc${c === cat ? " on" : ""}" data-cat="${c}"><span>${ICON[c]}</span><b>${c}</b><i>${countOf(c, gs)}</i></button>`).join("");
    const list = isTbl ? "" : sty === "T" ? tabletList(vs) : vs.map((g) => `<div class="rb-it${g.key === openKey && !pop() ? " sel" : ""}" data-k="${esc(g.key)}">${thumb(g, 50)}<div><b>${esc(g.name)}</b><small>${g.items.length > 1 ? "HOT · ICE" : "조리 " + (g.items[0].steps || []).length + "단계"}${g.isNew ? " · NEW" : ""}</small></div><span>›</span></div>`).join("") || `<p class="muted" style="padding:14px">${menus.length ? "찾는 메뉴가 없어요." : "아직 레시피가 없어요."}</p>`;
    const empty = !menus.length && isAdmin() ? `<div class="rb-empty">📥 시트에서 가져온 레시피를 처음 한 번 넣어야 해요.<br><button class="btn" data-act="seed">시트 내용 불러오기 (192개)</button></div>` : "";
    root.className = "rb s" + sty + (sty === "T" ? " sB" : "") + (big ? " big" : "");
    root.innerHTML = `<div class="rb-top"><div><small>LEVEL UP · RECIPE BOOK</small><h2>📖 레시피 북</h2></div><div class="rb-btns"><span class="rb-sty" title="화면 스타일">${["A", "B", "C", "T"].map((k) => `<button class="btn small${k === sty ? " on" : ""}" data-act="sty" data-s="${k}">${k === "A" ? "A 목록+상세" : k === "B" ? "B 카드" : k === "C" ? "C 주방(어둡게)" : "📱 태블릿"}</button>`).join("")}</span><button class="btn small" data-act="full">⛶ 전체화면</button><button class="btn small${big ? " on" : ""}" data-act="big">가각 · 글씨 크게</button><button class="btn small" data-act="srclink" title="원본 시트 열기">🔗 원본 링크</button>${isAdmin() ? `<button class="btn small" data-act="srcedit" title="원본 링크 주소 바꾸기">✎ 주소</button>` : ""}<button class="btn small" data-act="reload">🔄</button>${isAdmin() ? `<button class="btn small" data-act="menu">⚙ 관리</button>` : ""}</div></div>
      <div class="rb-tabs">${tabs}</div>
      <button type="button" class="rb-pill" data-act="grid"><span>${ICON[cat]} <b>${cat}</b> <i>${countOf(cat, gs)}개</i></span><em>${gridOpen ? "▴ 접기" : "▾ 바꾸기"}</em></button>
      ${gridOpen ? `<div class="rb-grid">${grid}</div>` : ""}
      ${empty}
      <div class="rb-wrap${isTbl ? " tbl" : ""}"><div class="rb-side"><input id="rb-q" class="rb-q" placeholder="🔍 메뉴 이름·재료 검색" value="${esc(q)}">${isTbl ? "" : `<div class="rb-list">${list}</div>`}</div>
      <div class="rb-main">${isTbl ? tables() : cur && !pop() ? detail(cur, false) : `<p class="muted" style="padding:18px">${pop() ? "" : "왼쪽에서 메뉴를 골라 주세요."}</p>`}</div></div>`;
    const inp = $("#rb-q"); if (inp && q) { try { inp.setSelectionRange(q.length, q.length); } catch (e) {} }
  }
  const $ = (s) => root.querySelector(s);

  // ---- 팝업(폰) ----
  function popup(g) {
    let d = document.getElementById("rb-dlg");
    if (!d) { d = document.createElement("dialog"); d.id = "rb-dlg"; d.className = "rb-dlg"; document.body.appendChild(d); d.addEventListener("click", onClick); }
    d.className = "rb-dlg" + (sty === "T" ? " rb-full" : "") + (big ? " big" : "");
    d.innerHTML = popHtml(g);
    if (!d.open) { d.showModal(); try { history.pushState({ tab: "recipebook" }, "", "#recipebook"); } catch (e) {} }
  }
  const closePop = () => { const d = document.getElementById("rb-dlg"); if (d && d.open) d.close(); };
  function refreshOpen() { const g = groups().find((x) => x.key === openKey); const d = document.getElementById("rb-dlg"); if (d && d.open && g) d.innerHTML = popHtml(g); render(); }

  // ---- 사진 ----
  function resize(file) {
    return new Promise((res, rej) => {
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => { const m = 1200, k = Math.min(1, m / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob((b) => (b ? res(b) : rej(new Error("사진 변환 실패"))), "image/jpeg", 0.85); };
      img.onerror = () => rej(new Error("사진을 열 수 없어요")); img.src = u;
    });
  }
  function pickPhoto(g) {
    const f = document.createElement("input"); f.type = "file"; f.accept = "image/*";
    f.onchange = async () => {
      if (!f.files[0]) return;
      try {
        const blob = await resize(f.files[0]), base = g.items[0], path = `${base.user_id}/${base.id}-${Date.now()}.jpg`;
        const { error } = await sb().storage.from("recipes").upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw error;
        const old = g.items.map((r) => r.photo_path).filter(Boolean);
        for (const r of g.items) await Store.update("recipe_menus", r.id, { photo_path: path });
        if (old.length) { try { await sb().storage.from("recipes").remove([...new Set(old)]); } catch (e) {} }
        await load(); refreshOpen();
      } catch (e) { alert("사진을 올리지 못했어요: " + (e.message || e)); }
    };
    f.click();
  }
  async function delPhoto(g) {
    if (!confirm("이 메뉴 사진을 지울까요?")) return;
    const old = [...new Set(g.items.map((r) => r.photo_path).filter(Boolean))];
    for (const r of g.items) await Store.update("recipe_menus", r.id, { photo_path: null });
    if (old.length) { try { await sb().storage.from("recipes").remove(old); } catch (e) {} }
    await load(); refreshOpen();
  }

  // ---- 수정·추가 ----
  function editDlg(r, defCat) {
    let d = document.getElementById("rb-edit");
    if (!d) { d = document.createElement("dialog"); d.id = "rb-edit"; d.className = "rb-dlg rb-edlg"; document.body.appendChild(d); }
    const n = r || { cat: defCat, name: "", variant: "", steps: [], is_new: false };
    editId = r ? r.id : null;
    d.innerHTML = `<h3>${r ? "메뉴 수정" : "메뉴 추가"}</h3>
      <label class="rb-f">메뉴 이름<input id="rbe-name" value="${esc(n.name)}"></label>
      <label class="rb-f">분류<select id="rbe-cat">${MENU_CATS.map((c) => `<option${c === n.cat ? " selected" : ""}>${c}</option>`).join("")}</select></label>
      <label class="rb-f">HOT/ICE (카페만)<select id="rbe-var"><option value="">없음</option><option${n.variant === "HOT" ? " selected" : ""}>HOT</option><option${n.variant === "ICE" ? " selected" : ""}>ICE</option></select></label>
      <label class="rb-f"><span><input type="checkbox" id="rbe-new"${n.is_new ? " checked" : ""}> 신메뉴로 표시</span></label>
      <label class="rb-f">조리 순서 (한 줄에 한 단계)<textarea id="rbe-steps" rows="8">${esc((n.steps || []).join("\n"))}</textarea></label>
      <p class="muted" id="rbe-msg"></p>
      <div class="rb-ebtns"><button class="btn" data-act="e-save">저장</button><button class="btn" data-act="e-cancel">취소</button>${r ? `<button class="btn danger" data-act="e-del">삭제</button>` : ""}</div>`;
    d.onclick = (e) => { const a = e.target.closest("[data-act]"); if (a) onEdit(a.dataset.act, d); else if (e.target === d) d.close(); };
    d.showModal();
  }
  async function onEdit(act, d) {
    if (act === "e-cancel") return d.close();
    const msg = d.querySelector("#rbe-msg");
    try {
      if (act === "e-del") { if (!confirm("이 메뉴를 삭제할까요? 되돌릴 수 없어요.")) return; await Store.remove("recipe_menus", editId); openKey = null; }
      else {
        const row = { name: d.querySelector("#rbe-name").value.trim(), cat: d.querySelector("#rbe-cat").value, variant: d.querySelector("#rbe-var").value, is_new: d.querySelector("#rbe-new").checked, steps: d.querySelector("#rbe-steps").value.split("\n").map((s) => s.trim()).filter(Boolean), updated_at: new Date().toISOString() };
        if (!row.name) { msg.textContent = "이름을 써 주세요."; return; }
        if (editId) await Store.update("recipe_menus", editId, row);
        else { row.user_id = await Store.uid(); row.sort = (menus.reduce((m, x) => Math.max(m, x.sort), 0) || 0) + 1; await Store.insert("recipe_menus", row); }
        openKey = row.cat + "|" + row.name;
      }
      d.close(); await load(); refreshOpen();
    } catch (e) { msg.textContent = "저장 실패: " + (e.message || e); }
  }

  // ---- 시트 내용 불러오기(시드) ----
  let seeding = false;
  async function seed(replace) {
    if (seeding) return; seeding = true;
    const msg = (t) => { const b = $(".rb-empty"); if (b) b.insertAdjacentHTML("beforeend", `<p class="muted">${esc(t)}</p>`); };
    try {
      const r = await fetch("data/recipe_seed.json?v=" + Date.now()); if (!r.ok) throw new Error("파일을 못 읽었어요");
      const d = await r.json(), uid = await Store.uid();
      const key = (x) => x.cat + "|" + x.name + "|" + (x.variant || ""), have = new Map(menus.map((x) => [key(x), x]));
      for (const m of d.menus) {
        const ex = have.get(key(m));
        if (ex) { await Store.update("recipe_menus", ex.id, { steps: m.steps, is_new: m.is_new, sort: m.sort, updated_at: new Date().toISOString() }); have.delete(key(m)); }
        else await Store.insert("recipe_menus", { user_id: uid, cat: m.cat, name: m.name, variant: m.variant || "", steps: m.steps, is_new: m.is_new, sort: m.sort });
      }
      if (replace) for (const x of have.values()) await Store.remove("recipe_menus", x.id);
      for (const e of extras.filter((x) => x.kind !== "link" && x.kind !== "readname" && x.kind !== "mbprompt" && x.kind !== "mbprice")) await Store.remove("recipe_extras", e.id);   // 링크·"읽을 때 쓰는 말"은 시트 다시 불러와도 유지
      for (const e of d.extras) await Store.insert("recipe_extras", { user_id: uid, kind: e.kind, cat: e.cat, title: e.title, data: e.data, sort: e.sort });
      await load();
    } catch (e) { msg("불러오기 실패: " + (e.message || e)); alert("불러오기 실패: " + (e.message || e)); }
    seeding = false;
  }

  // ---- 클릭 처리 ----
  function onClick(e) {
    const d = document.getElementById("rb-dlg");
    if (e.currentTarget === d && e.target === d) return d.close();   // 바깥(어두운 부분)
    const cEl = e.target.closest("[data-cat]"); if (cEl) { cat = cEl.dataset.cat; q = ""; gridOpen = false; openKey = null; vIdx = 0; return render(); }
    const vEl = e.target.closest("[data-v]"); if (vEl) { vIdx = +vEl.dataset.v; return refreshOpen(); }
    const it = e.target.closest("[data-k]");
    if (it) { openKey = it.dataset.k; vIdx = 0; const g = groups().find((x) => x.key === openKey); render(); if (pop() && g) popup(g); return; }
    const a = e.target.closest("[data-act]"); if (!a) return;
    const act = a.dataset.act, g = groups().find((x) => x.key === openKey);
    if (act === "close") return closePop();
    if (act === "prev") return stepMenu(-1);
    if (act === "next") return stepMenu(1);
    if (act === "jump") { const el = document.getElementById(a.dataset.id); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (act === "grid") { gridOpen = !gridOpen; return render(); }
    if (act === "big") { big = !big; try { localStorage.setItem(LS_BIG, big ? "1" : "0"); } catch (x) {} const dd = document.getElementById("rb-dlg"); if (dd) dd.classList.toggle("big", big); return render(); }
    if (act === "full") { const el = document.getElementById("view-recipebook"); if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); return; }
    if (act === "sty") { sty = a.dataset.s; try { localStorage.setItem(LS_STY, sty); } catch (x) {} return render(); }
    if (act === "srclink") return void window.open(srcUrl(), "_blank", "noopener");
    if (act === "srcedit") return editSrc();
    if (act === "reload") return load();
    if (act === "photo" && g) return pickPhoto(g);
    if (act === "photo-del" && g) return delPhoto(g);
    if (act === "edit" && g) return editDlg(g.items[Math.min(vIdx, g.items.length - 1)]);
    if (act === "seed") return seed(false);
    if (act === "menu") { const c = prompt("할 일을 골라 주세요\n1) 메뉴 추가\n2) 시트 내용 다시 불러오기 (수정한 내용 덮어씀)", "1"); if (c === "1") editDlg(null, MENU_CATS.includes(cat) ? cat : "식사"); else if (c === "2" && confirm("시트 최신 내용으로 덮어쓸까요? 앱에서 고친 조리 순서는 시트 내용으로 바뀌어요. (사진은 그대로)")) seed(false); }
  }
  root.addEventListener("click", onClick);
  root.addEventListener("input", (e) => { if (e.target.id === "rb-q") { q = e.target.value; const pos = e.target.selectionStart; openKey = null; render(); const i = $("#rb-q"); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) {} } } });
  window.addEventListener("resize", () => { if (loaded && document.getElementById("view-recipebook").classList.contains("is-active")) render(); });
  window.RecipeBook = { render: load };
  window.LazyTab && window.LazyTab("recipebook", load);
})();
