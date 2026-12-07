// 홈 대시보드: 인사 + 핵심 숫자 + 오늘 할일 + 최근 입고·변동 + 보충 필요 + 출퇴근 + 인수인계·공지
(function () {
  const { $, esc, fmt } = window.UI;
  const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const ago = (t) => { const s = (Date.now() - new Date(t)) / 1000; if (s < 60) return "방금"; if (s < 3600) return Math.floor(s / 60) + "분 전"; if (s < 86400) return Math.floor(s / 3600) + "시간 전"; return Math.floor(s / 86400) + "일 전"; };
  const go = (tab, sub) => { const t = document.querySelector(`.tab[data-tab="${tab}"]`); if (t) t.click(); if (sub) setTimeout(() => window.StockModule && window.StockModule.setSub && window.StockModule.setSub(sub), 60); };
  const empty = (t) => `<li class="hm-empty">${t}</li>`;

  async function renderHome() {
    const now = new Date(), h = now.getHours();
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
      const low = prods.filter((p) => Number(p.min_qty) > 0 && Number(p.qty) <= Number(p.min_qty));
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
      mk("att", "🟢", inCount, "건", "오늘 출근", "green", "attendance", "", working.length ? `<div class="hm-who">현재 근무자 · ${esc(working.join(", "))}</div>` : `<div class="hm-who none">현재 근무자 없음</div>`);
      mk("repair", "🖥️", reps.length, "대", "고장 중 PC", reps.length ? "bad" : "ok", "repair", "", list3(reps.map((r) => `${r.pc}번 · ${r.description || "고장"}`)));
      mk("low", "⚠️", low.length, "개", "부족 재고", low.length ? "warn" : "ok", "stock", "low", list3(low.map((p) => `${p.name} ${p.qty}/${p.min_qty}`)));
      btn("audit", "📋", "재고조사", "stock", "audit");
      btn("order", "🛒", "주문하기", "order");
      btn("recv", "🚚", "입고확인", "stock", "paid");
      window.HomeTiles && window.HomeTiles.render(T);

      const rows = [
        ...reps.map((r) => `<li><span class="hm-delta down">고장</span><span class="hm-mv"><b>${r.pc}번 PC</b><span class="muted">${esc(r.description || "")}</span></span></li>`),
        ...openHand.slice(0, 4).map((x) => `<li><span class="hm-delta ${x.urgent ? "down" : "up"}">${x.urgent ? "긴급" : "인수"}</span><span class="hm-mv"><b>${esc(x.title)}</b>${x.assignee ? `<span class="muted">${esc(x.assignee)}</span>` : ""}</span></li>`),
        ...notice.map((n) => `<li><span class="hm-delta up">공지</span><span class="hm-mv"><b>${esc(n.title)}</b></span></li>`),
      ];
      $("#hm-notice").innerHTML = rows.join("") || empty("인수인계와 공지가 없습니다.");
    } catch (e) {
      $("#hm-todo").innerHTML = `<div class="hm-allclear">불러오기 실패: ${esc(e.message)}</div>`;
    }
  }

  // 바로가기: [data-go]가 있는 모든 요소 (+ data-sub)
  document.getElementById("view-home").addEventListener("click", (e) => { const el = e.target.closest("[data-go]"); if (el) go(el.dataset.go, el.dataset.sub); });

  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); renderHome(); };
  window.HomeModule = { render: renderHome };
})();
