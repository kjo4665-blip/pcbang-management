// 📱 폰에서는 새 창(새 탭) 대신 지금 화면에서 바로 엽니다: 상품 링크, 채팅 링크·사진 등. 뒤로 가기로 앱에 돌아옵니다.
// (주문내역 확인 창·수동 담기 창은 각 파일에서 폰일 때 화면 안 창으로 띄웁니다. PC는 지금처럼 새 창 그대로)
(function () {
  const MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  window.IS_MOBILE = MOBILE;
  if (!MOBILE) return;
  // 링크로 잠깐 나갔다 돌아온 것은 "앱을 새로 연 것"으로 보지 않도록 표시 (첫 화면으로 튀지 않게 — starttab.js 참고)
  const markOut = () => { try { sessionStorage.setItem("pcb_nav_out", String(Date.now())); } catch (e) {} };
  window.__pcbMarkOut = markOut;
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[target="_blank"]');
    if (!a || !a.href || /^javascript:/i.test(a.href)) return;
    e.preventDefault(); markOut(); location.href = a.href;
  }, true);
  const open0 = window.open.bind(window);
  let going = false;
  window.open = function (url, name, feat) {
    if (url && typeof url === "string" && !/^about:blank$/i.test(url)) {
      if (!going) { going = true; markOut(); setTimeout(() => { going = false; }, 1500); location.href = url; }
      return null;
    }
    return open0(url, name, feat);
  };
})();
