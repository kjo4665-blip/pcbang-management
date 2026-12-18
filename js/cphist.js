// 🛒 쿠팡 구매내역 확인 — 기간(처음~마지막 날짜) 또는 월(달력)을 골라 쿠팡 구매내역을 가져와 정리합니다.
// 읽기 전용: 크롬 확장 프로그램이 이 크롬에 로그인된 쿠팡 주문내역을 읽어 결과만 돌려줍니다. 로그인·결제는 하지 않습니다.
// 결과는 이 화면(브라우저 안)에서만 보이고 서버에 저장하지 않습니다. 엑셀 저장·복사 가능.
(function () {
  const root = document.getElementById("cph-root");
  if (!root) return;
  const esc = (s) => window.Common.esc(s);
  const won = (n) => (n === null || n === undefined ? "-" : Number(n).toLocaleString("ko-KR") + "원");
  const pad = (n) => String(n).padStart(2, "0");
  const dstr = (ms) => { if (ms === null || ms === undefined) return ""; const d = new Date(ms); return d.getFullYear() + "." + pad(d.getMonth() + 1) + "." + pad(d.getDate()); };
  const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const VN = { coupang: "쿠팡", naver: "네이버", gmarket: "G마켓", st11: "11번가" };
  const VB = { coupang: "쿠팡", naver: "네이버페이", gmarket: "G마켓", st11: "11번가" };
  const imgHost = /(^|\.)(coupangcdn\.com|pstatic\.net|naver\.net|gmarket\.co\.kr|011st\.com)$/;
  const NOW = new Date();
  const S = { vendor: "coupang", mode: "range", from: "", to: "", y: NOW.getFullYear(), a: null, b: null, pick: false, ext: null, busy: false, msg: "", err: "", res: null, live: [], run: null, drive: false };

  function css() {
    if (document.getElementById("cph-css")) return;
    const st = document.createElement("style"); st.id = "cph-css";
    st.textContent = `
#cph-root{max-width:720px;margin:0 auto}
.cph-seg{display:flex;background:#f3e8d0;border-radius:12px;padding:4px;margin-bottom:12px}
.cph-seg button{flex:1;border:0;background:transparent;padding:10px 4px;border-radius:9px;font-weight:700;font-size:14px;color:#8a7a58;cursor:pointer}
.cph-seg button.on{background:#fff;color:#111;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.cph-dates{display:flex;gap:8px;flex-wrap:wrap}.cph-dates label{flex:1;min-width:150px;display:block;border:1px solid var(--line,#e3d6bd);border-radius:12px;padding:8px 12px;background:#fff;font-size:12px;color:#9a8f7a}
.cph-dates input{display:block;width:100%;border:0;outline:0;font-size:16px;color:#111;background:transparent;margin-top:2px;font-family:inherit}
.cph-chips{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
.cph-chip{border:1px solid #e3d6bd;background:#fff;border-radius:20px;padding:7px 13px;font-size:13px;cursor:pointer}
.cph-chip.on{background:#F4A300;border-color:#F4A300;color:#fff;font-weight:700}
.cph-note{font-size:13px;color:#7a6a45;background:#fff3d6;border-radius:10px;padding:10px 12px;line-height:1.6;margin:10px 0}
.cph-note.bad{background:#fde8e8;color:#9b1c1c}
.cph-yr{display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:18px;padding:2px 8px 10px}.cph-yr button{border:0;background:transparent;font-size:22px;cursor:pointer;padding:0 10px}
.cph-mg{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.cph-mg button{background:#fff;border:1px solid #e3d6bd;border-radius:12px;padding:13px 0;font-weight:700;font-size:15px;cursor:pointer}
.cph-mg button.mid{background:#fde2a6;border-color:#fde2a6}.cph-mg button.on{background:#F4A300;border-color:#F4A300;color:#fff}.cph-mg button:disabled{color:#c9bfa9;background:#faf5ea;cursor:default}
.cph-sel{font-size:15px;margin:10px 2px}.cph-sel b{font-size:18px}
.cph-go{display:block;width:100%;background:#F4A300;color:#fff;border:0;border-radius:12px;padding:15px;font-weight:800;font-size:17px;cursor:pointer;margin-top:12px}
.cph-go:disabled{opacity:.5;cursor:default}.cph-stop{background:#fff;color:#333;border:1px solid #e3d6bd}
.cph-kpi{display:flex;gap:10px;margin:10px 0}.cph-kpi>div{flex:1;background:#fff;border-radius:14px;padding:12px;border:1px solid var(--line,#eadfcb)}.cph-kpi small{color:#8a8070;font-size:12px}.cph-kpi b{display:block;font-size:20px;margin-top:2px}
.cph-bars{display:flex;align-items:flex-end;gap:7px;height:110px;margin:6px 0 24px}.cph-bars div{flex:1;background:#f2c46a;border-radius:6px 6px 0 0;position:relative;min-height:2px}.cph-bars div.hi{background:#F4A300}.cph-bars small{position:absolute;bottom:-18px;left:-4px;right:-4px;text-align:center;font-size:10px;color:#8a8070;white-space:nowrap}
.cph-item{display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid #f2e9d6;font-size:14px}.cph-item:last-child{border:0}
.cph-ph{width:46px;height:46px;border-radius:9px;background:linear-gradient(135deg,#ffe3a8,#f4b63a);flex:none;object-fit:cover}
.cph-item .t{flex:1;line-height:1.35;min-width:0}.cph-item .t small{color:#8a8070;display:block;font-size:12px}.cph-item .p{font-weight:800;white-space:nowrap}.cph-item.off .t,.cph-item.off .p{opacity:.45;text-decoration:line-through}
.cph-feed{height:350px;overflow:hidden;border-top:1px solid #f2e9d6}
.cph-feed.done{overflow-y:auto}
.cph-item.new{animation:cphIn .4s ease-out}@keyframes cphIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.cph-bars div{transition:background .3s}.cph-bars.fin div{transition:none}
.cph-act{display:flex;gap:8px;margin-top:12px}.cph-act button{flex:1;padding:12px;border-radius:10px;font-weight:700;cursor:pointer;border:1px solid #e3d6bd;background:#fff;font-size:15px}.cph-act button.p{background:#F4A300;border-color:#F4A300;color:#fff}
.cph-ok{text-align:center;font-weight:800;color:#16a34a}.cph-ok small{display:block;font-weight:400;color:#8a8070}
`;
    document.head.appendChild(st);
  }

  const idx = (y, m) => y * 12 + m;
  const nowIdx = idx(NOW.getFullYear(), NOW.getMonth());
  function range() {   // 선택한 기간 → {t0, t1, label} (t1 은 마지막 날 다음 날 0시)
    if (S.mode === "range") {
      if (!S.from || !S.to) return null;
      const a = new Date(S.from + "T00:00:00"), b = new Date(S.to + "T00:00:00");
      if (isNaN(a) || isNaN(b) || b < a) return { bad: "마지막 날짜가 시작 날짜보다 빨라요." };
      return { t0: a.getTime(), t1: new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1).getTime(), label: dstr(a.getTime()) + " ~ " + dstr(b.getTime()) };
    }
    if (S.a === null) return null;
    const lo = Math.min(S.a, S.b === null ? S.a : S.b), hi = Math.max(S.a, S.b === null ? S.a : S.b);
    const a = new Date(Math.floor(lo / 12), lo % 12, 1), b = new Date(Math.floor(hi / 12), hi % 12 + 1, 1);
    return { t0: a.getTime(), t1: b.getTime(), label: Math.floor(lo / 12) + "년 " + (lo % 12 + 1) + "월" + (hi !== lo ? " ~ " + Math.floor(hi / 12) + "년 " + (hi % 12 + 1) + "월" : ""), months: hi - lo + 1 };
  }
  function setQuick(k) {
    const y = NOW.getFullYear(), m = NOW.getMonth();
    if (k === "this") { S.mode = "range"; S.from = ymd(new Date(y, m, 1)); S.to = ymd(NOW); }
    if (k === "last") { S.mode = "range"; S.from = ymd(new Date(y, m - 1, 1)); S.to = ymd(new Date(y, m, 0)); }
    if (k === "3m") { S.mode = "range"; S.from = ymd(new Date(y, m - 2, 1)); S.to = ymd(NOW); }
    if (k === "year") { S.mode = "month"; S.y = y; S.a = idx(y, 0); S.b = nowIdx; S.pick = false; }
    if (k === "lyear") { S.mode = "month"; S.y = y - 1; S.a = idx(y - 1, 0); S.b = idx(y - 1, 11); S.pick = false; }
  }

  function view() {
    const r = range(), bad = r && r.bad;
    const vend = `<div class="cph-seg">${Object.keys(VB).map((v) => `<button data-v="${v}" class="${S.vendor === v ? "on" : ""}"${S.busy ? " disabled" : ""}>${VB[v]}</button>`).join("")}</div>`;
    const modeSeg = `<div class="cph-seg"><button data-m="range" class="${S.mode === "range" ? "on" : ""}">기간 지정</button><button data-m="month" class="${S.mode === "month" ? "on" : ""}">월 선택</button></div>`;
    const chips = `<div class="cph-chips">${[["this", "이번 달"], ["last", "지난달"], ["3m", "최근 3개월"], ["year", "올해 전체"], ["lyear", "작년 전체"]].map(([k, t]) => `<button class="cph-chip" data-q="${k}">${t}</button>`).join("")}</div>`;
    let pick;
    if (S.mode === "range") {
      pick = `<div class="cph-dates"><label>시작일<input type="date" id="cph-from" value="${esc(S.from)}" max="${ymd(NOW)}"></label><label>마지막일<input type="date" id="cph-to" value="${esc(S.to)}" max="${ymd(NOW)}"></label></div>`;
    } else {
      const lo = S.a === null ? null : Math.min(S.a, S.b === null ? S.a : S.b), hi = S.a === null ? null : Math.max(S.a, S.b === null ? S.a : S.b);
      pick = `<div class="cph-yr"><button data-y="-1">‹</button><span>${S.y}년</span><button data-y="1">›</button></div><div class="cph-mg">${Array.from({ length: 12 }, (_, m) => {
        const i = idx(S.y, m), on = lo !== null && (i === lo || i === hi), mid = lo !== null && i > lo && i < hi;
        return `<button data-mi="${i}" class="${on ? "on" : mid ? "mid" : ""}"${i > nowIdx ? " disabled" : ""}>${m + 1}월</button>`;
      }).join("")}</div><div class="cph-note" style="margin-top:12px">월을 한 번 누르면 그 달, 이어서 다른 달을 누르면 그 사이 기간이 선택돼요.</div>`;
    }
    const sel = r && !bad ? `<div class="cph-sel">선택한 기간 <b>${esc(r.label)}</b>${r.months ? ` <span class="muted">(${r.months}개월)</span>` : ""}</div>` : bad ? `<div class="cph-note bad">${esc(bad)}</div>` : "";
    const ext = S.ext === false ? `<div class="cph-note bad">크롬 확장 프로그램(자동 담기)이 이 페이지와 연결되지 않았어요. 확장을 설치·업데이트(1.9.22 이상)한 뒤 이 페이지를 새로고침(F5) 해 주세요.</div>` : "";
    const how = `<div class="cph-note">① 아래 버튼을 누르면 <b>${VN[S.vendor]} 창</b>이 잠깐 열렸다 닫혀요. ② 로그인이 안 돼 있으면 ${VN[S.vendor]} 로그인 창이 앞으로 떠요. <b>그 창에서 직접 로그인</b>하시면 자동으로 이어져요. (결제는 하지 않아요) ③ 가져온 내용은 이 화면에서만 보이고 서버에 저장하지 않아요.</div>`;
    const prog = S.busy ? `<div class="cph-note" id="cph-prog">⏳ ${esc(S.msg || "가져오는 중…")}</div>` : "";
    const err = S.err ? `<div class="cph-note bad">${esc(S.err)}</div>` : "";
    const btn = S.busy ? `<button class="cph-go cph-stop" id="cph-stop">멈추기</button>` : `<button class="cph-go" id="cph-go"${r && !bad ? "" : " disabled"}>${VN[S.vendor]}에서 가져오기</button>`;
    const keep = S.busy ? document.getElementById("cph-out") : null;
    root.innerHTML = `<div class="card">${vend}${modeSeg}${chips}${pick}${sel}${ext}${how}${S.vendor === "naver" ? `<div class="cph-note">네이버페이 결제내역을 읽어요. 수량·옵션은 네이버가 주지 않아 금액과 상품명 위주로 보여요.</div>` : ""}${S.vendor === "st11" ? `<div class="cph-note">11번가는 주문이 많으면 시간이 더 걸려요. 결제수단·할인 상세는 가져오지 않고 상품 줄 위주로 보여요.</div>` : ""}${prog}${err}${btn}</div><div id="cph-out">${resultHtml()}</div>`;
    if (keep) { const n = document.getElementById("cph-out"); if (n) n.replaceWith(keep); }
  }

  function monthKey(ms) { const d = new Date(ms); return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
  function stats(res) {
    const ok = res.rows.filter((r) => !r.cancel), byM = new Map(), orders = new Set(), canc = new Set();
    let sum = 0;
    for (const r of ok) { sum += r.amount || 0; orders.add(r.order); if (r.date !== null) byM.set(monthKey(r.date), (byM.get(monthKey(r.date)) || 0) + (r.amount || 0)); }
    for (const r of res.rows) if (r.cancel) canc.add(r.order);
    const months = [], a = new Date(res.t0), last = new Date(res.t1 - 1);
    const single = a.getFullYear() === last.getFullYear() && a.getMonth() === last.getMonth();
    if (single) {   // 한 달만 고르면 막대를 '일'별로
      const byD = new Map(); for (const r of ok) if (r.date !== null) { const d = new Date(r.date).getDate(); byD.set(d, (byD.get(d) || 0) + (r.amount || 0)); }
      for (let d = a.getDate(); d <= last.getDate(); d++) months.push([String(d), byD.get(d) || 0, d + "일"]);
    } else {
      let y = a.getFullYear(), m = a.getMonth();
      while (y < last.getFullYear() || (y === last.getFullYear() && m <= last.getMonth())) { const k = y + "-" + pad(m + 1); months.push([k, byM.get(k) || 0, (m + 1) + "월"]); if (++m > 11) { m = 0; y++; } }
    }
    return { sum, orders: orders.size, canc: canc.size, months };
  }
  function resultHtml() {
    const res = S.res; if (!res) return "";
    const st = stats(res), max = Math.max(1, ...st.months.map((x) => x[1])), top = st.months.reduce((p, c) => (c[1] > p[1] ? c : p), ["", -1])[0];
    const imgOk = (u) => { try { const x = new URL(u); return x.protocol === "https:" && imgHost.test(x.hostname); } catch (e) { return false; } };
    const list = res.rows.map((r) => `<div class="cph-item${r.cancel ? " off" : ""}">${imgOk(r.img) ? `<img class="cph-ph" src="${esc(r.img)}" referrerpolicy="no-referrer" alt="">` : `<div class="cph-ph"></div>`}<div class="t">${esc(r.name)}${r.opt ? " · " + esc(r.opt) : ""}<small>${dstr(r.date)} · ${r.qty === null ? "" : r.qty + "개 · "}${esc(r.status || "")}${r.seller ? " · " + esc(r.seller) : ""}</small></div><div class="p">${won(r.amount)}</div></div>`).join("");
    return `<div class="card"><div class="cph-ok">${res.partial ? "⏳ 읽는 중… (읽은 만큼 먼저 보여 드려요)" : "✔ 가져오기 " + (res.stopped ? "중단 (여기까지)" : "완료")}<small>${esc(S.resLabel || "")}${res.truncated ? " · 쪽 수 한도에 닿아 일부만 읽었을 수 있어요" : ""}</small></div>
<div class="cph-kpi"><div><small>주문</small><b>${st.orders}건</b></div><div><small>합계(취소 제외)</small><b>${won(st.sum)}</b></div>${st.canc ? `<div><small>취소·반품</small><b>${st.canc}건</b></div>` : ""}</div>
${st.months.length > 1 && st.months.length <= 36 ? `<div class="cph-bars">${st.months.map(([k, v, lab]) => `<div class="${k === top && v > 0 ? "hi" : ""}" style="height:${Math.round(v / max * 100)}%" title="${esc(k)} ${won(v)}"><small>${esc(lab)}</small></div>`).join("")}</div>` : ""}
${res.rows.length ? `<div class="cph-feed done">${list}</div>` : `<p class="muted">이 기간에는 구매내역이 없어요.</p>`}
${res.partial ? "" : `<div class="cph-act"><button class="p" id="cph-xls">엑셀 저장</button><button class="p" id="cph-drive"${S.drive ? " disabled" : ""}>${S.drive ? "저장 중…" : "구글 스프레드시트 저장"}</button><button id="cph-copy">복사</button></div><div class="cph-note" id="cph-dmsg" style="display:${S.dmsg ? "block" : "none"}${S.dbad ? ";background:#fde8e8;color:#9b1c1c" : ""}">${esc(S.dmsg || "")}</div><div style="text-align:right"><button class="cph-chip" id="cph-dset">드라이브 연결 설정</button></div>`}</div>`;
  }

  const kd = (ms) => { const d = new Date(ms); return d.getFullYear() + "년" + pad(d.getMonth() + 1) + "월" + pad(d.getDate()) + "일"; };
  function names(res) {   // 폴더: 쿠팡구매내역2026년(시작일의 연도) / 파일: 2026년09월01일_2026년09월30일
    return { folder: VN[res.vendor || S.vendor] + "구매내역" + new Date(res.t0).getFullYear() + "년", file: kd(res.t0) + "_" + kd(res.t1 - 86400000) };
  }
  async function book(res) {
    const X = await window.Common.loadXLSX();
    const L = res.rows.map((r) => [dstr(r.date), r.order, r.name, r.opt, r.qty, r.amount, r.seller, r.status + (r.cancel ? " (합계 제외)" : ""), r.img]);
    const by = new Map(); for (const r of res.rows) { const o = by.get(r.order) || { d: r.date, n: r.name, c: 0, s: 0, off: true }; o.c++; if (!r.cancel) { o.s += r.amount || 0; o.off = false; } by.set(r.order, o); }
    const O = [...by].map(([id, o]) => [dstr(o.d), id, o.n + (o.c > 1 ? " 외 " + (o.c - 1) + "건" : ""), o.c, o.s, o.off ? "취소/반품" : ""]);
    const wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([["주문일", "주문번호", "상품명", "옵션", "수량", "금액", "판매자", "상태", "사진 주소"], ...L]), "구매내역");
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([["주문일", "주문번호", "대표상품", "줄 수", "합계(취소 제외)", "비고"], ...O]), "주문별");
    return { X, wb, sheets: [{ name: "구매내역", values: [["주문일", "주문번호", "상품명", "옵션", "수량", "금액", "판매자", "상태", "사진 주소"], ...L] }, { name: "주문별", values: [["주문일", "주문번호", "대표상품", "줄 수", "합계(취소 제외)", "비고"], ...O] }] };
  }
  async function saveXls() {
    const res = S.res; if (!res) return;
    const { X, wb } = await book(res);
    X.writeFile(wb, names(res).file + ".xlsx");
  }
  // 구글 드라이브 저장: 사장님 구글 계정의 Apps Script(웹 앱)가 폴더를 만들고 파일을 저장합니다. 주소·열쇠는 이 크롬에만 저장(코드에 넣지 않음).
  const DK = "cph_drive_url", DT = "cph_drive_token";
  function driveSet(force) {
    let u = localStorage.getItem(DK) || "", t = localStorage.getItem(DT) || "";
    if (!u || force) {
      u = (window.prompt("구글 드라이브 저장용 웹 앱 주소(https://script.google.com/…/exec)를 붙여 넣어 주세요", u) || "").trim();
      if (!u) return null;
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u)) { S.dmsg = "주소 모양이 달라요. https://script.google.com/macros/s/…/exec 로 끝나는 주소여야 해요."; S.dbad = true; view(); return null; }
      t = (window.prompt("설정한 비밀 열쇠(TOKEN)를 입력해 주세요", t) || "").trim();
      if (!t) return null;
      localStorage.setItem(DK, u); localStorage.setItem(DT, t);
    }
    return { u, t };
  }
  async function saveDrive() {
    const res = S.res; if (!res) return;
    const c = driveSet(false); if (!c) return;
    S.drive = true; S.dmsg = "구글 스프레드시트로 만드는 중…"; S.dbad = false; view();
    try {
      const { sheets } = await book(res), nm = names(res);
      const r = await fetch(c.u, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ token: c.t, folder: nm.folder, name: nm.file, sheets }) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "저장 실패");
      S.dmsg = "✅ 구글 스프레드시트로 저장했어요: " + nm.folder + " / " + nm.file + (j.replaced ? " (같은 이름이 있어 바꿨어요)" : ""); S.dbad = false;
    } catch (e) { S.dmsg = "스프레드시트 저장 실패: " + (e.message || e) + " — 연결 설정을 확인해 주세요."; S.dbad = true; }
    S.drive = false; view();
  }
  async function copyTsv() {
    const res = S.res; if (!res) return;
    const t = [["주문일", "주문번호", "상품명", "옵션", "수량", "금액", "판매자", "상태"], ...res.rows.map((r) => [dstr(r.date), r.order, r.name, r.opt, r.qty, r.amount, r.seller, r.status])].map((a) => a.map((v) => String(v === null || v === undefined ? "" : v).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
    try { await navigator.clipboard.writeText(t); window.Common.say && window.Common.say("복사했어요. 엑셀·구글시트에 붙여넣기 하세요."); } catch (e) { S.err = "복사하지 못했어요."; view(); }
  }

  // ---- 읽는 중 실시간 표시: 상품이 하나씩 쌓이고 막대가 조금씩 자랍니다 (전체를 다시 그리지 않음) ----
  const L = { q: [], timer: null, raf: 0, disp: new Map(), dsum: 0, sum: 0, orders: new Set(), canc: new Set(), bk: new Map(), keys: [], pending: null };
  const bucketOf = (ms, single) => { const d = new Date(ms); return single ? String(d.getDate()) : d.getFullYear() + "-" + pad(d.getMonth() + 1); };
  function liveInit() {
    L.q = []; clearInterval(L.timer); L.timer = null; if (L.raf) cancelAnimationFrame(L.raf); L.raf = 0; L.disp = new Map(); L.dsum = 0; L.sum = 0; L.orders = new Set(); L.canc = new Set(); L.bk = new Map(); L.pending = null;
    const st = stats({ rows: [], t0: S.run.t0, t1: S.run.t1 });
    L.single = new Date(S.run.t0).getFullYear() === new Date(S.run.t1 - 1).getFullYear() && new Date(S.run.t0).getMonth() === new Date(S.run.t1 - 1).getMonth();
    L.keys = st.months.map((m) => m[0]);
    const o = document.getElementById("cph-out"); if (!o) return;
    o.innerHTML = `<div class="card"><div class="cph-ok" id="cph-lh">⏳ 읽는 중…<small>${esc(S.resLabel || "")}</small></div>
<div class="cph-kpi"><div><small>주문</small><b id="cph-k1">0건</b></div><div><small>합계(취소 제외)</small><b id="cph-k2">0원</b></div><div id="cph-k3b" style="display:none"><small>취소·반품</small><b id="cph-k3">0건</b></div></div>
${st.months.length > 1 && st.months.length <= 36 ? `<div class="cph-bars" id="cph-lb">${st.months.map(([k, v, lab]) => `<div data-k="${esc(k)}" style="height:0%"><small>${esc(lab)}</small></div>`).join("")}</div>` : ""}
<div class="cph-feed" id="cph-lf"></div></div>`;
  }
  function liveRow(r) {
    if (r.cancel) L.canc.add(r.order); else { L.sum += r.amount || 0; L.orders.add(r.order); if (r.date !== null) { const k = bucketOf(r.date, L.single); L.bk.set(k, (L.bk.get(k) || 0) + (r.amount || 0)); } }
    const f = document.getElementById("cph-lf"); if (!f) return;
    const imgOk = (u) => { try { const x = new URL(u); return x.protocol === "https:" && imgHost.test(x.hostname); } catch (e) { return false; } };
    const d = document.createElement("div"); d.className = "cph-item new" + (r.cancel ? " off" : "");
    d.innerHTML = `${imgOk(r.img) ? `<img class="cph-ph" src="${esc(r.img)}" referrerpolicy="no-referrer" alt="">` : `<div class="cph-ph"></div>`}<div class="t">${esc(r.name)}${r.opt ? " · " + esc(r.opt) : ""}<small>${dstr(r.date)} · ${r.qty === null ? "" : r.qty + "개 · "}${esc(r.status || "")}${r.seller ? " · " + esc(r.seller) : ""}</small></div><div class="p">${won(r.amount)}</div>`;
    f.appendChild(d); L.go = true;   // 화면 갱신(스크롤·막대·숫자)은 프레임마다 부드럽게 따라감
  }
  // 프레임마다 조금씩: 쪽 하나가 한꺼번에 와도 다음 쪽이 올 때까지 고르게 풀어서 보여 줌
  let lastTs = 0, budget = 0;
  function liveFrame(ts) {
    L.raf = 0;
    const dt = Math.min(0.1, lastTs ? (ts - lastTs) / 1000 : 0.016); lastTs = ts;
    if (L.q.length) {
      const rate = Math.min(45, Math.max(5, L.q.length / 1.3));   // 초당 줄 수: 밀린 만큼 1.3초 안에 비우되 너무 빠르거나 느리지 않게
      budget += rate * dt;
      while (budget >= 1 && L.q.length) { liveRow(L.q.shift()); budget -= 1; }
    } else budget = 0;
    let moving = L.q.length > 0;
    // 목록: 맨 아래로 부드럽게 따라 내려감
    const f = document.getElementById("cph-lf");
    if (f) { const t = f.scrollHeight - f.clientHeight, gap = t - f.scrollTop; if (gap > 0.5) { f.scrollTop += Math.max(0.6, gap * 0.14); moving = true; } }
    // 막대: 목표 높이로 서서히 (가장 높은 막대가 바뀌어도 같이 부드럽게)
    const bars = document.getElementById("cph-lb");
    if (bars) {
      const max = Math.max(1, ...L.keys.map((k) => L.bk.get(k) || 0)); let top = "", tv = 0;
      L.keys.forEach((k) => { const v = L.bk.get(k) || 0; if (v > tv) { tv = v; top = k; } });
      bars.querySelectorAll("[data-k]").forEach((e) => {
        const k = e.dataset.k, goal = (L.bk.get(k) || 0) / max * 100, cur = L.disp.get(k) || 0, nx = Math.abs(goal - cur) < 0.15 ? goal : cur + (goal - cur) * 0.12;
        if (nx !== cur) moving = true;
        L.disp.set(k, nx); e.style.height = nx.toFixed(2) + "%"; e.classList.toggle("hi", k === top);
      });
    }
    // 숫자: 올라가듯이
    const sd = Math.abs(L.sum - L.dsum) < 1 ? L.sum : L.dsum + (L.sum - L.dsum) * 0.18; if (sd !== L.dsum) moving = true; L.dsum = sd;
    const set = (id, t) => { const e = document.getElementById(id); if (e && e.textContent !== t) e.textContent = t; };
    set("cph-k1", L.orders.size + "건"); set("cph-k2", won(Math.round(L.dsum)));
    if (L.canc.size) { set("cph-k3", L.canc.size + "건"); const b = document.getElementById("cph-k3b"); if (b) b.style.display = ""; }
    if (moving) L.raf = requestAnimationFrame(liveFrame);
    else { lastTs = 0; liveDone(); }
  }
  function liveDone() {   // 다 쌓인 뒤에 결과가 도착해 있으면 마무리 화면으로
    if (!L.pending || L.q.length) return;
    const d = L.pending; L.pending = null;
    setTimeout(() => { S.busy = false; S.err = ""; S.res = d; S.live = []; view(); }, 700);
  }
  function liveFeed(rows) { L.q.push(...rows); if (!L.raf) L.raf = requestAnimationFrame(liveFrame); }

  function start() {
    const r = range(); if (!r || r.bad) return;
    if (r.months && r.months > 36) { S.err = "한 번에 36개월까지만 가져올 수 있어요."; return view(); }
    S.busy = true; S.err = ""; S.res = null; S.live = []; S.run = { t0: r.t0, t1: r.t1, vendor: S.vendor }; S.dmsg = ""; S.msg = "쿠팡에 요청하는 중…"; S.resLabel = r.label; view(); liveInit();
    window.postMessage({ src: "pcb-app", type: "cph-start", vendor: S.vendor, t0: r.t0, t1: r.t1 }, location.origin);
    clearTimeout(S.wd); S.wd = setTimeout(() => { if (S.busy && S.ext !== true) { S.busy = false; S.ext = false; view(); } }, 4000);
  }

  root.addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.v) { if (!S.busy) { S.vendor = t.dataset.v; S.res = null; S.err = ""; S.dmsg = ""; view(); } return; }
    if (t.dataset.m) { S.mode = t.dataset.m; return view(); }
    if (t.dataset.q) { setQuick(t.dataset.q); return view(); }
    if (t.dataset.y) { S.y += Number(t.dataset.y); return view(); }
    if (t.dataset.mi) { const i = Number(t.dataset.mi); if (!S.pick) { S.a = i; S.b = i; S.pick = true; } else { S.b = i; S.pick = false; } return view(); }
    if (t.id === "cph-go") return start();
    if (t.id === "cph-stop") { window.postMessage({ src: "pcb-app", type: "cph-stop" }, location.origin); S.msg = "멈추는 중…"; return view(); }
    if (t.id === "cph-xls") return saveXls().catch((x) => { S.err = "엑셀 저장 실패: " + (x.message || x); view(); });
    if (t.id === "cph-drive") return saveDrive();
    if (t.id === "cph-dset") { driveSet(true); return view(); }
    if (t.id === "cph-copy") return copyTsv();
  });
  root.addEventListener("change", (e) => {
    if (e.target.id === "cph-from") S.from = e.target.value;
    if (e.target.id === "cph-to") S.to = e.target.value;
    if (e.target.id === "cph-from" || e.target.id === "cph-to") view();
  });
  window.addEventListener("message", (e) => {
    if (e.source !== window || e.origin !== location.origin || !e.data || e.data.src !== "pcb-ext") return;
    const d = e.data;
    if (d.type === "ready") { S.ext = true; return; }
    if (d.type === "cph-progress") { S.ext = true; S.msg = d.text || ""; const n = document.getElementById("cph-prog"); if (n) n.textContent = "⏳ " + S.msg; else view(); return; }
    if (d.type === "cph-rows") { S.ext = true; liveFeed(d.rows || []); return; }
    if (d.type === "cph-result" && S.run && d.vendor !== S.run.vendor) { L.q = []; clearInterval(L.timer); L.timer = null; L.pending = null; S.busy = false; if (L.raf) cancelAnimationFrame(L.raf); L.raf = 0; S.err = "확장 프로그램이 옛 버전이라 " + VN[S.run.vendor] + "를 읽지 못하고 " + (d.vendor ? VN[d.vendor] : "쿠팡") + " 내용을 가져왔어요. chrome://extensions 에서 확장의 🔄를 누르고 버전이 1.9.22 이상인지 확인한 뒤 이 페이지를 새로고침(F5) 해 주세요."; return view(); }
    if (d.type === "cph-result") { S.ext = true; if (!L.q.length && !L.raf) { S.busy = false; S.err = ""; S.res = d; view(); } else { L.pending = d; } return; }
    if (d.type === "cph-error") { L.q = []; if (L.raf) cancelAnimationFrame(L.raf); L.raf = 0; L.pending = null; S.busy = false; S.err = d.note || "가져오지 못했어요."; return view(); }
  });

  function init() {
    css();
    const ok = document.body.classList.contains("role-owner") || document.body.classList.contains("role-master");
    if (!ok) { root.innerHTML = `<div class="card"><p class="muted">사장님·마스터 계정에서만 쓸 수 있어요.</p></div>`; return; }
    if (!S.from) setQuick("last");
    window.postMessage({ src: "pcb-app", type: "ping" }, location.origin);
    view();
  }
  window.LazyTab && window.LazyTab("cphist", init);
})();
