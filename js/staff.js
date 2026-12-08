// 직원관리: 관리자 비밀번호 잠금(15분 자동 잠금) + 인적사항 + 서류(보건증/신분증/통장사본) + 엑셀 저장
(function () {
  const { $, esc } = window.UI;
  const LIMIT = 15 * 60 * 1000, KEY = "pcbang.staffUnlock";
  const KINDS = [["health", "🩺 보건증"], ["idcard", "🪪 신분증"], ["bank", "🏦 통장사본"], ["contract", "📝 근로계약서"]];
  const BANKS = ["국민", "신한", "우리", "하나", "농협", "기업", "SC제일", "카카오뱅크", "토스뱅크", "케이뱅크", "우체국", "새마을금고", "신협", "수협", "부산", "대구", "광주", "전북", "경남", "제주", "기타"];
  const sb = () => window.Store.client();
  const enc = (t) => new TextEncoder().encode(t);
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  let cur = null, uid = null, lockRow, lockLoaded = false, unlockedAt = 0;
  try { unlockedAt = Number(sessionStorage.getItem(KEY)) || 0; } catch (e) {}

  const getUid = async () => { if (uid) return uid; const s = await window.Store.session(); uid = s && s.user.id; return uid; };
  const list = () => window.Store.list("employees", { order: "name", ascending: true });
  const isOpen = () => /\brole-(owner|master)\b/.test(document.body.className) || (unlockedAt && Date.now() - unlockedAt < LIMIT);
  const ageOf = (d) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "")) return ""; const b = new Date(d), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--; return a; };
  const addYear = (d) => { if (!d) return ""; const x = new Date(d + "T00:00:00"); x.setFullYear(x.getFullYear() + 1); x.setDate(x.getDate() - 1); return x.toLocaleDateString("sv-SE"); };
  async function hashPw(pw, salt) {
    const k = await crypto.subtle.importKey("raw", enc(pw), "PBKDF2", false, ["deriveBits"]);
    return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc(salt), iterations: 150000, hash: "SHA-256" }, k, 256));
  }

  // ---------- 잠금 ----------
  function setOpen(on) {
    unlockedAt = on ? Date.now() : 0;
    try { on ? sessionStorage.setItem(KEY, String(unlockedAt)) : sessionStorage.removeItem(KEY); } catch (e) {}
    if (!on) { cur = null; const d = $("#staff-detail"); d.hidden = true; d.innerHTML = ""; }
    paint();
  }
  async function loadLock() {
    const { data, error } = await sb().from("staff_lock").select("*").maybeSingle();
    if (error) throw error; lockRow = data; lockLoaded = true;
  }
  function lockCard(mode, msg) {
    const set = mode === "set", chg = mode === "change";
    $("#staff-lock").innerHTML = `<div class="lk-ic">🔒</div>
      <h2>${set ? "관리자 비밀번호 정하기" : chg ? "비밀번호 변경" : "관리자 비밀번호 확인"}</h2>
      <p class="muted">${set ? "직원 정보는 관리자 비밀번호를 아는 사람만 볼 수 있습니다. 처음 한 번만 정해 주세요." : chg ? "현재 비밀번호와 새 비밀번호를 입력하세요." : "직원 관리는 관리자만 사용할 수 있습니다."}</p>
      ${chg ? '<input id="lk-old" type="password" placeholder="현재 비밀번호" autocomplete="current-password" />' : ""}
      <input id="lk-pw" type="password" placeholder="${set || chg ? "새 비밀번호 (4자 이상)" : "관리자 비밀번호"}" autocomplete="${set || chg ? "new-password" : "current-password"}" />
      ${set || chg ? '<input id="lk-pw2" type="password" placeholder="새 비밀번호 한 번 더" autocomplete="new-password" />' : ""}
      <button class="btn primary" id="lk-go" data-mode="${mode}">${set ? "비밀번호 저장 · 열기" : chg ? "변경하기" : "확인 · 관리자 기능 열기"}</button>
      ${chg ? '<button class="btn" id="lk-cancel" style="width:100%;margin-top:8px">취소</button>' : ""}
      <div class="lk-msg" id="lk-msg">${esc(msg || "")}</div>`;
    const f = $("#lk-old") || $("#lk-pw"); f && f.focus();
  }
  function paint() {
    const open = isOpen(), lockEl = $("#staff-lock"), main = $("#staff-main");
    if (!open && unlockedAt) { unlockedAt = 0; try { sessionStorage.removeItem(KEY); } catch (e) {} }
    main.hidden = !open;
    if (open) { lockEl.hidden = true; return; }
    lockEl.hidden = false;
    if (!lockLoaded) { lockEl.innerHTML = '<p class="muted">불러오는 중…</p>'; loadLock().then(() => lockCard(lockRow ? "enter" : "set")).catch((e) => { lockLoaded = false; lockEl.innerHTML = '<p class="muted">불러오기 실패: ' + esc(e.message) + "</p>"; }); return; }
    if (!lockEl.querySelector("#lk-go")) lockCard(lockRow ? "enter" : "set");
  }
  async function submitLock(mode) {
    const msg = (t) => ($("#lk-msg").textContent = t), pw = $("#lk-pw").value;
    try {
      if (mode === "enter") {
        if (!pw) return msg("비밀번호를 입력해 주세요.");
        if ((await hashPw(pw, lockRow.salt)) !== lockRow.hash) { $("#lk-pw").value = ""; return msg("비밀번호가 맞지 않습니다."); }
        return setOpen(true);
      }
      if (mode === "change" && (await hashPw($("#lk-old").value, lockRow.salt)) !== lockRow.hash) return msg("현재 비밀번호가 맞지 않습니다.");
      if (pw.length < 4) return msg("비밀번호는 4자 이상으로 해 주세요.");
      if (pw !== $("#lk-pw2").value) return msg("두 번 입력한 비밀번호가 다릅니다.");
      const salt = hex(crypto.getRandomValues(new Uint8Array(16))), hash = await hashPw(pw, salt);
      const { error } = await sb().from("staff_lock").upsert({ user_id: await getUid(), salt, hash, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) throw error; lockRow = { salt, hash }; setOpen(true);
    } catch (e) { msg("실패: " + (e.message || e)); }
  }
  window.AdminPw = { async check(pw) { if (!lockLoaded || !lockRow) await loadLock(); if (!lockRow) return "none"; return (await hashPw(pw || "", lockRow.salt)) === lockRow.hash ? "ok" : "bad"; } };
  setInterval(() => {
    const v = $("#view-staff"); if (!v) return;
    if (v.classList.contains("is-active") && !isOpen() && !$("#staff-lock").querySelector("#lk-go") && !unlockedAt) paint();
    if (unlockedAt && !isOpen()) { setOpen(false); return; }
    if (isOpen()) {
      const left = Math.max(0, LIMIT - (Date.now() - unlockedAt)), m = Math.floor(left / 60000), s = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
      $("#stf-timer").textContent = `🔓 관리자 인증 완료 · ${m}:${s} 후 자동 잠금됩니다.`;
      $(".stf-banner").classList.toggle("warn", left < 120000);
    }
  }, 1000);
  // 다른 메뉴를 보고 돌아와도 15분 안이면 그대로, 이 메뉴를 열 때 상태 갱신
  document.addEventListener("click", (e) => { const t = e.target.closest(".tab"); if (t && t.dataset.tab === "staff") setTimeout(paint, 0); });
  window.addEventListener("load", paint);

  // ---------- 상세 ----------
  async function resize(file) {
    if (!file.type.startsWith("image/")) return { blob: file, ext: (file.name.split(".").pop() || "pdf").toLowerCase(), type: file.type || "application/pdf" };
    const bmp = await createImageBitmap(file); const sc = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return { blob: await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85)), ext: "jpg", type: "image/jpeg" };
  }
  async function open(id) {
    const e = (await list()).find((x) => x.id === id); if (!e) return;
    cur = id; render(e); const box = $("#staff-detail"); box.dataset.emp = id; box.hidden = false; box.scrollTop = 0;
  }
  const dispName = (e, k, i, arr) => `${e.name} ${(KINDS.find((x) => x[0] === k) || [0, k])[1].replace(/^\S+\s/, "")}${arr.length > 1 ? " " + (i + 1) : ""}`;
  function filesHtml(e) {
    const f = e.files || {};
    return KINDS.map(([k, label]) => `<div class="stf-kind"><b>${label}</b>
      <ul class="list">${(f[k] || []).map((x, i) => `<li><span>${esc(dispName(e, k, i, f[k]))}</span><span class="prod-actions">${k === "contract" ? "" : `<button class="btn small" data-sf-ocr="${k}:${i}">🔍 읽기</button>`}<button class="btn small" data-sf-view="${k}:${i}">보기</button><button class="btn small" data-sf-del="${k}:${i}">삭제</button></span></li>`).join("") || '<li class="muted">업로드된 파일이 없습니다.</li>'}</ul>
      <label class="stf-up">⬆️ 사진 · PDF 올리기<input type="file" accept="image/*,application/pdf" multiple data-sf-up="${k}" /></label></div>`).join("");
  }
  const inp = (id, label, val, extra = "") => `<label class="fld"><span>${label}</span><input id="${id}" value="${esc(val)}" ${extra} /></label>`;
  function render(e) {
    const age = ageOf(e.birth_date);
    $("#staff-detail").innerHTML = `
      <div class="card-head"><h2>📂 ${esc(e.name)}${(() => { const a = korAge(e); return a !== "" ? ` <span class="stf-age-h">(${a}세)</span>` : ""; })()} 상세</h2><span class="stf-banner-btns"><button class="btn small" data-docs="${e.id}:dir">📥 서류 폴더로 저장</button><button class="btn small" data-docs="${e.id}:zip">🗜️ ZIP</button><button class="btn small" data-sfx="toggle">${e.active ? "퇴사 처리" : "재직 복구"}</button><button class="btn small" data-sfx="del">삭제</button><button class="btn small" id="sf-close">닫기 ✕</button></span></div>
      <div class="stf-sec"><h3>👤 기본 정보</h3><div class="stf-grid">
        ${inp("sf-phone", "연락처", e.phone, 'placeholder="010-0000-0000"')}
        <label class="fld"><span>생년월일</span><input id="sf-birth" type="date" value="${esc(e.birth_date)}" /><small id="sf-age">${age !== "" ? "만 " + age + "세" : ""}</small></label>
        ${inp("sf-email", "이메일 주소", e.email, 'placeholder="example@email.com"')}
        ${inp("sf-emerg", "비상연락처", e.emergency, 'placeholder="관계 및 연락처"')}
        <label class="fld"><span>입사일</span><input id="sf-hire" type="date" value="${esc(e.hire_date)}" /></label>
        <label class="fld stf-wide"><span>주소</span><input id="sf-addr" value="${esc(e.address)}" /></label>
      </div></div>
      <div class="stf-sec"><h3>🪪 신분 · 급여 계좌</h3><div class="stf-grid">
        ${inp("sf-id", "주민등록번호", e.id_number, 'placeholder="000000-0000000" inputmode="numeric" autocomplete="off"')}
        <label class="fld"><span>은행</span><select id="sf-bank"><option value="">은행 선택</option>${BANKS.map((b) => `<option ${e.bank === b ? "selected" : ""}>${b}</option>`).join("")}</select></label>
        ${inp("sf-acct", "계좌번호", e.account_no, 'placeholder="1000-234-2344" inputmode="numeric" autocomplete="off"')}
      </div></div>
      <div class="stf-sec"><h3>🩺 보건증</h3><div class="stf-grid">
        <label class="fld"><span>발급날짜</span><input id="sf-hi" type="date" value="${esc(e.health_issued)}" /></label>
        <label class="fld"><span>유효기간 (만료일)</span><input id="sf-he" type="date" value="${esc(e.health_expiry)}" /><small>발급일을 바꾸면 1년 뒤(발급일 + 1년 − 1일)로 다시 계산됩니다.</small></label>
      </div></div>
      <div class="stf-sec"><h3>📝 메모</h3><div class="stf-grid"><label class="fld stf-wide"><textarea id="sf-notes" rows="2">${esc(e.notes)}</textarea></label></div></div>
      <div class="stf-save"><button class="btn primary" id="sf-save">💾 저장</button><span id="sf-msg" class="muted"></span></div>
      <div class="stf-sec" style="margin-top:6px"><h3>📎 서류</h3><p class="muted" style="margin:-6px 0 10px">사진(자동 축소) 또는 PDF를 올립니다. 비공개로 보관되고, 로그인한 계정에서만 열립니다.</p><div id="sf-ocr"></div><div class="stf-files">${filesHtml(e)}</div></div>`;
  }
  async function reload() { if (!cur) return; const e = (await list()).find((x) => x.id === cur); if (e) { const y = scrollY; render(e); scrollTo(0, y); } }

  async function reloadFiles() { if (!cur) return; const e = (await list()).find((x) => x.id === cur); const box = $(".stf-files"); if (e && box) box.innerHTML = filesHtml(e); }

  // ---------- 서류 사진 읽기 (브라우저 안 무료 문자 인식, 서버로 전송하지 않음) ----------
  let tessP = null;
  const loadTess = () => tessP ||= new Promise((res, rej) => { if (window.Tesseract) return res(window.Tesseract); const sc = document.createElement("script"); sc.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js"; sc.onload = () => res(window.Tesseract); sc.onerror = () => { tessP = null; rej(new Error("문자 인식 도구를 불러오지 못했습니다.")); }; document.head.appendChild(sc); });
  async function prep(url) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => rej(new Error("이미지를 열 수 없습니다.")); i.src = url; });
    const sc = Math.min(2, 2200 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
    const g = c.getContext("2d"); g.filter = "grayscale(1) contrast(1.35)"; g.drawImage(img, 0, 0, c.width, c.height); return c;
  }
  const BANKMAP = [["카카오뱅크", /카카오/], ["토스뱅크", /토스/], ["케이뱅크", /케이\s*뱅크|K\s*bank/i], ["국민", /국민|KB/i], ["신한", /신한/], ["우리", /우리/], ["하나", /하나|KEB|외환/], ["농협", /농협|NH/i], ["기업", /기업|IBK/i], ["SC제일", /SC|제일/], ["우체국", /우체국/], ["새마을금고", /새마을/], ["신협", /신협/], ["수협", /수협/], ["부산", /부산/], ["대구", /대구/], ["광주", /광주/], ["전북", /전북/], ["경남", /경남/], ["제주", /제주/]];
  const ymd = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  function parse(kind, text, emp) {
    const flat = text.replace(/[ \t]+/g, " "), lines = flat.split(/\n/).map((x) => x.trim()).filter(Boolean), out = [], nm = emp.name.replace(/\s/g, "");
    const nameOk = text.replace(/\s/g, "").includes(nm);
    if (kind === "idcard") {
      const m = flat.replace(/[O]/g, "0").match(/(\d{6})\s*[-–—~.]?\s*([1-8]\d{6})/);
      if (m) out.push({ id: "sf-id", label: "주민등록번호", val: m[1] + "-" + m[2] });
      const re = /(서울|경기|부산|인천|대구|광주|대전|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주)/;
      const i = lines.findIndex((l) => re.test(l) && /(시|군|구)/.test(l));
      if (i >= 0) { let a = lines[i].slice(lines[i].search(re)); const nx = lines[i + 1]; if (nx && /(동|로|길|리|\d)/.test(nx) && !/\d{6}/.test(nx) && nx.length < 40) a += " " + nx; out.push({ id: "sf-addr", label: "주소", val: a }); }
    } else if (kind === "bank") {
      const bk = BANKMAP.find(([, r]) => r.test(text)); if (bk) out.push({ id: "sf-bank", label: "은행", val: bk[0] });
      const cands = (flat.match(/\d[\d-]{8,18}\d/g) || []).map((x) => x.replace(/-+$/, "")).filter((x) => { const n = x.replace(/-/g, "").length; return n >= 10 && n <= 16; });
      cands.sort((a, b) => (b.includes("-") - a.includes("-")) || b.length - a.length);
      if (cands[0]) out.push({ id: "sf-acct", label: "계좌번호", val: cands[0] });
    } else if (kind === "health") {
      const ds = [], re = /(20\d{2})\s*[.\-년\/]\s*(\d{1,2})\s*[.\-월\/]\s*(\d{1,2})/g; let m;
      while ((m = re.exec(flat))) { const mo = +m[2], d = +m[3]; if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) ds.push({ at: m.index, v: ymd(m[1], mo, d) }); }
      if (ds.length) {
        const k = flat.search(/발\s*급/); let iss = ds[ds.length - 1].v;
        if (k >= 0) { const near = ds.find((x) => x.at >= k && x.at - k < 40); if (near) iss = near.v; } else iss = ds.map((x) => x.v).sort().pop();
        out.push({ id: "sf-hi", label: "보건증 발급날짜", val: iss });
        const kv = flat.search(/유효|만료|까지/); const ex = kv >= 0 ? ds.find((x) => x.at > kv - 5 && x.v > iss) : null;
        out.push({ id: "sf-he", label: "유효기간(만료일)", val: ex ? ex.v : addYear(iss), note: ex ? "" : "발급일 + 1년으로 계산" });
      }
    }
    return { out, nameOk };
  }
  async function runOcr(k, i) {
    const box = $("#sf-ocr"); box.innerHTML = '<p class="muted" id="ocr-st">준비 중… (처음 한 번은 한글 인식 데이터를 내려받느라 1분쯤 걸릴 수 있어요)</p>';
    const st = (t) => { const el = $("#ocr-st"); if (el) el.textContent = t; };
    try {
      const e = (await list()).find((x) => x.id === cur), f = e.files[k][i];
      if (!/\.(jpe?g|png|webp|heic|gif|bmp)$/i.test(f.path)) return (box.innerHTML = '<p class="muted">사진(JPG·PNG)만 읽을 수 있습니다. PDF는 사진으로 다시 올려 주세요.</p>');
      const { data, error } = await sb().storage.from("staff").createSignedUrl(f.path, 300); if (error) throw error;
      const T = await loadTess(); st("사진을 다듬는 중…"); const canvas = await prep(data.signedUrl);
      const w = await T.createWorker(["kor", "eng"], 1, { logger: (m) => { if (m.status) st(`${m.status === "recognizing text" ? "글자 읽는 중" : "한글 데이터 준비 중"}… ${Math.round((m.progress || 0) * 100)}%`); } });
      const { data: r } = await w.recognize(canvas); await w.terminate();
      const { out, nameOk } = parse(k, r.text || "", e), label = KINDS.find((x) => x[0] === k)[1];
      box.innerHTML = `<div class="stf-ocr"><b>🔍 ${label} 읽은 결과</b>
        ${k !== "health" ? `<p class="${nameOk ? "ok" : "bad"}">${nameOk ? "✅ 사진에서 직원 이름이 확인됩니다." : "⚠️ 사진에서 직원 이름을 찾지 못했습니다. 다른 사람 서류가 아닌지 확인하세요."}</p>` : ""}
        ${out.length ? `<ul>${out.map((o) => `<li><span>${o.label}</span><b>${esc(o.val)}</b>${o.note ? `<small class="muted"> (${o.note})</small>` : ""}</li>`).join("")}</ul>
        <div class="row"><button class="btn primary small" id="ocr-apply">입력칸에 적용</button><span class="muted">적용 후 <b>반드시 원본과 대조</b>하고 💾 저장을 눌러 주세요.</span></div>`
        : '<p class="muted">읽을 수 있는 항목을 찾지 못했습니다. 밝고 반듯하게 다시 찍어 올려 보세요.</p>'}
        <details><summary class="muted">읽은 원문 보기</summary><pre class="stf-pre">${esc(r.text || "")}</pre></details></div>`;
      box._found = out;
    } catch (err) { box.innerHTML = `<p class="muted">읽기 실패: ${esc(err.message || err)}</p>`; }
  }

  // ---------- 서류 내려받기: 까치산 / 직원서류 / 직원이름 ----------
  const safe = (x) => String(x).replace(/[\\/:*?"<>|]/g, "_").trim() || "이름없음";
  const KLABEL = { health: "보건증", idcard: "신분증", bank: "통장사본", contract: "근로계약서" };
  let zipP = null;
  const loadZip = () => zipP ||= new Promise((res, rej) => { if (window.JSZip) return res(window.JSZip); const sc = document.createElement("script"); sc.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"; sc.onload = () => res(window.JSZip); sc.onerror = () => { zipP = null; rej(new Error("ZIP 도구를 불러오지 못했습니다.")); }; document.head.appendChild(sc); });
  async function exportDocs(scope, mode) {
    const msg = (t) => { const el = scope === "all" ? $("#emp-msg") : ($("#sf-msg") || $("#emp-msg")); el.textContent = t; };
    try {
      let emps = await list(); if (scope !== "all") emps = emps.filter((e) => e.id === scope);
      const jobs = []; // {dir, name, path}
      emps.forEach((e) => { for (const [k, arr] of Object.entries(e.files || {})) (arr || []).forEach((f, i) => {
        const ext = (f.path.split(".").pop() || "jpg").toLowerCase();
        jobs.push({ dir: safe(e.name), name: `${safe(e.name)} ${KLABEL[k] || k}${arr.length > 1 ? " " + (i + 1) : ""}.${ext}`, path: f.path }); }); });
      if (!jobs.length) return msg("내려받을 서류가 없습니다.");
      let root = null;
      if (mode === "dir") {
        if (!window.showDirectoryPicker) { mode = "zip"; msg("이 브라우저는 폴더 저장을 지원하지 않아 ZIP으로 받습니다. (크롬·엣지 사용 시 폴더 저장 가능)"); }
        else { try { root = await window.showDirectoryPicker({ mode: "readwrite" }); } catch (err) { return msg("폴더 선택을 취소했습니다."); }
          root = await (await (await root.getDirectoryHandle("까치산", { create: true })).getDirectoryHandle("직원서류", { create: true })); }
      }
      const zip = mode === "zip" ? new (await loadZip())() : null; let n = 0;
      for (const j of jobs) {
        msg(`받는 중… ${++n}/${jobs.length} ${j.dir}/${j.name}`);
        const { data, error } = await sb().storage.from("staff").download(j.path); if (error) throw error;
        if (zip) zip.file(`까치산/직원서류/${j.dir}/${j.name}`, data);
        else { const d = await root.getDirectoryHandle(j.dir, { create: true }); const fh = await d.getFileHandle(j.name, { create: true }); const w = await fh.createWritable(); await w.write(data); await w.close(); }
      }
      if (zip) { const blob = await zip.generateAsync({ type: "blob" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `직원서류_${new Date().toLocaleDateString("sv-SE")}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
      msg(`✅ 서류 ${jobs.length}개 저장 완료 — ${zip ? "ZIP 파일(까치산/직원서류/직원이름 구조)" : "선택한 폴더 안의 까치산/직원서류/직원이름"}`);
    } catch (err) { msg("내려받기 실패: " + (err.message || err)); }
  }

  // ---------- 서류 보기: 팝업창 ----------
  function viewDoc(url, f, who, k) {
    let dlg = $("#sf-viewer");
    if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "sf-viewer"; document.body.appendChild(dlg);
      dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.dataset.vclose) dlg.close(); if (e.target.id === "sfv-img") e.target.classList.toggle("zoom"); });
      dlg.addEventListener("close", () => { dlg.innerHTML = ""; }); }
    const pdf = /\.pdf$/i.test(f.path);
    dlg.innerHTML = `<div class="sfv-bar"><b>${esc(who)} · ${esc(KLABEL[k] || k)}</b><span class="sfv-name">${esc(f.name)}</span><span class="stf-banner-btns"><button class="btn small" data-vwin="${esc(url)}">🪟 새 창으로 열기</button><button class="btn small primary" data-vclose="1">닫기 ✕</button></span></div>
      <div class="sfv-body">${pdf ? `<iframe src="${url}" title="${esc(f.name)}"></iframe>` : `<img id="sfv-img" src="${url}" alt="${esc(f.name)}" />`}</div>
      ${pdf ? "" : '<div class="sfv-hint muted">사진을 누르면 확대/축소됩니다 · 바깥을 누르거나 Esc로 닫기 · 입력하면서 보려면 "새 창으로 열기"</div>'}`;
    dlg.showModal();
  }

  // 주민등록번호 → 생년월일 (뒷자리 첫 숫자로 세기 판단)
  const birthFromRrn = (v) => { const m = String(v || "").replace(/\D/g, "").match(/^(\d{2})(\d{2})(\d{2})([0-9])/); if (!m) return ""; const c = { 1: 1900, 2: 1900, 5: 1900, 6: 1900, 3: 2000, 4: 2000, 7: 2000, 8: 2000, 9: 1800, 0: 1800 }[m[4]]; const mo = +m[2], d = +m[3]; if (!c || mo < 1 || mo > 12 || d < 1 || d > 31) return ""; return ymd(c + +m[1], mo, d); };
  async function saveCur() {
    if (!cur || !$("#sf-save")) return;
    const v = (x) => $(x).value.trim(), msg = $("#sf-msg");
    if (!$("#sf-birth").value) { const b = birthFromRrn(v("#sf-id")); if (b) { $("#sf-birth").value = b; const a = ageOf(b); $("#sf-age").textContent = a !== "" ? "만 " + a + "세" : ""; } }
    msg.textContent = "저장 중…";
    await window.Store.update("employees", cur, { phone: v("#sf-phone"), birth_date: $("#sf-birth").value, email: v("#sf-email"), emergency: v("#sf-emerg"), hire_date: $("#sf-hire").value, address: v("#sf-addr"),
      id_number: v("#sf-id"), bank: $("#sf-bank").value, account_no: v("#sf-acct"), health_issued: $("#sf-hi").value, health_expiry: $("#sf-he").value, notes: v("#sf-notes") });
    msg.textContent = "✅ 자동 저장됨"; window.AttendanceModule && window.AttendanceModule.render && window.AttendanceModule.render();
  }
  // 세는 나이(올해 − 출생연도 + 1). 생년월일이 없으면 주민번호에서 계산
  const korAge = (e) => { const b = (e.birth_date && /^\d{4}/.test(e.birth_date)) ? e.birth_date : birthFromRrn(e.id_number); return b ? new Date().getFullYear() - Number(b.slice(0, 4)) + 1 : ""; };
  const ageTxt = (e) => { const a = korAge(e); return a !== "" ? ` (${a}세)` : ""; };
  let saveT = null;
  const AUTO = ["sf-phone", "sf-birth", "sf-email", "sf-emerg", "sf-hire", "sf-addr", "sf-id", "sf-bank", "sf-acct", "sf-hi", "sf-he", "sf-notes"];
  window.StaffUtil = { korAge, parse, loadTess, prep, open, resize, getUid, addYear, birthFromRrn, cur: () => cur, KINDS, BANKS, list };

  document.addEventListener("click", async (ev) => {
    const t = ev.target;
    try {
      if (t.dataset && t.dataset.vwin) {
        const w = Math.min(1000, screen.availWidth - 80), h = Math.min(860, screen.availHeight - 80);
        const win = window.open(t.dataset.vwin, "sfdoc", `popup=yes,width=${w},height=${h},left=${Math.round((screen.availWidth - w) / 2)},top=${Math.round((screen.availHeight - h) / 2)}`);
        if (!win) { alert("팝업이 차단되었습니다. 주소창 오른쪽의 팝업 차단을 허용해 주세요."); return; }
        const dlg = $("#sf-viewer"); if (dlg) dlg.close(); return;
      }
      if (t.dataset && t.dataset.docs) { const [sc, md] = t.dataset.docs.split(":"); return exportDocs(sc, md); }
      if (t.dataset && t.dataset.sfOcr) { const [k, i] = t.dataset.sfOcr.split(":"); return runOcr(k, Number(i)); }
      if (t.id === "ocr-apply") {
        (($("#sf-ocr")._found) || []).forEach((o) => { const el = $("#" + o.id); if (el) { el.value = o.val; el.classList.add("stf-filled"); } });
        if ($("#sf-birth")) $("#sf-birth").dispatchEvent(new Event("change", { bubbles: true }));
        $("#sf-msg").textContent = "✏️ 입력칸에 채웠습니다. 확인 후 저장을 눌러 주세요."; $("#sf-save").scrollIntoView({ block: "center", behavior: "smooth" }); return;
      }
      if (t.id === "lk-go") return submitLock(t.dataset.mode);
      if (t.id === "lk-cancel") { return setOpen(true); }
      if (t.id === "stf-lock-now") return setOpen(false);
      if (t.id === "stf-pw-change") { $("#staff-main").hidden = true; $("#staff-lock").hidden = false; return lockCard("change"); }
      if (t.dataset && t.dataset.empOpen) return open(t.dataset.empOpen);
      if (t.id === "sf-close") { $("#staff-detail").hidden = true; cur = null; return; }
      if (t.id === "sf-save") return saveCur();
      if (t.dataset && t.dataset.sfx) {
        const e = (await list()).find((x) => x.id === cur); if (!e) return;
        if (t.dataset.sfx === "toggle") { await window.Store.update("employees", cur, { active: !e.active }); window.AttendanceModule && window.AttendanceModule.render(); return reload(); }
        if (!confirm(`${e.name} 직원을 삭제할까요? 출퇴근 기록은 남습니다. (퇴사 처리만 하려면 취소)`)) return;
        await window.Store.remove("employees", cur); $("#staff-detail").hidden = true; cur = null; window.AttendanceModule && window.AttendanceModule.render(); return;
      }
      if (t.dataset && t.dataset.sfView) {
        const [k, i] = t.dataset.sfView.split(":"); const e = (await list()).find((x) => x.id === cur);
        const f = { ...e.files[k][i], name: dispName(e, k, i, e.files[k]) }; const { data, error } = await sb().storage.from("staff").createSignedUrl(f.path, 600); if (error) throw error; return viewDoc(data.signedUrl, f, e.name, k);
      }
      if (t.dataset && t.dataset.sfDel) {
        const [k, i] = t.dataset.sfDel.split(":"); if (!confirm("이 파일을 삭제할까요? (복구할 수 없습니다)")) return;
        const e = (await list()).find((x) => x.id === cur); const files = JSON.parse(JSON.stringify(e.files || {})); const [f] = files[k].splice(i, 1);
        await sb().storage.from("staff").remove([f.path]); await window.Store.update("employees", cur, { files }); await reloadFiles(); window.AttendanceModule && window.AttendanceModule.render(); return;
      }
    } catch (err) { const m = $("#sf-msg") || $("#emp-msg"); m.textContent = "처리 실패: " + (err.message || err); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.closest && e.target.closest("#staff-lock") && $("#lk-go")) submitLock($("#lk-go").dataset.mode); });
  document.addEventListener("change", async (ev) => {
    const t = ev.target;
    if (t.id === "sf-hi" && t.value) $("#sf-he").value = addYear(t.value);
    if (AUTO.includes(t.id) && t.closest("#staff-detail")) { clearTimeout(saveT); saveT = setTimeout(() => saveCur().catch((err) => { const m = $("#sf-msg"); if (m) m.textContent = "저장 실패: " + (err.message || err); }), 400); }
    if (t.id === "sf-birth") { const a = ageOf(t.value); $("#sf-age").textContent = a !== "" ? "만 " + a + "세" : ""; }
    if (t.dataset && t.dataset.sfUp) {
      const k = t.dataset.sfUp, msg = $("#sf-msg"); const fl = [...t.files]; if (!fl.length) return;
      try {
        const u = await getUid(); const e = (await list()).find((x) => x.id === cur); const files = JSON.parse(JSON.stringify(e.files || {})); (files[k] ||= []);
        for (const f of fl) {
          msg.textContent = "올리는 중… " + f.name;
          const r = await resize(f); const path = `${u}/${cur}/${k}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${r.ext}`;
          const { error } = await sb().storage.from("staff").upload(path, r.blob, { contentType: r.type }); if (error) throw error;
          files[k].push({ path, name: f.name });
        }
        await window.Store.update("employees", cur, { files }); await reloadFiles(); $("#sf-msg").textContent = "✅ 업로드 완료"; window.AttendanceModule && window.AttendanceModule.render();
      } catch (err) { msg.textContent = "업로드 실패: " + (err.message || err); }
      t.value = "";
    }
  });

  $("#btn-staff-xlsx").addEventListener("click", async () => {
    let XLSX; try { XLSX = await window.Common.loadXLSX(); } catch (e) { return ($("#emp-msg").textContent = e.message); }
    const rows = [["이름", "상태", "생년월일", "나이(만)", "연락처", "이메일", "비상연락처", "입사일", "주소", "주민등록번호", "은행", "계좌번호", "보건증 발급일", "보건증 유효기간", "서류(보건증/신분증/통장/계약서)", "메모"]];
    for (const e of await list()) { const f = e.files || {}, n = (k) => (f[k] || []).length;
      rows.push([e.name, e.active ? "재직" : "퇴사", e.birth_date, ageOf(e.birth_date), e.phone, e.email, e.emergency, e.hire_date, e.address, e.id_number, e.bank, e.account_no, e.health_issued, e.health_expiry, `${n("health")}/${n("idcard")}/${n("bank")}/${n("contract")}개`, e.notes]); }
    const ws = XLSX.utils.aoa_to_sheet(rows); ws["!cols"] = [10, 6, 12, 8, 14, 22, 18, 12, 34, 18, 10, 20, 13, 14, 20, 24].map((w) => ({ wch: w }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "직원");
    const name = `직원명단_${new Date().toLocaleDateString("sv-SE")}`; XLSX.writeFile(wb, name + ".xlsx");
    $("#emp-msg").textContent = `${name}.xlsx 저장 완료 (주민번호·계좌번호가 포함되어 있으니 파일 보관에 주의하세요)`;
  });
})();
