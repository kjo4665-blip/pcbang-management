// 직원관리: 관리자 비밀번호 잠금(15분 자동 잠금) + 인적사항 + 서류(보건증/신분증/통장사본) + 엑셀 저장
(function () {
  const { $, esc } = window.UI;
  const LIMIT = 15 * 60 * 1000, KEY = "pcbang.staffUnlock";
  const KINDS = [["health", "🩺 보건증"], ["idcard", "🪪 신분증"], ["bank", "🏦 통장사본"]];
  const BANKS = ["국민", "신한", "우리", "하나", "농협", "기업", "SC제일", "카카오뱅크", "토스뱅크", "케이뱅크", "우체국", "새마을금고", "신협", "수협", "부산", "대구", "광주", "전북", "경남", "제주", "기타"];
  const sb = () => window.Store.client();
  const enc = (t) => new TextEncoder().encode(t);
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  let cur = null, uid = null, lockRow, lockLoaded = false, unlockedAt = 0;
  try { unlockedAt = Number(sessionStorage.getItem(KEY)) || 0; } catch (e) {}

  const getUid = async () => { if (uid) return uid; const s = await window.Store.session(); uid = s && s.user.id; return uid; };
  const list = () => window.Store.list("employees", { order: "name", ascending: true });
  const isOpen = () => unlockedAt && Date.now() - unlockedAt < LIMIT;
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
    cur = id; render(e); const box = $("#staff-detail"); box.hidden = false; box.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function filesHtml(e) {
    const f = e.files || {};
    return KINDS.map(([k, label]) => `<div class="stf-kind"><b>${label}</b>
      <ul class="list">${(f[k] || []).map((x, i) => `<li><span>${esc(x.name)}</span><span class="prod-actions"><button class="btn small" data-sf-view="${k}:${i}">보기</button><button class="btn small" data-sf-del="${k}:${i}">삭제</button></span></li>`).join("") || '<li class="muted">업로드된 파일이 없습니다.</li>'}</ul>
      <label class="stf-up">⬆️ 사진 · PDF 올리기<input type="file" accept="image/*,application/pdf" multiple data-sf-up="${k}" /></label></div>`).join("");
  }
  const inp = (id, label, val, extra = "") => `<label class="fld"><span>${label}</span><input id="${id}" value="${esc(val)}" ${extra} /></label>`;
  function render(e) {
    const age = ageOf(e.birth_date);
    $("#staff-detail").innerHTML = `
      <div class="card-head"><h2>📂 ${esc(e.name)} 상세</h2><button class="btn small" id="sf-close">닫기 ✕</button></div>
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
        <label class="fld"><span>유효기간 (만료일)</span><input id="sf-he" type="date" value="${esc(e.health_expiry)}" /><small>발급일만 넣으면 1년 뒤로 자동 입력됩니다.</small></label>
      </div></div>
      <div class="stf-sec"><h3>📝 메모</h3><div class="stf-grid"><label class="fld stf-wide"><textarea id="sf-notes" rows="2">${esc(e.notes)}</textarea></label></div></div>
      <div class="stf-save"><button class="btn primary" id="sf-save">💾 저장</button><span id="sf-msg" class="muted"></span></div>
      <div class="stf-sec" style="margin-top:6px"><h3>📎 서류</h3><p class="muted" style="margin:-6px 0 10px">사진(자동 축소) 또는 PDF를 올립니다. 비공개로 보관되고, 로그인한 계정에서만 열립니다.</p><div class="stf-files">${filesHtml(e)}</div></div>`;
  }
  async function reload() { if (!cur) return; const e = (await list()).find((x) => x.id === cur); if (e) { const y = scrollY; render(e); scrollTo(0, y); } }

  document.addEventListener("click", async (ev) => {
    const t = ev.target;
    try {
      if (t.id === "lk-go") return submitLock(t.dataset.mode);
      if (t.id === "lk-cancel") { return setOpen(true); }
      if (t.id === "stf-lock-now") return setOpen(false);
      if (t.id === "stf-pw-change") { $("#staff-main").hidden = true; $("#staff-lock").hidden = false; return lockCard("change"); }
      if (t.dataset && t.dataset.empOpen) return open(t.dataset.empOpen);
      if (t.id === "sf-close") { $("#staff-detail").hidden = true; cur = null; return; }
      if (t.id === "sf-save") {
        const v = (s) => $(s).value.trim();
        await window.Store.update("employees", cur, { phone: v("#sf-phone"), birth_date: $("#sf-birth").value, email: v("#sf-email"), emergency: v("#sf-emerg"), hire_date: $("#sf-hire").value, address: v("#sf-addr"),
          id_number: v("#sf-id"), bank: $("#sf-bank").value, account_no: v("#sf-acct"), health_issued: $("#sf-hi").value, health_expiry: $("#sf-he").value, notes: v("#sf-notes") });
        $("#sf-msg").textContent = "✅ 저장됨"; window.AttendanceModule && window.AttendanceModule.render && window.AttendanceModule.render(); return;
      }
      if (t.dataset && t.dataset.sfView) {
        const [k, i] = t.dataset.sfView.split(":"); const e = (await list()).find((x) => x.id === cur);
        const { data, error } = await sb().storage.from("staff").createSignedUrl(e.files[k][i].path, 600); if (error) throw error; window.open(data.signedUrl, "_blank", "noopener"); return;
      }
      if (t.dataset && t.dataset.sfDel) {
        const [k, i] = t.dataset.sfDel.split(":"); if (!confirm("이 파일을 삭제할까요? (복구할 수 없습니다)")) return;
        const e = (await list()).find((x) => x.id === cur); const files = JSON.parse(JSON.stringify(e.files || {})); const [f] = files[k].splice(i, 1);
        await sb().storage.from("staff").remove([f.path]); await window.Store.update("employees", cur, { files }); await reload(); window.AttendanceModule && window.AttendanceModule.render(); return;
      }
    } catch (err) { const m = $("#sf-msg") || $("#emp-msg"); m.textContent = "처리 실패: " + (err.message || err); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.closest && e.target.closest("#staff-lock") && $("#lk-go")) submitLock($("#lk-go").dataset.mode); });
  document.addEventListener("change", async (ev) => {
    const t = ev.target;
    if (t.id === "sf-hi" && !$("#sf-he").value) $("#sf-he").value = addYear(t.value);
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
        await window.Store.update("employees", cur, { files }); await reload(); $("#sf-msg").textContent = "✅ 업로드 완료"; window.AttendanceModule && window.AttendanceModule.render();
      } catch (err) { msg.textContent = "업로드 실패: " + (err.message || err); }
      t.value = "";
    }
  });

  $("#btn-staff-xlsx").addEventListener("click", async () => {
    if (!window.XLSX) return ($("#emp-msg").textContent = "엑셀 도구를 불러오지 못했습니다. 새로고침 후 다시 시도하세요.");
    const rows = [["이름", "상태", "생년월일", "나이(만)", "연락처", "이메일", "비상연락처", "입사일", "주소", "주민등록번호", "은행", "계좌번호", "보건증 발급일", "보건증 유효기간", "서류(보건증/신분증/통장)", "메모"]];
    for (const e of await list()) { const f = e.files || {}, n = (k) => (f[k] || []).length;
      rows.push([e.name, e.active ? "재직" : "퇴사", e.birth_date, ageOf(e.birth_date), e.phone, e.email, e.emergency, e.hire_date, e.address, e.id_number, e.bank, e.account_no, e.health_issued, e.health_expiry, `${n("health")}/${n("idcard")}/${n("bank")}개`, e.notes]); }
    const ws = window.XLSX.utils.aoa_to_sheet(rows); ws["!cols"] = [10, 6, 12, 8, 14, 22, 18, 12, 34, 18, 10, 20, 13, 14, 20, 24].map((w) => ({ wch: w }));
    const wb = window.XLSX.utils.book_new(); window.XLSX.utils.book_append_sheet(wb, ws, "직원");
    const name = `직원명단_${new Date().toLocaleDateString("sv-SE")}`; window.XLSX.writeFile(wb, name + ".xlsx");
    $("#emp-msg").textContent = `${name}.xlsx 저장 완료 (주민번호·계좌번호가 포함되어 있으니 파일 보관에 주의하세요)`;
  });
})();
