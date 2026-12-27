// 📥 입고 기록: 재고 > 「입고 기록」 탭. 주(월~일) 단위로 넘기며, 날짜별로 입고된 품목 이름을 보여줍니다.
// 기준: 재고 변동 기록(stock_moves) 중 사유가 "입고" 인 것 (입고 확인을 눌러 재고에 반영한 기록).
(function () {
  const root = document.getElementById("sv-ipgorec");
  if (!root) return;
  const esc = (s) => window.Common.esc(s);
  const DAY = ["일", "월", "화", "수", "목", "금", "토"];
  let off = 0, busy = 0;   // off: 0 = 이번 주, -1 = 지난주 …
  const mondayOf = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const md = (d) => (d.getMonth() + 1) + "월 " + d.getDate() + "일";

  async function render() {
    const mon = addD(mondayOf(new Date()), off * 7), end = addD(mon, 7), today = ymd(new Date()), my = ++busy;
    root.innerHTML = `<div class="ir-wk"><button class="ir-nb" data-w="-1" aria-label="지난주">◀</button><div class="ir-rng">${md(mon)} ~ ${md(addD(mon, 6))}${off === 0 ? " <small>이번 주</small>" : ""}</div><button class="ir-nb" data-w="1" aria-label="다음 주"${off >= 0 ? " disabled" : ""}>▶</button>${off === 0 ? "" : '<button class="ir-now" data-w="0">이번 주로</button>'}<div class="ir-sum" id="ir-sum"></div></div><div class="ir-days" id="ir-days"><p class="muted">불러오는 중…</p></div>`;
    let rows = [];
    try {
      const { data, error } = await window.Store.client().from("stock_moves").select("product_name,at").eq("reason", "입고").gte("at", mon.toISOString()).lt("at", end.toISOString()).order("at", { ascending: true }).limit(3000);
      if (error) throw error; rows = data || [];
    } catch (e) { if (my === busy) root.querySelector("#ir-days").innerHTML = `<p class="muted">불러오기 실패: ${esc(e.message || e)}</p>`; return; }
    if (my !== busy) return;
    const by = new Map(); rows.forEach((r) => { const k = ymd(new Date(r.at)), s = by.get(k) || new Set(); s.add(String(r.product_name || "").trim() || "(이름 없음)"); by.set(k, s); });
    let days = 0, all = new Set();
    const cards = [];
    for (let i = 6; i >= 0; i--) {
      const d = addD(mon, i), k = ymd(d), names = [...(by.get(k) || [])];
      if (names.length) { days++; names.forEach((n) => all.add(n)); }
      cards.push(`<div class="ir-day${names.length ? "" : " empty"}"><div class="ir-dh"><b>${md(d)} (${DAY[d.getDay()]})</b>${k === today ? '<span class="ir-today">오늘</span>' : ""}<div class="ir-n">${names.length}개</div></div>${names.length ? `<div class="ir-it">${names.map((n) => `<i>${esc(n)}</i>`).join("")}</div>` : '<div class="ir-none">입고된 품목이 없어요</div>'}</div>`);
    }
    root.querySelector("#ir-sum").textContent = (off === 0 ? "이번 주" : "이 주") + " 입고 " + days + "일 · 품목 " + all.size + "개";
    root.querySelector("#ir-days").innerHTML = cards.join("");
  }
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-w]"); if (!b || b.disabled) return;
    const w = Number(b.dataset.w); off = w === 0 ? 0 : Math.min(0, off + w); render();
  });
  const st = document.createElement("style");
  st.textContent = `#sv-ipgorec .ir-wk{display:flex;align-items:center;gap:10px;margin:4px 0 14px;flex-wrap:wrap}
#sv-ipgorec .ir-nb{width:42px;height:42px;border-radius:13px;border:1px solid #e6e6e6;background:#fff;font-size:18px;font-weight:900;cursor:pointer}#sv-ipgorec .ir-nb:disabled{opacity:.35;cursor:default}
#sv-ipgorec .ir-rng{height:42px;display:flex;align-items:center;gap:8px;font-size:19px;font-weight:900;padding:0 6px}#sv-ipgorec .ir-rng small{font-size:12px;color:#888;font-weight:700}
#sv-ipgorec .ir-now{height:42px;border-radius:13px;border:0;background:#222;color:#FCD535;font-weight:900;padding:0 16px;cursor:pointer}
#sv-ipgorec .ir-sum{margin-left:auto;font-weight:800;font-size:14px;color:#6a5a2a}
#sv-ipgorec .ir-days{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:12px}
#sv-ipgorec .ir-day{border:1px solid #eee;border-radius:16px;padding:14px 16px;background:#fff}#sv-ipgorec .ir-day.empty{background:#fafafa}
#sv-ipgorec .ir-dh{display:flex;align-items:center;gap:8px;margin-bottom:10px}#sv-ipgorec .ir-dh b{font-size:17px;font-weight:900}
#sv-ipgorec .ir-today{background:#FCD535;border-radius:6px;font-size:11px;font-weight:900;padding:2px 7px}#sv-ipgorec .ir-n{margin-left:auto;background:#222;color:#FCD535;border-radius:99px;font-size:12px;font-weight:900;padding:3px 10px}
#sv-ipgorec .ir-day.empty .ir-n{background:#ddd;color:#888}
#sv-ipgorec .ir-it{display:flex;flex-wrap:wrap;gap:6px}#sv-ipgorec .ir-it i{font-style:normal;background:#FFF7DA;border:1px solid #F1DFA0;border-radius:9px;padding:5px 10px;font-size:14px;font-weight:700}
#sv-ipgorec .ir-none{color:#aaa;font-size:14px;font-weight:700}`;
  document.head.appendChild(st);
  window.IpgoRec = { render: () => { off = 0; return render(); } };
})();
