// 홈 대시보드: 인사 + 핵심 숫자 + 오늘 할일 + 최근 입고·변동 + 보충 필요 + 출퇴근 + 인수인계·공지
(function () {
  const { $, esc, fmt } = window.UI;
  const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const ago = (t) => { const s = (Date.now() - new Date(t)) / 1000; if (s < 60) return "방금"; if (s < 3600) return Math.floor(s / 60) + "분 전"; if (s < 86400) return Math.floor(s / 3600) + "시간 전"; return Math.floor(s / 86400) + "일 전"; };
  const go = (tab, sub) => { const t = document.querySelector(`.tab[data-tab="${tab}"]`); if (t) t.click(); if (sub) setTimeout(() => window.StockModule && window.StockModule.setSub && window.StockModule.setSub(sub), 60); };
  const empty = (t) => `<li class="hm-empty">${t}</li>`;

  const QUOTES = ["오늘 한 걸음이 내일의 큰 차이를 만듭니다.", "작은 친절 하나가 단골 한 명을 만듭니다.", "꾸준함은 재능을 이기는 가장 조용한 힘입니다.", "어제보다 조금만 더, 그걸로 충분합니다.", "시작이 반이라면, 오늘 이미 절반은 해냈습니다.", "손님의 \"또 올게요\"는 우리가 쌓은 신뢰의 이름입니다.", "급할수록 기본에 충실하면 길이 보입니다.", "힘든 날도 지나가고, 해낸 하루는 남습니다.", "좋은 하루는 좋은 마무리에서 완성됩니다.", "할 수 있다고 믿는 순간 절반은 이미 이루어집니다.", "정리된 매장은 정리된 마음에서 나옵니다.", "실수는 배움의 다른 이름입니다. 다시 한 번 가봅시다.", "오늘의 수고는 반드시 내일의 여유가 됩니다.", "작은 습관이 큰 매장을 만듭니다.", "웃는 얼굴은 가장 값싸고 가장 강력한 서비스입니다.", "한 번 더 확인하는 습관이 큰 사고를 막습니다.", "함께 일하면 무거운 짐도 가벼워집니다.", "포기하지 않는 사람에게 기회는 늦게라도 옵니다.", "오늘 할 일을 오늘 끝내면 내일이 가벼워집니다.", "지금 이 순간에 집중하는 것이 최고의 준비입니다.", "천천히 가도 멈추지만 않으면 닿습니다.", "감사하는 마음은 하루를 두 배로 길게 만듭니다.", "불평 한 번 줄이고 칭찬 한 번 늘려 봅시다.", "성공은 매일 반복한 작은 노력의 합입니다.", "어려운 일일수록 작게 쪼개면 쉬워집니다.", "잘 쉬는 것도 일의 일부입니다. 오늘도 충전하세요.", "내가 먼저 인사하면 하루가 먼저 밝아집니다.", "깨끗한 자리는 손님이 가장 먼저 알아봅니다.", "목표가 있는 사람은 피곤해도 방향을 잃지 않습니다.", "오늘의 나는 어제의 나보다 한 뼘 더 자랐습니다.", "기본을 지키는 것이 가장 어려운 일이고 가장 큰 경쟁력입니다.", "걱정은 줄이고 준비는 늘리면 두려움이 작아집니다.", "좋은 팀은 서로의 빈틈을 말없이 채워 줍니다.", "끝까지 해낸 일은 자신감이라는 선물을 남깁니다.", "바쁜 날일수록 한 호흡 쉬고 시작해 봅시다.", "작은 개선 하나가 매출 한 칸을 올립니다.", "어제의 실패는 오늘의 지름길이 됩니다.", "마음이 단단한 사람은 흔들려도 쓰러지지 않습니다.", "오늘 만난 모든 손님이 우리의 내일을 만듭니다.", "지치면 잠깐 멈추세요. 그래도 당신은 잘하고 있습니다.", "수고했다는 말 한마디가 하루의 피로를 덜어 줍니다.", "변화는 작은 시도에서 시작됩니다. 오늘 하나만 바꿔 봅시다.", "일은 몸으로, 성장은 마음으로 합니다.", "숫자 뒤에는 늘 사람이 있습니다. 사람을 먼저 생각합시다.", "꾸준히 쌓은 하루하루가 가장 든든한 자산입니다.", "할까 말까 망설여질 땐, 해보는 쪽이 늘 남는 장사입니다.", "완벽보다 완료, 그리고 조금씩 더 나아지기.", "오늘도 문을 여는 용기가 매장을 살아있게 합니다.", "당신이 지킨 시간만큼 매장은 단단해집니다.", "어두운 밤이 지나야 아침이 더 밝게 느껴집니다.", "천재는 1%의 영감과 99%의 노력으로 이루어진다. — 토머스 에디슨", "실수를 한 번도 해 보지 않은 사람은 새로운 것을 시도해 본 적이 없는 사람이다. — 알베르트 아인슈타인", "늘 갈망하고, 늘 우직하게 나아가라. — 스티브 잡스", "위대한 일을 하는 유일한 방법은 자신이 하는 일을 사랑하는 것이다. — 스티브 잡스", "시작하는 방법은 말을 멈추고 행동을 시작하는 것이다. — 월트 디즈니", "해내기 전까지는 언제나 불가능해 보이는 법이다. — 넬슨 만델라", "계단 전체를 볼 필요는 없다. 그저 첫 걸음을 내디뎌라. — 마틴 루터 킹", "할 수 있다고 믿든 할 수 없다고 믿든, 당신이 믿는 대로 될 것이다. — 헨리 포드", "나는 9천 번이 넘게 슛을 놓쳤고, 거의 300번의 경기에서 졌다. 그래서 나는 성공했다. — 마이클 조던", "비관주의자는 모든 기회에서 어려움을 보고, 낙관주의자는 모든 어려움에서 기회를 본다. — 윈스턴 처칠", "위험은 자신이 무엇을 하는지 모르는 데서 온다. — 워런 버핏", "평판을 쌓는 데는 20년이 걸리지만, 무너뜨리는 데는 5분이면 충분하다. — 워런 버핏", "성공을 축하하는 것도 좋지만, 실패에서 교훈을 얻는 것이 더 중요하다. — 빌 게이츠", "진짜 사장은 오직 한 명, 고객이다. 고객은 다른 곳에서 돈을 쓰는 것만으로 모두를 해고할 수 있다. — 샘 월턴", "나아가는 것이 느려도 괜찮다. 멈추지만 않으면 된다. — 공자", "천 리 길도 한 걸음부터 시작된다. — 노자", "공은 실제로 경기장 안에 서 있는 사람의 것이다. — 시어도어 루스벨트", "우리가 두려워해야 할 것은 두려움 그 자체뿐이다. — 프랭클린 루스벨트", "준비에 실패하는 것은 곧 실패를 준비하는 것이다. — 벤저민 프랭클린", "가진 것에 감사하면 더 많은 것을 갖게 된다. — 오프라 윈프리", "이봐, 해봤어? — 정주영", "마누라와 자식 빼고 다 바꿔라. — 이건희", "우리는 비전에는 고집스럽고, 세부 방법에는 유연하다. — 제프 베이조스", "하나의 문이 닫히면 다른 문이 열린다. — 알렉산더 그레이엄 벨", "훈련하는 매 순간이 싫었다. 하지만 말했다. 포기하지 마라, 지금 견디고 남은 인생을 챔피언으로 살아라. — 무하마드 알리", "나는 천천히 걷는 사람이지만, 뒤로 걷지는 않는다. — 에이브러햄 링컨", "미래를 예측하는 가장 좋은 방법은 미래를 만드는 것이다. — 피터 드러커", "오늘은 힘들고 내일은 더 힘들지만, 모레는 아름답다. — 마윈", "다시 실패하라. 더 나은 실패를 하라. — 사뮈엘 베케트", "혼자서는 할 수 있는 일이 적지만, 함께하면 많은 일을 할 수 있다. — 헬렌 켈러"];
  let lastQ = -1; window.__pickQuote = () => pickQuote();
  function pickQuote() { let i; do { i = Math.floor(Math.random() * QUOTES.length); } while (i === lastQ && QUOTES.length > 1); lastQ = i; const el = document.getElementById("hm-quote"); if (el) { const [t, a] = QUOTES[i].split(" — "); el.textContent = "“" + t + "”"; if (a) { const sp = document.createElement("span"); sp.className = "hm-qa"; sp.textContent = "— " + a; el.appendChild(sp); } } }
  async function handledIds() {
    const ids = new Set();
    try {
      const c = Store.client(), since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const [cjr, odr] = await Promise.all([
        c.from("cart_jobs").select("product_id,status,note").gte("updated_at", since).in("status", ["added", "failed", "skipped", "soldout", "review"]).limit(500),
        c.from("orders").select("product_id,amount,received_qty").eq("cancelled", false).eq("received", false).limit(1000),
      ]);
      (cjr.data || []).forEach((j) => { if (j.product_id && !(j.status === "skipped" && /중지/.test(j.note || ""))) ids.add(j.product_id); });
      (odr.data || []).forEach((o) => { if (o.product_id && Number(o.amount) > Number(o.received_qty || 0)) ids.add(o.product_id); });
    } catch (e) {}
    return ids;
  }
  async function renderHome() {
    const now = new Date(), h = now.getHours();
    if (!document.getElementById("hm-quote")) { const d = document.createElement("div"); d.id = "hm-quote"; d.className = "hm-quote"; $("#hm-date").after(d); pickQuote(); }
    $("#hm-hi").textContent = (h < 6 ? "늦은 시간까지 수고 많으세요 🌙" : h < 12 ? "좋은 아침입니다 ☀️" : h < 18 ? "오늘도 수고 많으세요 🍿" : "저녁 영업 화이팅 🌆");
    $("#hm-date").textContent = now.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "long" }) + " · " + (window.StoreName || "팝콘 PC CAFE 까치산점");
    try {
      const [prods, reps, att, hand, notice, moves, noticeAll, cashRows] = await Promise.all([
        Store.list("products", { order: "name", ascending: true }),
        Store.list("repairs", { order: "pc", ascending: true }),
        Store.list("attendance", { order: "at", ascending: false, limit: 200 }),
        Store.list("handovers", { order: "created_at", ascending: false, limit: 50 }),
        Store.list("notices", { order: "created_at", ascending: false, limit: 3 }),
        Store.list("stock_moves", { order: "at", ascending: false, limit: 8 }),
        Store.list("notices", { order: "created_at", ascending: false, limit: 20 }).catch(() => []),
        Store.list("cash_settlements", { order: "created_at", ascending: false, limit: 5 }).catch(() => []),
      ]);
      const pmap = new Map(prods.map((p) => [p.id, p]));
      // 부족 재고 화면과 같은 기준: 이미 주문해서 입고를 기다리는 품목, 최근 24시간 안에 자동 담기로 처리된 품목은 빼고 셉니다.
      const handled = await handledIds();
      const low = prods.filter((p) => Number(p.min_qty) > 0 && Number(p.qty) <= Number(p.min_qty) && !handled.has(p.id));
      const sd = window.StockData && window.StockData.get ? window.StockData.get() : null, known = !!(sd && sd.ordersLoaded);   // 주문 기록은 재고 화면에서 불러온 뒤에만 센다
      const open = known ? sd.orders.filter((o) => !o.received && !o.cancelled) : [];
      const unpaid = open.filter((o) => !o.paid), waiting = open.filter((o) => o.paid);
      const today = att.filter((a) => new Date(a.at) >= startOfToday());
      const inCount = today.filter((a) => a.type === "in").length;
      const openHand = hand.filter((h2) => !h2.done && !h2.deleted_at), urgent = openHand.filter((h2) => h2.urgent);
      const noLink = prods.filter((p) => !p.link).length;

      // 상단 요약 칩
      $("#hm-chips").innerHTML = [
        low.length ? `<span class="hm-chip warn">부족 ${low.length}</span>` : `<span class="hm-chip ok">재고 양호</span>`,
        unpaid.length ? `<span class="hm-chip">결제 대기 ${unpaid.length}</span>` : "",
        waiting.length ? `<span class="hm-chip">입고 대기 ${waiting.length}</span>` : "",
        urgent.length ? `<span class="hm-chip bad">긴급 ${urgent.length}</span>` : "",
      ].join("");

      // 오늘 할일 (우선순위 순)
      const todos = [];
      if (urgent.length) todos.push(["bad", "🔴", `긴급 인수인계 ${urgent.length}건을 확인하세요`, urgent.slice(0, 2).map((x) => x.title).join(", "), "settle"]);
      if (low.length) todos.push(["warn", "🛒", `부족한 재고 ${low.length}개를 주문하세요`, low.slice(0, 3).map((p) => p.name).join(", ") + (low.length > 3 ? " 외" : ""), "stock", "low"]);
      if (unpaid.length) todos.push(["warn", "💳", `결제 전 발주 ${unpaid.length}건이 있어요`, unpaid.slice(0, 3).map((o) => (pmap.get(o.product_id) || {}).name || "상품").join(", "), "stock", "unpaid"]);
      if (waiting.length) todos.push(["blue", "🚚", `입고 대기 ${waiting.length}건 — 도착하면 입고 확인`, waiting.slice(0, 3).map((o) => (pmap.get(o.product_id) || {}).name || "상품").join(", "), "stock", "paid"]);
      if (reps.length) todos.push(["bad", "🖥️", `고장 PC ${reps.length}대 수리 상태 확인`, reps.slice(0, 3).map((r) => r.pc + "번").join(", "), "repair"]);
      if (openHand.length - urgent.length > 0) todos.push(["blue", "📝", `인수인계 ${openHand.length - urgent.length}건이 남아 있어요`, "", "settle"]);
      if (!inCount) todos.push(["blue", "🕒", "아직 오늘 출근 기록이 없어요", "", "attendance"]);
      if (noLink) todos.push(["gray", "🔗", `링크가 없는 상품 ${noLink}개 (자동 담기 불가)`, "", "stock", "manage"]);
      $("#hm-todo-n").textContent = todos.length ? `${todos.length}가지` : "";
      $("#hm-todo").innerHTML = todos.length
        ? todos.map(([tone, ico, t, d, tab, sub]) => `<div class="hm-todo-item ${tone}" data-go="${tab}"${sub ? ` data-sub="${sub}"` : ""}><span class="hm-dot">${ico}</span><div><b>${esc(t)}</b>${d ? `<div class="muted">${esc(d)}</div>` : ""}</div><span class="hm-go">›</span></div>`).join("")
        : '<div class="hm-allclear">🎉 오늘 해야 할 일이 없어요. 깔끔합니다!</div>';

      // 최근 입고·재고 변동
      $("#hm-moves").innerHTML = moves.length
        ? moves.map((m) => `<li><span class="hm-delta ${m.delta > 0 ? "up" : "down"}">${m.delta > 0 ? "▲ +" : "▼ "}${m.delta}</span><span class="hm-mv"><b>${esc(m.product_name || (pmap.get(m.product_id) || {}).name || "")}</b><span class="muted">${esc(m.reason || "")} · 재고 ${m.qty_after}</span></span><span class="muted hm-time">${ago(m.at)}</span></li>`).join("")
        : empty("아직 재고 변동 기록이 없습니다.");

      // 재고 보충 필요: 업체별
      const by = {};
      low.forEach((p) => { (by[p.vendor || "미지정"] = by[p.vendor || "미지정"] || []).push(p); });
      $("#hm-low").innerHTML = low.length
        ? Object.entries(by).map(([v, a]) => `<div class="hm-vg"><div class="hm-vh"><b>${esc(v)}</b><span class="hm-badge">${a.length}</span></div>${a.slice(0, 4).map((p) => `<div class="hm-li"><span>${esc(p.name)}</span><span class="muted">${p.qty}/${p.min_qty}${esc(p.unit || "")}</span></div>`).join("")}${a.length > 4 ? `<div class="muted">외 ${a.length - 4}개</div>` : ""}</div>`).join("")
        : '<div class="hm-allclear">👍 부족한 품목이 없습니다.</div>';

      // 오늘 출퇴근: 이름 | 출근 | 퇴근 | 근무시간 (출근·퇴근 기록을 짝지어 한 줄로)
      const t0 = startOfToday().getTime(), openS = {}, sess = [];
      att.slice().sort((x, y) => new Date(x.at) - new Date(y.at)).forEach((a) => {
        if (a.type === "in") { const o = { w: a.worker, i: a.at, o: null }; openS[a.worker] = o; sess.push(o); }
        else { const o = openS[a.worker]; if (o && !o.o) { o.o = a.at; delete openS[a.worker]; } else sess.push({ w: a.worker, i: null, o: a.at }); }
      });
      const hm = (t) => { const d = new Date(t), same = d.getTime() >= t0; const x = d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false }); return same ? x : `${d.getMonth() + 1}/${d.getDate()} ${x}`; };
      const dur = (x, y) => { const m = Math.max(0, Math.round((new Date(y) - new Date(x)) / 60000)); return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? " " + (m % 60) + "분" : ""}` : `${m}분`; };
      const rowsA = sess.filter((x) => (x.i && new Date(x.i) >= t0) || (x.o && new Date(x.o) >= t0) || (!x.o && x.i && new Date(x.i) >= t0 - 864e5)).reverse();
      $("#hm-att").innerHTML = rowsA.length
        ? rowsA.slice(0, 8).map((x) => `<li class="hm-at"><b class="hm-atn">${esc(x.w)}</b><span class="hm-atv"><span><em>출근:</em> ${x.i ? hm(x.i) : "-"}</span><span><em>퇴근:</em> ${x.o ? hm(x.o) : "-"}</span><span><em>근무시간:</em> ${x.i && x.o ? dur(x.i, x.o) : x.i ? '<span class="wk-pill sm">● 근무중</span>' : "-"}</span></span></li>`).join("")
        : empty("오늘 기록이 없습니다.");

      // 위쪽 칸(타일): 내용을 만들어 HomeTiles 에 넘기면 배치·빈칸·메뉴 고르기는 hometiles.js 가 맡는다
      const T = {}, money = (v) => Number(v || 0).toLocaleString("ko-KR");
      const mk = (key, ico, n, unit, label, tone, go, sub, extra, cls) => (T[key] = { go, sub, tone, html: `<span class="hm-ico">${ico}</span><div class="hm-tb"><div class="hm-n ${cls || ""}">${n}<small>${unit}</small></div><div class="hm-l">${label}</div>${extra || ""}</div>` });
      const btn = (key, ico, label, go, sub) => (T[key] = { go, sub, tone: "btn", html: `<span class="hm-ico">${ico}</span><div class="hm-tb"><div class="hm-n hm-nb">${label}</div></div>` });
      const list3 = (a) => (a.length ? `<div class="hm-tl">${a.slice(0, 3).map((x) => `<div>· ${esc(x)}</div>`).join("")}</div>` : "");
      const lastCash = (cashRows || []).find((c) => !c.voided);
      if (lastCash) {
        const df = Number(lastCash.difference || 0), tm = new Date(lastCash.created_at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
        mk("cash", "💰", money(lastCash.counter_total), "원", `시재 정산 · ${tm} 기준`, "blue", "settle", "", `<div class="hm-df ${df > 0 ? "red" : df < 0 ? "blue" : ""}">오차 ${df > 0 ? "+" : ""}${money(df)}원</div>`, "hm-ns");
      } else mk("cash", "💰", "–", "눌러서 입력", "시재 정산", "blue", "settle");
      mk("notice", "📢", noticeAll.length, "건", "공지사항", "warn", "notice", "", list3(noticeAll.map((n) => n.title)));
      const working = sess.filter((x) => x.i && !x.o && new Date(x.i) >= t0 - 864e5).map((x) => x.w);
      mk("att", "🟢", inCount, "건", "오늘 출근", "green", "attendance", "", working.length ? `<div class="hm-who"><span class="hm-wl">현재 근무자</span><span class="hm-wn">${esc(working.join(", "))}</span></div>` : `<div class="hm-who none">현재 근무자 없음</div>`);
      T.att.html = `<span class="hm-ico">🟢</span><div class="hm-tb"><div class="hm-n"><span class="a-pc">${inCount}<small>건</small></span><span class="a-m">출퇴근관리</span></div><div class="hm-l"><span class="a-pc">오늘 출근</span><span class="a-m">${working.length ? `현재 ${working.length}명 근무중` : "현재 근무자 없음"}</span></div>${working.length ? `<div class="hm-who"><span class="hm-wl a-pc">현재 근무자</span><span class="hm-wn">${esc(working.join(", "))}</span></div>` : `<div class="hm-who none a-pc">현재 근무자 없음</div>`}</div>`;
      mk("repair", "🖥️", reps.length, "대", "고장 중 PC", reps.length ? "bad" : "ok", "repair", "", list3(reps.map((r) => `${r.pc}번 · ${r.description || "고장"}`)));
      mk("low", "⚠️", low.length, "개", "부족 재고", low.length ? "warn" : "ok", "stock", "low", list3(low.map((p) => `${p.name} ${p.qty}/${p.min_qty}`)));
      btn("audit", "📋", "재고조사", "stock", "audit");
      btn("order", "🛒", "주문하기", "order");
      btn("recv", "🚚", "입고확인", "stock", "paid");
      window.HomeTiles && window.HomeTiles.render(T);

      const rows = [
        ...reps.map((r) => `<li class="hm-link" data-go="repair" data-focus="${esc(r.pc + "번")}|${esc(String(r.pc))}"><span class="hm-delta down">고장</span><span class="hm-mv"><b>${r.pc}번 PC</b><span class="muted">${esc(r.description || "")}</span></span></li>`),
        ...openHand.slice(0, 4).map((x) => `<li class="hm-link" data-go="settle" data-focus="${esc(x.title)}"><span class="hm-delta ${x.urgent ? "down" : "up"}">${x.urgent ? "긴급" : "인수"}</span><span class="hm-mv"><b>${esc(x.title)}</b>${x.assignee ? `<span class="muted">${esc(x.assignee)}</span>` : ""}</span></li>`),
        ...notice.map((n) => `<li class="hm-link" data-go="notice" data-focus="${esc(n.title)}"><span class="hm-delta up">공지</span><span class="hm-mv"><b>${esc(n.title)}</b></span></li>`),
      ];
      $("#hm-notice").innerHTML = rows.join("") || empty("인수인계와 공지가 없습니다.");
    } catch (e) {
      $("#hm-todo").innerHTML = `<div class="hm-allclear">불러오기 실패: ${esc(e.message)}</div>`;
    }
  }

  // 바로가기: [data-go]가 있는 모든 요소 (+ data-sub)
  // 눌린 글로 이동: 해당 탭을 연 뒤, 글 제목이 보이는 곳으로 스크롤하고 잠깐 강조합니다
  function focusText(tab, texts) {
    const root = document.getElementById("view-" + tab); if (!root) return false;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n, hit = null;
    while ((n = w.nextNode())) { const t = n.nodeValue; if (t && t.trim() && texts.some((x) => x && t.includes(x))) { const el = n.parentElement; if (el && el.offsetParent !== null) { hit = el; break; } } }
    if (!hit) return false;
    const box = hit.closest("li, tr, .card, article, details") || hit;
    if (box.tagName === "DETAILS") box.open = true;
    box.scrollIntoView({ behavior: "smooth", block: "center" }); box.classList.add("hm-flash"); setTimeout(() => box.classList.remove("hm-flash"), 2600);
    return true;
  }
  document.getElementById("view-home").addEventListener("click", (e) => {
    const el = e.target.closest("[data-go]"); if (!el) return;
    go(el.dataset.go, el.dataset.sub);
    if (el.dataset.focus) { const tx = el.dataset.focus.split("|"), tab = el.dataset.go; let tries = 0; const tm = setInterval(() => { if (focusText(tab, tx) || ++tries > 8) clearInterval(tm); }, 350); }
  });

  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); renderHome(); };
  window.HomeModule = { render: renderHome };
})();

;(function () { const v = document.getElementById("view-home"); if (!v) return; let was = v.classList.contains("is-active"); new MutationObserver(() => { const now = v.classList.contains("is-active"); if (now && !was) window.__pickQuote && window.__pickQuote(); was = now; }).observe(v, { attributes: true, attributeFilter: ["class"] }); document.addEventListener("visibilitychange", () => { if (!document.hidden && v.classList.contains("is-active")) window.__pickQuote && window.__pickQuote(); }); })();
