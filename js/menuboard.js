// 🖼 메뉴판 만들기 — 사진 + 메뉴명·가격 + 오른쪽 위 로고를 한 장의 이미지(PNG)로 만듭니다.
// 방식 ① 내 사진 그대로(무료, 브라우저 안에서 합성)  ② AI로 사진 다듬기·만들기(서버 함수 menuboard-ai, 키 등록 필요)
// AI에 보낼 문장(프롬프트)은 recipe_extras(kind="mbprompt")에, 마지막으로 쓴 가격은 kind="mbprice"에 저장합니다 (관리자만 수정).
(function () {
  const root = document.getElementById("mb-root");
  if (!root) return;
  const esc = (s) => window.Common.esc(s);
  const isAdmin = () => document.body.classList.contains("role-owner") || document.body.classList.contains("role-master");
  const SIZES = { "4:3": [1600, 1200, "가로 4:3"], "1:1": [1200, 1200, "정사각"], "3:4": [1200, 1600, "세로 3:4"], "16:9": [1920, 1080, "와이드"] };
  const DEFAULT_PROMPTS = [
    { id: "d1", title: "배경만 깨끗하게 (사진 다듬기)", mode: "edit", text: "Keep the exact same food and bowl. Clean pure white background, soft even studio lighting, remove clutter and shadows on the table, keep natural colors, appetizing commercial food photo.", def: true },
    { id: "d2", title: "새로 만들기 (사진 없이)", mode: "gen", text: "Professional menu photo of {메뉴명}, served in a black matte bowl, 45 degree top-down angle, pure white background, soft studio lighting, appetizing, high detail, no text, no logo.", def: true },
  ];
  let loaded = false, names = [], prompts = [], prices = new Map();   // prices: 메뉴명 → {id, price}
  const S = { name: "", price: "", showName: true, showPrice: true, size: "4:3", scale: 100, ox: 0, oy: 0, mode: "orig", pid: "d1", img: null, orig: null, logo: null, busy: "", msg: "", editing: null };
  let drawQueued = false, aiOk = null;   // aiOk: null=확인 전, true/false=서버에 AI 키 등록 여부

  const store = () => window.Store;
  let dataUid = "";
  const uidOf = () => dataUid;   // 데이터 주인(= 레시피 메뉴 행의 user_id). 저장 권한 확인에 필요

  function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
  async function fileToImg(file) {   // 큰 사진은 2000px 로 줄여서 사용 (속도·메모리)
    const url = URL.createObjectURL(file);
    try {
      const im = await loadImg(url), m = Math.max(im.width, im.height), k = m > 2000 ? 2000 / m : 1;
      if (k === 1) return im;
      const c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      return await loadImg(c.toDataURL("image/jpeg", 0.92));
    } finally { URL.revokeObjectURL(url); }
  }

  async function init() {
    try { S.logo = await loadImg(localStorage.getItem("pcbang.mb.logo") || "assets/logo-levelup.png"); } catch (e) { try { S.logo = await loadImg("assets/logo-levelup.png"); } catch (x) {} }
    await loadData();
    loaded = true; render();
  }
  async function loadData() {
    try {
      const m = await store().list("recipe_menus", { order: "sort" });
      names = [...new Set(m.map((r) => r.name))];
      if (m[0] && m[0].user_id) dataUid = m[0].user_id;
      const ex = await store().list("recipe_extras", { order: "sort" });
      prompts = ex.filter((x) => x.kind === "mbprompt").map((x) => ({ id: x.id, title: x.title, mode: (x.data && x.data.mode) || "edit", text: (x.data && x.data.text) || "" }));
      prices = new Map(ex.filter((x) => x.kind === "mbprice").map((x) => [x.title, { id: x.id, price: (x.data && x.data.price) || "" }]));
    } catch (e) { S.msg = "불러오기 실패: " + (e.message || e); }
  }
  const allPrompts = () => prompts.concat(DEFAULT_PROMPTS);
  const curPrompt = () => allPrompts().find((p) => p.id === S.pid) || allPrompts()[0];
  const won = (v) => { const n = String(v || "").replace(/[^\d]/g, ""); return n ? Number(n).toLocaleString("ko-KR") + "원" : ""; };

  // ---------- 그리기 ----------
  function draw() {
    const cv = root.querySelector("#mb-cv"); if (!cv) return;
    const [W, H] = SIZES[S.size]; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
    const txt = (S.showName && S.name) || (S.showPrice && S.price);
    const textH = txt ? Math.round(H * 0.16) : 0, top = Math.round(H * 0.05), side = Math.round(W * 0.06);
    // 사진 영역
    const ax = side, ay = top, aw = W - side * 2, ah = H - top - textH - Math.round(H * 0.02);
    if (S.img) {
      const k = Math.min(aw / S.img.width, ah / S.img.height) * (S.scale / 100), w = S.img.width * k, h = S.img.height * k;
      const x = ax + (aw - w) / 2 + S.ox * W, y = ay + (ah - h) / 2 + S.oy * H;
      g.imageSmoothingQuality = "high"; g.drawImage(S.img, x, y, w, h);
    } else {
      g.fillStyle = "#f3f3f3"; g.fillRect(ax, ay, aw, ah); g.fillStyle = "#999"; g.font = `${Math.round(H * 0.04)}px sans-serif`; g.textAlign = "center";
      g.fillText("사진을 올려 주세요", W / 2, ay + ah / 2);
    }
    // 로고: 오른쪽 위
    if (S.logo) { const lw = W * 0.2, lh = lw * S.logo.height / S.logo.width; g.drawImage(S.logo, W - lw - W * 0.03, H * 0.03, lw, lh); }
    // 메뉴명·가격
    if (txt) {
      g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#111";
      const cy = H - textH * 0.5, f = "'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo',sans-serif";
      const nm = S.showName ? S.name : "", pr = S.showPrice ? won(S.price) : "";
      const fs = Math.round(H * 0.06);
      if (nm && pr) {
        g.font = `700 ${fs}px ${f}`; const w1 = g.measureText(nm).width; g.font = `500 ${Math.round(fs * 0.85)}px ${f}`; const w2 = g.measureText(pr).width, gap = fs * 0.6;
        const x0 = W / 2 - (w1 + gap + w2) / 2;
        g.textAlign = "left"; g.font = `700 ${fs}px ${f}`; g.fillText(nm, x0, cy + fs * 0.35);
        g.font = `500 ${Math.round(fs * 0.85)}px ${f}`; g.fillStyle = "#d33"; g.fillText(pr, x0 + w1 + gap, cy + fs * 0.35);
      } else { g.font = `700 ${fs}px ${f}`; g.fillText(nm || pr, W / 2, cy + fs * 0.35); }
    }
  }
  const redraw = () => { if (drawQueued) return; drawQueued = true; const w = root.ownerDocument.defaultView || window; w.requestAnimationFrame(() => { drawQueued = false; draw(); }); };   // 새 창에 있을 땐 그 창의 타이머를 써야 멈추지 않음

  // ---------- 새 창 (PC만) : 화면 전체를 새 창으로 옮겨 레시피북·사진 폴더 옆에 띄워 놓고 작업 ----------
  let pw = null, pwTimer = 0;
  const inWin = () => root.ownerDocument !== document;
  const holder = () => document.getElementById("view-menuboard");
  function popOut() {
    if (pw && !pw.closed) { try { pw.focus(); } catch (e) {} return; }
    let w = null;
    try { w = window.open("", "pcb_menuboard", `width=1180,height=900,left=${Math.max(0, Math.round((screen.width - 1180) / 2))},top=30`); } catch (e) {}
    if (!w || !w.document) { S.msg = "새 창이 막혀 있어요. 주소창 오른쪽의 팝업 차단을 풀어 주세요."; return render(); }
    w.document.open(); w.document.write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>메뉴판 만들기</title></head><body class="mb-winbody"></body></html>'); w.document.close();
    try { const st = w.document.createElement("style"); st.textContent = [...document.styleSheets].map((ss) => { try { return [...ss.cssRules].map((r) => r.cssText).join("\n"); } catch (e) { return ""; } }).join("\n"); w.document.head.appendChild(st); } catch (e) {}
    try { const cs = getComputedStyle(document.body); w.document.body.style.cssText = `margin:0;padding:16px;background:${cs.backgroundColor};font-family:${cs.fontFamily};color:${cs.color}`; } catch (e) {}
    try { if (document.body.dataset.skin) w.document.body.dataset.skin = document.body.dataset.skin; } catch (e) {}
    try { if (document.body.dataset.tone) w.document.body.dataset.tone = document.body.dataset.tone; } catch (e) {}
    try { w.document.body.dataset.theme = document.body.dataset.theme || ""; } catch (e) {}   // 색 변수(--accent 등)가 테마에 걸려 있어서 같이 맞춤
    pw = w;
    w.document.body.appendChild(w.document.adoptNode(root));   // 같은 화면 조각을 그대로 새 창으로 옮김 (입력한 내용·사진 유지)
    const h = holder(); if (h) { const a = document.createElement("div"); a.id = "mb-away"; a.className = "card"; a.innerHTML = '<p>🗗 메뉴판 만들기를 새 창에서 작업 중이에요.</p><div class="mb-row"><button class="btn" id="mb-away-f">새 창 앞으로</button><button class="btn" id="mb-away-b">여기로 가져오기</button></div>'; h.appendChild(a);
      a.querySelector("#mb-away-f").onclick = () => { try { pw.focus(); } catch (e) {} };
      a.querySelector("#mb-away-b").onclick = () => { try { pw.close(); } catch (e) {} popIn(); }; }
    try { w.addEventListener("pagehide", popIn); } catch (e) {}
    clearInterval(pwTimer); pwTimer = setInterval(() => { if (!pw || pw.closed) popIn(); }, 700);
    render(); try { w.focus(); } catch (e) {}
  }
  function popIn() {   // 새 창이 닫히면 화면 조각을 다시 앱으로 가져옴
    if (!pw) return; pw = null; clearInterval(pwTimer); pwTimer = 0;
    const h = holder(); try { const a = h && h.querySelector("#mb-away"); if (a) a.remove(); if (h) h.appendChild(document.adoptNode(root)); } catch (e) {}
    render();
  }

  // ---------- 화면 ----------
  function render() {
    const adm = isAdmin(), p = curPrompt(), aiOn = S.mode === "ai";
    root.innerHTML = `
    <div class="mb">
      <div class="mb-l card">
        <div class="mb-hd"><h3>🖼 메뉴판 만들기</h3>${inWin() ? `<button class="btn small" data-a="popin">↩ 앱 화면으로 돌아가기</button>` : window.IS_MOBILE ? "" : `<button class="btn small" data-a="popout">🗗 새 창으로 열기</button>`}</div>
        <label class="mb-lb">1. 메뉴 이름 · 가격</label>
        <div class="mb-row"><input id="mb-name" list="mb-names" placeholder="메뉴 이름 (레시피북에서 고르기)" value="${esc(S.name)}" /><input id="mb-price" inputmode="numeric" placeholder="가격" value="${esc(S.price)}" style="max-width:110px;text-align:right" /></div>
        <datalist id="mb-names">${names.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
        <div class="mb-chk"><label><input type="checkbox" id="mb-sn" ${S.showName ? "checked" : ""}/> 메뉴명 넣기</label><label><input type="checkbox" id="mb-sp" ${S.showPrice ? "checked" : ""}/> 가격 넣기</label></div>
        <label class="mb-lb">2. 사진</label>
        <div class="mb-row"><label class="mb-file"><input type="file" id="mb-file" accept="image/*" hidden />📷 사진 올리기·촬영</label>${S.orig && S.img !== S.orig ? `<button class="btn small" data-a="orig">↩ 원본 사진으로</button>` : ""}</div>
        <label class="mb-lb">3. 만드는 방식</label>
        <div class="mb-modes"><button class="mb-m ${aiOn ? "" : "on"}" data-a="mode" data-m="orig"><b>내 사진 그대로</b><span>무료</span></button><button class="mb-m ${aiOn ? "on" : ""}" data-a="mode" data-m="ai"><b>AI로 다듬기·만들기</b><span>${aiOk === true ? "장당 비용 · 사용 가능" : aiOk === false ? "키 등록 필요" : "장당 비용 · 키 필요"}</span></button></div>
        ${aiOn ? `
        <div class="mb-ai">
          <div class="mb-row"><select id="mb-ps">${allPrompts().map((x) => `<option value="${esc(x.id)}" ${x.id === p.id ? "selected" : ""}>${esc(x.title)}${x.def ? " (기본)" : ""}</option>`).join("")}</select></div>
          <p class="mb-pt">${esc(p.text)}</p>
          <div class="mb-row" style="margin-bottom:8px"><button class="btn small" data-a="pcopy">📋 문장 복사</button><button class="btn small" data-a="gpt">↗ ChatGPT 열기</button><span class="muted" style="font-size:12px">앱 AI 대신 ChatGPT로 고칠 때: 문장 복사 → ChatGPT에 사진과 함께 붙여넣기 → 결과 저장 → 위에서 "사진 올리기"</span></div>
          ${p.mode === "edit" && !S.img ? `<p class="muted">이 문장은 사진을 다듬는 용이에요. 먼저 사진을 올려 주세요.</p>` : ""}
          <div class="mb-row"><button class="btn primary" data-a="ai" ${S.busy ? "disabled" : ""}>${S.busy ? "AI가 만드는 중… (20~60초)" : "✨ AI로 만들기"}</button>
          ${adm ? `<button class="btn small" data-a="pnew">＋ 문장 추가</button>${p.def ? "" : `<button class="btn small" data-a="pedit">✏ 수정</button><button class="btn small" data-a="pdel">🗑 삭제</button>`}` : ""}</div>
          ${S.editing ? `<div class="mb-ed"><input id="mb-et" placeholder="문장 이름 (예: 덮밥용)" value="${esc(S.editing.title)}" /><select id="mb-em"><option value="edit" ${S.editing.mode === "edit" ? "selected" : ""}>사진 다듬기용 (올린 사진 필요)</option><option value="gen" ${S.editing.mode === "gen" ? "selected" : ""}>새로 만들기용 (사진 없이)</option></select><textarea id="mb-ex" rows="5" placeholder="영어로 쓰면 결과가 더 좋아요. {메뉴명} 을 넣으면 메뉴 이름으로 바뀌어요.">${esc(S.editing.text)}</textarea><div class="mb-row"><button class="btn primary" data-a="psave">저장</button><button class="btn" data-a="pcancel">취소</button></div></div>` : ""}
        </div>` : ""}
        <label class="mb-lb">크기 · 위치</label>
        <div class="mb-sz">${Object.keys(SIZES).map((k) => `<button class="mb-s ${S.size === k ? "on" : ""}" data-a="size" data-s="${k}">${SIZES[k][2]}</button>`).join("")}</div>
        <div class="mb-row"><span class="muted">사진 크기</span><input type="range" id="mb-sc" min="50" max="130" value="${S.scale}" style="flex:1" /><button class="btn small" data-a="reset">위치 초기화</button></div>
        <p class="muted" style="margin:4px 0 0">미리보기에서 사진을 끌어서 위치를 옮길 수 있어요.</p>
        ${S.msg ? `<p class="mb-msg">${esc(S.msg)}</p>` : ""}
      </div>
      <div class="mb-r">
        <canvas id="mb-cv" class="mb-cv"></canvas>
        <div class="mb-row" style="margin-top:10px"><button class="btn primary" data-a="save">💾 PNG로 저장</button>${navigator.canShare ? `<button class="btn" data-a="share">📤 공유</button>` : ""}${adm ? `<label class="btn small mb-file2"><input type="file" id="mb-logo" accept="image/*" hidden />로고 바꾸기</label>` : ""}</div>
      </div>
    </div>`;
    draw();
  }

  // ---------- 동작 ----------
  async function rememberPrice() {
    const nm = S.name.trim(), pr = S.price.replace(/[^\d]/g, ""); if (!nm || !pr || !isAdmin()) return;
    try {
      const cur = prices.get(nm);
      if (cur) { if (cur.price !== pr) { await store().update("recipe_extras", cur.id, { data: { price: pr } }); cur.price = pr; } }
      else { const row = await store().insert("recipe_extras", Object.assign({ kind: "mbprice", cat: "", title: nm, data: { price: pr }, sort: 0 }, uidOf() ? { user_id: uidOf() } : {})); prices.set(nm, { id: row.id, price: pr }); }
    } catch (e) { /* 가격 기억 실패는 조용히 넘어감 */ }
  }
  function blobOf() { return new Promise((res) => root.querySelector("#mb-cv").toBlob(res, "image/png")); }
  const fname = () => "메뉴판_" + (S.name.trim().replace(/[^0-9A-Za-z가-힣 _-]/g, "") || "메뉴") + ".png";
  async function checkAi() {   // 서버에 AI 키가 등록돼 있는지만 확인 (비용 없음)
    try { const { data, error } = await store().client().functions.invoke("menuboard-ai", { body: { ping: true } }); aiOk = error ? null : !!(data && data.configured); } catch (e) { aiOk = null; }
    if (aiOk !== null) render();
  }
  async function aiRun() {
    const p = curPrompt(); if (S.busy) return;
    if (p.mode === "edit" && !S.img) { S.msg = "사진을 먼저 올려 주세요."; return render(); }
    if (p.mode === "gen" && !S.name.trim()) { S.msg = "메뉴 이름을 먼저 적어 주세요."; return render(); }
    S.busy = "ai"; S.msg = ""; render();
    try {
      const body = { prompt: p.text.replace(/\{메뉴명\}/g, S.name.trim() || "menu"), mode: p.mode };
      if (p.mode === "edit" && S.img) { const c = document.createElement("canvas"), k = Math.min(1, 1024 / Math.max(S.img.width, S.img.height)); c.width = Math.round(S.img.width * k); c.height = Math.round(S.img.height * k); c.getContext("2d").drawImage(S.img, 0, 0, c.width, c.height); body.image = c.toDataURL("image/jpeg", 0.9); }
      const { data, error } = await store().client().functions.invoke("menuboard-ai", { body });
      if (error) throw new Error(error.message || String(error));
      if (data && data.error === "no_key") S.msg = "AI 키가 아직 등록되지 않았어요. 관리자가 Supabase에 키(GEMINI_API_KEY)를 넣으면 쓸 수 있어요. 지금은 '내 사진 그대로'로 만들 수 있어요.";
      else if (data && data.error) S.msg = "AI 오류: " + data.error;
      else if (data && data.image) { if (!S.orig) S.orig = S.img; S.img = await loadImg(data.image); S.msg = "✅ 완성! 마음에 안 들면 '원본 사진으로'를 누르거나 다시 만들어 보세요."; }
      else S.msg = "AI 결과를 받지 못했어요.";
    } catch (e) { S.msg = "AI 호출 실패: " + (e.message || e) + " (서버 함수가 아직 준비 안 됐을 수 있어요)"; }
    S.busy = ""; render();
  }
  async function onClick(e) {
    const a = e.target.closest("[data-a]"); if (!a) return;
    const k = a.dataset.a;
    if (k === "pcopy") {
      const t = curPrompt().text.replace(/\{메뉴명\}/g, S.name.trim() || "menu");
      try { await navigator.clipboard.writeText(t); S.msg = "✅ 문장을 복사했어요. ChatGPT에 붙여넣기 하세요."; }
      catch (x) { try { const ta = root.ownerDocument.createElement("textarea"); ta.value = t; root.ownerDocument.body.appendChild(ta); ta.select(); root.ownerDocument.execCommand("copy"); ta.remove(); S.msg = "✅ 문장을 복사했어요. ChatGPT에 붙여넣기 하세요."; } catch (y) { S.msg = "복사하지 못했어요. 문장을 길게 눌러 직접 복사해 주세요."; } }
      return render();
    }
    if (k === "gpt") { try { window.open("https://chatgpt.com/", "_blank", "noopener"); } catch (x) {} return; }
    if (k === "popout") return popOut();
    if (k === "popin") { try { pw && pw.close(); } catch (x) {} return popIn(); }
    if (k === "mode") { S.mode = a.dataset.m; S.msg = ""; render(); if (S.mode === "ai" && aiOk === null) checkAi(); return; }
    if (k === "size") { S.size = a.dataset.s; S.ox = S.oy = 0; return render(); }
    if (k === "reset") { S.ox = S.oy = 0; S.scale = 100; return render(); }
    if (k === "orig") { S.img = S.orig; S.orig = null; S.msg = ""; return render(); }
    if (k === "ai") return aiRun();
    if (k === "pnew") { S.editing = { id: null, title: "", mode: "edit", text: "" }; return render(); }
    if (k === "pedit") { const p = curPrompt(); S.editing = { id: p.id, title: p.title, mode: p.mode, text: p.text }; return render(); }
    if (k === "pcancel") { S.editing = null; return render(); }
    if (k === "pdel") { const p = curPrompt(); if (p.def || !confirm('"' + p.title + '" 문장을 삭제할까요?')) return; try { await store().remove("recipe_extras", p.id); prompts = prompts.filter((x) => x.id !== p.id); S.pid = "d1"; S.msg = "삭제했어요"; } catch (x) { S.msg = "삭제 실패: " + (x.message || x); } return render(); }
    if (k === "psave") {
      const t = (root.querySelector("#mb-et").value || "").trim(), m = root.querySelector("#mb-em").value, x = (root.querySelector("#mb-ex").value || "").trim();
      if (!t || !x) { S.msg = "문장 이름과 내용을 모두 적어 주세요."; return render(); }
      try {
        if (S.editing.id) { await store().update("recipe_extras", S.editing.id, { title: t, data: { text: x, mode: m } }); const q = prompts.find((y) => y.id === S.editing.id); if (q) { q.title = t; q.text = x; q.mode = m; } }
        else { const row = await store().insert("recipe_extras", Object.assign({ kind: "mbprompt", cat: "", title: t, data: { text: x, mode: m }, sort: prompts.length + 1 }, uidOf() ? { user_id: uidOf() } : {})); prompts.push({ id: row.id, title: t, mode: m, text: x }); S.pid = row.id; }
        S.editing = null; S.msg = "✅ 문장을 저장했어요";
      } catch (er) { S.msg = "저장 실패: " + (er.message || er); }
      return render();
    }
    if (k === "save") { await rememberPrice(); const b = await blobOf(); const dd = root.ownerDocument, u = URL.createObjectURL(b), l = dd.createElement("a"); l.href = u; l.download = fname(); dd.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return; }
    if (k === "share") { await rememberPrice(); const b = await blobOf(), f = new File([b], fname(), { type: "image/png" }); try { if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: S.name || "메뉴판" }); else { S.msg = "이 기기는 공유를 지원하지 않아요. PNG로 저장을 눌러 주세요."; render(); } } catch (x) {} return; }
  }
  root.addEventListener("click", onClick);
  root.addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "mb-name") { S.name = t.value; const pr = prices.get(S.name.trim()); if (pr && !S.price) { S.price = pr.price; const pi = root.querySelector("#mb-price"); if (pi) pi.value = pr.price; } redraw(); }
    else if (t.id === "mb-price") { S.price = t.value.replace(/[^\d]/g, ""); redraw(); }
    else if (t.id === "mb-sn") { S.showName = t.checked; redraw(); }
    else if (t.id === "mb-sp") { S.showPrice = t.checked; redraw(); }
    else if (t.id === "mb-sc") { S.scale = +t.value; redraw(); }
  });
  root.addEventListener("change", async (e) => {
    const t = e.target;
    if (t.id === "mb-file" && t.files && t.files[0]) { try { S.img = await fileToImg(t.files[0]); S.orig = null; S.ox = S.oy = 0; S.msg = ""; } catch (x) { S.msg = "사진을 읽지 못했어요."; } render(); }
    else if (t.id === "mb-ps") { S.pid = t.value; S.editing = null; render(); }
    else if (t.id === "mb-name") { const pr = prices.get(S.name.trim()); if (pr) { S.price = pr.price; render(); } }
    else if (t.id === "mb-logo" && t.files && t.files[0]) {
      const fr = new FileReader(); fr.onload = async () => { try { S.logo = await loadImg(fr.result); localStorage.setItem("pcbang.mb.logo", fr.result); S.msg = "✅ 로고를 바꿨어요 (이 기기에서만 적용)"; } catch (x) { S.msg = "로고를 읽지 못했어요 (용량이 크면 저장이 안 될 수 있어요)."; } render(); }; fr.readAsDataURL(t.files[0]);
    }
  });
  // 미리보기에서 끌어서 사진 위치 옮기기
  let drag = null;
  root.addEventListener("pointerdown", (e) => { const cv = e.target.closest("#mb-cv"); if (!cv || !S.img) return; drag = { x: e.clientX, y: e.clientY, ox: S.ox, oy: S.oy, r: cv.getBoundingClientRect() }; cv.setPointerCapture(e.pointerId); });
  root.addEventListener("pointermove", (e) => { if (!drag) return; S.ox = drag.ox + (e.clientX - drag.x) / drag.r.width; S.oy = drag.oy + (e.clientY - drag.y) / drag.r.height; redraw(); });
  const endDrag = () => { drag = null; };
  root.addEventListener("pointerup", endDrag); root.addEventListener("pointercancel", endDrag);

  window.MenuBoard = { render: init };
  window.LazyTab && window.LazyTab("menuboard", init);
})();
