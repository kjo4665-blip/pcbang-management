// 💡 건의/오류 게시판 + 상금 제도: 직원이 글을 쓰면 사장님이 평가(등급·상금)하고, 월말에 직원별 합계를 정산합니다.
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const sb = () => Store.client();
  const KIND = { idea: "💡 건의", bug: "🐞 기능 오류", inconv: "🛠️ 매장 불편" };
  const ST = { new: "🆕 접수", review: "🔎 검토 중", adopted: "👍 채택", hold: "⏸️ 보류", rejected: "🙅 반려", done: "🎉 적용 완료" };
  const GR = ["미평가", "⭐ 참여", "⭐⭐ 채택", "⭐⭐⭐ 우수", "🏆 대박"];
  const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
  let rows = [], urls = {}, emps = [], rewards = { 1: 0, 2: 5000, 3: 20000, 4: 50000 }, adminUntil = 0, month = new Date().toISOString().slice(0, 7), tab = "list";
  const ago = (d) => new Date(d).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

  const phoneAdmin = () => isMobile && (!document.body.classList.contains("ml-lock") || (window.Staff && window.Staff.id === "admin"));
  const isAdmin = () => phoneAdmin() || Date.now() < adminUntil;
  const me = () => (window.Staff && window.Staff.id !== "admin" ? window.Staff.name : "");
  const author = () => me() || ($("#sg-author") ? $("#sg-author").value : "");

  function askAdmin() {
    return new Promise((res) => {
      const d = document.createElement("dialog"); d.className = "rep-dlg";
      d.innerHTML = `<form method="dialog"><h3>🔒 관리자 확인</h3><p class="muted">평가·상금 정산은 관리자만 할 수 있어요.</p><input id="sg-pw" type="password" autocomplete="off" placeholder="관리자 비밀번호" /><p id="sg-pwm" class="muted"></p><div class="row"><button type="button" class="btn" id="sg-n">취소</button><button type="button" class="btn primary" id="sg-y">확인</button></div></form>`;
      document.body.appendChild(d); d.showModal(); d.querySelector("#sg-pw").focus();
      const end = (v) => { d.close(); d.remove(); res(v); };
      const go = async () => { const r = await window.AdminPw.check(d.querySelector("#sg-pw").value); if (r === "ok" || r === "none") { adminUntil = Date.now() + 15 * 60 * 1000; end(true); } else d.querySelector("#sg-pwm").textContent = "비밀번호가 맞지 않아요."; };
      d.querySelector("#sg-y").onclick = go; d.querySelector("#sg-n").onclick = () => end(false);
      d.querySelector("#sg-pw").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
      d.addEventListener("cancel", () => { d.remove(); res(false); });
    });
  }
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    } finally { URL.revokeObjectURL(url); }
  }
  const thumbs = (r) => (Array.isArray(r.photos) && r.photos.length ? `<div class="rp-ph">${r.photos.map((p) => urls[p] ? `<img src="${esc(urls[p])}" data-view="${esc(p)}" alt="사진" loading="lazy" />` : "").join("")}</div>` : "");

  async function load() {
    rows = await Store.list("suggestions", { order: "created_at", ascending: false, limit: 500 });
    try { const e = await Store.list("employees", { order: "name", ascending: true }); emps = e.filter((x) => x.active !== false).map((x) => x.name); } catch (x) {}
    try { const { data } = await sb().from("store_settings").select("reward_json").maybeSingle(); if (data && data.reward_json) rewards = { ...rewards, ...data.reward_json }; } catch (x) {}
    const paths = [...new Set(rows.flatMap((r) => (Array.isArray(r.photos) ? r.photos : [])))]; urls = {};
    if (paths.length) { try { const r = await sb().storage.from("chat").createSignedUrls(paths, 3600); (r.data || []).forEach((x) => { if (x.signedUrl) urls[x.path] = x.signedUrl; }); } catch (x) {} }
  }
  const monthOf = (r) => String(r.decided_at || r.created_at).slice(0, 7);
  const paidRows = (m) => rows.filter((r) => Number(r.reward) > 0 && r.status !== "rejected" && monthOf(r) === m);

  function writeForm() {
    return `<div class="sg-box"><h3>✍️ 새 글 쓰기</h3>
      ${me() ? "" : `<label>작성자<select id="sg-author"><option value="">직원 선택</option>${emps.map((n) => `<option>${esc(n)}</option>`).join("")}</select></label>`}
      <div class="sg-kinds">${Object.entries(KIND).map(([k, t], i) => `<button type="button" class="chip${i ? "" : " is-active"}" data-kind="${k}">${t}</button>`).join("")}</div>
      <input id="sg-title" maxlength="80" placeholder="제목 (한 줄로)" />
      <textarea id="sg-body" rows="4" maxlength="2000" placeholder="내용을 자세히 써 주세요. 오류라면 ‘어느 화면에서 무엇을 눌렀더니 어떻게 됐는지’를 적어 주세요."></textarea>
      <div class="row"><label class="btn small">📷 사진 추가<input id="sg-ph" type="file" accept="image/*" multiple hidden /></label><span class="muted" id="sg-phn">사진 0장 (최대 4장)</span></div>
      <button class="btn primary" id="sg-send" type="button">제출하기</button><p class="muted" id="sg-msg"></p></div>`;
  }
  function myBoard() {
    const a = author(), mine = a ? rows.filter((r) => r.author === a) : [];
    const mp = paidRows(month).filter((r) => r.author === a), sum = mp.reduce((s, r) => s + Number(r.reward), 0);
    const pub = rows.filter((r) => (r.status === "adopted" || r.status === "done") && r.author !== a);
    return `${a ? `<div class="sg-me"><b>${esc(a)}</b>님 · 이번 달 받을 상금 <b>${won(sum)}</b></div>` : ""}
      <h3>내 글 (${mine.length})</h3><ul class="list">${mine.length ? mine.map((r) => item(r, false)).join("") : '<li class="muted">아직 쓴 글이 없어요.</li>'}</ul>
      <h3>👏 채택된 글 (다른 직원)</h3><ul class="list">${pub.length ? pub.slice(0, 20).map((r) => `<li class="sg-item"><div class="sg-top"><span class="badge">${KIND[r.kind] || ""}</span><b>${esc(r.title)}</b></div><div class="muted">${esc(r.author)} · ${ST[r.status]}</div></li>`).join("") : '<li class="muted">아직 없어요.</li>'}</ul>`;
  }
  function item(r, admin) {
    const g = Number(r.grade) || 0;
    return `<li class="sg-item" data-id="${r.id}"><div class="sg-top"><span class="badge">${KIND[r.kind] || ""}</span><b>${esc(r.title)}</b><span class="sg-st st-${r.status}">${ST[r.status] || r.status}</span></div>
      <div class="muted">${esc(r.author)} · ${ago(r.created_at)}${g ? " · " + GR[g] : ""}${Number(r.reward) > 0 ? " · 🎁 " + won(r.reward) : ""}</div>
      <p class="sg-text">${esc(r.body).replace(/\n/g, "<br />")}</p>${thumbs(r)}
      ${r.comment && !admin ? `<div class="sg-cm">💬 사장님: ${esc(r.comment)}</div>` : ""}
      ${admin ? `<div class="sg-adm"><select data-f="status">${Object.entries(ST).map(([k, t]) => `<option value="${k}"${r.status === k ? " selected" : ""}>${t}</option>`).join("")}</select>
        <select data-f="grade">${GR.map((t, i) => `<option value="${i}"${g === i ? " selected" : ""}>${t}</option>`).join("")}</select>
        <input data-f="reward" type="number" min="0" step="1000" value="${Number(r.reward) || 0}" /> <span class="muted">원</span>
        <input data-f="comment" value="${esc(r.comment)}" placeholder="직원에게 한마디 (이유·결과)" />
        <button class="btn small primary" data-save type="button">저장</button><button class="btn small" data-del type="button">삭제</button></div>` : ""}</li>`;
  }
  function adminBoard() {
    const all = rows.slice();
    return `<ul class="list">${all.length ? all.map((r) => item(r, true)).join("") : '<li class="muted">접수된 글이 없어요.</li>'}</ul>`;
  }
  function settle() {
    const ps = paidRows(month), by = new Map();
    ps.forEach((r) => { const o = by.get(r.author) || { n: 0, sum: 0 }; o.n++; o.sum += Number(r.reward); by.set(r.author, o); });
    const list = [...by.entries()].sort((a, b) => b[1].sum - a[1].sum), total = list.reduce((s, [, o]) => s + o.sum, 0);
    return `<div class="row"><input type="month" id="sg-month" value="${month}" /><button class="btn small" id="sg-csv" type="button">CSV 저장</button></div>
      <table class="sg-tbl"><thead><tr><th>직원</th><th>건수</th><th>상금</th></tr></thead><tbody>${list.length ? list.map(([n, o], i) => `<tr><td>${i === 0 ? "👑 " : ""}${esc(n)}</td><td>${o.n}</td><td><b>${won(o.sum)}</b></td></tr>`).join("") : '<tr><td colspan="3" class="muted">이 달 상금 내역이 없어요.</td></tr>'}</tbody><tfoot><tr><td>합계</td><td>${ps.length}</td><td><b>${won(total)}</b></td></tr></tfoot></table>
      <p class="muted">상금이 입력된 글(반려 제외)을 평가한 달 기준으로 모았어요. 월말에 알바비에 더해 지급하세요. (급여 처리 방식은 세무사·노무사 확인을 권해요)</p>
      <h3>등급별 기본 상금</h3><div class="row sg-set">${[1, 2, 3, 4].map((i) => `<label>${GR[i]}<input type="number" min="0" step="1000" data-rw="${i}" value="${rewards[i] || 0}" /></label>`).join("")}<button class="btn small primary" id="sg-rw-save" type="button">저장</button></div>`;
  }
  function paint() {
    const root = $("#sg-root"); if (!root) return;
    const adm = isAdmin();
    const tabs = `<div class="sg-tabs"><button class="chip${tab === "list" ? " is-active" : ""}" data-tab2="list" type="button">${adm ? "📥 전체 글 평가" : "📝 내 글·글쓰기"}</button>${adm ? `<button class="chip${tab === "pay" ? " is-active" : ""}" data-tab2="pay" type="button">💰 월 정산·상금 설정</button>` : `<button class="chip" id="sg-admin" type="button">🔒 관리자(평가)</button>`}${adm && !phoneAdmin() ? `<button class="chip" id="sg-adm-off" type="button">🔓 관리자 모드 끄기</button>` : ""}</div>`;
    let body;
    if (adm && tab === "pay") body = settle(); else if (adm) body = adminBoard(); else body = writeForm() + myBoard();
    if (adm && tab === "list") body = writeForm() + "<h3>📥 전체 글</h3>" + adminBoard();
    root.innerHTML = tabs + body;
    pending = []; kind = "idea";
  }
  let pending = [], kind = "idea";
  async function render() { try { await load(); paint(); } catch (e) { const r = $("#sg-root"); if (r) r.innerHTML = `<p class="muted">불러오기 실패: ${esc(e.message || e)}</p>`; } }

  document.addEventListener("change", (e) => {
    if (!$("#view-suggest") || !$("#view-suggest").contains(e.target)) return;
    if (e.target.id === "sg-ph") { pending = pending.concat([...e.target.files]).slice(0, 4); e.target.value = ""; $("#sg-phn").textContent = `사진 ${pending.length}장 (최대 4장)`; }
    if (e.target.id === "sg-month") { month = e.target.value || month; paint(); }
    if (e.target.matches('[data-f="grade"]')) { const li = e.target.closest(".sg-item"), v = Number(e.target.value), inp = li.querySelector('[data-f="reward"]'); if (v && Number(inp.value) === 0) inp.value = rewards[v] || 0; if (v >= 2) li.querySelector('[data-f="status"]').value = "adopted"; }
  });
  document.addEventListener("click", async (e) => {
    const root = $("#view-suggest"); if (!root || !root.contains(e.target)) return;
    const msg = (t) => { const m = $("#sg-msg"); if (m) m.textContent = t; };
    try {
      const k = e.target.closest("[data-kind]"); if (k) { kind = k.dataset.kind; root.querySelectorAll("[data-kind]").forEach((b) => b.classList.toggle("is-active", b === k)); return; }
      const t2 = e.target.closest("[data-tab2]"); if (t2) { tab = t2.dataset.tab2; return paint(); }
      if (e.target.closest("#sg-admin")) { if (await askAdmin()) { tab = "list"; paint(); } return; }
      if (e.target.closest("#sg-adm-off")) { adminUntil = 0; paint(); return; }
      const v = e.target.closest("[data-view]");
      if (v) { const d = document.createElement("dialog"); d.className = "rep-dlg"; d.innerHTML = `<form method="dialog"><img class="rp-big-img" src="${esc(urls[v.dataset.view] || v.src)}" alt="" /><div class="row"><button type="button" class="btn" id="sg-x">닫기</button></div></form>`; document.body.appendChild(d); d.showModal(); d.querySelector("#sg-x").onclick = () => { d.close(); d.remove(); }; return; }
      if (e.target.closest("#sg-send")) {
        const a = author(), title = $("#sg-title").value.trim(), body = $("#sg-body").value.trim();
        if (!a) return msg("작성자를 골라 주세요."); if (title.length < 2 || body.length < 3) return msg("제목과 내용을 적어 주세요.");
        const btn = $("#sg-send"); btn.disabled = true; msg("올리는 중…");
        const uid = await Store.uid(), photos = [];
        for (const f of pending) { const blob = await shrink(f), path = `${uid}/suggest/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`; const { error } = await sb().storage.from("chat").upload(path, blob, { contentType: "image/jpeg" }); if (error) throw error; photos.push(path); }
        await Store.insert("suggestions", { kind, title, body, photos, author: a });
        await render(); const m = $("#sg-msg"); if (m) m.textContent = "✅ 제출했어요. 확인 후 평가해 드릴게요!";
        return;
      }
      if (e.target.closest("#sg-rw-save")) { const o = {}; root.querySelectorAll("[data-rw]").forEach((i) => (o[i.dataset.rw] = Number(i.value) || 0)); rewards = { ...rewards, ...o }; const { error } = await sb().from("store_settings").upsert({ user_id: await Store.uid(), reward_json: rewards, updated_at: new Date().toISOString() }, { onConflict: "user_id" }); if (error) throw error; alert("저장했어요."); return; }
      if (e.target.closest("#sg-csv")) { const ps = paidRows(month); window.UI.downloadCsv([["날짜", "직원", "종류", "제목", "등급", "상금"], ...ps.map((r) => [String(r.decided_at || r.created_at).slice(0, 10), r.author, KIND[r.kind], r.title, GR[r.grade], r.reward])], "건의상금_" + month); return; }
      const li = e.target.closest(".sg-item"); if (!li || !li.dataset.id) return; const id = li.dataset.id;
      if (e.target.closest("[data-save]")) {
        const g = (f) => li.querySelector(`[data-f="${f}"]`).value;
        await Store.update("suggestions", id, { status: g("status"), grade: Number(g("grade")) || 0, reward: Number(g("reward")) || 0, comment: g("comment"), decided_at: new Date().toISOString() });
        await render(); return;
      }
      if (e.target.closest("[data-del]")) { if (!confirm("이 글을 삭제할까요? 되돌릴 수 없어요.")) return; await Store.remove("suggestions", id); await render(); }
    } catch (err) { msg("실패: " + (err.message || err)); const b = $("#sg-send"); if (b) b.disabled = false; }
  });
  document.addEventListener("click", (e) => { if (e.target.closest('.tab[data-tab="suggest"]')) setTimeout(render, 50); });
  const prev = window.loadAllModules; window.loadAllModules = function () { prev && prev(); render(); };
  window.SuggestModule = { render };
})();
