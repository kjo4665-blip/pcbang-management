// 직원 관리 화면: 요약 숫자 + 카드/표 전환 + ＋ 직원 등록 팝업 (상세·자동 저장은 staff.js)
(function () {
  const { $, esc } = window.UI;
  const COLORS = ["#6b44d1", "#e0447a", "#e8801c", "#1fa070", "#1ea8b8", "#3a66d6", "#b8940f", "#c43bc4", "#d9534f", "#5b8c2a"];
  const VKEY = "pcbang.staffView";
  let emps = [], view = "card", q = "", chip = "all", showOff = false, busy = false;
  try { view = localStorage.getItem(VKEY) === "tbl" ? "tbl" : "card"; } catch (e) {}
  const U = () => window.StaffUtil;
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const dd = (d) => Math.round((new Date(d + "T00:00:00") - today()) / 864e5);
  const nKinds = (e) => ["health", "idcard", "bank", "contract"].filter((k) => ((e.files || {})[k] || []).length).length;
  const needHealth = (e) => e.active && e.health_expiry && dd(e.health_expiry) <= 30;
  const needDocs = (e) => e.active && nKinds(e) < 4;
  const color = (e) => COLORS[Math.max(0, emps.findIndex((x) => x.id === e.id)) % COLORS.length];
  const hireTag = (e) => e.hire_date ? `<span class="stf-tag good">입사 D+${Math.max(0, -dd(e.hire_date))}</span>` : '<span class="stf-tag mute">입사일 없음</span>';
  const ageP = (e) => { const a = U().korAge(e); return a !== "" ? `<span class="stf-agep">${a}세</span>` : ""; };
  function healthTag(e) {
    if (!e.health_expiry) return '<span class="stf-tag mute">보건증 없음</span>';
    const n = dd(e.health_expiry);
    return n < 0 ? `<span class="stf-tag bad">보건증 만료 D+${-n}</span>` : n <= 30 ? `<span class="stf-tag warn">보건증 D-${n}</span>` : `<span class="stf-tag">보건증 D-${n}</span>`;
  }
  const docsTag = (e) => { const n = nKinds(e); return `<span class="stf-tag ${n >= 4 ? "good" : n ? "warn" : "bad"}">${n}/4</span>`; };

  function visible() {
    return emps.filter((e) => (showOff || e.active) && (!q || window.StockData.qMatch(e.name, q)) && (chip === "all" || (chip === "health" ? needHealth(e) : needDocs(e))));
  }
  function paint() {
    const act = emps.filter((e) => e.active), now = new Date(), ym = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
    const hc = act.filter(needHealth).length, dc = act.filter(needDocs).length, nc = act.filter((e) => (e.hire_date || "").startsWith(ym)).length;
    $("#stf-stats").innerHTML = '<button class="stf-reg" id="stf-new"><i>＋</i><span>직원 등록</span></button>' + [["재직 직원", act.length, ""], ["보건증 확인 필요", hc, hc ? "warn" : ""], ["서류 부족", dc, dc ? "bad" : ""], ["이번 달 입사", nc, ""]]
      .map(([l, n, k]) => `<div class="stf-stat ${k}"><span>${l}</span><b>${n}<small>명</small></b></div>`).join("");
    const chipH = (k, label, on) => `<button class="stf-chip ${on ? "on" : ""}" data-stfchip="${k}">${label}</button>`;
    $("#stf-chips").innerHTML = chipH("all", `전체 ${act.length}`, chip === "all") + chipH("health", `⚠️ 보건증 확인 ${hc}`, chip === "health") + chipH("docs", `📂 서류 부족 ${dc}`, chip === "docs") + `<button class="stf-chip ${showOff ? "on" : ""}" data-stfoff="1">퇴사자 보기</button>`;
    const list = visible(), cur = U() && U().cur();
    const body = $("#stf-body"); body.classList.toggle("v-tbl", view === "tbl");
    $("#stf-seg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.stfv === view));
    const cards = $("#stf-cards"), tbl = $("#stf-tbl");
    cards.hidden = view !== "card"; tbl.hidden = view !== "tbl";
    const empty = '<p class="muted" style="padding:16px">조건에 맞는 직원이 없습니다.</p>';
    if (view === "card") {
      cards.innerHTML = list.length ? list.map(cardHtml).join("") : empty;
    } else {
      tbl.innerHTML = list.length ? `<table class="stf-t"><thead><tr><th>이름</th><th>입사</th><th>보건증</th><th>서류</th><th>연락처</th></tr></thead><tbody>${list.map((e) => `<tr class="${cur === e.id ? "sel" : ""} ${e.active ? "" : "off"}" data-stfopen="${e.id}"><td><span class="stf-av sm" style="--c:${color(e)}">${esc(e.name.slice(0, 1))}</span> <b>${esc(e.name)}</b>${ageP(e)}</td><td>${hireTag(e)}</td><td>${healthTag(e)}</td><td>${docsTag(e)}</td><td class="muted">${esc(e.phone || "")}</td></tr>`).join("")}</tbody></table>` : empty;
    }
  }
  let cardStyle = "A";   // 관리자 설정에서 고르는 직원 카드 모양 (A: 위 색띠+아래 큰 버튼 / B: 왼쪽 색띠+번호 옆 작은 버튼)
  function cardHtml(e) {
    const n = nKinds(e), cur = U() && U().cur(), c = color(e);
    const tag = e.active ? '<span class="stf-tag good">재직</span>' : '<span class="stf-tag mute">퇴사</span>';
    const ph = `<small class="stf-ph">${esc(e.phone ? fmtPh(e.phone) : "연락처 없음")}</small>`;
    const nm = `<span class="stf-nm"><b>${esc(e.name)}</b>${ageP(e)}</span>`;
    const tail = `<div class="stf-meta">${hireTag(e)} ${healthTag(e)}</div><div class="stf-bar-l">서류 ${n}/4</div><div class="stf-bar"><i class="${n >= 4 ? "g" : n ? "y" : "r"}" style="width:${n * 25}%"></i></div>`;
    const cls = `stf-card sc-${cardStyle} ${e.active ? "" : "off"} ${cur === e.id ? "sel" : ""}`;
    if (cardStyle === "B") return `<div class="${cls}" style="--c:${c}" data-stfopen="${e.id}"><div class="stf-b-top">${nm}${tag}</div><div class="stf-b-ph">${ph}${acts(e)}</div>${tail}</div>`;
    return `<div class="${cls}" style="--c:${c}" data-stfopen="${e.id}"><i class="stf-band"></i><div class="stf-a-top">${nm}${tag}</div>${ph}${tail}${acts(e)}</div>`;
  }
  const MOB = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const digits = (v) => String(v || "").replace(/\D/g, "");
  const fmtPh = (v) => { const d = digits(v); return d.length === 11 ? d.replace(/(\d{3})(\d{4})(\d{4})/, "$1-$2-$3") : d.length === 10 ? d.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3") : String(v || ""); };
  const acts = (e) => { const d = digits(e.phone); if (d.length < 9) return '<span class="stf-act"><span class="stf-ab off" aria-label="전화 불가"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5 -2.5l5 2v4a2 2 0 0 1 -2 2a16 16 0 0 1 -15 -15a2 2 0 0 1 2 -2"/><path d="M3 3l18 18"/></svg></span><span class="stf-ab off" aria-label="문자 불가"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20l1.3 -3.9a9 8 0 1 1 3.4 2.9l-4.7 1"/><path d="M3 3l18 18"/></svg></span></span>';
    return '<span class="stf-act">' + (MOB ? `<a class="stf-ab call" href="tel:${d}" aria-label="전화" onclick="event.stopPropagation()">` : `<button type="button" class="stf-ab call" data-stfcopy="${d}" aria-label="번호 복사">`) + '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5 -2.5l5 2v4a2 2 0 0 1 -2 2a16 16 0 0 1 -15 -15a2 2 0 0 1 2 -2"/></svg>' + (MOB ? "</a>" : "</button>") +
      (MOB ? `<a class="stf-ab sms" href="sms:${d}" aria-label="문자" onclick="event.stopPropagation()">` : `<button type="button" class="stf-ab sms" data-stfgm="${d}" aria-label="문자(구글 메시지)">`) + '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20l1.3 -3.9a9 8 0 1 1 3.4 2.9l-4.7 1"/></svg>' + (MOB ? "</a>" : "</button>") + "</span>"; };
  async function load() {
    if (busy) return; busy = true;
    try { try { const { data } = await window.Store.client().from("store_settings").select("staffcard_style").maybeSingle(); cardStyle = data && data.staffcard_style === "B" ? "B" : "A"; } catch (x) {} emps = await window.StaffUtil.list(); paint(); } catch (e) { /* 잠금 전·오프라인이면 다음 갱신 때 */ } finally { busy = false; }
  }
  document.addEventListener("staff:rendered", () => setTimeout(load, 0));
  window.addEventListener("load", () => setTimeout(load, 800));

  // 상세 열림/닫힘에 따라 레이아웃·선택 표시
  new MutationObserver(() => { const d = $("#staff-detail"); $("#stf-body").classList.toggle("has-detail", !d.hidden); paint(); }).observe($("#staff-detail"), { attributes: true, attributeFilter: ["hidden"] });

  document.addEventListener("click", async (ev) => {
    const t = ev.target, c = t.closest ? t : null; if (!c) return;
    if (!c.closest("#stf-exp-btn, #stf-exp-pop")) { const p = $("#stf-exp-pop"); if (p) p.hidden = true; }
    const cpb = c.closest("[data-stfcopy]"); if (cpb) { ev.stopPropagation(); try { await navigator.clipboard.writeText(fmtPh(cpb.dataset.stfcopy)); cpb.classList.add("done"); setTimeout(() => cpb.classList.remove("done"), 1500); } catch (er) {} return; }
    const gmb = c.closest("[data-stfgm]"); if (gmb) { ev.stopPropagation(); const n = gmb.dataset.stfgm; let pcb = ""; try { pcb = "#pcb=" + encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify({ n, t: "", s: 0 }))))); } catch (er) {} try { window.postMessage({ src: "pcb-app", type: "gm-stash", n, t: "", s: 0 }, location.origin); } catch (er) {} window.open("https://messages.google.com/web/conversations/new" + pcb, "gmsg"); return; }
    const open = c.closest("[data-stfopen]");
    if (open && c.closest("#view-staff")) { await U().open(open.dataset.stfopen); paint(); return; }
    if (c.closest("#stf-exp-btn")) { const p = $("#stf-exp-pop"); p.hidden = !p.hidden; return; }
    if (c.closest("#stf-exp-pop")) { $("#stf-exp-pop").hidden = true; return; }
    const sv = c.closest("[data-stfv]"); if (sv) { view = sv.dataset.stfv; try { localStorage.setItem(VKEY, view); } catch (e) {} return paint(); }
    const ch = c.closest("[data-stfchip]"); if (ch) { chip = chip === ch.dataset.stfchip ? "all" : ch.dataset.stfchip; return paint(); }
    if (c.closest("[data-stfoff]")) { showOff = !showOff; return paint(); }
    if (c.closest("#stf-new")) return openNew();
    if (c.closest("#stf-scrim")) { const x = $("#sf-close"); if (x) x.click(); return; }
    if (c.closest("#sf-close")) setTimeout(paint, 0);
  });
  $("#stf-q").addEventListener("input", (e) => { q = e.target.value.trim(); paint(); });
  // 퇴사·삭제·저장 뒤에도 목록 숫자가 맞도록
  document.addEventListener("change", (e) => { if (e.target.closest && e.target.closest("#staff-detail")) setTimeout(load, 900); });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#staff-detail [data-sfx]")) setTimeout(load, 900); });

  // ---------- ＋ 직원 등록 팝업 ----------
  const SLOTS = [["health", "🩺 보건증"], ["idcard", "🪪 신분증"], ["bank", "🏦 통장사본"], ["contract", "📝 근로계약서"]];
  const fmtRrn = (v) => { const d = v.replace(/\D/g, "").slice(0, 13); return d.length > 6 ? d.slice(0, 6) + "-" + d.slice(6) : d; };
  function dlg() {
    let d = $("#stf-new-dlg");
    if (d) return d;
    d = document.createElement("dialog"); d.id = "stf-new-dlg"; document.body.appendChild(d);
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); if (e.target.closest("[data-nwclose]")) d.close(); });
    d.addEventListener("input", (e) => { if (e.target.id === "nw-id") { const p = e.target.selectionStart === e.target.value.length; e.target.value = fmtRrn(e.target.value); } });
    d.addEventListener("change", (e) => {
      const t = e.target;
      if (t.id === "nw-hi" && t.value) $("#nw-he").value = U().addYear(t.value);
      if (t.dataset && t.dataset.nwfile !== undefined) { const lab = t.closest(".nw-slot"); const n = t.files.length; lab.classList.toggle("ok", !!n); lab.querySelector("span").textContent = n ? "✅ " + (n > 1 ? n + "장 선택됨" : "선택됨") : "＋ 사진 올리기"; if (n && t.dataset.nwfile !== "contract") readPhoto(t.dataset.nwfile, t.files[0]); }
    });
    d.addEventListener("submit", async (e) => { e.preventDefault(); await submitNew(); });
    return d;
  }
  function openNew() {
    const d = dlg(), now = new Date().toLocaleDateString("sv-SE");
    d.innerHTML = `<form method="dialog" id="nw-form" autocomplete="off"><div class="nw-head"><h2>＋ 새 직원 등록</h2><button type="button" class="btn" data-nwclose="1">✕ 닫기</button></div>
      <div class="nw-cols"><div class="nw-col"><h3>① 기본 정보</h3>
        <label class="fld"><span>이름 <em>필수</em></span><input id="nw-name" required /></label>
        <label class="fld"><span>연락처</span><input id="nw-phone" placeholder="010-0000-0000" inputmode="tel" /></label>
        <label class="fld"><span>주민등록번호</span><input id="nw-id" placeholder="000000-0000000" inputmode="numeric" /></label>
        <label class="fld"><span>입사일</span><input id="nw-hire" type="date" value="${now}" /></label>
        <label class="fld"><span>주소</span><input id="nw-addr" placeholder="주소 입력" /></label></div>
      <div class="nw-col"><h3>② 보건증</h3>
        <div class="nw-two"><label class="fld"><span>발급일</span><input id="nw-hi" type="date" /></label><label class="fld"><span>만료일 <small>(발급일 +1년 −1일)</small></span><input id="nw-he" type="date" /></label></div>
        <h3 style="margin-top:16px">③ 급여 계좌</h3>
        <div class="nw-two"><label class="fld"><span>은행</span><select id="nw-bank"><option value="">은행 선택</option>${U().BANKS.map((b) => `<option>${b}</option>`).join("")}</select></label><label class="fld"><span>계좌번호</span><input id="nw-acct" placeholder="숫자만" inputmode="numeric" /></label></div></div></div>
      <h3 style="margin-top:14px">④ 서류 사진 <small class="muted">· 신분증·보건증·통장은 사진을 고르면 바로 읽어서 입력칸에 채워 드립니다 (나중에 올려도 됩니다)</small></h3>
      <div class="nw-slots">${SLOTS.map(([k, l]) => `<label class="nw-slot"><b>${l}</b><span>＋ 사진 올리기</span><input type="file" accept="image/*,application/pdf" multiple data-nwfile="${k}" /></label>`).join("")}</div>
      <div id="nw-ocr"></div>
      <div class="nw-foot"><span class="muted" id="nw-msg">이름만 있어도 등록할 수 있어요. 나머지는 나중에 상세에서 채우세요.</span><button type="button" class="btn" data-nwclose="1">취소</button><button class="btn primary stf-big" id="nw-go">✅ 등록하기</button></div></form>`;
    d.showModal(); $("#nw-name").focus();
  }
  // 팝업에서 사진을 고르면 바로 읽어서(브라우저 안에서만 처리) 입력칸에 채울 값을 보여 줌
  const MAP = { "sf-id": "nw-id", "sf-addr": "nw-addr", "sf-bank": "nw-bank", "sf-acct": "nw-acct", "sf-hi": "nw-hi", "sf-he": "nw-he" };
  const KN = { health: "보건증", idcard: "신분증", bank: "통장사본" };
  let ocrSeq = 0;
  async function readPhoto(kind, file) {
    const box = $("#nw-ocr"), my = ++ocrSeq, st = (t) => { const el = $("#nw-ocr-st"); if (el && my === ocrSeq) el.textContent = t; };
    if (!file.type.startsWith("image/")) { box.innerHTML = `<p class="muted">${KN[kind]}: 사진(JPG·PNG)만 읽을 수 있습니다. PDF는 직접 입력하거나 사진으로 올려 주세요.</p>`; return; }
    box.innerHTML = `<div class="stf-ocr"><b>🔍 ${KN[kind]} 읽는 중…</b> <span class="muted" id="nw-ocr-st">준비 중 (처음 한 번은 한글 인식 데이터를 내려받느라 1분쯤 걸릴 수 있어요)</span></div>`;
    try {
      const T = await U().loadTess(), r0 = await U().resize(file), url = URL.createObjectURL(r0.blob);
      st("사진을 다듬는 중…"); const canvas = await U().prep(url); URL.revokeObjectURL(url);
      const w = await T.createWorker(["kor", "eng"], 1, { logger: (m) => { if (m.status) st(`${m.status === "recognizing text" ? "글자 읽는 중" : "한글 데이터 준비 중"}… ${Math.round((m.progress || 0) * 100)}%`); } });
      const { data } = await w.recognize(canvas); await w.terminate();
      if (my !== ocrSeq) return;
      const { out, nameOk } = U().parse(kind, data.text || "", { name: $("#nw-name").value.trim() || "\u0000" });
      const nm = $("#nw-name").value.trim();
      box.innerHTML = `<div class="stf-ocr"><b>🔍 ${KN[kind]} 읽은 결과</b>
        ${kind !== "health" && nm ? `<p class="${nameOk ? "ok" : "bad"}">${nameOk ? "✅ 사진에서 입력한 이름이 확인됩니다." : "⚠️ 사진에서 입력한 이름을 찾지 못했습니다. 다른 사람 서류가 아닌지 확인하세요."}</p>` : ""}
        ${out.length ? `<ul>${out.map((o) => `<li><span>${o.label}</span><b>${esc(o.val)}</b>${o.note ? `<small class="muted"> (${o.note})</small>` : ""}</li>`).join("")}</ul><div class="row"><button type="button" class="btn primary small" id="nw-apply">입력칸에 적용</button><span class="muted">적용 후 <b>원본과 꼭 대조</b>해 주세요.</span></div>` : '<p class="muted">읽을 수 있는 항목을 찾지 못했습니다. 밝고 반듯하게 다시 찍어 보세요.</p>'}</div>`;
      box._found = out;
    } catch (err) { if (my === ocrSeq) box.innerHTML = `<p class="muted">읽기 실패: ${esc(err.message || err)}</p>`; }
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest || !e.target.closest("#nw-apply")) return;
    (($("#nw-ocr")._found) || []).forEach((o) => { const el = $("#" + MAP[o.id]); if (el) { el.value = o.val; el.classList.add("stf-filled"); } });
    $("#nw-msg").textContent = "✏️ 입력칸에 채웠습니다. 확인 후 등록하기를 눌러 주세요.";
  });
  async function submitNew() {
    const v = (id) => $(id).value.trim(), msg = (t) => { $("#nw-msg").textContent = t; }, btn = $("#nw-go");
    const name = v("#nw-name"); if (!name) return msg("이름을 입력해 주세요.");
    if (emps.some((e) => e.name === name)) return msg("같은 이름의 직원이 이미 있습니다.");
    btn.disabled = true; msg("등록 중…");
    try {
      const row = { name, active: true }, put = (k, x) => { if (x) row[k] = x; };
      put("phone", v("#nw-phone")); put("id_number", v("#nw-id")); put("hire_date", $("#nw-hire").value); put("address", v("#nw-addr"));
      put("birth_date", U().birthFromRrn(v("#nw-id"))); put("health_issued", $("#nw-hi").value); put("health_expiry", $("#nw-he").value || U().addYear($("#nw-hi").value));
      put("bank", $("#nw-bank").value); put("account_no", v("#nw-acct"));
      const e = await window.Store.insert("employees", row), files = {}, picked = [...$("#nw-form").querySelectorAll("[data-nwfile]")].filter((i) => i.files.length);
      if (picked.length) {
        const u = await U().getUid();
        for (const inp of picked) for (const f of inp.files) {
          msg("사진 올리는 중… " + f.name); const r = await U().resize(f), k = inp.dataset.nwfile;
          const path = `${u}/${e.id}/${k}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${r.ext}`;
          const { error } = await window.Store.client().storage.from("staff").upload(path, r.blob, { contentType: r.type }); if (error) throw error;
          (files[k] ||= []).push({ path, name: f.name });
        }
        await window.Store.update("employees", e.id, { files });
      }
      $("#stf-new-dlg").close(); $("#emp-msg").textContent = `${name} 등록 완료`;
      window.AttendanceModule && window.AttendanceModule.render && await window.AttendanceModule.render();
      await load(); await U().open(e.id); paint();
    } catch (err) { btn.disabled = false; msg("등록 실패: " + (err.message || err)); }
  }

  // ---- 관리자 설정: 직원 카드 모양 A/B ----
  function renderAdmin() {
    const box = $("#sc-card"); if (!box) return;
    box.innerHTML = `<h3>🪪 직원 카드 모양</h3><p class="muted">직원관리 화면의 카드 모양을 골라요. 기본은 A예요.</p>
      <div class="row"><button type="button" class="btn ${cardStyle === "A" ? "primary" : ""}" data-scs="A">A · 위 색띠 + 큰 버튼</button><button type="button" class="btn ${cardStyle === "B" ? "primary" : ""}" data-scs="B">B · 옆 색띠 + 작은 버튼</button></div><p class="muted" id="sc-msg"></p>`;
  }
  document.addEventListener("click", async (ev) => {
    const b = ev.target.closest && ev.target.closest("[data-scs]"); if (!b) return;
    const v = b.dataset.scs, m = $("#sc-msg"); if (m) m.textContent = "저장 중…";
    try {
      const sb = window.Store.client();
      const { data: row } = await sb.from("store_settings").select("user_id").maybeSingle();
      let er;
      if (row) ({ error: er } = await sb.from("store_settings").update({ staffcard_style: v, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
      else { const { data: ss } = await sb.auth.getSession(); ({ error: er } = await sb.from("store_settings").insert({ user_id: ss.session.user.id, staffcard_style: v })); }
      if (er) throw er;
      cardStyle = v; renderAdmin(); paint(); const m2 = $("#sc-msg"); if (m2) m2.textContent = "✅ 저장했어요.";
    } catch (e) { if (m) m.textContent = "저장하지 못했어요: " + (e.message || e); }
  });
  const admView = document.getElementById("view-admin");
  if (admView) new MutationObserver(() => { if (admView.classList.contains("is-active")) { load().then(renderAdmin); } }).observe(admView, { attributes: true, attributeFilter: ["class"] });
})();
