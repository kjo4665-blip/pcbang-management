// 컴퓨터 유지보수: PC 카드(87대) → 고장 내용 입력 → 해결 완료(조치자·조치 내용) → 해결 이력 검색
(function () {
  const { $, esc } = window.UI;
  const T = "repairs", H = "repair_history";
  let TOTAL = 87;                  // 매장 PC 수 (매장별 설정 store_settings.pc_count, 없으면 87)
  let open = [], history = [], emps = [];
  let onlyBad = false, histPc = "", histRange = "all";

  const setMsg = (t) => { $("#repair-msg").textContent = t; };
  const kst = (d) => new Date(d).toLocaleString("ko-KR", { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
  const who = () => { if (window.Staff && window.Staff.name && window.Staff.name !== "관리자") return window.Staff.name; const s = $("#worker-select"); return s && s.value ? s.value : ""; };

  async function load() {
    try { const { data } = await Store.client().from("store_settings").select("pc_count").maybeSingle(); TOTAL = data && data.pc_count > 0 ? data.pc_count : 87; } catch (e) {}
    [open, history] = await Promise.all([
      Store.list(T, { order: "created_at", ascending: true }),
      Store.list(H, { order: "fixed_at", ascending: false, limit: 1000 }),
    ]);
    try { emps = (await Store.list("employees", { order: "name", ascending: true })).filter((e) => e.active).map((e) => e.name); } catch (e) { emps = []; }
  }

  const sb = () => Store.client();
  let urls = {};
  async function signPhotos() {
    const paths = [...new Set([...open, ...history].flatMap((r) => (Array.isArray(r.photos) ? r.photos : [])))];
    urls = {};
    if (!paths.length) return;
    try { const { data } = await sb().storage.from("chat").createSignedUrls(paths, 3600); (data || []).forEach((x) => { if (x.signedUrl) urls[x.path] = x.signedUrl; }); } catch (e) {}
  }
  const thumbs = (r) => (Array.isArray(r.photos) && r.photos.length ? `<div class="rp-ph">${r.photos.map((p) => urls[p] ? `<img src="${esc(urls[p])}" data-view="${esc(p)}" alt="고장 화면" loading="lazy" />` : "").join("")}</div>` : "");

  async function render() {
    try { await load(); await signPhotos(); } catch (e) { return setMsg("불러오기 실패: " + e.message); }
    const byPc = {};
    open.forEach((r) => (byPc[r.pc] ||= []).push(r));
    const total = Math.max(TOTAL, ...open.map((r) => r.pc));
    const ci = $("#rep-cnt"); if (ci && document.activeElement !== ci) ci.value = TOTAL;
    const badPcs = Object.keys(byPc).length;
    $("#rep-sum").innerHTML = `총 ${total}대 · 문제 있는 PC <b class="bad">${badPcs}대</b> · 미해결 <b class="bad">${open.length}건</b>`;
    const cards = [];
    for (let n = 1; n <= total; n++) {
      const its = byPc[n] || [];
      if (onlyBad && !its.length) continue;
      const done = history.filter((h) => h.pc === n).length;
      cards.push(`<div class="rp-card${its.length ? " bad" : ""}">
        <div class="rp-h"><span class="rp-t">🖥️ ${n}번 PC</span>${done ? `<span class="rp-n" title="과거 수리 횟수">수리 ${done}회</span>` : ""}</div>
        ${its.length ? its.map((r) => `<div class="rp-issue"><div class="rp-d">${esc(r.description)}</div>${thumbs(r)}
            <div class="rp-m">접수 ${esc(kst(r.created_at))}${r.reporter ? " · 작성자 " + esc(r.reporter) : ""}</div>
            <label class="rp-ck"><input type="checkbox" data-fix="${r.id}" /> 해결 완료</label></div>`).join("") : '<div class="rp-ok">등록된 문제 없음</div>'}
        <div class="rp-btns"><button class="btn small rp-add" data-add="${n}">＋ 고장 내용 입력</button><button class="btn small rp-add rp-cam" data-cam="${n}">📷 ＋ 고장화면 업로드</button></div>
      </div>`);
    }
    $("#repair-grid").innerHTML = cards.length ? cards.join("") : '<p class="muted">고장 난 PC가 없습니다. 👍</p>';
    renderHistory();
  }

  function renderHistory() {
    const sel = $("#rep-hist-pc");
    const pcs = [...new Set(history.map((h) => h.pc))].sort((a, b) => a - b);
    sel.innerHTML = `<option value="">전체 PC</option>` + pcs.map((p) => `<option value="${p}"${String(p) === histPc ? " selected" : ""}>${p}번 PC</option>`).join("");
    const now = Date.now(), lim = histRange === "1m" ? 31 : histRange === "3m" ? 92 : 0;
    const rows = history.filter((h) => (!histPc || String(h.pc) === histPc) && (!lim || now - new Date(h.fixed_at).getTime() <= lim * 864e5));
    // 같은 PC가 자주 고장 나는지 보여주기
    const cnt = {}; rows.forEach((h) => (cnt[h.pc] = (cnt[h.pc] || 0) + 1));
    const top = Object.entries(cnt).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 5);
    $("#rep-top").innerHTML = top.length ? "자주 고장 나는 PC: " + top.map(([p, c]) => `<b>${p}번</b> ${c}회`).join(" · ") : "";
    $("#repair-history").innerHTML = rows.length
      ? rows.slice(0, 200).map((h) => `<li class="rp-hi"><div class="rp-hh"><b>${h.pc}번 PC</b> · <span class="ok">해결 완료</span></div>
          <div><span class="muted">고장 내용</span> ${esc(h.description)}</div>
          ${thumbs(h)}
          ${h.fixer ? `<div><span class="muted">조치자</span> ${esc(h.fixer)}</div>` : ""}
          ${h.fix_note ? `<div><span class="muted">조치 내용</span> ${esc(h.fix_note)}</div>` : ""}
          <div class="rp-m">${h.reported_at ? "접수 " + esc(kst(h.reported_at)) : ""}${h.reporter ? " · 작성자 " + esc(h.reporter) : ""} · 해결 ${esc(kst(h.fixed_at))}</div></li>`).join("")
      : '<li class="muted">해결 이력이 없습니다.</li>';
  }

  // ---- 입력 창 (고장 내용 / 해결 완료) ----
  function dlg() {
    let d = $("#rep-dlg");
    if (!d) { d = document.createElement("dialog"); d.id = "rep-dlg"; d.className = "rep-dlg"; document.body.appendChild(d); }
    return d;
  }
  const nameOpts = (cur) => `<option value="">(선택 안 함)</option>` + emps.map((n) => `<option${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");

  function askAdd(pc) {
    const d = dlg();
    d.innerHTML = `<form method="dialog"><h3>${pc}번 PC 고장 내용 입력</h3>
      <label>고장 내용<input id="rd-desc" placeholder="예: 키보드 방향키 고장" autocomplete="off" /></label>
      <label>작성자<select id="rd-who">${nameOpts(who())}</select></label>
      <div class="row"><button type="button" class="btn" id="rd-cancel">취소</button><button type="button" class="btn primary" id="rd-ok">등록</button></div></form>`;
    d.showModal(); $("#rd-desc").focus();
    $("#rd-cancel").onclick = () => d.close();
    const go = async () => {
      const description = $("#rd-desc").value.trim();
      if (!description) return $("#rd-desc").focus();
      const reporter = $("#rd-who").value;
      try { await Store.insert(T, { pc, description, reporter }); d.close(); setMsg(`${pc}번 PC 고장 등록`); render(); }
      catch (e) { setMsg("등록 실패: " + e.message); }
    };
    $("#rd-ok").onclick = go;
    $("#rd-desc").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
  }

  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    } finally { URL.revokeObjectURL(url); }
  }
  function askCam(pc) {
    const d = dlg(); let files = [];
    d.innerHTML = `<form method="dialog"><h3>${pc}번 PC 고장 화면 업로드</h3>
      <div class="rp-pick"><label class="btn primary rp-big">📷 카메라로 찍기<input id="rc-cam" type="file" accept="image/*" capture="environment" hidden /></label>
      <label class="btn rp-big">🖼️ 사진 고르기<input id="rc-gal" type="file" accept="image/*" multiple hidden /></label></div>
      <div id="rc-prev" class="rp-ph"></div>
      <label>고장 내용 (선택)<input id="rd-desc" placeholder="비워두면 '고장 화면'으로 저장" autocomplete="off" /></label>
      <label>작성자<select id="rd-who">${nameOpts(who())}</select></label>
      <p id="rc-msg" class="muted"></p>
      <div class="row"><button type="button" class="btn" id="rd-cancel">취소</button><button type="button" class="btn primary" id="rd-ok">저장</button></div></form>`;
    d.showModal();
    const prev = () => { $("#rc-prev").innerHTML = files.map((f) => `<img src="${URL.createObjectURL(f)}" alt="" />`).join(""); };
    const add = (e) => { files = files.concat([...e.target.files]).slice(0, 6); e.target.value = ""; prev(); };
    $("#rc-cam").onchange = add; $("#rc-gal").onchange = add;
    $("#rd-cancel").onclick = () => d.close();
    $("#rd-ok").onclick = async () => {
      const msg = $("#rc-msg");
      if (!files.length) { msg.textContent = "사진을 먼저 찍거나 골라 주세요."; return; }
      $("#rd-ok").disabled = true; msg.textContent = "올리는 중…";
      try {
        const s = await Store.session(), uid = s.user.id, paths = [];
        for (const f of files) {
          const blob = await shrink(f), path = `${uid}/repair/${pc}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
          const { error } = await sb().storage.from("chat").upload(path, blob, { contentType: "image/jpeg" });
          if (error) throw error; paths.push(path);
        }
        await Store.insert(T, { pc, description: $("#rd-desc").value.trim() || "고장 화면", reporter: $("#rd-who").value, photos: paths });
        d.close(); setMsg(`${pc}번 PC 고장 화면 ${paths.length}장 저장`); render();
      } catch (e) { msg.textContent = "저장 실패: " + (e.message || e); $("#rd-ok").disabled = false; }
    };
  }
  function viewPhoto(path) {
    const d = dlg();
    d.innerHTML = `<form method="dialog"><img class="rp-big-img" src="${esc(urls[path] || "")}" alt="고장 화면" /><div class="row"><button type="button" class="btn" id="rd-cancel">닫기</button></div></form>`;
    d.showModal(); $("#rd-cancel").onclick = () => d.close();
  }

  function askFix(r, box) {
    const d = dlg();
    d.innerHTML = `<form method="dialog"><h3>${r.pc}번 PC 해결 완료</h3>
      <p class="muted">고장 내용: ${esc(r.description)}</p>
      <label>조치자<select id="rd-who">${nameOpts(who())}</select></label>
      <label>조치 내용<input id="rd-note" placeholder="예: 키보드 교체" autocomplete="off" /></label>
      <div class="row"><button type="button" class="btn" id="rd-cancel">취소</button><button type="button" class="btn primary" id="rd-ok">해결 완료</button></div></form>`;
    d.showModal(); $("#rd-note").focus();
    const cancel = () => { box.checked = false; d.close(); };
    $("#rd-cancel").onclick = cancel; d.oncancel = () => { box.checked = false; };
    $("#rd-ok").onclick = async () => {
      try {
        await Store.insert(H, { pc: r.pc, description: r.description, reported_at: r.created_at, reporter: r.reporter || "", fixer: $("#rd-who").value, fix_note: $("#rd-note").value.trim(), photos: r.photos || [] });
        await Store.remove(T, r.id);
        d.close(); setMsg(`${r.pc}번 PC 해결 완료 (이력에 저장됨)`); render();
      } catch (e) { setMsg("처리 실패: " + e.message); }
    };
  }

  $("#repair-grid").addEventListener("click", (e) => {
    const a = e.target.closest("[data-add]"); if (a) return askAdd(Number(a.dataset.add));
    const c = e.target.closest("[data-cam]"); if (c) return askCam(Number(c.dataset.cam));
    const v = e.target.closest("[data-view]"); if (v) return viewPhoto(v.dataset.view);
  });
  $("#repair-grid").addEventListener("change", (e) => {
    const id = e.target.dataset && e.target.dataset.fix; if (!id || !e.target.checked) return;
    const r = open.find((x) => x.id === id); if (r) askFix(r, e.target);
  });
  $("#repair-history").addEventListener("click", (e) => { const v = e.target.closest("[data-view]"); if (v) viewPhoto(v.dataset.view); });
  $("#rep-only").addEventListener("change", (e) => { onlyBad = e.target.checked; render(); });
  $("#rep-hist-pc").addEventListener("change", (e) => { histPc = e.target.value; renderHistory(); });
  $("#rep-hist-range").addEventListener("change", (e) => { histRange = e.target.value; renderHistory(); });

  window.RepairModule = { render };

  // PC 대수 입력 (마스터·관리자만 보임) — 입력한 대수만큼 칸이 나옵니다
  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#rep-cnt-save")) return;
    const msg = $("#rep-cnt-msg"), n = parseInt($("#rep-cnt").value, 10);
    if (!(n >= 1 && n <= 500)) { msg.textContent = "1~500 사이로 입력해 주세요."; return; }
    msg.textContent = "저장 중…";
    try {
      const sb2 = Store.client();
      const { data: row } = await sb2.from("store_settings").select("user_id").maybeSingle();
      let er;
      if (row) ({ error: er } = await sb2.from("store_settings").update({ pc_count: n, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
      else { const { data: ss } = await sb2.auth.getSession(); ({ error: er } = await sb2.from("store_settings").insert({ user_id: ss.session.user.id, pc_count: n })); }
      if (er) throw er;
      TOTAL = n; msg.textContent = "✅ " + n + "대로 저장했어요."; render();
    } catch (er) { msg.textContent = "저장하지 못했어요: " + (er.message || er); }
  });
})();
