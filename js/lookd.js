// 스타일 D 홈: 시재 큰 카드 · 요약 칩 · 오늘 할일 · 큰 버튼. 숫자는 home.js 가 계산한 것(window.HomeData)을 그대로 씁니다.
(function () {
  const view = document.getElementById("view-home"); if (!view) return;
  const { esc } = window.UI;
  const on = () => document.body.dataset.skin === "d";
  const svg = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const I = {
    list: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9zM8.5 11h7M8.5 15h5"/>',
    chat: '<path d="M6 4h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-6l-5 4v-4H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cart: '<path d="M3 4h2l2.4 11h10.2L20 8H6"/><circle cx="9.5" cy="19" r="1.3"/><circle cx="16.5" cy="19" r="1.3"/>',
    link: '<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.7-5.7l-1.6 1.6"/><path d="M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.7 5.7l1.6-1.6"/>',
  };
  const TODO_ICON = { "🛒": I.cart, "🕒": I.clock, "🔗": I.link };   // 할 일 앞 그림은 다른 곳처럼 선 아이콘으로
  const won = (v) => Number(v || 0).toLocaleString("ko-KR");
  let box = null;
  const chip = (label, n, go, sub, first) => `<button type="button" class="ld-chip${first ? " f" : ""}" data-go="${go}"${sub ? ` data-sub="${sub}"` : ""}>${label}<b>${n}</b></button>`;
  function hero(d) {
    const c = document.querySelector('#hm-tiles [data-key="cash"]') ? d.cash : null;   // 시재 칸을 화면에서 뺀 곳에서는 금액을 보이지 않습니다
    const ok = Math.max(0, d.total - d.low), pct = d.total ? Math.round((ok / d.total) * 100) : 100;
    const bar = `<span class="ld-pace"><span>재고 ${d.total}개 중 정상 ${ok}개<u>${d.low ? `▲ 부족 ${d.low}개` : "부족 없음"}</u></span><span class="ld-trk"><i style="width:100%"></i>${d.low ? `<em style="left:${pct}%"></em>` : ""}</span><span class="ld-s">${d.low ? "빨간 선 오른쪽 = 부족 재고" : ""}<span>정상 ${pct}%</span></span></span>`;
    if (!c) return `<button type="button" class="ld-hero" data-go="stock" data-sub="low"><span class="ld-lb"><span>부족 재고</span></span><span class="ld-num">${d.low}<s>개</s></span>${bar}</button>`;
    const df = Number(c.difference || 0), tm = new Date(c.created_at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
    return `<button type="button" class="ld-hero" data-go="settle"><span class="ld-lb"><span>현재 시재 · ${tm} 기준</span><span class="ld-cnt">오차 ${df > 0 ? "+" : ""}${won(df)}</span></span><span class="ld-num">${won(c.counter_total)}<s>원</s></span>${bar}</button>`;
  }
  function paint() {
    const d = window.HomeData;
    if (!on() || !d) { if (box) { box.remove(); box = null; } return; }
    if (!box) {
      box = document.createElement("div"); box.className = "ld-home"; view.prepend(box);
    }
    const day = new Date().toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
    box.innerHTML = hero(d) + `<div class="ld-sheet"><div class="ld-chips">${chip("근무", d.working + "명", "attendance", "", true)}${d.waiting === null ? "" : chip("입고대기", d.waiting, "stock", "paid")}${chip("공지", d.notices, "notice")}${chip("고장PC", d.repairs, "repair")}</div>
      <div class="ld-dh"><span>오늘 · ${day}</span><span>${d.todos.length ? `할 일 ${d.todos.length}가지` : ""}</span></div>${d.todos.length ? d.todos.map(([, ico, t, desc, tab, sub]) => `<button type="button" class="ld-it" data-go="${tab}"${sub ? ` data-sub="${sub}"` : ""}><span class="ld-ic">${TODO_ICON[ico] ? svg(TODO_ICON[ico]) : ico}</span><span class="ld-tx"><b>${esc(t)}</b>${desc ? `<small>${esc(desc)}</small>` : ""}</span><span class="ld-go">›</span></button>`).join("") : '<p class="muted">오늘 해야 할 일이 없어요.</p>'}</div>
      <div class="ld-fab"><button type="button" class="m" data-ld="audit">${svg(I.list)}재고조사 시작</button><button type="button" class="q" data-ld="chat" title="채팅" aria-label="채팅">${svg(I.chat)}<span>채팅</span></button><button type="button" class="q" data-go="attendance" title="출퇴근" aria-label="출퇴근">${svg(I.clock)}<span>출퇴근</span></button></div>`;
  }
  view.addEventListener("click", (e) => {   // data-go 는 home.js 가 처리합니다
    const b = e.target.closest("[data-ld]"); if (!b) return;
    if (b.dataset.ld === "chat") { const f = document.getElementById("chat-fab"); if (f && !f.hidden) f.click(); else location.hash = "chat"; return; }
    const t = document.querySelector('.tab[data-tab="stock"]'); if (t) t.click();
    setTimeout(() => { window.StockModule && window.StockModule.setSub && window.StockModule.setSub("audit"); setTimeout(() => { const s = document.getElementById("btn-mcount"); if (s && s.offsetParent) s.click(); }, 250); }, 60);
  });
  window.addEventListener("homedata", paint);
  window.addEventListener("skinchange", paint);
  const tiles = document.getElementById("hm-tiles");
  if (tiles) new MutationObserver(() => { if (on()) paint(); }).observe(tiles, { childList: true });
  paint();
})();
