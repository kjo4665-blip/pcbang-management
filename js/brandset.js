// 앱 이름·폰 아이콘 이름·로고 사진: 관리자 설정(#bd-card) 또는 로고를 눌러 바꿉니다. 저장: store_settings.brand_json
// {logo: 작은 PNG data URL, appName: 설치할 때 이름, shortName: 폰 아이콘 밑 이름}. 이미 설치된 폰은 이름이 바로 안 바뀔 수 있어요(다시 설치).
(function () {
  const { $ } = window.UI;
  const sb = () => window.Store.client();
  const LK = "pcbang.brand";
  const DEF = { appName: "PC방 통합관리", shortName: "PC방관리", logo: "" };
  let cur = Object.assign({}, DEF);
  try { Object.assign(cur, JSON.parse(localStorage.getItem(LK) || "{}")); } catch (e) {}
  const isAdm = () => document.body.classList.contains("role-owner") || document.body.classList.contains("role-master");

  async function toPng(src, size) {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const c = document.createElement("canvas"); c.width = c.height = size;
    const x = c.getContext("2d"); const r = Math.min(size / img.width, size / img.height);
    const w = img.width * r, h = img.height * r; x.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    return c.toDataURL("image/png");
  }
  async function readFile(f) {
    const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
    return toPng(url, 256);
  }
  function setLink(rel, href, extra) {
    let l = document.querySelector(`link[rel="${rel}"]` + (extra || "")); if (!l) { l = document.createElement("link"); l.rel = rel; document.head.appendChild(l); }
    l.href = href; return l;
  }
  async function applyHead() {
    const logo = cur.logo || "";
    if (logo) { $("#brand-logo").src = logo; $("#auth-logo").src = logo; }
    let m = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (!m) { m = document.createElement("meta"); m.name = "apple-mobile-web-app-title"; document.head.appendChild(m); }
    m.content = cur.shortName || DEF.shortName;
    const base = location.origin + location.pathname.replace(/[^/]*$/, "");
    const icons = [];
    if (logo) {
      try { icons.push({ src: await toPng(logo, 192), sizes: "192x192", type: "image/png", purpose: "any" }, { src: await toPng(logo, 512), sizes: "512x512", type: "image/png", purpose: "any" }); setLink("apple-touch-icon", await toPng(logo, 180)); } catch (e) {}
    }
    if (!icons.length) icons.push({ src: base + "assets/logo.svg", sizes: "any", type: "image/svg+xml", purpose: "any" });
    const man = { name: cur.appName || DEF.appName, short_name: cur.shortName || DEF.shortName, start_url: base, scope: base, display: "standalone", background_color: "#fff7ea", theme_color: "#f4a300", icons };
    setLink("manifest", URL.createObjectURL(new Blob([JSON.stringify(man)], { type: "application/manifest+json" })));
  }
  async function load() {
    try {
      const { data } = await sb().from("store_settings").select("brand_json").maybeSingle();
      const v = (data && data.brand_json) || {};
      cur = Object.assign({}, DEF, v);
      try { localStorage.setItem(LK, JSON.stringify(cur)); } catch (e) {}
    } catch (e) {}
    await applyHead(); render();
  }
  async function save(patch, okMsg) {
    const msg = $("#bd-msg"); if (msg) msg.textContent = "저장 중…";
    const v = Object.assign({}, cur, patch);
    try {
      const { data: row } = await sb().from("store_settings").select("user_id").maybeSingle();
      let er;
      if (row) ({ error: er } = await sb().from("store_settings").update({ brand_json: v, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
      else { const { data: s } = await sb().auth.getSession(); ({ error: er } = await sb().from("store_settings").insert({ user_id: s.session.user.id, brand_json: v })); }
      if (er) throw er;
      cur = v; try { localStorage.setItem(LK, JSON.stringify(cur)); } catch (e) {}
      await applyHead(); render(); const m = $("#bd-msg"); if (m) m.textContent = okMsg || "✅ 저장했어요.";
    } catch (e) { const m = $("#bd-msg"); if (m) m.textContent = "저장하지 못했어요: " + (e.message || e); }
  }
  async function pick() {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
    inp.onchange = async () => { const f = inp.files[0]; if (!f) return; try { await save({ logo: await readFile(f) }, "✅ 로고를 바꿨어요."); } catch (e) { alert("사진을 읽지 못했어요."); } };
    inp.click();
  }
  function render() {
    const box = $("#bd-card"); if (!box) return;
    box.innerHTML = `<h3>🏷 앱 이름 · 로고</h3>
<p class="muted">폰에 설치할 때 나오는 이름과 홈 화면 아이콘 밑 이름, 로고 사진을 정합니다. 이미 설치한 폰은 아이콘을 지우고 다시 설치해야 바뀔 수 있어요. 아이콘 이름은 7~8자 안쪽이 좋아요.</p>
<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin:8px 0">
<img src="${cur.logo || "assets/logo.svg"}" alt="로고" style="width:64px;height:64px;object-fit:contain;border:1px solid var(--line);border-radius:12px;padding:4px" />
<button type="button" class="btn" id="bd-pick">🖼 로고 사진 바꾸기</button>
<button type="button" class="btn" id="bd-logo-reset">처음 로고로</button></div>
<label class="fld"><span>설치할 때 이름</span><input id="bd-app" maxlength="30" value="${(cur.appName || "").replace(/"/g, "&quot;")}" /></label>
<label class="fld"><span>폰 아이콘 밑 이름</span><input id="bd-short" maxlength="12" value="${(cur.shortName || "").replace(/"/g, "&quot;")}" /></label>
<div class="row" style="gap:8px;align-items:center"><button type="button" class="btn primary" id="bd-save">저장</button><button type="button" class="btn" id="bd-reset">이름 처음값으로</button><span id="bd-msg" class="muted"></span></div>`;
    $("#bd-pick").onclick = pick;
    $("#bd-logo-reset").onclick = () => save({ logo: "" }, "✅ 처음 로고로 돌렸어요.").then(() => { $("#brand-logo").src = "assets/logo.svg"; $("#auth-logo").src = "assets/logo.svg"; });
    $("#bd-save").onclick = () => { const a = $("#bd-app").value.trim(), s = $("#bd-short").value.trim(); if (!a || !s) return ($("#bd-msg").textContent = "이름을 모두 입력해 주세요."); save({ appName: a, shortName: s }); };
    $("#bd-reset").onclick = () => save({ appName: DEF.appName, shortName: DEF.shortName });
  }
  function logoMenu() {
    let d = $("#bd-dlg");
    if (!d) { d = document.createElement("dialog"); d.id = "bd-dlg"; document.body.appendChild(d); }
    const adm = isAdm();
    d.innerHTML = `<h3>🖼 로고</h3><div style="text-align:center;margin:10px 0"><img src="${cur.logo || "assets/logo.svg"}" alt="로고" style="width:96px;height:96px;object-fit:contain" /></div>` +
      (adm ? `<div class="row" style="gap:8px;justify-content:center;flex-wrap:wrap"><button type="button" class="btn primary" id="bd-d-pick">사진 바꾸기</button><button type="button" class="btn" id="bd-d-reset">처음 로고로</button><button type="button" class="btn" id="bd-d-no">닫기</button></div><p class="muted" id="bd-d-msg" style="text-align:center"></p>`
        : `<p class="muted" style="text-align:center">로고는 사장님·마스터 계정에서만 바꿀 수 있어요.</p><div class="row" style="justify-content:center"><button type="button" class="btn" id="bd-d-no">닫기</button></div>`);
    $("#bd-d-no").onclick = () => d.close();
    if (adm) {
      $("#bd-d-pick").onclick = () => { d.close(); pick(); };
      $("#bd-d-reset").onclick = async () => { await save({ logo: "" }, "처음 로고로 돌렸어요."); $("#brand-logo").src = "assets/logo.svg"; $("#auth-logo").src = "assets/logo.svg"; d.close(); };
    }
    d.showModal();
  }
  document.addEventListener("click", (e) => { const t = e.target; if (t && t.closest && t.closest("#brand-logo")) logoMenu(); }, true);
  applyHead();
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); load(); };
})();
