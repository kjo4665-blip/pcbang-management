// 카운터 PC 의 앱 창 지킴이: 카운터 PC 에서는 앱 창이 X 로 닫히면 크롬 확장 프로그램이 바로 다시 엽니다.
// 끄려면 「관리자 모드」(비밀번호)를 켜세요 — 관리자 모드가 켜져 있는 동안은 지킴이가 쉬고, 그동안 창을 닫을 수 있어요.
// 닫기 전 확인창(나가시겠습니까?)도 함께 띄웁니다 (크롬 규칙상 창 안을 한 번 클릭한 뒤부터 뜹니다).
(function () {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) return;
  if (/[?&]chatwin=1/.test(location.search)) return;   // 채팅창은 chat.js 가 따로 지킴
  const adminOn = () => { try { return Date.now() < (Number(sessionStorage.getItem("pcbang.pcadmin.until")) || 0); } catch (e) { return false; } };
  let on = false;
  const isCounter = () => !!(window.ChatModule && window.ChatModule.isCounter && window.ChatModule.isCounter());
  const post = (t) => { try { window.postMessage({ src: "pcb-app", type: t, kind: "app" }, location.origin); } catch (e) {} };
  function tick() {
    const want = isCounter() && !adminOn() && /\brole-(owner|master|staff)\b/.test(document.body.className);
    if (want) post("guard-on"); else if (on) post("guard-off");
    on = want;
  }
  window.addEventListener("beforeunload", (e) => { if (on && !adminOn()) { e.preventDefault(); e.returnValue = ""; } });
  document.addEventListener("click", () => setTimeout(tick, 700), true);
  setInterval(tick, 20000); setTimeout(tick, 4000);
})();
