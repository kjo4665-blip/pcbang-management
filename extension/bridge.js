// 재고 앱 페이지 ↔ 확장 프로그램 연결 (앱이 보낸 '담기 시작' 요청을 백그라운드로 전달)
(function () {
  const post = (m) => window.postMessage(Object.assign({ src: "pcb-ext" }, m), location.origin);
  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };
  const ver = () => { try { return chrome.runtime.getManifest().version; } catch (e) { return null; } };
  const stale = () => post({ type: "error", note: "확장 프로그램이 업데이트됐습니다. 이 페이지를 새로고침(F5) 해주세요." });
  const sendProfile = () => { try { chrome.storage.local.get("profileName", (r) => post({ type: "profile", name: (r && r.profileName) || "" })); } catch (e) {} };
  if (alive()) { post({ type: "ready", version: ver() }); sendProfile(); }
  try { chrome.storage.onChanged.addListener((c) => { if (c.profileName) sendProfile(); }); } catch (e) {}
  window.addEventListener("message", (e) => {
    if (e.source !== window || e.origin !== location.origin || !e.data || e.data.src !== "pcb-app") return;
    if (!alive()) return stale();
    if (e.data.type === "ping") { post({ type: "ready", version: ver() }); return sendProfile(); }
    if (["cart-start", "cart-stop", "session", "reload-ext", "price-start", "price-stop", "order-start", "raise-chat", "guard-on", "guard-off", "chatwin-check", "gm-stash", "img-fetch", "link-info", "cph-start", "cph-stop"].includes(e.data.type)) {
      try { chrome.runtime.sendMessage(e.data).catch(stale); } catch (err) { stale(); }
    }
  });
  try { chrome.runtime.onMessage.addListener((m) => { if (m && m.pcb) post(m.pcb); }); } catch (e) {}
})();
