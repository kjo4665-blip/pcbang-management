// 업무리스트: 날짜·근무조별로 항목을 체크하고 진행률을 본다
(function () {
  const { $, esc } = window.UI;
  const D = window.CHECKLIST;
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  let date = ymd(new Date());
  let shift = guessShift();
  let checks = {};

  function guessShift() {
    const h = new Date().getHours();
    return h >= 15 && h < 23 ? "afternoon" : "night";
  }

  async function load() {
    const { data, error } = await Store.client().from("checklist_checks").select("*").eq("biz_date", date).eq("shift", shift);
    if (error) throw error;
    checks = {};
    (data || []).forEach((c) => { checks[c.task_id] = c; });
  }

  // ---------- 항목(제목·설명·사진)은 DB에 저장: 관리자가 언제든 고칠 수 있음 ----------
  const SH = { common: "공통", night: "야간", afternoon: "오후" };
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const sb = () => Store.client();
  let T = [], urls = {}, edit = false, editUntil = 0, editable = true;
  const fallback = () => D.tasks.map((t, i) => ({ id: t[0], shift: t[1], title: t[2], detail: t[3], photos: [], sort: (i + 1) * 10, active: true }));
  // 간단한 서식: **굵게**, 줄 앞의 - 는 • 목록, 줄바꿈
  const fmt = (t) => esc(t || "").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").split("\n").map((l) => (/^\s*[-•]\s+/.test(l) ? "• " + l.replace(/^\s*[-•]\s+/, "") : l)).join("<br />");

  async function loadTasks() {
    let { data, error } = await sb().from("checklist_tasks").select("*").order("sort", { ascending: true });
    if (error) { T = fallback(); editable = false; return; }
    if (!data.length) {
      const uid = await Store.uid();
      await sb().from("checklist_tasks").upsert(fallback().map((r) => ({ ...r, user_id: uid })), { onConflict: "user_id,id", ignoreDuplicates: true });
      ({ data } = await sb().from("checklist_tasks").select("*").order("sort", { ascending: true }));
    }
    T = data || []; editable = true;
    const paths = [...new Set(T.flatMap((t) => (Array.isArray(t.photos) ? t.photos : [])))]; urls = {};
    if (paths.length) { try { const r = await sb().storage.from("chat").createSignedUrls(paths, 3600); (r.data || []).forEach((x) => { if (x.signedUrl) urls[x.path] = x.signedUrl; }); } catch (e) {} }
  }
  const thumbs = (t, rm) => (Array.isArray(t.photos) && t.photos.length ? `<div class="rp-ph ck-ph">${t.photos.map((p) => urls[p] ? `<span class="ck-th"><img src="${esc(urls[p])}" data-view="${esc(p)}" alt="사진" loading="lazy" />${rm ? `<button type="button" class="ck-rm" data-rmph="${esc(t.id)}|${esc(p)}" aria-label="사진 삭제">✕</button>` : ""}</span>` : "").join("")}</div>` : "");

  async function render() {
    $("#ck-date").value = date;
    $("#ck-shift").innerHTML = D.shifts.map((s) => `<button class="chip${s.id === shift ? " is-active" : ""}" data-v="${s.id}">${esc(s.name)} ${s.start}~${s.end}</button>`).join("");
    try { await loadTasks(); await load(); } catch (e) { return ($("#ck-msg").textContent = "불러오기 실패: " + e.message); }
    const eb = $("#ck-edit"); if (eb) { eb.hidden = !editable; eb.textContent = edit ? "✅ 편집 끝내기" : "✏️ 편집"; }
    if (edit) return renderEdit();
    const tasks = T.filter((t) => t.active && (t.shift === "common" || t.shift === shift));
    const done = tasks.filter((t) => checks[t.id] && checks[t.id].done).length;
    $("#ck-progress").textContent = `${done} / ${tasks.length} 완료`;
    $("#ck-bar").style.width = (tasks.length ? (done / tasks.length) * 100 : 0) + "%";
    $("#ck-list").innerHTML = tasks.map((t) => {
      const c = checks[t.id];
      const ok = c && c.done;
      return `<li class="ck-item${ok ? " is-done" : ""}"><label><input type="checkbox" data-ck="${esc(t.id)}" ${ok ? "checked" : ""} style="flex:0" />
        <span><b>${esc(t.title)}</b>${t.shift !== "common" ? ' <span class="badge">조별</span>' : ""}<br /><span class="muted">${fmt(t.detail)}</span>
        ${ok && c.actor ? `<br /><span class="muted">✔ ${esc(c.actor)} ${new Date(c.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</span>` : ""}</span></label>${thumbs(t, false)}</li>`;
    }).join("");
  }

  function renderEdit() {
    $("#ck-progress").textContent = "✏️ 편집 모드"; $("#ck-bar").style.width = "0";
    const live = T.filter((t) => t.active), hid = T.filter((t) => !t.active);
    const grp = (k) => live.filter((t) => t.shift === k).map((t) => `<li class="ck-ed" data-t="${esc(t.id)}">
      <div class="row"><select data-f="shift">${Object.entries(SH).map(([v, n]) => `<option value="${v}"${t.shift === v ? " selected" : ""}>${n}</option>`).join("")}</select>
        <button class="btn small" data-mv="up|${esc(t.id)}" type="button">↑</button><button class="btn small" data-mv="dn|${esc(t.id)}" type="button">↓</button></div>
      <input data-f="title" value="${esc(t.title)}" placeholder="항목 제목" />
      <textarea data-f="detail" rows="3" placeholder="설명 (**굵게**, 줄 앞에 - 를 쓰면 • 목록)">${esc(t.detail)}</textarea>
      ${thumbs(t, true)}
      <div class="row"><button class="btn small" data-addph="${esc(t.id)}" type="button">📷 사진 추가</button><button class="btn small" data-hide="${esc(t.id)}" type="button">숨김</button><button class="btn small primary" data-save="${esc(t.id)}" type="button">저장</button></div></li>`).join("");
    $("#ck-list").innerHTML = `<li class="ck-edbar"><button class="btn primary" id="ck-add" type="button">＋ 항목 추가</button><span class="muted"> 서식: <code>**굵게**</code> · 줄 앞에 <code>-</code> 쓰면 • 목록 · 사진은 항목당 최대 4장</span></li>`
      + Object.keys(SH).map((k) => `<li class="ck-grp"><h3>${SH[k]}${k === "common" ? " (모든 근무조)" : " 근무조"}</h3></li>${grp(k) || '<li class="muted">항목 없음</li>'}`).join("")
      + (hid.length ? `<li class="ck-grp"><h3>숨긴 항목 (${hid.length})</h3></li>` + hid.map((t) => `<li class="ck-hid"><span>${esc(t.title)} <span class="muted">· ${SH[t.shift] || ""}</span></span><button class="btn small" data-show="${esc(t.id)}" type="button">복원</button></li>`).join("") : "");
  }

  // 입력 칸에 적은 내용을 저장 (다시 그리기 전에 한 번 모아서 저장해 입력이 사라지지 않게)
  async function flush() {
    for (const el of document.querySelectorAll(".ck-ed")) {
      const t = T.find((x) => x.id === el.dataset.t); if (!t) continue;
      const v = { shift: el.querySelector('[data-f="shift"]').value, title: el.querySelector('[data-f="title"]').value.trim() || t.title, detail: el.querySelector('[data-f="detail"]').value };
      if (v.shift !== t.shift || v.title !== t.title || v.detail !== t.detail) { const { error } = await sb().from("checklist_tasks").update(v).eq("id", t.id); if (error) throw error; Object.assign(t, v); }
    }
  }
  async function askAdmin() {
    if (Date.now() < editUntil) return true;
    if (isMobile && !document.body.classList.contains("ml-lock")) { editUntil = Date.now() + 15 * 60 * 1000; return true; }   // 폰에서 이미 관리자로 열린 경우
    return new Promise((res) => {
      const d = document.createElement("dialog"); d.className = "rep-dlg";
      d.innerHTML = `<form method="dialog"><h3>🔒 관리자 확인</h3><p class="muted">업무리스트를 고치려면 관리자 비밀번호가 필요해요.</p><input id="ck-pw" type="password" autocomplete="off" placeholder="관리자 비밀번호" /><p id="ck-pwm" class="muted"></p><div class="row"><button type="button" class="btn" id="ck-pn">취소</button><button type="button" class="btn primary" id="ck-py">확인</button></div></form>`;
      document.body.appendChild(d); d.showModal(); d.querySelector("#ck-pw").focus();
      const end = (v) => { d.close(); d.remove(); res(v); };
      const go = async () => { const r = await window.AdminPw.check(d.querySelector("#ck-pw").value); if (r === "ok" || r === "none") { editUntil = Date.now() + 15 * 60 * 1000; end(true); } else d.querySelector("#ck-pwm").textContent = "비밀번호가 맞지 않아요."; };
      d.querySelector("#ck-py").onclick = go; d.querySelector("#ck-pn").onclick = () => end(false); d.querySelector("#ck-pw").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
      d.addEventListener("cancel", () => { d.remove(); res(false); });
    });
  }
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    } finally { URL.revokeObjectURL(url); }
  }
  function askPhoto(t) {
    const room = 4 - (t.photos || []).length;
    if (room <= 0) { $("#ck-msg").textContent = "사진은 항목당 최대 4장이에요. 하나를 지우고 올려 주세요."; return; }
    const d = document.createElement("dialog"); d.className = "rep-dlg"; let files = [];
    d.innerHTML = `<form method="dialog"><h3>📷 ${esc(t.title)}</h3>
      <div class="rp-pick"><label class="btn primary rp-big">📷 카메라로 찍기<input id="cp-cam" type="file" accept="image/*" capture="environment" hidden /></label><label class="btn rp-big">🖼️ 사진 고르기<input id="cp-gal" type="file" accept="image/*" multiple hidden /></label></div>
      <div id="cp-prev" class="rp-ph"></div><p id="cp-msg" class="muted">최대 ${room}장까지 올릴 수 있어요.</p>
      <div class="row"><button type="button" class="btn" id="cp-no">취소</button><button type="button" class="btn primary" id="cp-ok">저장</button></div></form>`;
    document.body.appendChild(d); d.showModal();
    const prev = () => { d.querySelector("#cp-prev").innerHTML = files.map((f) => `<img src="${URL.createObjectURL(f)}" alt="" />`).join(""); };
    const add = (e) => { files = files.concat([...e.target.files]).slice(0, room); e.target.value = ""; prev(); };
    d.querySelector("#cp-cam").onchange = add; d.querySelector("#cp-gal").onchange = add;
    d.querySelector("#cp-no").onclick = () => { d.close(); d.remove(); };
    d.querySelector("#cp-ok").onclick = async () => {
      const m = d.querySelector("#cp-msg"); if (!files.length) { m.textContent = "사진을 먼저 찍거나 골라 주세요."; return; }
      d.querySelector("#cp-ok").disabled = true; m.textContent = "올리는 중…";
      try {
        const uid = await Store.uid(), paths = [];
        for (const f of files) {
          const blob = await shrink(f), path = `${uid}/checklist/${t.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
          const { error } = await sb().storage.from("chat").upload(path, blob, { contentType: "image/jpeg" }); if (error) throw error; paths.push(path);
        }
        const photos = (t.photos || []).concat(paths);
        const { error } = await sb().from("checklist_tasks").update({ photos }).eq("id", t.id); if (error) throw error;
        d.close(); d.remove(); await flush(); render();
      } catch (e) { m.textContent = "저장 실패: " + (e.message || e); d.querySelector("#cp-ok").disabled = false; }
    };
  }
  function viewPhoto(path) {
    const d = document.createElement("dialog"); d.className = "rep-dlg";
    d.innerHTML = `<form method="dialog"><img class="rp-big-img" src="${esc(urls[path] || "")}" alt="사진" /><div class="row"><button type="button" class="btn" id="vw-x">닫기</button></div></form>`;
    document.body.appendChild(d); d.showModal(); d.querySelector("#vw-x").onclick = () => { d.close(); d.remove(); };
  }

  $("#ck-edit").addEventListener("click", async () => {
    try {
      if (edit) { await flush(); edit = false; return render(); }
      if (!(await askAdmin())) return;
      edit = true; render();
    } catch (e) { $("#ck-msg").textContent = "실패: " + (e.message || e); }
  });
  $("#ck-list").addEventListener("click", async (e) => {
    const g = (a) => { const b = e.target.closest("[" + a + "]"); return b ? b.getAttribute(a) : null; };
    const v = e.target.closest("[data-view]"); if (v) return viewPhoto(v.dataset.view);
    if (!edit) return;
    const msg = $("#ck-msg");
    try {
      if (e.target.closest("#ck-add")) {
        await flush();
        const mx = Math.max(0, ...T.map((t) => t.sort)), id = "task-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
        const { error } = await sb().from("checklist_tasks").insert({ user_id: await Store.uid(), id, shift: "common", title: "새 항목", detail: "", sort: mx + 10 }); if (error) throw error;
        return render();
      }
      let x;
      if ((x = g("data-save"))) { await flush(); msg.textContent = "✅ 저장했어요."; return render(); }
      if ((x = g("data-hide"))) { if (!confirm("이 항목을 숨길까요? (이전 체크 기록은 남고, 나중에 복원할 수 있어요)")) return; await flush(); await sb().from("checklist_tasks").update({ active: false }).eq("id", x); return render(); }
      if ((x = g("data-show"))) { await sb().from("checklist_tasks").update({ active: true }).eq("id", x); return render(); }
      if ((x = g("data-addph"))) { await flush(); return askPhoto(T.find((t) => t.id === x)); }
      if ((x = g("data-rmph"))) {
        if (!confirm("이 사진을 지울까요?")) return; const [id, path] = x.split("|"); const t = T.find((q) => q.id === id); await flush();
        await sb().from("checklist_tasks").update({ photos: (t.photos || []).filter((p) => p !== path) }).eq("id", id);
        try { await sb().storage.from("chat").remove([path]); } catch (er) {} return render();
      }
      if ((x = g("data-mv"))) {
        await flush(); const [dir, id] = x.split("|"), t = T.find((q) => q.id === id);
        const grp = T.filter((q) => q.active && q.shift === t.shift).sort((a, b) => a.sort - b.sort), i = grp.findIndex((q) => q.id === id), o = grp[dir === "up" ? i - 1 : i + 1];
        if (!o) return;
        await Promise.all([sb().from("checklist_tasks").update({ sort: o.sort }).eq("id", t.id), sb().from("checklist_tasks").update({ sort: t.sort }).eq("id", o.id)]);
        return render();
      }
    } catch (err) { msg.textContent = "실패: " + (err.message || err); }
  });

  $("#ck-list").addEventListener("change", async (e) => {
    const id = e.target.dataset.ck;
    if (!id) return;
    const actor = (window.Staff && window.Staff.name) || $("#ck-actor").value.trim();
    try {
      const { error } = await Store.client().from("checklist_checks").upsert(
        { user_id: await Store.uid(), biz_date: date, shift, task_id: id, done: e.target.checked, actor, at: new Date().toISOString() },
        { onConflict: "user_id,biz_date,shift,task_id" });
      if (error) throw error;
      $("#ck-msg").textContent = "";
    } catch (err) { $("#ck-msg").textContent = "저장 실패: " + err.message; }
    render();
  });
  $("#ck-shift").addEventListener("click", (e) => { const v = e.target.dataset.v; if (v) { shift = v; render(); } });
  $("#ck-date").addEventListener("change", (e) => { if (e.target.value) { date = e.target.value; render(); } });
  $("#ck-reset").addEventListener("click", async () => {
    if (!confirm("이 근무조의 체크를 모두 해제할까요?")) return;
    const { error } = await Store.client().from("checklist_checks").delete().eq("biz_date", date).eq("shift", shift);
    if (error) $("#ck-msg").textContent = "실패: " + error.message;
    render();
  });

  window.ChecklistModule = { render };
})();
