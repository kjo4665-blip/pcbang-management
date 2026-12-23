// 확장 프로그램 자동 업데이트: 폴더의 새 파일(버전 EXPECTED)이 있는데 크롬이 옛 버전이면, 앱이 확장에게 "다시 불러와"라고 요청합니다.
(function () {
  const EXPECTED = "1.9.36";
  const newer = (a, b) => { const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return true; };   // a >= b
  const K = "pcb_ext_reload_at";
  function banner(t) {
    let b = document.getElementById("ext-banner");
    if (!b) { b = document.createElement("div"); b.id = "ext-banner"; b.style.cssText = "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#2b2f3a;color:#fff;padding:12px 18px;border-radius:14px;z-index:9999;font-size:14px;box-shadow:0 6px 20px rgba(0,0,0,.3);max-width:92vw"; document.body.appendChild(b); }
    b.textContent = t;
  }
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.src !== "pcb-ext" || e.data.type !== "ready") return;
    const v = e.data.version; if (!v || newer(v, EXPECTED)) return;   // 같거나 더 새 버전이면 안내하지 않음
    let last = 0; try { last = Number(sessionStorage.getItem(K) || 0); } catch (x) {}
    if (Date.now() - last < 60000) return banner(`확장 프로그램이 ${v}이고 최신은 ${EXPECTED}입니다. chrome://extensions 에서 🔄를 한 번만 눌러 주세요. (이후엔 자동)`);
    try { sessionStorage.setItem(K, String(Date.now())); } catch (x) {}
    banner(`확장 프로그램을 ${EXPECTED}로 업데이트하는 중…`);
    window.postMessage({ src: "pcb-app", type: "reload-ext" }, location.origin);
    setTimeout(() => location.reload(), 2500);
  });
})();
