// 💓 맥미니 크롬 연결 표시: 확장 프로그램이 30초마다 남기는 "살아 있어요" 시각(ext_heartbeat)을 보고
//    평소엔 작은 초록 칩, 응답이 끊기면 빨간 띠로 알려 줍니다. (자동 담기는 맥미니 크롬이 해요)
(function () {
  const sb = () => window.Store && window.Store.client && window.Store.client();
  const ago = (ms) => { const m = Math.floor(ms / 60000); return m < 1 ? "방금" : m < 60 ? m + "분 전" : Math.floor(m / 60) + "시간 " + (m % 60) + "분 전"; };
  let last = null, busy = false;
  function paint(state, text) {
    let el = document.getElementById("ext-hb");
    if (!state) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "ext-hb"; document.body.appendChild(el); }
    el.className = "hb-" + state; el.textContent = text;
  }
  async function tick() {
    if (busy || document.hidden) return; busy = true;
    try {
      const c = sb(); if (!c) return;
      const { data: ses } = await c.auth.getSession(); if (!ses || !ses.session) { paint(null); return; }
      const { data: hb, error } = await c.from("ext_heartbeat").select("seen_at,ver,profile").maybeSingle();
      if (error || !hb) { paint(null); return; }   // 아직 새 확장이 기록을 남기기 전이면 표시하지 않음
      const age = Date.now() - new Date(hb.seen_at).getTime();
      let waiting = 0;
      if (age > 120000) { const { data: q } = await c.from("cart_jobs").select("id").eq("status", "pending").limit(1); waiting = (q || []).length; }
      if (age <= 120000) paint("ok", "● 구매내역 연결됨");
      else if (waiting || age > 600000) paint("bad", `⚠️ 구매내역 연결이 응답이 없어요${waiting ? " — 대기 중인 담기가 있어요" : ""}. 가져오는 컴퓨터가 켜져 있고 크롬이 열려 있는지 확인해 주세요. (마지막 응답 ${ago(age)})`);
      else paint("warn", `구매내역 마지막 응답 ${ago(age)}`);
    } catch (e) { paint(null); } finally { busy = false; }
  }
  window.addEventListener("load", () => { setTimeout(tick, 4000); setInterval(tick, 30000); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  window.addEventListener("pcb-cart-change", () => setTimeout(tick, 1500));
})();
