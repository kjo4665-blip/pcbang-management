// 재고 앱 페이지 ↔ 확장 프로그램 연결 (앱이 보낸 '담기 시작' 요청을 백그라운드로 전달)
(function () {
  const post = (m) => window.postMessage(Object.assign({ src: "pcb-ext" }, m), location.origin);
  post({ type: "ready", version: chrome.runtime.getManifest().version });
  window.addEventListener("message", (e) => {
    if (e.source !== window || e.origin !== location.origin || !e.data || e.data.src !== "pcb-app") return;
    if (e.data.type === "ping") return post({ type: "ready", version: chrome.runtime.getManifest().version });
    if (["cart-start", "cart-stop", "session"].includes(e.data.type)) {
      chrome.runtime.sendMessage(e.data).catch(() => post({ type: "error", note: "확장 프로그램에 연결하지 못했습니다. 새로고침 후 다시 시도하세요." }));
    }
  });
  chrome.runtime.onMessage.addListener((m) => { if (m && m.pcb) post(m.pcb); });
})();
