// 구글 메시지 웹(messages.google.com/web): 팝콘 앱이 보낸 번호·글을 새 대화 창에 자동으로 넣어 줍니다. (전송은 직접 누르세요)
(async function () {
  // 진단용: 이 창에서 확장이 실행되면 오른쪽 아래에 잠깐 표시됩니다
  try {
    const tag = document.createElement("div");
    tag.textContent = "🍿 팝콘 확장 v" + chrome.runtime.getManifest().version + " 연결됨";
    tag.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483647;background:#f5a300;color:#000;font:700 13px system-ui,sans-serif;padding:8px 12px;border-radius:10px";
    document.documentElement.appendChild(tag); setTimeout(() => tag.remove(), 15000);
  } catch (e) {}
  // 1) 확장 저장소(앱이 맡겨 둔 값) 2) 주소 뒤 #pcb= 값 — 둘 중 있는 것을 사용
  let data = null;
  try {
    const st = await chrome.storage.local.get("gmPending");
    const g = st.gmPending;
    if (g && g.n && Date.now() - (g.at || 0) < 5 * 60 * 1000) data = g;
    if (g) await chrome.storage.local.remove("gmPending");
  } catch (e) {}
  if (!data) {
    const m = /[#&]pcb=([^&]+)/.exec(location.hash || "");
    if (m) { try { data = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1]))))); } catch (e) { try { data = JSON.parse(decodeURIComponent(m[1])); } catch (e2) {} } }
  }
  if (!data || !data.n) return;
  try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
  const num = String(data.n), text = String(data.t || "");

  const bar = document.createElement("div");
  bar.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#f5a300;color:#000;font:700 15px/1.4 system-ui,sans-serif;padding:10px 14px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.3)";
  const say = (t) => { bar.textContent = t; if (!bar.isConnected) document.documentElement.appendChild(bar); };
  say("📱 팝콘 앱: 번호 " + num + " 입력하는 중…");
  const vis = (el) => !!el && el.offsetParent !== null && el.getBoundingClientRect().width > 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await wait(250); } return null; }
  function setVal(el, v) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    el.focus(); setter.call(el, v);
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: v }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function key(el, k, code) {
    for (const t of ["keydown", "keypress", "keyup"]) el.dispatchEvent(new KeyboardEvent(t, { key: k, code: k, keyCode: code, which: code, bubbles: true, cancelable: true }));
  }
  const findRecipient = () => {
    const c = [...document.querySelectorAll('mw-contact-chips-input input, mws-contact-chips-input input, input[aria-label], input[type="text"], input:not([type])')];
    return c.find(vis) || null;
  };
  const findCompose = () => [...document.querySelectorAll('mw-message-compose textarea, mws-message-compose textarea, textarea[aria-label], textarea, [contenteditable="true"][aria-label], [contenteditable="true"]')].find(vis) || null;

  (async function () {
    const inp = await until(findRecipient, 20000);
    if (!inp) return say("⚠️ 받는 사람 칸을 못 찾았어요. 번호 " + num + " 를 직접 입력하고 붙여넣기(Cmd/Ctrl+V) 하세요.");
    setVal(inp, num.replace(/[^0-9+]/g, ""));
    await wait(600);
    key(inp, "Enter", 13);
    await wait(900);
    // 번호 선택 목록이 뜬 경우: 첫 항목 선택
    const pick = [...document.querySelectorAll('[role="option"], mw-contact-selector-button, mws-contact-selector-button')].find(vis);
    if (pick) { try { pick.click(); } catch (e) {} await wait(700); }
    const box = await until(() => { const c = findCompose(); return c && c !== inp ? c : null; }, 8000);
    if (!box) return say("⚠️ 번호는 넣었어요. 글 칸에 붙여넣기(Cmd/Ctrl+V) 하세요. (글은 이미 복사돼 있어요)");
    if (box.tagName === "TEXTAREA") setVal(box, text);
    else { box.focus(); document.execCommand("insertText", false, text); }
    if (!data.s) { say("✅ 번호와 글을 넣었어요. 내용 확인 후 전송(▶)을 누르세요."); setTimeout(() => bar.remove(), 12000); return; }
    // 자동 전송: 3초 카운트다운 (이 줄을 클릭하면 취소)
    let cancel = false; bar.style.cursor = "pointer"; bar.onclick = () => { cancel = true; say("⛔ 자동 전송을 취소했어요. 직접 전송(▶)을 눌러 주세요."); setTimeout(() => bar.remove(), 8000); };
    for (let i = 3; i > 0 && !cancel; i--) { say("📤 " + i + "초 뒤 " + num + " 로 전송합니다 (취소: 이 줄 클릭)"); await wait(1000); }
    if (cancel) return;
    const btn = [...document.querySelectorAll('button[data-e2e-send-text-button], mw-message-send-button button, button[aria-label*="전송"], button[aria-label*="보내기"], button[aria-label*="Send"]')].find((b) => vis(b) && !b.disabled);
    if (btn) btn.click(); else { box.focus(); key(box, "Enter", 13); }
    await wait(1200);
    say("✅ 전송을 눌렀어요. 대화 창에서 보낸 글이 보이는지 확인하세요.");
    setTimeout(() => bar.remove(), 10000);
  })().catch(() => say("⚠️ 자동 입력이 안 됐어요. 번호 " + num + " + 붙여넣기(Cmd/Ctrl+V) 해 주세요."));
})();
