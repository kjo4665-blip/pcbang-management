// 🛒 쿠팡 구매내역 확인 — 기간(처음~마지막 날짜) 또는 월(달력)을 골라 쿠팡 구매내역을 가져와 정리합니다.
// 읽기 전용: 크롬 확장 프로그램이 이 크롬에 로그인된 쿠팡 주문내역을 읽어 결과만 돌려줍니다. 로그인·결제는 하지 않습니다.
// 결과는 이 화면(브라우저 안)에서만 보이고 서버에 저장하지 않습니다. 엑셀 저장·복사 가능.
(function () {
  const root = document.getElementById("cph-root");
  if (!root) return;
  if (/[?&]cphagent=1/.test(location.search)) setTimeout(() => { location.hash = "cphist"; }, 4000);   // 맥미니 자동 실행 화면: 구매내역 탭으로 이동
  const esc = (s) => window.Common.esc(s);
  const won = (n) => (n === null || n === undefined ? "-" : Number(n).toLocaleString("ko-KR") + "원");
  const pad = (n) => String(n).padStart(2, "0");
  const dstr = (ms) => { if (ms === null || ms === undefined) return ""; const d = new Date(ms); return d.getFullYear() + "." + pad(d.getMonth() + 1) + "." + pad(d.getDate()); };
  const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const VN = { coupang: "쿠팡", naver: "네이버", gmarket: "G마켓", st11: "11번가", bigfood: "빅푸드", foodspring: "식봄", all: "통합" };
  // 쇼핑몰 로고 (북마크 도구에서 쓰던 벡터 그림 + 11번가 공식 사이트의 로고 벡터)
  const LOGO = {"coupang":{"w":866,"h":196,"t":16,"p":[["#E94B22","M448 90c0 6-3 26-27 26c-23 0-27-20-27-26v-40c0-5 4-25 27-25c24 0 27 20 27 25zM469 25c-5-11-17-24-42-24c-17 0-27 7-34 14v-10c0 0-1-1-2-1h-22c-1 0-2 1-2 1v185c0 1 1 2 2 2h24c1 0 1-1 1-2v-63c7 6 18 12 33 12c25 0 37-12 42-23c6-12 7-24 7-27v-38c0-2-1-14-7-26"],["#894F24","M139 90c0 6 4 25 27 26c23-1 27-20 27-26v-40c0-5-4-25-27-25c-23 0-27 20-27 25zM112 51c0-2 0-14 7-26c6-11 20-24 47-24c28 0 41 13 47 24c7 12 7 24 7 26v38c0 3 0 15-7 27c-6 11-19 23-47 23c-27 0-41-12-47-23c-7-12-7-24-7-27zM347 5c0 0-1-1-2-1h-24c-1 0-2 1-2 1v85c0 6-3 26-27 26c-23 0-27-20-27-26v-85c0 0 0-1-1-1h-24c-1 0-2 1-2 1v84c0 3 0 15 6 27c6 11 18 23 43 23c8 0 15-1 20-4c6-2 11-6 14-9v9c0 1 1 2 2 2h22c1 0 2-1 2-2zM103 111l-21-11c-1 0-2 0-2 1h-1c-3 7-10 15-24 15c-23-1-27-20-27-26v-40c0-5 4-25 27-25c14 0 21 7 25 15c0 0 1 1 1 1c1 0 1 0 1-1c0 1 21-10 21-10c1-1 1-2 1-3c-1 0-1-1-2-2c-6-11-19-24-47-24c-27 0-41 13-47 24c-7 12-7 24-7 26v38c0 3 0 15 7 27c6 11 20 23 47 23c28 0 41-12 47-23c0 0 2-3 2-3c0-1 0-2-1-2"],["#FAC000","M569 92c0 6-4 24-26 24c-23 0-26-18-26-24v-2c0-5 3-24 26-24c22 0 26 19 26 24zM594 50c0-10-5-35-29-45c-23-10-54 1-64 5c0 0-2 1-2 1c-1 0-1 1-1 2l7 19c0 1 1 1 2 1c0 0 1 0 1 0c9-5 33-13 48-6c14 7 13 22 13 24v3c-7-5-17-10-31-10c-25 0-36 12-42 23c-6 11-7 22-7 25c0 2 1 14 7 25c6 10 17 22 42 22c15 0 25-5 32-10v6c0 1 1 2 1 2h22c1 0 1-1 1-2v-84c0 0 0-1 0-1"],["#3DACDC","M823 51c0 5-4 24-27 24c-23 0-27-19-27-24v-2c0-5 4-24 27-24c23 0 27 19 27 24zM863 2c-14 0-23 5-29 12c-8-7-20-13-38-13c-28 0-41 12-47 23c-7 11-7 23-7 25v1c0 3 0 15 7 26c2 4 7 9 13 14c-10 5-19 16-19 35v10c0 1 0 2 1 2h79c9 0 14 6 15 12c2 7-1 17-13 24h-1c-1 1-1 2-1 2l11 19c0 1 1 2 2 1c0 0 6-3 7-4c2-2 4-3 5-4c14-13 16-30 13-44c-4-18-19-29-38-29h-54c3-16 22-16 24-16c0 0 3 0 3 0c27 0 41-12 47-22c7-11 7-23 7-26v-1c0-2 0-11-4-20c3-2 9-5 17-4c1 0 2-1 2-2v-19c0-1-1-2-2-2"],["#80BC27","M718 25c-6-11-18-24-43-24c-16 0-27 7-34 14v-10c0 0-1-1-2-1h-22c-1 0-2 1-2 1v130c0 1 1 2 2 2h24c1 0 2-1 2-2v-86c0-7 5-24 27-24c23 0 27 20 27 25v85c0 1 0 2 1 2h24c1 0 2-1 2-2v-84c0-2 0-14-6-26"]]},"naver":{"w":24,"h":24,"t":14,"p":[["#03C75A","M16.273 12.845 7.376 0H0v24h7.726V11.156L16.624 24H24V0h-7.727v12.845Z"]]},"gmarket":{"w":652,"h":170,"t":16,"p":[["#00C01E","M85 170c-47 0-85-38-85-85c0-47 38-85 85-85c20 0 39 7 54 19c4 3 7 9 7 13c0 4-2 8-5 11c-3 3-7 5-11 5c-4 0-8-1-11-4c-9-7-22-12-34-12c-29 0-53 24-53 53c0 29 24 53 53 53c27 0 44-19 44-37h-43v-31h60c8 0 15 6 16 14c0 3 0 6 0 8c0 20-5 40-20 55c-15 15-33 23-57 23z"],["#0028AC","M102 85c0 9-7 16-16 16c-8 0-15-7-15-16c0-8 7-15 15-15c9 0 16 7 16 15zM426 72c-2 1-5 2-7 4v-6h-21v80h21v-39c0-11 9-20 20-20h1v-21h-1c-4 0-9 1-13 2zM257 68c-9 0-18 4-24 10c-6-6-15-10-24-10c-19 0-35 16-35 35v47h21v-47c0-8 6-14 14-14c7 0 13 6 13 14v47h22v-47c0-8 6-14 13-14c8 0 14 6 14 14v47h21v-47c0-19-15-35-35-35zM363 76c-1-1-4-3-5-3c-5-3-11-4-17-4c-22 0-41 19-41 41c0 23 19 41 41 41c6 0 12-1 17-3c1-1 3-2 5-3v5h20v-80h-20v6zM341 131c-11 0-21-9-21-21c0-11 10-21 21-21c12 0 22 10 22 21c0 12-10 21-22 21zM652 91v-21h-18v-17h-21v17h-10v21h10v29c0 17 13 30 30 30h8v-21h-8c-5 0-9-4-9-9v-29h18zM524 70h-29l-26 28v-57h-21v109h21v-27l27 27h29l-39-40l38-40zM599 110c0-21-13-41-40-41c-24 0-41 19-41 41c0 25 18 41 43 41c15 0 26-5 34-15l-14-12c-6 6-12 7-19 7c-10 0-19-3-22-11h58c0 0 2-5 1-10zM559 89c10 0 16 5 19 13h-39c3-8 10-13 20-13z"]]},"st11":{"w":102,"h":48,"t":20,"vb":"-4 -4 102 48","g":[["#FF5A2E",0],["#FF0038",52],["#FF00EF",100]],"p":[["url(#cphg11)","M10.826 0L0 8.486v4.747h4.747L10.01 9.13v30.008l.77.769.013.013h5.103l.78-.783V.782l-.782-.781L10.826 0zm39.976 0l-.77.77-.011.013v5.104l.782.78h19.26L83.357 19.96 70.063 33.253H40.02V.783L39.236 0h-5.067L23.343 8.486v4.747h4.747l5.262-4.103v30.008l.77.769.013.013h38.69l19.96-19.96L72.825 0H50.802z"]]}};
  function logoSvg(k) {
    if (k === "foodspring") return `<svg viewBox="0 0 54 22" width="54" height="22" aria-hidden="true"><text x="0" y="17" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="17" fill="#2E9E5B">식봄</text></svg>`;
    if (k === "bigfood") return `<svg viewBox="0 0 74 22" width="74" height="22" aria-hidden="true"><text x="0" y="17" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="17" fill="#D7191F">BIGFOOD</text></svg>`;
    const L = LOGO[k]; if (!L) return "";
    const h = Math.round(L.t * 1.3), w = Math.round(h * L.w / L.h * 10) / 10;
    const grad = L.g ? `<defs><linearGradient id="cphg11" x1="0%" y1="40%" x2="100%" y2="60%">${L.g.map((x) => `<stop offset="${x[1]}%" stop-color="${x[0]}"/>`).join("")}</linearGradient></defs>` : "";
    return `<svg viewBox="${L.vb || "0 0 " + L.w + " " + L.h}" width="${w}" height="${h}" aria-hidden="true">${grad}${L.p.map((x) => `<path d="${x[1]}" fill="${x[0]}" fill-rule="evenodd"/>`).join("")}</svg>`;
  }
  const VB = { coupang: "쿠팡", naver: "네이버페이", gmarket: "G마켓", st11: "11번가", bigfood: "빅푸드", foodspring: "식봄" };
  const imgHost = /(^|\.)(coupangcdn\.com|pstatic\.net|naver\.net|gmarket\.co\.kr|011st\.com|100woon\.com|foodspring\.co\.kr)$/;
  const NOW = new Date();
  const S = { vendor: "coupang", mode: "range", from: "", to: "", y: NOW.getFullYear(), a: null, b: null, pick: false, ext: null, busy: false, msg: "", err: "", res: null, live: [], run: null, drive: false, all: false, ar: null, pre: "" };

  function css() {
    if (document.getElementById("cph-css")) return;
    const st = document.createElement("style"); st.id = "cph-css";
    st.textContent = `
#cph-root{max-width:720px;margin:0 auto}
.cph-malls{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:12px}.cph-mall{display:grid;justify-items:center;align-content:center;gap:4px;border:1.5px solid #e3d6bd;background:#fff;border-radius:14px;padding:12px 4px 8px;cursor:pointer;color:#8a7a58;font-size:12.5px;min-height:70px}.cph-mall .lg{display:flex;align-items:center;height:30px}.cph-mall svg{display:block}.cph-mall.on{border-color:#F4A300;box-shadow:0 0 0 2px #fde2a6;color:#111;font-weight:800}.cph-mall:disabled{opacity:.55;cursor:default}
@media(max-width:420px){.cph-malls{gap:5px}.cph-mall{padding:10px 2px 6px}}
.cph-seg{display:flex;background:#f3e8d0;border-radius:12px;padding:4px;margin-bottom:12px}
.cph-seg button{flex:1;border:0;background:transparent;padding:10px 4px;border-radius:9px;font-weight:700;font-size:14px;color:#8a7a58;cursor:pointer}
.cph-seg button.on{background:#fff;color:#111;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.cph-dates{display:flex;gap:8px;flex-wrap:wrap}.cph-dates label{flex:1;min-width:150px;display:block;border:1px solid var(--line,#e3d6bd);border-radius:12px;padding:8px 12px;background:#fff;font-size:12px;color:#9a8f7a}
.cph-dates input{display:block;width:100%;border:0;outline:0;font-size:16px;color:#111;background:transparent;margin-top:2px;font-family:inherit}
.cph-chips{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
.cph-chip{border:1px solid #e3d6bd;background:#fff;border-radius:20px;padding:7px 13px;font-size:13px;cursor:pointer}
.cph-chip:active{transform:scale(.96)}.cph-chip:disabled{opacity:.55;cursor:default}
.cph-chip.on{background:#F4A300;border-color:#F4A300;color:#fff;font-weight:700}
.cph-note{font-size:13px;color:#7a6a45;background:#fff3d6;border-radius:10px;padding:10px 12px;line-height:1.6;margin:10px 0}
.cph-note.bad{background:#fde8e8;color:#9b1c1c}
.cph-yr{display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:18px;padding:2px 8px 10px}.cph-yr button{border:0;background:transparent;font-size:22px;cursor:pointer;padding:0 10px}
.cph-mg{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.cph-mg button{background:#fff;border:1px solid #e3d6bd;border-radius:12px;padding:13px 0;font-weight:700;font-size:15px;cursor:pointer}
.cph-mg button.mid{background:#fde2a6;border-color:#fde2a6}.cph-mg button.on{background:#F4A300;border-color:#F4A300;color:#fff}.cph-mg button:disabled{color:#c9bfa9;background:#faf5ea;cursor:default}
.cph-sel{font-size:15px;margin:10px 2px}.cph-sel b{font-size:18px}
.cph-go{display:block;width:100%;background:#F4A300;color:#fff;border:0;border-radius:12px;padding:15px;font-weight:800;font-size:17px;cursor:pointer;margin-top:12px}
.cph-cats{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.cph-cc{background:#fff6dc;border-radius:14px;padding:6px 11px;font-size:13px}.cph-cc.me{background:#fdebf3}.cph-cc.no{background:#eee;color:#777}.cph-cc small{color:#8a7a58}
.cph-cat{border:1px solid #e3d6bd;border-radius:8px;background:#fff;font-size:11.5px;padding:3px 2px;max-width:84px}
.cph-det{margin:12px 0;background:#fff;border:1px solid #f0e3c8;border-radius:12px;padding:10px 12px}.cph-det summary{cursor:pointer;font-weight:800}.cph-tb{border-collapse:collapse;width:100%;font-size:13px;margin-top:8px}.cph-tb th,.cph-tb td{border-bottom:1px solid #f2e9d6;padding:6px 6px;text-align:center;white-space:nowrap}.cph-tb .l{text-align:left;white-space:normal;min-width:180px}.cph-tb .r{text-align:right}.cph-tb .up{color:#c0392b;font-weight:800}.cph-tb .dn{color:#1f6b2c;font-weight:800}.cph-star{border:0;background:none;font-size:16px;cursor:pointer}
.cph-warn{background:#fff0c2;color:#8a5a00;border-radius:6px;padding:1px 6px;font-size:11.5px;font-weight:800;white-space:nowrap}
.cph-cc.new{background:#e4f4e2;border:1.5px dashed #2e8b3d}
.cph-cpn{background:#fffaf0;border:1px solid #f0e3c8;border-radius:12px;padding:10px 12px;margin:6px 0 10px}.cph-cr{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid #f2e9d6;font-size:14px;flex-wrap:wrap}.cph-cr .n{width:96px}.cph-cr .k{color:#8a7a58;font-size:12px;flex:1;min-width:80px}.cph-cr .lock{color:#aaa;font-size:12px}.cph-cr input{border:1px solid #e3d6bd;border-radius:8px;padding:7px 10px;font-size:13px;background:#fff;flex:1;min-width:120px}
.cph-mini{border:0;background:none;cursor:pointer;font-size:14px;padding:2px 6px}.cph-mini.x{color:#c0392b;font-weight:800;font-size:13px}
.cph-go:disabled{opacity:.5;cursor:default}.cph-stop{background:#fff;color:#333;border:1px solid #e3d6bd}
.cph-kpi{display:flex;gap:10px;margin:10px 0}.cph-kpi>div{flex:1;background:#fff;border-radius:14px;padding:12px;border:1px solid var(--line,#eadfcb)}.cph-kpi small{color:#8a8070;font-size:12px}.cph-kpi b{display:block;font-size:20px;margin-top:2px}
.cph-bars{display:flex;align-items:flex-end;gap:7px;height:110px;margin:24px 0 24px}.cph-bars i{position:absolute;bottom:100%;left:-6px;right:-6px;margin-bottom:2px;text-align:center;font-style:normal;font-size:10.5px;font-weight:700;color:#5b4a1e;white-space:nowrap}.cph-bars div[data-tip]:hover::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 18px);left:50%;transform:translateX(-50%);background:#2b2f3a;color:#fff;padding:7px 10px;border-radius:8px;font-size:12px;font-weight:600;line-height:1.5;white-space:pre;z-index:20;pointer-events:none;text-align:left}.cph-bars div:hover{filter:brightness(.93)}.cph-mt{margin:6px 0 14px;overflow-x:auto}.cph-mt table{width:100%;border-collapse:collapse;font-size:13px;margin-top:6px}.cph-mt th,.cph-mt td{padding:6px 8px;border-bottom:1px solid #f2e9d6;text-align:right;white-space:nowrap}.cph-mt th:first-child,.cph-mt td:first-child{text-align:left}.cph-mt th{color:#8a8070;font-weight:700;font-size:12px}.cph-mt tr.t td{font-weight:800;border-top:2px solid #e3d6bd;border-bottom:0}.cph-bars div{flex:1;background:#f2c46a;border-radius:6px 6px 0 0;position:relative;min-height:2px}.cph-bars div.hi{background:#F4A300}.cph-bars small{position:absolute;bottom:-18px;left:-4px;right:-4px;text-align:center;font-size:10px;color:#8a8070;white-space:nowrap}
.cph-item{display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid #f2e9d6;font-size:14px}.cph-item:last-child{border:0}
.cph-ph{width:46px;height:46px;border-radius:9px;background:linear-gradient(135deg,#ffe3a8,#f4b63a);flex:none;object-fit:cover}
.cph-item .t{flex:1;line-height:1.35;min-width:0}.cph-item .t small{color:#8a8070;display:block;font-size:12px}.cph-item .p{font-weight:800;white-space:nowrap}.cph-item.off .t,.cph-item.off .p{opacity:.45;text-decoration:line-through}
.cph-feed{height:350px;overflow:hidden;border-top:1px solid #f2e9d6}
.cph-feed.done{overflow-y:auto}
.cph-item.new{animation:cphIn .3s cubic-bezier(.2,.7,.2,1) both;overflow:hidden}@keyframes cphIn{from{opacity:0;max-height:0;padding-top:0;padding-bottom:0}to{opacity:1;max-height:70px}}
.cph-bars div{transition:height .45s cubic-bezier(.2,.8,.2,1),background .3s}
.cph-steps{margin:12px 0 0 20px;display:grid;gap:12px;font-size:14px;line-height:1.6}.cph-steps a{color:#c47f00;font-weight:700}.cph-row{display:flex;gap:8px;margin-top:6px;flex-wrap:wrap}.cph-row input{flex:1;min-width:200px;border:1px solid #e3d6bd;border-radius:10px;padding:10px 12px;font-size:14px;font-family:inherit}.cph-steps code{background:#fff3d6;border-radius:5px;padding:1px 5px;font-size:12px}
.cph-act{display:flex;gap:8px;margin-top:12px}.cph-act button{flex:1;padding:12px;border-radius:10px;font-weight:700;cursor:pointer;border:1px solid #e3d6bd;background:#fff;font-size:15px}.cph-act button.p{background:#F4A300;border-color:#F4A300;color:#fff}
.cph-lb{font-size:12px;color:#8a8070;font-weight:700;margin:2px 0 -4px}.cph-pc{display:flex;align-items:center;gap:8px;margin:8px 0;font-size:13px}.cph-pc .n{width:64px;font-weight:700}.cph-pc .b{flex:1;height:14px;background:#f3f4f6;border-radius:7px;overflow:hidden}.cph-pc u{display:block;height:100%;background:#F4A300}.cph-pc .v{min-width:80px;text-align:right}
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
    S.q = k;   // 눌린 빠른 선택 버튼을 주황색으로 표시 (날짜를 직접 바꾸면 해제)
    const y = NOW.getFullYear(), m = NOW.getMonth();
    if (k === "this") { S.mode = "range"; S.from = ymd(new Date(y, m, 1)); S.to = ymd(NOW); }
    if (k === "last") { S.mode = "range"; S.from = ymd(new Date(y, m - 1, 1)); S.to = ymd(new Date(y, m, 0)); }
    if (k === "3m") { S.mode = "range"; S.from = ymd(new Date(y, m - 2, 1)); S.to = ymd(NOW); }
    if (k === "year") { S.mode = "month"; S.y = y; S.a = idx(y, 0); S.b = nowIdx; S.pick = false; }
    if (k === "lyear") { S.mode = "month"; S.y = y - 1; S.a = idx(y - 1, 0); S.b = idx(y - 1, 11); S.pick = false; }
  }

  function view() {
    const r = range(), bad = r && r.bad;
    const vend = `<div class="cph-malls">${Object.keys(VB).map((v) => `<button data-v="${v}" class="cph-mall${S.all || S.vendor === v ? " on" : ""}"${S.busy ? " disabled" : ""} aria-pressed="${S.vendor === v}"><span class="lg">${logoSvg(v)}</span><span class="nm">${VB[v]}</span></button>`).join("")}</div>`;
    const allBtn = `<div style="margin:-4px 0 10px"><button class="cph-chip${S.all ? " on" : ""}" data-all="1"${S.busy ? " disabled" : ""}>${S.all ? "☑" : "☐"} 모든 구매처 한 번에 가져오기 (쿠팡 → 네이버페이 → G마켓 → 11번가 → 빅푸드 → 식봄 차례로)</button></div>`;
    const forceChip = `<div style="margin:-2px 0 10px"><button class="cph-chip${S.force ? " on" : ""}" data-force="1"${S.busy ? " disabled" : ""}>${S.force ? "☑" : "☐"} 저장된 값 쓰지 않고 처음부터 다시 읽기</button></div>`;
    const modeSeg = `<div class="cph-seg"><button data-m="range" class="${S.mode === "range" ? "on" : ""}">기간 지정</button><button data-m="month" class="${S.mode === "month" ? "on" : ""}">월 선택</button></div>`;
    const chips = `<div class="cph-chips">${[["this", "이번 달"], ["last", "지난달"], ["3m", "최근 3개월"], ["year", "올해 전체"], ["lyear", "작년 전체"]].map(([k, t]) => `<button class="cph-chip${S.q === k ? " on" : ""}" data-q="${k}"${S.busy ? " disabled" : ""}>${t}</button>`).join("")}</div>`;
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
    const ext = S.ext === false ? `<div class="cph-note bad">크롬 확장 프로그램(자동 담기)이 이 페이지와 연결되지 않았어요. 확장을 설치·업데이트(1.9.23 이상)한 뒤 이 페이지를 새로고침(F5) 해 주세요.</div>` : "";
    const how = S.all ? `<div class="cph-note">① 아래 버튼을 누르면 <b>여섯 쇼핑몰 창이 차례로</b> 잠깐씩 열렸다 닫혀요. 한 곳씩 읽어서 <b>시간이 여섯 배 가까이</b> 걸려요. ② 로그인이 안 된 곳은 그 사이트 로그인 창이 앞으로 떠요. 직접 로그인하시면 이어져요(못 하면 그 곳만 건너뛰고 다음으로 가요). ③ 네이버페이 결제내역에 다른 쇼핑몰 주문이 겹쳐 나올 수 있어요. 같은 날·같은 금액이면 합계에서 빼지 않고 <b>중복 의심</b>으로만 표시해요.</div>` : `<div class="cph-note">① 아래 버튼을 누르면 <b>${VN[S.vendor]} 창</b>이 잠깐 열렸다 닫혀요. ② 로그인이 안 돼 있으면 ${VN[S.vendor]} 로그인 창이 앞으로 떠요. <b>그 창에서 직접 로그인</b>하시면 자동으로 이어져요. (결제는 하지 않아요) ③ 가져온 내용은 이 화면에서만 보이고 서버에 저장하지 않아요.</div>`;
    const prog = S.busy ? `<div class="cph-note" id="cph-prog">⏳ ${esc(S.msg || "가져오는 중…")}</div>` : "";
    const err = S.err ? `<div class="cph-note bad">${esc(S.err)}</div>` : "";
    const btn = S.busy ? `<button class="cph-go cph-stop" id="cph-stop">멈추기</button>` : `<button class="cph-go" id="cph-go"${r && !bad ? "" : " disabled"}>${S.all ? "모든 구매처에서 한 번에 가져오기" : VN[S.vendor] + "에서 가져오기"}</button>`;
    const keep = S.busy ? document.getElementById("cph-out") : null;
    root.innerHTML = `<div class="card">${vend}${allBtn}${forceChip}${modeSeg}${chips}${pick}${sel}${ext}${how}${!S.all && S.vendor === "naver" ? `<div class="cph-note">네이버페이 결제내역을 읽어요. 수량·옵션은 네이버가 주지 않아 금액과 상품명 위주로 보여요.</div>` : ""}${!S.all && S.vendor === "st11" ? `<div class="cph-note">11번가는 주문이 많으면 시간이 더 걸려요. 결제수단·할인 상세는 가져오지 않고 상품 줄 위주로 보여요.</div>` : ""}${prog}${err}${btn}</div><div id="cph-out">${resultHtml()}</div>${guideHtml()}`;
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
  // 월(또는 일)별 막대: 위에 금액을 항상 보이고, 마우스를 올리면 합계와 구매처별 금액이 바로 뜹니다
  function monthShop(res) {
    const m = new Map(), dv = res.vendor && res.vendor !== "all" ? res.vendor : S.vendor;
    for (const r of res.rows) { if (r.cancel || r.date === null) continue; const k = monthKey(r.date), o = m.get(k) || {}, s = r.shop || dv; o[s] = (o[s] || 0) + (r.amount || 0); m.set(k, o); }
    return m;
  }
  const isDay = (st) => st.months.length > 0 && /^\d+$/.test(st.months[0][0]);
  const manwon = (v) => (v >= 10000 ? Math.round(v / 1000) / 10 + "만" : String(v));
  function barsHtml(st, res, top, max, extra) {
    const ms = isDay(st) ? null : monthShop(res), day = !ms;
    return `<div class="cph-bars"${extra || ""}>${st.months.map(([k, v, lab], i) => {
      let tip = (day ? lab : k.slice(0, 4) + "년 " + lab) + " " + won(v);
      if (ms) { const o = ms.get(k) || {}; const parts = ORDER.filter((s) => o[s]).map((s) => VN[s] + " " + won(o[s])); if (parts.length) tip += "\n" + parts.join("\n"); }
      const lb = !day && st.months.length <= 12 && v > 0 ? `<i>${manwon(v)}</i>` : "";
      return `<div class="${k === top && v > 0 ? "hi" : ""}" style="height:${Math.round(v / max * 100)}%" data-tip="${esc(tip)}">${lb}<small>${day && st.months.length > 12 && i % 5 !== 0 ? "" : esc(day ? lab.replace("일", "") : lab)}</small></div>`;
    }).join("")}</div>`;
  }
  // 월별 금액 표 (구매처별 + 합계)
  function monthTable(st, res) {
    if (isDay(st) || st.months.length < 2) return "";
    const ms = monthShop(res), shops = ORDER.filter((s) => [...ms.values()].some((o) => o[s]));
    const tot = {}; let all = 0;
    const rows = st.months.map(([k, v, lab]) => { const o = ms.get(k) || {}; shops.forEach((s) => { tot[s] = (tot[s] || 0) + (o[s] || 0); }); all += v; return `<tr><td>${k.slice(0, 4)}년 ${esc(lab)}</td>${shops.map((s) => `<td>${o[s] ? won(o[s]) : "-"}</td>`).join("")}<td><b>${v ? won(v) : "-"}</b></td></tr>`; }).join("");
    return `<div class="cph-mt"><b>월별 금액 (취소 제외)</b><table><thead><tr><th>월</th>${shops.map((s) => `<th>${VN[s]}</th>`).join("")}<th>합계</th></tr></thead><tbody>${rows}<tr class="t"><td>합계</td>${shops.map((s) => `<td>${won(tot[s] || 0)}</td>`).join("")}<td>${won(all)}</td></tr></tbody></table></div>`;
  }
  const ORDER = ["coupang", "naver", "gmarket", "st11", "bigfood", "foodspring"];
  function shopHtml(res) {
    if (!res.parts) return "";
    const sums = {}; res.rows.forEach((r) => { if (!r.cancel) sums[r.shop] = (sums[r.shop] || 0) + (r.amount || 0); });
    const dups = res.rows.filter((r) => r.dup).length;
    return `<div class="cph-cats">${ORDER.map((v) => { const p = res.parts[v];
      if (!p) return `<span class="cph-cc no"><b>${VN[v]}</b> 건너뜀</span>`;
      if (p.err) return `<span class="cph-cc" style="background:#fde8e8;color:#9b1c1c"><b>${VN[v]}</b> 읽지 못함 · ${esc(p.err)}</span>`;
      return `<span class="cph-cc"><b>${VN[v]}</b> ${won(sums[v] || 0)} <small>${p.n}줄${p.stopped ? " · 중단" : ""}${p.truncated ? " · 일부" : ""}</small></span>`; }).join("")}</div>${dups ? `<div class="cph-note">네이버페이 ${dups}줄이 다른 쇼핑몰 주문과 <b>같은 날·같은 금액</b>이라 '중복 의심'으로 표시했어요. 합계에서는 빼지 않았으니, ⚠ 줄을 눌러 확인해 주세요.</div>` : ""}`;
  }
  function resultHtml() {
    const res = S.res; if (!res) return "";
    const st = stats(res), max = Math.max(1, ...st.months.map((x) => x[1])), top = st.months.reduce((p, c) => (c[1] > p[1] ? c : p), ["", -1])[0];
    const imgOk = (u) => { try { const x = new URL(u); return x.protocol === "https:" && imgHost.test(x.hostname); } catch (e) { return false; } };
    const list = res.rows.filter((r) => !S.onlyChk || chkOf(r)).map((r) => `<div class="cph-item${r.cancel ? " off" : ""}">${imgOk(r.img) ? `<img class="cph-ph" src="${esc(r.img)}" referrerpolicy="no-referrer" alt="">` : `<div class="cph-ph"></div>`}<div class="t">${chkOf(r) ? `<span class="cph-warn" title="${esc(chkOf(r))}">⚠ ${esc(chkOf(r))}</span> ` : ""}${esc(r.name)}${r.opt ? " · " + esc(r.opt) : ""}<small>${dstr(r.date)} · ${r.qty === null ? "" : r.qty + "개 · "}${esc(r.status || "")}${r.seller ? " · " + esc(r.seller) : ""}</small></div><select class="cph-cat" data-ck="${esc(nk(r.name))}" title="분류 바꾸기">${CATS.map((c) => `<option${c === catOf(r) ? " selected" : ""}>${esc(c)}</option>`).join("")}<option value="__new">＋ 새 분류 만들기…</option></select><div class="p">${won(r.amount)}</div></div>`).join("");
    return `<div class="card"><div class="cph-ok">${res.partial ? "⏳ 읽는 중… (읽은 만큼 먼저 보여 드려요)" : "✔ 가져오기 " + (res.stopped ? "중단 (여기까지)" : "완료")}<small>${esc(S.resLabel || "")}${res.cacheNote ? " · " + esc(res.cacheNote) : ""}${res.truncated ? " · 쪽 수 한도에 닿아 일부만 읽었을 수 있어요" : ""}</small></div>
${shopHtml(res)}<div class="cph-kpi"><div><small>주문</small><b>${st.orders}건</b></div><div><small>합계(취소 제외)</small><b>${won(st.sum)}</b></div>${st.canc ? `<div><small>취소·반품</small><b>${st.canc}건</b></div>` : ""}${chkCount(res) ? `<div><button class="cph-chip${S.onlyChk ? " on" : ""}" data-chk="1" style="border-color:#e0a000"><small style="display:block">⚠ 확인 필요</small><b>${chkCount(res)}건${S.onlyChk ? " (전체 보기)" : " (눌러서 보기)"}</b></button></div>` : ""}</div>
${res.partial ? "" : catHtml(res)}
${st.months.length > 1 && st.months.length <= 36 ? barsHtml(st, res, top, max) + monthTable(st, res) : ""}
${res.rows.length ? `<div class="cph-feed done">${list}</div>` : `<p class="muted">이 기간에는 구매내역이 없어요.</p>`}
${res.partial || !res.rows.length ? "" : priceHtml(res)}
${res.partial ? "" : `<div class="cph-act"><button class="p" id="cph-xls">엑셀 저장</button><button class="p" id="cph-drive"${S.drive ? " disabled" : ""}>${S.drive ? "저장 중…" : "구글 스프레드시트 저장"}</button><button id="cph-copy">복사</button></div><div class="cph-note" id="cph-dmsg" style="display:${S.dmsg ? "flex" : "none"};align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap${S.dbad ? ";background:#fde8e8;color:#9b1c1c" : ""}"><span>${esc(S.dmsg || "")}</span>${S.durl ? `<a class="cph-chip on" href="${esc(S.durl)}" target="_blank" rel="noopener" style="text-decoration:none;white-space:nowrap">보러가기 ↗</a>` : ""}</div><div style="text-align:right"><button class="cph-chip" id="cph-dset">드라이브 연결 설정</button></div>`}</div>`;
  }

  const kd = (ms) => { const d = new Date(ms); return d.getFullYear() + "년" + pad(d.getMonth() + 1) + "월" + pad(d.getDate()) + "일"; };
  function names(res) {   // 폴더: 쿠팡구매내역2026년(시작일의 연도) / 파일: 2026년09월01일_2026년09월30일
    return { folder: VN[res.vendor || S.vendor] + "구매내역" + new Date(res.t0).getFullYear() + "년", file: kd(res.t0) + "_" + kd(res.t1 - 86400000) };
  }
  const imgFx = (u) => { try { const x = new URL(u); return x.protocol === "https:" ? '=IMAGE("' + String(u).replace(/"/g, '""') + '")' : ""; } catch (e) { return ""; } };

  // ---- 지출 분류 (단어 규칙 + 사장님이 고친 것은 기억) ----
  const CATS = [];   // 기본 분류 + 사장님이 만든 분류 (refreshCats가 채움)
  const CAT_KW = [["PC 부품", /마우스|키보드|모니터|헤드셋|케이블|그래픽|SSD|HDD|메모리|파워서플라이|케이스|쿨러|HDMI|USB|랜선|허브|웹캠|스피커|장패드|마우스패드|컴퓨터|노트북|공유기|멀티탭|어댑터|충전기/i],
    ["청소용품", /세제|청소|물티슈|휴지|티슈|비닐|봉투|락스|세정|걸레|수세미|방향제|탈취|알콜|소독|살균|장갑|쓰레기|스왑|마스크|손소독|빗자루|대걸레/],
    ["음료", /생수|삼다수|아이시스|음료|커피|콜라|사이다|주스|에너지|몬스터|레드불|보리차|녹차|홍차|탄산|우유|이온|스프라이트|펩시|웰치스|박카스|핫식스|맥심|카누|티백|라떼|하이볼/],
    ["먹거리", /라면|과자|스낵|김밥|감자|양파|버섯|시금치|대란|계란|쌀|밥|소스|통조림|두부|견과|땅콩|빵|치즈|젤리|초콜릿|사탕|햄|스팸|고기|식품|간식|핫도그|만두|떡|과일|채소|파인애플|옥수수|콘|김치|라이스|팝콘|오징어|육포|시리얼|참치|고구마|무항생제|국내산|알배기|대파/]];
  const nk = (t) => String(t || "").replace(/\s+/g, "").toLowerCase().slice(0, 60);
  const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v === null ? d : v; } catch (e) { return d; } };
  // 사장님이 만든 분류: [{n:"포장·소모품", kw:"박스, 테이프"}] — 이 크롬에만 저장
  const myCats = () => { const a = lsGet("cph_cats", []); return Array.isArray(a) ? a.filter((x) => x && typeof x.n === "string" && x.n) : []; };
  const saveCats = (a) => { try { localStorage.setItem("cph_cats", JSON.stringify(a)); } catch (e) {} refreshCats(); };
  function refreshCats() { CATS.length = 0; CATS.push("먹거리", "음료", "PC 부품", "청소용품", "개인 구매", ...myCats().map((x) => x.n), "분류 못함"); }
  refreshCats();
  function catName(raw) {   // 새 이름 검사: 비었거나 겹치거나 너무 길면 안내 문구를 돌려줌
    const n = String(raw || "").trim().replace(/\s+/g, " ");
    if (!n) return { err: "이름을 적어 주세요." };
    if (n.length > 12) return { err: "이름은 12글자까지만 돼요." };
    if (/[<>"'\\]/.test(n)) return { err: "이름에 쓸 수 없는 글자가 있어요." };
    if (CATS.includes(n)) return { err: "이미 있는 이름이에요." };
    return { n };
  }
  function catOf(r) {
    const mp = lsGet("cph_cat_map", {}), k = nk(r.name);
    if (mp[k] && CATS.includes(mp[k])) return mp[k];
    const t = r.name + " " + (r.opt || "");
    for (const c of myCats()) { const ws = String(c.kw || "").split(/[,，、\n]/).map((x) => x.trim().toLowerCase()).filter(Boolean); if (ws.some((w) => t.toLowerCase().includes(w))) return c.n; }
    for (const [c, re] of CAT_KW) if (re.test(t)) return c;
    return "분류 못함";
  }
  function catSums(res) {
    const m = new Map(CATS.map((c) => [c, { sum: 0, n: 0 }]));
    for (const r of res.rows) { const c = catOf(r), o = m.get(c); o.n++; if (!r.cancel) o.sum += r.amount || 0; }
    return m;
  }
  function catHtml(res) {
    const m = catSums(res), tot = [...m.values()].reduce((a, o) => a + o.sum, 0) || 1, mine = myCats().map((x) => x.n);
    const chips = CATS.map((c) => { const o = m.get(c); if (!o || !o.n) return ""; return `<span class="cc${c === "개인 구매" ? " me" : ""}${c === "분류 못함" ? " no" : ""}${mine.includes(c) ? " new" : ""}"><b>${esc(c)}</b> ${won(o.sum)} <small>${Math.round(o.sum / tot * 100)}%</small></span>`.replace('class="cc', 'class="cph-cc'); }).join("");
    const rows = CATS.filter((c) => c !== "분류 못함").map((c) => { const i = mine.indexOf(c); if (i < 0) return `<div class="cph-cr"><span class="n">${esc(c)}</span><span class="k">${c === "개인 구매" ? "기본 분류 (자동 분류 안 함)" : "기본 분류"}</span><span class="lock">🔒</span></div>`; const x = myCats()[i]; return `<div class="cph-cr"><span class="n"><b>${esc(c)}</b></span><span class="k">${x.kw ? "자동: " + esc(x.kw) : "직접 고를 때만 써요"}</span><button class="cph-mini" data-cren="${i}" title="이름 바꾸기">✎</button><button class="cph-mini x" data-cdel="${i}">삭제</button></div>`; }).join("");
    const panel = S.catMgr ? `<div class="cph-cpn"><b>분류 관리</b>${rows}<div class="cph-cr" style="border:0"><input id="cph-cn" placeholder="새 분류 이름" maxlength="12" value="${esc(S.cn || "")}"><input id="cph-ck" placeholder="자동으로 넣을 단어 (선택) 예: 박스, 테이프" value="${esc(S.ck || "")}"><button class="cph-chip on" id="cph-cadd">＋ 추가</button></div>${S.cerr ? `<div class="cph-note bad">${esc(S.cerr)}</div>` : ""}<div class="cph-note">단어를 적어 두면 <b>앞으로 가져올 때 그 단어가 들어간 상품이 자동으로 그 분류</b>가 돼요. 비워 두면 직접 고를 때만 써요. 만든 분류는 이 크롬에만 저장돼요.</div></div>` : "";
    return `<div class="cph-cats">${chips}<button class="cph-chip on" id="cph-cmgr">⚙ 분류 관리</button></div>${panel}`;
  }
  // ---- 반복 구매 단가 비교 (이름+옵션이 같은 상품을 개당 가격으로 비교) ----
  function packOf(name) { const m = String(name).match(/(\d{1,4})\s*(?:개입|입|ea|EA|팩|롤|병|캔|봉|매)(?![가-힣])/); const n = m ? Number(m[1]) : 1; return n >= 1 && n <= 1000 ? n : 1; }
  function priceTable(res) {
    const g = new Map();
    for (const r of res.rows) {
      if (r.cancel || r.date === null || !r.amount || !(r.qty > 0)) continue;
      const k = nk(r.name + "|" + (r.opt || "")), mo = monthKey(r.date), pk = packOf(r.name);
      const o = g.get(k) || { key: k, name: r.name + (r.opt ? " · " + r.opt : ""), pack: pk, m: new Map() };
      const x = o.m.get(mo) || { amt: 0, units: 0, first: r.date }; x.amt += r.amount; x.units += r.qty * pk; x.first = Math.min(x.first, r.date); o.m.set(mo, x); g.set(k, o);
    }
    const months = [...new Set([...g.values()].flatMap((o) => [...o.m.keys()]))].sort(), stars = new Set(lsGet("cph_star", [])), items = [];
    for (const o of g.values()) {
      if (o.m.size < 2) continue;
      const seq = [...o.m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([mo, x]) => [mo, x.amt / x.units]);
      const last = seq[seq.length - 1][1], prev = seq[seq.length - 2][1], first = seq[0][1];
      items.push({ key: o.key, name: o.name, pack: o.pack, vals: new Map(seq), last, chgPrev: prev ? last / prev - 1 : 0, chgFirst: first ? last / first - 1 : 0, star: stars.has(o.key) });
    }
    items.sort((a, b) => (b.star - a.star) || (Math.abs(b.chgFirst) - Math.abs(a.chgFirst)));
    return { months, items };
  }
  const pct = (v) => (Math.abs(v) < 0.0005 ? "변화 없음" : (v > 0 ? "▲ " : "▼ ") + Math.abs(v * 100).toFixed(1) + "%");
  function priceHtml(res) {
    const pt = priceTable(res);
    if (!pt.months.length || pt.months.length < 2) return `<details class="cph-det"><summary>📈 반복 구매 단가 비교</summary><p class="muted" style="margin:8px 0">두 달 이상을 한 번에 가져오면 같은 상품의 개당 가격을 비교해 드려요.</p></details>`;
    if (!pt.items.length) return `<details class="cph-det"><summary>📈 반복 구매 단가 비교</summary><p class="muted" style="margin:8px 0">두 달 이상 산 같은 상품(이름·옵션이 같은 것)이 아직 없어요.</p></details>`;
    return `<details class="cph-det" open><summary>📈 반복 구매 단가 비교 <small>(개당 가격 · ${pt.items.length}개 상품)</small></summary><div style="overflow-x:auto"><table class="cph-tb"><tr><th>⭐</th><th>상품</th>${pt.months.map((m) => `<th>${esc(m.slice(5))}월</th>`).join("")}<th>지난 구매 대비</th><th>첫 구매 대비</th></tr>${pt.items.slice(0, 40).map((it) => `<tr><td><button class="cph-star${it.star ? " on" : ""}" data-star="${esc(it.key)}">${it.star ? "⭐" : "☆"}</button></td><td class="l">${esc(it.name)}${it.pack > 1 ? ` <small>(${it.pack}개입)</small>` : ""}</td>${pt.months.map((m) => `<td class="r">${it.vals.has(m) ? Math.round(it.vals.get(m)).toLocaleString("ko-KR") + "원" : "—"}</td>`).join("")}<td class="${it.chgPrev > 0.0005 ? "up" : it.chgPrev < -0.0005 ? "dn" : ""}">${pct(it.chgPrev)}</td><td class="${it.chgFirst > 0.0005 ? "up" : it.chgFirst < -0.0005 ? "dn" : ""}">${pct(it.chgFirst)}</td></tr>`).join("")}</table></div><p class="muted" style="font-size:12.5px;margin-top:6px">이름과 옵션이 똑같은 상품만 묶어요. "24개입"처럼 이름 속 묶음 수로 개당 가격을 계산하는데, 맞지 않을 수 있어요(확인 안 됨).</p></details>`;
  }
  // 확인 필요: 일부 취소·반품이 섞인 줄, 날짜·금액을 못 읽은 줄 (합계가 어긋날 수 있어 따로 표시)
  function chkOf(r) {
    const w = [];
    if (r.date === null || r.date === undefined) w.push("날짜 못 읽음");
    if (r.amount === null || r.amount === undefined || Number.isNaN(r.amount)) w.push("금액 못 읽음");
    if (!r.cancel && /반품|취소|환불|교환/.test(r.status || "")) w.push("일부 취소·반품 의심");
    if (r.dup) w.push(r.dup);
    return w.join(", ");
  }
  const chkCount = (res) => res.rows.reduce((a, r) => a + (chkOf(r) ? 1 : 0), 0);
  const WD = "일월화수목금토";
  const PAL = [["#FFF3D6", "#FDE2A6"], ["#E8F3FF", "#BBDDFA"], ["#EAF7E8", "#C2E8BD"], ["#FDEBF3", "#F8C4DA"], ["#F1ECFF", "#D5C8FA"]];   // [연한 색, 합계 칸 진한 색]
  const GREY = "#F3F3F3", LINE = "#C47F00";
  // 시트 맨 위에 제목 줄 + 합계 줄을 붙이고(머리글은 3행), 서식을 지시한다. 아래 모든 행 번호는 이 3줄을 기준으로 한다.
  function frame(sh, w, title, left, total, notot) {
    const t = new Array(w).fill(""), u = new Array(w).fill("");
    t[0] = title;
    if (notot) u[0] = left; else { if (w >= 5) { u[0] = left; u[w - 2] = "합계 (취소 제외)"; } else { u[0] = "합계 (취소 제외)"; } u[w - 1] = total; }
    sh.values = [t, u, ...sh.values];
    sh.merges = [[1, 1, 1, w], [2, 1, 1, notot ? w : (w >= 5 ? w - 2 : w - 1)], ...(sh.merges || [])];
    sh.styles = [[1, 1, 1, w, { bg: "#F4A300", fc: "#ffffff", b: true, size: 16, al: "left" }], [2, 1, 1, w, { bg: "#FFF3D6", fc: "#6b4a00", b: true, size: 11, al: "left" }], [2, w >= 5 ? w - 1 : w, 1, 1, { b: true, al: "right", fc: "#8a5a00" }], [2, w, 1, 1, { b: true, size: 14, al: "right", fc: "#C47F00" }], [3, 1, 1, w, { bg: "#F3F3F3", b: true, al: "center" }], ...(sh.styles || [])];
    sh.heights = [[1, 1, 42], [2, 1, 32], [3, 1, 28], ...(sh.heights || [])];
    sh.nf = [...(sh.nf || []), [w, "#,##0"]];
    sh.freeze = 3; sh.border = true;
    return sh;
  }
  const sumOf = (rows) => rows.reduce((a, r) => a + (r.cancel ? 0 : (r.amount || 0)), 0);
  const ordersOf = (rows) => new Set(rows.filter((r) => !r.cancel).map((r) => r.order)).size;
  // 월별 일별정리 + 일별합계: 기간 안의 모든 날짜를 표시, 하루 여러 건이면 여러 줄, 날짜마다 색, 날짜 경계는 굵은 선
  function dailySheets(res) {
    const out = [], d0 = new Date(res.t0), last = new Date(res.t1 - 86400000), vn = VN[res.vendor || S.vendor];
    let y = d0.getFullYear(), m = d0.getMonth();
    while (y < last.getFullYear() || (y === last.getFullYear() && m <= last.getMonth())) {
      const dim = new Date(y, m + 1, 0).getDate();
      const from = (y === d0.getFullYear() && m === d0.getMonth()) ? d0.getDate() : 1;
      const to = (y === last.getFullYear() && m === last.getMonth()) ? last.getDate() : dim;
      const byDay = new Map(), inMonth = [];
      for (const r of res.rows) { if (r.date === null) continue; const dt = new Date(r.date); if (dt.getFullYear() === y && dt.getMonth() === m) { inMonth.push(r); const k = dt.getDate(); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(r); } }
      const period = y + "." + pad(m + 1) + "." + pad(from) + " ~ " + y + "." + pad(m + 1) + "." + pad(to);
      const left = "기간 " + period + "  ·  주문 " + ordersOf(inMonth) + "건  ·  상품 " + inMonth.length + "줄";
      const total = sumOf(inMonth), ttl = "🛒 " + vn + " " + y + "년 " + (m + 1) + "월 ";
      // --- 일별정리 ---
      const values = [["일", "요일", "사진", "상품명", "수량", "금액", res.vendor === "all" ? "쇼핑몰 / 판매자" : "판매자", "상태", "일 합계"]], merges = [], styles = [], heights = [];
      let row = 4, ci = 0;
      for (let day = from; day <= to; day++) {
        const items = byDay.get(day) || [], n = Math.max(1, items.length), sum = sumOf(items), wd = WD[new Date(y, m, day).getDay()];
        const has = items.length > 0, pal = has ? PAL[ci++ % PAL.length] : null;
        for (let j = 0; j < n; j++) {
          const r = items[j];
          values.push([j === 0 ? day + "일" : "", j === 0 ? wd : "", r ? imgFx(r.img) : "", r ? r.name + (r.opt ? " · " + r.opt : "") : "", r ? r.qty : "", r ? r.amount : "", r ? r.seller : "", r ? r.status + (r.cancel ? " (합계 제외)" : "") : "", j === 0 ? sum : ""]);
        }
        heights.push([row, n, has ? 54 : 24]);
        if (n > 1) merges.push([row, 1, n, 1], [row, 2, n, 1], [row, 9, n, 1]);
        if (has) {
          styles.push([row, 1, n, 8, { bg: pal[0] }], [row, 1, n, 2, { b: true, al: "center" }], [row, 9, n, 1, { bg: pal[1], b: true, size: 13, al: "right" }]);
          items.forEach((r, j) => { if (r.cancel) styles.push([row + j, 3, 1, 6, { fc: "#aaaaaa", strike: true }]); });
        } else styles.push([row, 1, 1, 9, { bg: GREY, fc: "#b5b5b5" }], [row, 1, 1, 2, { al: "center" }], [row, 9, 1, 1, { al: "right" }]);
        styles.push([row, 1, 1, 9, { bt: LINE }]);
        row += n;
      }
      values.push(["", "", "", (m + 1) + "월 합계 (취소 제외)", "", "", "", "", total]);
      styles.push([row, 1, 1, 9, { bg: "#F4A300", fc: "#ffffff", b: true, size: 13 }], [row, 9, 1, 1, { al: "right" }]);
      heights.push([row, 1, 34]);
      out.push(frame({ name: y + "-" + pad(m + 1) + " 일별정리", values, merges, styles, heights, nf: [[6, "#,##0"], [9, "#,##0"]], widths: [[1, 56], [2, 46], [3, 70], [4, 330], [5, 50], [6, 90], [7, 150], [8, 130], [9, 110]] }, 9, ttl + "일별정리", left, total));
      // --- 일별합계 (병합 없음: 금액 칸만 복사해 붙여넣기용) ---
      const v2 = [["일", "요일", "일 합계"]], st2 = [], hg2 = []; let r2 = 4, c2 = 0;
      for (let day = from; day <= to; day++) {
        const items = byDay.get(day) || [], sum = sumOf(items), has = items.length > 0, pal = has ? PAL[c2++ % PAL.length] : null;
        v2.push([day + "일", WD[new Date(y, m, day).getDay()], sum]);
        st2.push(has ? [r2, 1, 1, 2, { bg: pal[0], b: true, al: "center" }] : [r2, 1, 1, 2, { bg: GREY, fc: "#b5b5b5", al: "center" }]);
        st2.push(has ? [r2, 3, 1, 1, { bg: pal[1], b: true, al: "right" }] : [r2, 3, 1, 1, { bg: GREY, fc: "#b5b5b5", al: "right" }]);
        r2++;
      }
      v2.push(["", (m + 1) + "월 합계", total]);
      st2.push([r2, 1, 1, 3, { bg: "#F4A300", fc: "#ffffff", b: true, size: 12 }], [r2, 3, 1, 1, { al: "right" }]);
      hg2.push([4, r2 - 4, 26], [r2, 1, 32]);
      out.push(frame({ name: y + "-" + pad(m + 1) + " 일별합계", values: v2, styles: st2, heights: hg2, nf: [[3, "#,##0"]], widths: [[1, 80], [2, 80], [3, 130]] }, 3, ttl + "일별합계", "", total));
      m++; if (m > 11) { m = 0; y++; }
    }
    return out;
  }

  // 월 마감 대조표: 주문 단위. 파란 칸은 자동, 노란 칸은 사장님이 시트에서 직접 적고 차액이 자동 계산된다.
  function closeSheets(res) {
    const vn = VN[res.vendor || S.vendor], by = new Map(), loose = [];
    res.rows.forEach((r, i) => {
      if (r.date === null) return;
      const id = r.order || ("행" + i), o = by.get(id) || { id, d: r.date, name: r.name, n: 0, off: 0, sum: 0, st: r.status };
      o.n++; if (r.cancel) o.off++; else o.sum += r.amount || 0; o.d = Math.min(o.d, r.date); by.set(id, o);
    });
    const months = new Map();
    for (const o of by.values()) { const k = monthKey(o.d); if (!months.has(k)) months.set(k, []); months.get(k).push(o); }
    const out = [];
    for (const k of [...months.keys()].sort()) {
      const list = months.get(k).sort((a, b) => b.d - a.d), n = list.length, e = 4 + n, y = Number(k.slice(0, 4)), mo = Number(k.slice(5, 7));
      const rows = list.map((o) => [o.id, dstr(o.d), o.name + (o.n > 1 ? " 외 " + (o.n - 1) + "건" : ""), o.sum, o.off === o.n ? "전부 취소·반품" : o.off ? "일부 취소 (" + o.off + "/" + o.n + ")" : o.st || "", false, "", "", "", ""]);
      const values = [["🧾 " + vn + " " + y + "년 " + mo + "월 마감 대조표", "", "", "", "", "", "", "", "", ""],
        ["화면 합계(취소 제외)", "실제 결제액 합계", "환불액 합계", "차액 합계", "영수증 확인", "", "", "", "", ""],
        ["=SUM(D5:D" + e + ")", "=SUM(G5:G" + e + ")", "=SUM(I5:I" + e + ")", "=SUM(J5:J" + e + ")", '=COUNTIF(F5:F' + e + ',TRUE)&" / "&COUNTA(A5:A' + e + ')', "", "", "", "", ""],
        ["주문번호", "결제일", "대표상품", "상품금액 (취소 제외)", "상태", "영수증 확인", "실제 결제액", "환불일", "환불액", "차액"]];
      rows.forEach((r, i) => { const x = 5 + i; r[9] = '=IF(G' + x + '="","확인 전",G' + x + '-N(I' + x + ')-D' + x + ')'; values.push(r); });
      out.push({ name: k + " 마감대조", values, freeze: 4, border: true, nf: [[4, "#,##0"], [7, "#,##0"], [9, "#,##0"], [10, "#,##0"]],
        merges: [[1, 1, 1, 10]], cb: [[5, 6, n, 1]],
        widths: [[1, 150], [2, 100], [3, 300], [4, 130], [5, 130], [6, 90], [7, 110], [8, 90], [9, 100], [10, 110]],
        heights: [[1, 1, 42], [2, 1, 24], [3, 1, 34], [4, 1, 28], [5, n, 30]],
        styles: [[1, 1, 1, 10, { bg: "#F4A300", fc: "#ffffff", b: true, size: 16, al: "left" }], [2, 1, 1, 5, { bg: "#FFF3D6", fc: "#8a7a58", size: 10, al: "center" }], [3, 1, 1, 5, { bg: "#FFF3D6", b: true, size: 14, al: "center" }],
          [4, 1, 1, 10, { bg: "#F3F3F3", b: true, al: "center" }], [5, 1, n, 5, { bg: "#EAF3FF" }], [5, 6, n, 4, { bg: "#FFF3D6" }], [5, 6, n, 1, { al: "center" }], [5, 10, n, 1, { b: true, al: "right" }], [5, 4, n, 1, { al: "right" }]],
        cf: [[5, 10, n, 1, '=AND(ISNUMBER($J5),$J5<>0)', "#FDE8E8", "#9B1C1C"], [5, 10, n, 1, '=AND(ISNUMBER($J5),$J5=0)', "#E4F4E2", "#1F6B2C"], [5, 1, n, 10, '=$E5="전부 취소·반품"', null, "#AAAAAA"]] });
    }
    return out;
  }
  // live=true(구글 시트): '구매내역'의 분류 칸을 바꾸면 합계가 자동으로 바뀌는 수식. false(엑셀): 숫자 그대로.
  function catSheet(res, vn, period, live) {
    const m = catSums(res), n = res.rows.length, e = 3 + CATS.length, E = 3 + Math.max(n, 1);
    const J = "'구매내역'!$J$4:$J$" + E, I = "'구매내역'!$I$4:$I$" + E, G = "'구매내역'!$G$4:$G$" + E;
    const values = [["분류", "금액 (취소 제외)", "비율", "상품 줄 수"]];
    CATS.forEach((c, i) => {
      const x = 4 + i, o = m.get(c);
      values.push(live ? [c, "=SUMPRODUCT((" + J + "=A" + x + ")*ISERROR(SEARCH(\"합계 제외\"," + I + "))*" + G + ")", "=IF(SUM($B$4:$B$" + e + ")=0,0,B" + x + "/SUM($B$4:$B$" + e + "))", "=COUNTIF(" + J + ",A" + x + ")"] : [c, o.sum, 0, o.n]);
    });
    const total = [...m.values()].reduce((a, o) => a + o.sum, 0);
    if (!live) values.slice(1).forEach((r) => { r[2] = total ? r[1] / total : 0; });
    const sh = { name: "분류별합계", values, nf: [[2, "#,##0"], [3, "0.0%"]], widths: [[1, 130], [2, 150], [3, 90], [4, 110]], heights: [[4, CATS.length, 28]],
      styles: [[4 + CATS.indexOf("개인 구매"), 1, 1, 4, { bg: "#FDEBF3" }], [4 + CATS.indexOf("분류 못함"), 1, 1, 4, { bg: "#F3F3F3", fc: "#888888" }]] };
    return frame(sh, 4, "🧺 " + vn + " 분류별 합계", "기간 " + period + (live ? "  ·  구매내역의 '분류' 칸을 바꾸면 자동으로 계산돼요" : ""), live ? "=SUM(B4:B" + e + ")" : total);
  }
  function priceSheet(res, vn) {
    const pt = priceTable(res); if (pt.months.length < 2 || !pt.items.length) return null;
    const w = 2 + pt.months.length + 3, hdr = ["상품", "묶음수", ...pt.months.map((x) => x.slice(5) + "월 개당가"), "지난 구매 대비", "첫 구매 대비", "별표"];
    const values = [hdr, ...pt.items.map((it) => ["" + it.name, it.pack, ...pt.months.map((x) => (it.vals.has(x) ? Math.round(it.vals.get(x)) : "")), it.chgPrev, it.chgFirst, it.star ? "⭐" : ""])];
    const n = pt.items.length, cm = 3 + pt.months.length;
    const sh = { name: "단가비교", values, nf: [[2, "0"], ...pt.months.map((_, i) => [3 + i, "#,##0"]), [cm, "0.0%"], [cm + 1, "0.0%"]], widths: [[1, 330], [2, 70], ...pt.months.map((_, i) => [3 + i, 100]), [cm, 110], [cm + 1, 110], [cm + 2, 60]],
      heights: [[4, n, 26]], styles: [[4, cm + 2, n, 1, { al: "center" }]],
      cf: [[4, cm, n, 2, "=AND(ISNUMBER(" + String.fromCharCode(64 + cm) + "4)," + String.fromCharCode(64 + cm) + "4>0.0005)", null, "#C0392B"], [4, cm, n, 2, "=AND(ISNUMBER(" + String.fromCharCode(64 + cm) + "4)," + String.fromCharCode(64 + cm) + "4<-0.0005)", null, "#1F6B2C"]] };
    return frame(sh, w, "📈 " + vn + " 반복 구매 단가 비교 (개당 가격)", "이름·옵션이 같은 상품만 묶음 · 이름 속 '○개입' 숫자로 개당 가격 계산 (맞지 않을 수 있음)", "", true);
  }
  // 구글 시트용 탭 정의를 엑셀 시트로 바꾼다 (병합·열 너비·숫자 서식만. 수식과 =IMAGE는 빈칸)
  function xlsSheet(X, sh) {
    const aoa = sh.values.map((r) => r.map((v) => (typeof v === "string" && v[0] === "=" ? "" : v)));
    const ws = X.utils.aoa_to_sheet(aoa);
    ws["!merges"] = (sh.merges || []).filter((a) => a[2] > 1 || a[3] > 1).map((a) => ({ s: { r: a[0] - 1, c: a[1] - 1 }, e: { r: a[0] + a[2] - 2, c: a[1] + a[3] - 2 } }));
    const cols = []; (sh.widths || []).forEach((a) => { cols[a[0] - 1] = { wpx: a[1] }; }); ws["!cols"] = cols;
    (sh.nf || []).forEach((a) => { for (let r = 1; r < aoa.length; r++) { const c = ws[X.utils.encode_cell({ r, c: a[0] - 1 })]; if (c && c.t === "n") c.z = a[1]; } });
    return ws;
  }
  // 쇼핑몰별 월 합계 (모든 구매처 한 번에 가져왔을 때만)
  function shopSheet(res, period) {
    const sums = new Map(); let any = false;
    for (const r of res.rows) { if (r.cancel || r.date === null || !r.shop) continue; const k = monthKey(r.date), o = sums.get(k) || {}; o[r.shop] = (o[r.shop] || 0) + (r.amount || 0); sums.set(k, o); any = true; }
    if (!any) return null;
    const ms = [...sums.keys()].sort(), tot = {}, values = [["월", ...ORDER.map((v) => VN[v]), "합계"]];
    ms.forEach((k) => { const o = sums.get(k); let t = 0; const row = [k.slice(0, 4) + "년 " + Number(k.slice(5)) + "월"]; ORDER.forEach((v) => { const x = o[v] || 0; t += x; tot[v] = (tot[v] || 0) + x; row.push(x || ""); }); row.push(t); values.push(row); });
    const all = ORDER.reduce((a, v) => a + (tot[v] || 0), 0); values.push(["합계", ...ORDER.map((v) => tot[v] || ""), all]);
    const n = values.length - 1, bad = ORDER.filter((v) => !res.parts[v] || res.parts[v].err).map((v) => VN[v]);
    const sh = { name: "쇼핑몰별합계", values, nf: [[2, "#,##0"], [3, "#,##0"], [4, "#,##0"], [5, "#,##0"], [6, "#,##0"]], widths: [[1, 130], [2, 120], [3, 120], [4, 120], [5, 120], [6, 130]], heights: [[4, n, 30]],
      styles: [[3 + n, 1, 1, 6, { bg: "#FFF3D6", b: true }], [4, 6, n - 1, 1, { b: true }]] };
    return frame(sh, 6, "🏬 쇼핑몰별 월 합계 (취소 제외)", "기간 " + period + (bad.length ? "  ·  못 읽은 곳: " + bad.join(", ") : ""), all);
  }
  async function book(res) {
    const X = await window.Common.loadXLSX();
    const L = res.rows.map((r) => [dstr(r.date), r.order, r.name, r.opt, r.qty, r.amount, r.seller, r.status + (r.cancel ? " (합계 제외)" : ""), catOf(r), chkOf(r), r.img]);
    const by = new Map(); for (const r of res.rows) { const o = by.get(r.order) || { d: r.date, n: r.name, c: 0, s: 0, off: true }; o.c++; if (!r.cancel) { o.s += r.amount || 0; o.off = false; } by.set(r.order, o); }
    const O = [...by].map(([id, o]) => [dstr(o.d), id, o.n + (o.c > 1 ? " 외 " + (o.c - 1) + "건" : ""), o.c, o.s, o.off ? "취소/반품" : ""]);
    const wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([["주문일", "주문번호", "상품명", "옵션", "수량", "금액", res.vendor === "all" ? "쇼핑몰 / 판매자" : "판매자", "상태", "분류", "확인 필요", "사진 주소"], ...L]), "구매내역");
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([["주문일", "주문번호", "대표상품", "줄 수", "합계(취소 제외)", "비고"], ...O]), "주문별");
    // 구글 시트용
    const vn = VN[res.vendor || S.vendor], total = sumOf(res.rows), nm = names(res);
    const period = dstr(res.t0) + " ~ " + dstr(res.t1 - 86400000), left = "기간 " + period + "  ·  주문 " + ordersOf(res.rows) + "건  ·  상품 " + res.rows.length + "줄" + (chkCount(res) ? "  ·  ⚠ 확인 필요 " + chkCount(res) + "건" : "");
    const G = res.rows.map((r, i) => [imgFx(r.img), ...L[i]]);
    const gl = { name: "구매내역", values: [["사진", "주문일", "주문번호", "상품명", "옵션", "수량", "금액", res.vendor === "all" ? "쇼핑몰 / 판매자" : "판매자", "상태", "분류", "확인 필요", "사진 주소"], ...G], nf: [[7, "#,##0"]], widths: [[1, 70], [2, 90], [3, 170], [4, 330], [5, 80], [6, 50], [7, 90], [8, 150], [9, 130], [10, 90], [11, 150], [12, 260]], dv: G.length ? [[4, 10, G.length, 1, CATS]] : [], heights: [], styles: [] };
    if (G.length) { gl.heights.push([4, G.length, 54]); res.rows.forEach((r, i) => { if (r.cancel) gl.styles.push([i + 4, 2, 1, 11, { fc: "#aaaaaa", strike: true }]); else if (i % 2) gl.styles.push([i + 4, 1, 1, 12, { bg: "#FFFBF0" }]); if (chkOf(r)) gl.styles.push([i + 4, 11, 1, 1, { bg: "#FFE9A8", fc: "#8a5a00", b: true }]); }); }
    frame(gl, 12, "🛒 " + vn + " 구매내역  ·  " + nm.file.replace("_", " ~ "), left, total);
    const ol = { name: "주문별", values: [["주문일", "주문번호", "대표상품", "줄 수", "합계(취소 제외)", "비고"], ...O], nf: [[5, "#,##0"]], widths: [[1, 90], [2, 170], [3, 360], [4, 60], [5, 120], [6, 90]] };
    frame(ol, 6, "🧾 " + vn + " 주문별 합계  ·  " + nm.file.replace("_", " ~ "), "기간 " + period + "  ·  주문 " + by.size + "건", total);
    const ps = priceSheet(res, vn), daily = dailySheets(res), shs = res.vendor === "all" ? shopSheet(res, period) : null;
    // 엑셀: 구글 시트와 같은 탭(수식·사진 제외). 마감 대조표는 체크박스·수식이 필요해서 구글 시트 전용.
    const xs = [...(shs ? [shs] : []), ...daily, catSheet(res, vn, period, false), ...(ps ? [ps] : [])];
    xs.forEach((sh) => { X.utils.book_append_sheet(wb, xlsSheet(X, sh), String(sh.name).replace(/[\[\]:*?\/\\]/g, " ").slice(0, 31)); });
    return { X, wb, sheets: [gl, ...(shs ? [shs] : []), ...daily, ...closeSheets(res), catSheet(res, vn, period, true), ...(ps ? [ps] : []), ol] };
  }
  async function saveXls() {
    const res = S.res; if (!res) return;
    const { X, wb } = await book(res);
    X.writeFile(wb, names(res).file + ".xlsx");
  }
  // 구글 드라이브 저장: 사장님 구글 계정의 Apps Script(웹 앱)가 폴더를 만들고 파일을 저장합니다. 주소·열쇠는 이 크롬에만 저장(코드에 넣지 않음).
  const GS_CODE = "// 구매내역(쿠팡·네이버·G마켓·11번가·빅푸드·식봄) → 구글 스프레드시트 저장용 Apps Script (사장님 구글 계정에서 한 번만 설정)\n// 폴더 \"쿠팡구매내역2026년\"(또는 네이버구매내역…) 이 없으면 만들고, 그 안에 구글 스프레드시트를 만듭니다.\n// 같은 이름의 시트가 이미 있으면 휴지통으로 보내고 새로 만듭니다. (사진 수식·병합·서식도 여기서 적용)\n// 아래 TOKEN 을 사장님만 아는 긴 문자로 바꾼 뒤, 관리자 사이트의 '드라이브 연결 설정'에 같은 값을 넣으세요.\nconst TOKEN = \"여기에-사장님만-아는-긴-문자를-넣으세요\";\n\nfunction doPost(e) {\n  try {\n    const d = JSON.parse(e.postData.contents);\n    if (!TOKEN || TOKEN.indexOf(\"여기에\") === 0) return out({ ok: false, error: \"스크립트의 TOKEN 을 먼저 바꿔 주세요\" });\n    if (d.token !== TOKEN) return out({ ok: false, error: \"열쇠(TOKEN)가 달라요\" });\n    const bad = /[\\\\\\/:*?\"<>|]/g;\n    const folderName = String(d.folder || \"\").replace(bad, \"\").slice(0, 60);\n    const fileName = String(d.name || \"\").replace(bad, \"\").slice(0, 100);\n    if (!folderName || !fileName || !Array.isArray(d.sheets) || !d.sheets.length) return out({ ok: false, error: \"내용이 올바르지 않아요\" });\n    const it = DriveApp.getFoldersByName(folderName);\n    const folder = it.hasNext() ? it.next() : DriveApp.createFolder(folderName);\n    // 같은 이름의 시트가 있으면 지우지 않고 보관: 새 시트가 잘 만들어진 뒤에 이름 뒤에 (이전 …)을 붙입니다.\n    const olds = [], it2 = folder.getFilesByName(fileName);\n    while (it2.hasNext()) { const f = it2.next(); if (f.getMimeType() === MimeType.GOOGLE_SHEETS) olds.push(f); }\n    olds.sort(function (x, y) { return y.getLastUpdated().getTime() - x.getLastUpdated().getTime(); });\n    const carry = olds.length ? readCarry(olds[0]) : {};   // 이전 시트의 마감 대조표에 직접 적은 값 (주문번호 기준)\n    let carried = 0, ss = null;\n    try {\n    ss = SpreadsheetApp.create(fileName);\n    d.sheets.forEach(function (sh, i) {\n      const vals = sh.values || [];\n      const w = vals.reduce(function (m, r) { return Math.max(m, r.length); }, 1);\n      const rows = vals.map(function (r) { const x = r.slice(); while (x.length < w) x.push(\"\"); return x; });\n      const ws = i === 0 ? ss.getSheets()[0].setName(String(sh.name).slice(0, 50)) : ss.insertSheet(String(sh.name).slice(0, 50));\n      if (rows.length) ws.getRange(1, 1, rows.length, w).setValues(rows);\n      if (carry[sh.name]) {   // 직접 적은 영수증 확인·실제 결제액·환불일·환불액을 새 시트로 옮김\n        for (let r = 4; r < rows.length; r++) { const c = carry[sh.name][String(rows[r][0])]; if (c) { ws.getRange(r + 1, 6, 1, 4).setValues([c]); carried++; } }\n      }\n      const hdr = !sh.freeze;\n      ws.setFrozenRows(sh.freeze || 1);\n      if (hdr) ws.getRange(1, 1, 1, w).setFontWeight(\"bold\").setBackground(\"#f3f3f3\").setHorizontalAlignment(\"center\");\n      if (rows.length) ws.getRange(1, 1, rows.length, w).setVerticalAlignment(\"middle\");\n      for (let c = 1; c <= w; c++) ws.autoResizeColumn(c);\n      if (sh.border && rows.length) ws.getRange(1, 1, rows.length, w).setBorder(true, true, true, true, true, true, \"#d6d6d6\", SpreadsheetApp.BorderStyle.SOLID);\n      (sh.nf || []).forEach(function (a) { if (rows.length > 1) ws.getRange(2, a[0], rows.length - 1, 1).setNumberFormat(a[1]); });\n      (sh.widths || []).forEach(function (a) { ws.setColumnWidth(a[0], a[1]); });\n      (sh.heights || []).forEach(function (a) { ws.setRowHeights(a[0], a[1], a[2]); });\n      (sh.merges || []).forEach(function (a) { ws.getRange(a[0], a[1], a[2], a[3]).merge(); });\n      (sh.styles || []).forEach(function (a) {\n        const r = ws.getRange(a[0], a[1], a[2], a[3]), s = a[4] || {};\n        if (s.bg) r.setBackground(s.bg);\n        if (s.fc) r.setFontColor(s.fc);\n        if (s.b) r.setFontWeight(\"bold\");\n        if (s.size) r.setFontSize(s.size);\n        if (s.strike) r.setFontLine(\"line-through\");\n        if (s.al) r.setHorizontalAlignment(s.al);\n        if (s.bt) r.setBorder(true, null, null, null, null, null, s.bt, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);\n      });\n      (sh.cb || []).forEach(function (a) { ws.getRange(a[0], a[1], a[2], a[3]).insertCheckboxes(); });\n      (sh.dv || []).forEach(function (a) {   // 목록에서 고르는 칸: [행, 열, 행수, 열수, [목록]]\n        ws.getRange(a[0], a[1], a[2], a[3]).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(a[4], true).setAllowInvalid(false).build());\n      });\n      (sh.cf || []).forEach(function (a) {   // 조건부 서식: [행, 열, 행수, 열수, 수식, 배경, 글자색]\n        const rule = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(a[4]).setRanges([ws.getRange(a[0], a[1], a[2], a[3])]);\n        if (a[5]) rule.setBackground(a[5]);\n        if (a[6]) rule.setFontColor(a[6]);\n        const rs = ws.getConditionalFormatRules(); rs.push(rule.build()); ws.setConditionalFormatRules(rs);\n      });\n      if (sh.hideGrid) ws.setHiddenGridlines(true);\n      if (rows.length && ws.getLastRow() < rows.length) throw new Error(\"저장 확인 실패: \" + sh.name);   // 줄 수가 다르면 중단\n    });\n    } catch (err) { if (ss) { try { DriveApp.getFileById(ss.getId()).setTrashed(true); } catch (e2) {} } throw err; }\n    const replaced = olds.length > 0;\n    const stamp = Utilities.formatDate(new Date(), \"Asia/Seoul\", \"M월d일 HH시mm분\");\n    const file = DriveApp.getFileById(ss.getId());\n    folder.addFile(file); DriveApp.getRootFolder().removeFile(file);\n    olds.forEach(function (f) { f.setName((fileName + \" (이전 \" + stamp + \")\").slice(0, 120)); });   // 새 시트가 잘 만들어진 뒤에만 이전 시트 이름 변경\n    return out({ ok: true, url: ss.getUrl(), replaced: replaced, carried: carried });\n  } catch (err) { return out({ ok: false, error: String(err && err.message || err).slice(0, 120) }); }\n}\nfunction readCarry(f) {\n  const m = {};\n  try {\n    SpreadsheetApp.openById(f.getId()).getSheets().forEach(function (ws) {\n      const nm = ws.getName(); if (!/마감대조$/.test(nm)) return;\n      const last = ws.getLastRow(); if (last < 5) return;\n      const v = ws.getRange(5, 1, last - 4, 9).getValues(), o = {};\n      v.forEach(function (r) { const id = String(r[0]); if (id && (r[5] === true || r[6] !== \"\" || r[7] !== \"\" || r[8] !== \"\")) o[id] = [r[5] === true, r[6], r[7], r[8]]; });\n      m[nm] = o;\n    });\n  } catch (e) {}\n  return m;\n}\nfunction doGet() { return out({ ok: true, hello: \"구매내역 스프레드시트 저장용\" }); }\nfunction out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }\n";
  const DK = "cph_drive_url", DT = "cph_drive_token";
  const URL_RE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
  function rndToken() { const a = new Uint8Array(18); crypto.getRandomValues(a); return Array.from(a, (x) => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32]).join(""); }
  function guideOpen() {
    S.guide = true; S.gu = localStorage.getItem(DK) || ""; S.gt = localStorage.getItem(DT) || rndToken(); S.gmsg = ""; S.gbad = false; view();
    const g = document.getElementById("cph-guide"); if (g) g.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function guideHtml() {
    if (!S.guide) return "";
    const A = (h, t) => `<a href="${h}" target="_blank" rel="noopener">${t}</a>`;
    return `<div class="card" id="cph-guide"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px">🔗 구글 스프레드시트 저장 연결 설정 (한 번만)</b><button class="cph-chip" id="cph-gclose">닫기</button></div>
<ol class="cph-steps">
<li><b>열쇠 정하기</b> — 아래 칸의 열쇠를 그대로 쓰시면 돼요. (다른 사람에게 알려 주지 마세요)<div class="cph-row"><input id="cph-gt" value="${esc(S.gt || "")}" spellcheck="false"><button class="cph-chip" id="cph-ggen">새로 만들기</button></div></li>
<li><b>구글 Apps Script 열기</b> — ${A("https://script.google.com/home/projects/create", "여기를 눌러 새 프로젝트 열기")} (사장님 구글 계정으로 로그인)</li>
<li><b>코드 붙여 넣기</b> — 아래 <b>코드 복사</b>를 누르고, 열린 화면의 코드 칸에서 기존 글을 모두 지운 뒤 붙여 넣기(Ctrl+V)하고 저장(Ctrl+S).<div class="cph-row"><button class="cph-chip on" id="cph-gcopy">코드 복사 (열쇠 포함)</button></div></li>
<li><b>배포하기</b> — 오른쪽 위 <b>배포 → 새 배포</b> → 톱니바퀴 <b>유형: 웹 앱</b> → 실행 사용자 <b>나</b>, 액세스 권한 <b>모든 사용자</b> → <b>배포</b>. 구글이 승인을 물으면 직접 <b>액세스 승인 → 고급 → 이동 → 허용</b>을 눌러 주세요.</li>
<li><b>주소 복사해 붙여 넣기</b> — 배포가 끝나면 나오는 <b>웹 앱 주소</b>(<code>https://script.google.com/…/exec</code>)를 복사해서 아래에 붙여 넣으세요.<div class="cph-row"><input id="cph-gu" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(S.gu || "")}" spellcheck="false"></div></li>
<li><b>시험하고 저장</b><div class="cph-row"><button class="cph-chip" id="cph-gtest">연결 시험</button><button class="cph-chip on" id="cph-gsave">저장하고 닫기</button></div></li></ol>
<div class="cph-note" id="cph-gmsg" style="display:${S.gmsg ? "block" : "none"}${S.gbad ? ";background:#fde8e8;color:#9b1c1c" : ""}">${esc(S.gmsg || "")}</div>
<p class="muted" style="font-size:12.5px">주소와 열쇠는 이 크롬에만 저장돼요. 이미 만들어 두셨다면 ${A("https://script.google.com/home", "내 프로젝트")}에서 <b>배포 → 배포 관리</b>로 주소를 다시 볼 수 있어요. 코드를 바꿨다면 <b>배포 관리 → 연필 → 새 버전 → 배포</b>를 눌러야 적용돼요.</p></div>`;
  }
  async function guideAct(id) {
    if (id === "cph-gclose") { S.guide = false; return view(); }
    if (id === "cph-ggen") { S.gt = rndToken(); return view(); }
    if (id === "cph-gcopy") {
      const t = (S.gt || "").trim(); if (!t) { S.gmsg = "열쇠 칸이 비어 있어요."; S.gbad = true; return view(); }
      try { await navigator.clipboard.writeText(GS_CODE.replace(/const TOKEN = "[^"]*";/, 'const TOKEN = "' + t.replace(/["\\]/g, "") + '";')); S.gmsg = "코드를 복사했어요. Apps Script 화면에 붙여 넣으세요."; S.gbad = false; } catch (e) { S.gmsg = "복사하지 못했어요."; S.gbad = true; }
      return view();
    }
    const u = (S.gu || "").trim(), t = (S.gt || "").trim();
    if (id === "cph-gtest" || id === "cph-gsave") {
      if (!URL_RE.test(u)) { S.gmsg = "주소 모양이 달라요. https://script.google.com/macros/s/…/exec 로 끝나는 주소여야 해요."; S.gbad = true; return view(); }
      if (!t) { S.gmsg = "열쇠 칸이 비어 있어요."; S.gbad = true; return view(); }
      if (id === "cph-gtest") {
        S.gmsg = "연결 확인 중…"; S.gbad = false; view();
        try { const r = await fetch(u, { redirect: "follow" }), j = await r.json(); S.gmsg = j && j.ok ? "✅ 연결됐어요. 저장하고 닫기를 눌러 주세요." : "응답이 이상해요. 배포 설정(액세스: 모든 사용자)을 확인해 주세요."; S.gbad = !(j && j.ok); }
        catch (e) { S.gmsg = "연결하지 못했어요. 배포 설정(웹 앱 / 액세스: 모든 사용자)과 주소를 확인해 주세요."; S.gbad = true; }
        return view();
      }
      localStorage.setItem(DK, u); localStorage.setItem(DT, t); S.guide = false; S.dmsg = "✅ 연결 설정을 저장했어요. 이제 구글 스프레드시트 저장을 눌러 주세요."; S.dbad = false; return view();
    }
  }
  async function saveDrive() {
    const res = S.res; if (!res) return;
    const c = { u: localStorage.getItem(DK) || "", t: localStorage.getItem(DT) || "" };
    if (!URL_RE.test(c.u) || !c.t) { S.dmsg = "먼저 구글 연결 설정을 한 번 해 주세요."; S.dbad = false; guideOpen(); return; }
    S.drive = true; S.durl = ""; S.dmsg = "구글 스프레드시트로 만드는 중…"; S.dbad = false; view();
    try {
      const { sheets } = await book(res), nm = names(res), part = !!(res.stopped || res.truncated || res.incomplete || !res.rows.length), fname = nm.file + (part ? " (일부)" : "");
      const r = await fetch(c.u, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ token: c.t, folder: nm.folder, name: fname, sheets }) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "저장 실패");
      S.dmsg = "✅ 구글 스프레드시트로 저장했어요: " + nm.folder + " / " + fname + (part ? " — 끝까지 읽지 못해 이름에 (일부)를 붙였어요" : "") + (j.replaced ? " · 같은 이름이 있어 이전 것은 '(이전 …)'으로 보관했어요" + (j.carried ? " (직접 적은 영수증 확인 값 " + j.carried + "줄은 새 시트로 옮겼어요)" : "") : ""); S.dbad = false; S.durl = /^https:\/\/docs\.google\.com\/spreadsheets\//.test(String(j.url || "")) ? String(j.url) : "";
    } catch (e) { S.dmsg = "스프레드시트 저장 실패: " + (e.message || e) + " — 연결 설정을 확인해 주세요."; S.dbad = true; }
    S.drive = false; view();
  }
  async function copyTsv() {
    const res = S.res; if (!res) return;
    const t = [["주문일", "주문번호", "상품명", "옵션", "수량", "금액", "판매자", "상태"], ...res.rows.map((r) => [dstr(r.date), r.order, r.name, r.opt, r.qty, r.amount, r.seller, r.status])].map((a) => a.map((v) => String(v === null || v === undefined ? "" : v).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
    try { await navigator.clipboard.writeText(t); window.Common.say && window.Common.say("복사했어요. 엑셀·구글시트에 붙여넣기 하세요."); } catch (e) { S.err = "복사하지 못했어요."; view(); }
  }

  // ---- 읽는 중 실시간 표시: 상품이 하나씩 쌓이고 막대가 조금씩 자랍니다 (전체를 다시 그리지 않음) ----
  const L = { q: [], tm: 0, shown: false, sum: 0, orders: new Set(), canc: new Set(), bk: new Map(), keys: [], pending: null };
  const bucketOf = (ms, single) => { const d = new Date(ms); return single ? String(d.getDate()) : d.getFullYear() + "-" + pad(d.getMonth() + 1); };
  function liveInit() {
    clearTimeout(L.tm); L.tm = 0; L.q = []; L.shown = false; L.sum = 0; L.orders = new Set(); L.canc = new Set(); L.bk = new Map(); L.pending = null;
    const st = stats({ rows: [], t0: S.run.t0, t1: S.run.t1 });
    L.single = new Date(S.run.t0).getFullYear() === new Date(S.run.t1 - 1).getFullYear() && new Date(S.run.t0).getMonth() === new Date(S.run.t1 - 1).getMonth();
    L.keys = st.months.map((m) => m[0]);
    const o = document.getElementById("cph-out"); if (!o) return;
    o.innerHTML = `<div class="card"><div class="cph-ok" id="cph-lh">⏳ 읽는 중…<small>${esc(S.resLabel || "")}</small></div>
<div class="cph-kpi"><div><small>주문</small><b id="cph-k1">0건</b></div><div><small>합계(취소 제외)</small><b id="cph-k2">0원</b></div><div id="cph-k3b" style="display:none"><small>취소·반품</small><b id="cph-k3">0건</b></div></div>
${st.months.length > 1 && st.months.length <= 36 ? `<div class="cph-bars" id="cph-lb">${st.months.map(([k, v, lab]) => `<div data-k="${esc(k)}" style="height:0%"><i></i><small>${esc(lab)}</small></div>`).join("")}</div>` : ""}
<div class="cph-feed" id="cph-lf"></div></div>`;
  }
  // 원본(북마크)과 같은 방식: 새 줄은 맨 위에서 자라며 들어오고 아래 줄을 밀어 내립니다. 스크롤은 쓰지 않고, 줄은 40개까지만 유지합니다.
  const imgOkL = (u) => { try { const x = new URL(u); return x.protocol === "https:" && imgHost.test(x.hostname); } catch (e) { return false; } };
  function liveCount(r) {
    if (r.cancel) L.canc.add(r.order); else { L.sum += r.amount || 0; L.orders.add(r.order); if (r.date !== null) { const k = bucketOf(r.date, L.single); L.bk.set(k, (L.bk.get(k) || 0) + (r.amount || 0)); } }
  }
  function liveRow(r) {
    liveCount(r);
    const f = document.getElementById("cph-lf"); if (!f) return;
    const d = document.createElement("div"); d.className = "cph-item new" + (r.cancel ? " off" : "");
    d.innerHTML = `${imgOkL(r.img) ? `<img class="cph-ph" src="${esc(r.img)}" referrerpolicy="no-referrer" loading="lazy" decoding="async" alt="">` : `<div class="cph-ph"></div>`}<div class="t">${esc(r.name)}${r.opt ? " · " + esc(r.opt) : ""}<small>${dstr(r.date)} · ${r.qty === null ? "" : r.qty + "개 · "}${esc(r.status || "")}${r.seller ? " · " + esc(r.seller) : ""}</small></div><div class="p">${won(r.amount)}</div>`;
    f.insertBefore(d, f.firstChild);
    while (f.childNodes.length > 40) f.removeChild(f.lastChild);
  }
  function livePaint() {
    const set = (id, t) => { const e = document.getElementById(id); if (e) e.textContent = t; };
    set("cph-k1", L.orders.size + "건"); set("cph-k2", won(L.sum));
    if (L.canc.size) { set("cph-k3", L.canc.size + "건"); const b = document.getElementById("cph-k3b"); if (b) b.style.display = ""; }
    const bars = document.getElementById("cph-lb");
    if (bars) {
      const max = Math.max(1, ...L.keys.map((k) => L.bk.get(k) || 0)); let top = "", tv = 0;
      L.keys.forEach((k) => { const v = L.bk.get(k) || 0; if (v > tv) { tv = v; top = k; } });
      bars.querySelectorAll("[data-k]").forEach((e) => { const v = L.bk.get(e.dataset.k) || 0; e.style.height = Math.round(v / max * 100) + "%"; e.classList.toggle("hi", e.dataset.k === top); e.dataset.tip = e.dataset.k + " " + won(v); const ie = e.querySelector("i"); if (ie) ie.textContent = v > 0 && L.keys.length <= 12 ? manwon(v) : ""; });
    }
  }
  // 박자는 90ms 고정. 대기열이 10줄 넘으면 2줄, 24줄 넘으면 4줄씩 (쪽이 도착하는 간격과 무관하게 계속 돌아감)
  function liveTick() {
    L.tm = 0; if (!L.q.length) return;
    let burst = L.q.length > 24 ? 4 : L.q.length > 10 ? 2 : 1;
    while (burst-- > 0 && L.q.length) liveRow(L.q.shift());
    L.shown = true; livePaint();
    if (L.q.length) L.tm = setTimeout(liveTick, 90);
  }
  function liveFeed(rows) { L.q.push(...rows); if (!L.tm) L.tm = setTimeout(liveTick, 90); }
  // 끝나면 대기열은 버리고 최종 숫자·막대를 결과 기준으로 맞춘다
  function liveSync(rows) {
    clearTimeout(L.tm); L.tm = 0; L.q = [];
    L.sum = 0; L.orders = new Set(); L.canc = new Set(); L.bk = new Map();
    rows.forEach(liveCount); livePaint();
  }
  // ---- 서버 저장(덮어쓰기): PC에서 가져온 결과를 이 매장 설정 한 줄에 저장 → 폰에서 같은 화면으로 봄 ----
  const isPhone = () => !!(window.matchMedia && window.matchMedia("(max-width: 700px)").matches);
  async function saveSnap(res) {
    try {
      if (!res || res.partial || !res.rows || !res.rows.length) return;
      const vend = res.vendor || S.vendor, got = vend === "all" ? ORDER.filter((v) => res.parts && res.parts[v] && !res.parts[v].err) : [vend];
      const mine = res.rows.slice(0, 4000).map((r) => ({ n: String(r.name || "").slice(0, 70), a: r.amount || 0, d: r.date, x: r.cancel ? 1 : 0, s: r.shop || vend, o: String(r.order || "").slice(0, 40), c: catOf(r) })).filter((r) => got.includes(r.s));
      const sb = window.Store.client(), { data: s } = await sb.auth.getSession(), uid = s.session.user.id;
      let old = null; try { const { data } = await sb.from("store_settings").select("cph_json").eq("user_id", uid).maybeSingle(); old = data && data.cph_json; } catch (e) {}
      const shops = {}, keep = [];
      if (old && old.rows) {
        const oldShops = old.shops || {};
        ORDER.forEach((v) => { if (oldShops[v]) shops[v] = oldShops[v]; else if (old.parts && old.parts[v] && !old.parts[v].err) shops[v] = { at: old.at, t0: old.t0, t1: old.t1, label: old.label || "", n: old.parts[v].n || 0 }; });
        old.rows.forEach((r) => { if (!got.includes(r.s)) { keep.push(r); if (!shops[r.s]) shops[r.s] = { at: old.at, t0: old.t0, t1: old.t1, label: old.label || "", n: 0 }; } });
        keep.forEach((r) => { if (shops[r.s]) shops[r.s].n = keep.filter((x) => x.s === r.s).length; });
      }
      const now = Date.now();
      got.forEach((v) => { const p = res.parts && res.parts[v]; shops[v] = { at: now, t0: res.t0, t1: res.t1, label: S.resLabel || "", n: mine.filter((r) => r.s === v).length, trunc: !!(p ? p.truncated : res.truncated) }; });
      const rows = keep.concat(mine).sort((a, b) => (b.d === null ? -1 : a.d === null ? 1 : 0) || ((b.d || 0) - (a.d || 0))), vs = Object.keys(shops);
      const labels = [...new Set(vs.map((v) => shops[v].label))];
      const snap = { at: now, label: labels.length === 1 ? labels[0] : "쇼핑몰마다 기간이 달라요", mixed: labels.length > 1, t0: Math.min(...vs.map((v) => shops[v].t0)), t1: Math.max(...vs.map((v) => shops[v].t1)), vendor: "all", shops, trunc: vs.some((v) => shops[v].trunc), rows };
      const { error } = await sb.from("store_settings").upsert({ user_id: uid, cph_json: snap, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) throw error;
      S.saved = true;
    } catch (e) { S.saved = false; }
  }
  // ---- 월별 저장: 지난 달은 한 번 읽어 두면 다음부터 저장된 값을 보여줍니다 (끝난 지 45일 넘은 달만 확정으로 봄) ----
  const CACHE_DAYS = 45;
  const mStart = (k) => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).getTime();
  const mEnd = (k) => new Date(+k.slice(0, 4), +k.slice(5), 1).getTime();
  function monthsIn(t0, t1) { const out = []; let d = new Date(new Date(t0).getFullYear(), new Date(t0).getMonth(), 1); while (d.getTime() < t1) { out.push(d.getFullYear() + "-" + pad(d.getMonth() + 1)); d = new Date(d.getFullYear(), d.getMonth() + 1, 1); } return out; }
  async function cacheLoad(vendor, ks) {
    const m = new Map(); if (S.force || !ks.length) return m;
    try {
      const { data, error } = await window.Store.client().from("cph_months").select("month,rows,fetched_at").eq("vendor", vendor).in("month", ks);
      if (error || !data) return m;
      data.forEach((x) => { if (Array.isArray(x.rows) && Date.parse(x.fetched_at) >= mEnd(x.month) + CACHE_DAYS * 864e5) m.set(x.month, x.rows); });
    } catch (e) {}
    return m;
  }
  async function cphGo(vendor, t0, t1, runId) {   // 확장에게 읽으라고 시키기 전에, 저장된 달은 빼고 나머지 기간만 요청
    const ks = monthsIn(t0, t1), cm = await cacheLoad(vendor, ks); let i = 0; while (i < ks.length && cm.has(ks[i])) i++;
    const rows = []; for (let j = 0; j < i; j++) cm.get(ks[j]).forEach((r) => { if (r.date === null || (r.date >= t0 && r.date < t1)) rows.push(r); });
    const ft0 = i >= ks.length ? t1 : Math.max(t0, mStart(ks[i]));
    S.cache = { vendor, rows, n: i, ft0 };
    if (i >= ks.length) { S.cache.all = true; window.postMessage({ src: "pcb-ext", type: "cph-result", vendor, rows: [], orders: 0, t0, t1, stopped: false, truncated: false, run: runId }, location.origin); return; }
    if (i > 0) { S.msg = (S.pre || "") + VN[vendor] + " 저장된 " + i + "개월은 그대로 쓰고, 나머지만 읽어요…"; const n = document.getElementById("cph-prog"); if (n) n.textContent = "⏳ " + S.msg; }
    window.postMessage({ src: "pcb-app", type: "cph-start", vendor, t0: ft0, t1, run: runId }, location.origin);
  }
  function withCache(d) {   // 새로 읽은 줄 + 저장된 달 줄을 합치고, 새로 읽은 '끝난 달'은 저장
    const c = S.cache; if (!c || c.vendor !== d.vendor) return d; S.cache = null;
    if (c.n > 0 || c.all) { S.cacheLog = S.cacheLog || {}; S.cacheLog[d.vendor] = c.n; }
    if (!c.all && !d.stopped && !d.truncated) saveMonths(d, c.ft0);
    const orders = new Set(c.rows.map((r) => r.order)).size;
    return c.rows.length ? { ...d, rows: (d.rows || []).concat(c.rows).sort((a, b) => (b.date === null ? -1 : a.date === null ? 1 : 0) || ((b.date || 0) - (a.date || 0))), orders: (d.orders || 0) + orders } : d;
  }
  async function saveMonths(d, ft0) {
    try {
      const now = Date.now(), by = new Map();
      monthsIn(ft0, d.t1).forEach((k) => { if (mStart(k) >= ft0 && mEnd(k) <= Math.min(d.t1, now)) by.set(k, []); });
      (d.rows || []).forEach((r) => { if (r.date === null) return; const k = monthKey(r.date); if (by.has(k)) by.get(k).push(JSON.parse(JSON.stringify(r))); });
      const list = [...by].map(([month, rows]) => ({ vendor: d.vendor, month, rows, fetched_at: new Date(now).toISOString() }));
      if (list.length) await window.Store.client().from("cph_months").upsert(list, { onConflict: "user_id,vendor,month" });
    } catch (e) {}
  }
  function cacheNote() {
    const g = S.cacheLog || {}, ks = Object.keys(g).filter((v) => g[v] > 0 || S.cacheAll); S.cacheLog = null;
    return ks.length ? "저장된 값 사용: " + ks.map((v) => VN[v] + " " + g[v] + "개월").join(", ") : "";
  }
  function finishRun(d) { const nt = cacheNote(); if (nt) d = { ...d, cacheNote: nt }; liveSync(d.rows || []); saveSnap(d.rows ? { ...d, rows: d.rows } : d); setTimeout(() => { S.busy = false; S.err = ""; S.res = d; S.live = []; view(); }, L.shown ? 600 : 0); }

  // ---- 모든 구매처 한 번에: 쿠팡 → 네이버 → G마켓 → 11번가 → 빅푸드 → 식봄 차례로 읽어 한 결과로 합친다 (한 곳이 실패해도 다음으로 계속) ----
  function runTick() { clearInterval(S.tick); S.tick = setInterval(() => { const n = document.getElementById("cph-prog"); if (!S.busy) { clearInterval(S.tick); return; } if (n) n.textContent = "⏳ " + S.msg + " (" + Math.round((Date.now() - S.t0s) / 1000) + "초)"; }, 1000); }
  function startAll() {
    const r = range(); if (!r || r.bad) return;
    if (r.months && r.months > 12) { S.err = "모든 구매처 한 번에는 12개월까지만 가져올 수 있어요. (오래 걸려요)"; return view(); }
    S.busy = true; S.err = ""; S.res = null; S.onlyChk = false; S.live = []; S.dmsg = ""; S.durl = ""; S.t0s = Date.now(); S.resLabel = r.label; S.cacheLog = null; S.cache = null;
    S.ar = { i: 0, rows: [], parts: {}, stopped: false, trunc: false, stopReq: false, t0: r.t0, t1: r.t1, orders: 0 };
    S.run = { t0: r.t0, t1: r.t1, vendor: ORDER[0], id: "" };
    view(); liveInit(); runTick(); allStep();
  }
  function allStep() {
    const A = S.ar, v = ORDER[A.i];
    S.run = { t0: A.t0, t1: A.t1, vendor: v, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
    S.pre = "[" + (A.i + 1) + "/4 " + VN[v] + "] "; S.msg = S.pre + VN[v] + " 주문내역에 연결하는 중…";
    const n = document.getElementById("cph-prog"); if (n) n.textContent = "⏳ " + S.msg;
    cphGo(v, A.t0, A.t1, S.run.id);
    clearTimeout(S.wd); S.wd = setTimeout(() => { if (S.busy && S.ext !== true) { S.ar = null; S.busy = false; S.ext = false; view(); } }, 4000);
  }
  function allNext() {
    const A = S.ar; if (!A) return;
    liveSync(A.rows);
    if (A.stopReq || A.stopped || ++A.i >= ORDER.length) return allEnd();
    allStep();
  }
  function dayNo(ms) { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; }
  function allEnd() {
    const A = S.ar; S.ar = null; S.pre = "";
    const rows = A.rows.map((r) => ({ ...r, order: r.order ? VN[r.shop] + "·" + r.order : "", seller: VN[r.shop] + (r.seller && r.seller !== VN[r.shop] ? " / " + r.seller : "") }));
    // 중복 의심: 네이버페이 줄이 다른 쇼핑몰의 주문(주문 합계 또는 상품 한 줄)과 같은 날(±1일)·같은 금액
    const seen = new Map(), put = (amt, d, shop) => { if (!(amt > 0) || d === null) return; const k = amt; if (!seen.has(k)) seen.set(k, []); seen.get(k).push([dayNo(d), shop]); };
    const ot = new Map();
    for (const r of rows) { if (r.shop === "naver" || r.cancel) continue; put(r.amount, r.date, r.shop); if (r.order) { const o = ot.get(r.order) || { a: 0, d: r.date, s: r.shop }; o.a += r.amount || 0; ot.set(r.order, o); } }
    for (const o of ot.values()) put(o.a, o.d, o.s);
    for (const r of rows) if (r.shop === "naver" && !r.cancel && r.amount > 0 && r.date !== null) { const m = (seen.get(r.amount) || []).find((x) => Math.abs(x[0] - dayNo(r.date)) <= 1); if (m) r.dup = "중복 의심: " + VN[m[1]] + " 주문과 같은 날·같은 금액"; }
    rows.sort((a, b) => (b.date === null ? -1 : a.date === null ? 1 : 0) || ((b.date || 0) - (a.date || 0)));
    const parts = A.parts, incomplete = ORDER.some((v) => !parts[v] || parts[v].err || parts[v].stopped || parts[v].truncated);
    const res = { vendor: "all", rows, t0: A.t0, t1: A.t1, orders: A.orders, stopped: A.stopped || A.stopReq, truncated: A.trunc, parts, incomplete };
    if (!rows.length && ORDER.every((v) => parts[v] && parts[v].err)) { S.busy = false; S.err = "모든 구매처를 읽지 못했어요. 각 사이트에 로그인되어 있는지, 확장이 최신(1.9.23 이상)인지 확인해 주세요."; return view(); }
    finishRun(res);
  }
  function allFail(note) { const A = S.ar; if (!A) return; A.parts[ORDER[A.i]] = { err: String(note || "읽지 못함").slice(0, 60) }; allNext(); }
  function allGot(d) {
    const A = S.ar, v = ORDER[A.i]; if (!A) return;
    const rows = (d.rows || []).map((r) => ({ ...r, shop: v }));
    A.rows.push(...rows); A.orders += d.orders || 0; A.parts[v] = { n: rows.length, stopped: !!d.stopped, truncated: !!d.truncated };
    if (d.stopped) A.stopped = true; if (d.truncated) A.trunc = true;
    allNext();
  }

  function start() {
    if (S.all) return startAll();
    const r = range(); if (!r || r.bad) return;
    if (r.months && r.months > 36) { S.err = "한 번에 36개월까지만 가져올 수 있어요."; return view(); }
    S.cacheLog = null; S.cache = null; S.busy = true; S.err = ""; S.res = null; S.onlyChk = false; S.live = []; S.run = { t0: r.t0, t1: r.t1, vendor: S.vendor, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }; S.dmsg = ""; S.durl = ""; S.msg = VN[S.vendor] + " 주문내역에 연결하는 중…"; S.t0s = Date.now(); S.resLabel = r.label; view(); liveInit(); clearInterval(S.tick); S.tick = setInterval(() => { const n = document.getElementById("cph-prog"); if (!S.busy) { clearInterval(S.tick); return; } if (n) n.textContent = "⏳ " + S.msg + " (" + Math.round((Date.now() - S.t0s) / 1000) + "초)"; }, 1000);
    cphGo(S.vendor, r.t0, r.t1, S.run.id);
    clearTimeout(S.wd); S.wd = setTimeout(() => { if (S.busy && S.ext !== true) { S.busy = false; S.ext = false; view(); } }, 4000);
  }

  root.addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.id === "cph-cmgr") { S.catMgr = !S.catMgr; S.cerr = ""; return keepScroll(); }
    if (t.id === "cph-cadd") { const c = catName(S.cn); if (c.err) { S.cerr = c.err; return keepScroll(); } saveCats([...myCats(), { n: c.n, kw: (S.ck || "").trim().slice(0, 80) }]); S.cn = ""; S.ck = ""; S.cerr = ""; return keepScroll(); }
    if (t.dataset.cdel !== undefined) { const a = myCats(), x = a[Number(t.dataset.cdel)]; if (x && window.confirm("'" + x.n + "' 분류를 지울까요? 이 분류였던 상품은 '분류 못함'으로 돌아가요.")) { a.splice(Number(t.dataset.cdel), 1); saveCats(a); } return keepScroll(); }
    if (t.dataset.cren !== undefined) { const a = myCats(), x = a[Number(t.dataset.cren)]; if (!x) return; const c = catName(window.prompt("새 이름 (12글자까지)", x.n)); if (c.err) { if (c.err !== "이름을 적어 주세요.") window.alert(c.err); return; } const mp = lsGet("cph_cat_map", {}); Object.keys(mp).forEach((k) => { if (mp[k] === x.n) mp[k] = c.n; }); try { localStorage.setItem("cph_cat_map", JSON.stringify(mp)); } catch (er) {} x.n = c.n; saveCats(a); return keepScroll(); }
    if (t.dataset.force) { S.force = !S.force; return view(); }
    if (t.dataset.chk) { S.onlyChk = !S.onlyChk; return keepScroll(); }
    if (t.dataset.star) { const a = new Set(lsGet("cph_star", [])); if (a.has(t.dataset.star)) a.delete(t.dataset.star); else a.add(t.dataset.star); try { localStorage.setItem("cph_star", JSON.stringify([...a])); } catch (er) {} return keepScroll(); }
    if (t.dataset.all) { if (!S.busy) { S.all = !S.all; S.res = null; S.err = ""; S.dmsg = ""; S.durl = ""; view(); } return; }
    if (t.dataset.v) { if (!S.busy) { S.all = false; S.vendor = t.dataset.v; S.res = null; S.err = ""; S.dmsg = ""; S.durl = ""; view(); } return; }
    if (t.dataset.m) { S.mode = t.dataset.m; S.q = ""; return view(); }
    if (t.dataset.q) { setQuick(t.dataset.q); return view(); }
    if (t.dataset.y) { S.y += Number(t.dataset.y); return view(); }
    if (t.dataset.mi) { const i = Number(t.dataset.mi); S.q = ""; if (!S.pick) { S.a = i; S.b = i; S.pick = true; } else { S.b = i; S.pick = false; } return view(); }
    if (t.id === "cph-go") return start();
    if (t.id === "cph-stop") { if (S.ar) S.ar.stopReq = true; window.postMessage({ src: "pcb-app", type: "cph-stop" }, location.origin); S.msg = "멈추는 중…"; return view(); }
    if (t.id === "cph-xls") return saveXls().catch((x) => { S.err = "엑셀 저장 실패: " + (x.message || x); view(); });
    if (t.id === "cph-drive") return saveDrive();
    if (t.id === "cph-dset") return guideOpen();
    if (/^cph-g(close|gen|copy|test|save)$/.test(t.id)) return guideAct(t.id);
    if (t.id === "cph-copy") return copyTsv();
  });
  root.addEventListener("input", (e) => { if (e.target.id === "cph-cn") S.cn = e.target.value; if (e.target.id === "cph-ck") S.ck = e.target.value; if (e.target.id === "cph-gt") S.gt = e.target.value; if (e.target.id === "cph-gu") S.gu = e.target.value; });
  const keepScroll = () => { const f = document.querySelector("#cph-out .cph-feed"), t = f ? f.scrollTop : 0; view(); const g = document.querySelector("#cph-out .cph-feed"); if (g) g.scrollTop = t; };
  root.addEventListener("change", (e) => {
    if (e.target.classList && e.target.classList.contains("cph-cat") && e.target.value === "__new") {
      const k = e.target.dataset.ck, c = catName(window.prompt("새 분류 이름 (12글자까지)", "")); if (c.err) { if (c.err !== "이름을 적어 주세요.") window.alert(c.err); return keepScroll(); }
      saveCats([...myCats(), { n: c.n, kw: "" }]); const mp = lsGet("cph_cat_map", {}); mp[k] = c.n; try { localStorage.setItem("cph_cat_map", JSON.stringify(mp)); } catch (er) {} return keepScroll();
    }
    if (e.target.classList && e.target.classList.contains("cph-cat")) { const mp = lsGet("cph_cat_map", {}); mp[e.target.dataset.ck] = e.target.value; try { localStorage.setItem("cph_cat_map", JSON.stringify(mp)); } catch (er) {} return keepScroll(); }
    if (e.target.id === "cph-from") { S.from = e.target.value; S.q = ""; }
    if (e.target.id === "cph-to") { S.to = e.target.value; S.q = ""; }
    if (e.target.id === "cph-from" || e.target.id === "cph-to") view();
  });
  window.addEventListener("message", (e) => {
    if (e.source !== window || e.origin !== location.origin || !e.data || e.data.src !== "pcb-ext") return;
    const d = e.data;
    if (d.type === "ready") { S.ext = true; return; }
    if (/^cph-/.test(d.type) && (!S.run || (d.run && d.run !== S.run.id))) return;   // 다른 탭에서 시작한 가져오기의 결과는 무시
    if (d.type === "cph-progress") { S.ext = true; S.msg = (S.pre || "") + (d.text || ""); const n = document.getElementById("cph-prog"); if (n) n.textContent = "⏳ " + S.msg + " (" + Math.round((Date.now() - (S.t0s || Date.now())) / 1000) + "초)"; else view(); return; }
    if (d.type === "cph-rows") { S.ext = true; liveFeed(d.rows || []); return; }
    if (S.ar && d.type === "cph-result" && d.vendor !== S.run.vendor) return allFail("확장이 옛 버전");
    if (S.ar && d.type === "cph-result") { S.ext = true; return allGot(withCache(d)); }
    if (S.ar && d.type === "cph-error") return allFail(d.note);
    if (d.type === "cph-result" && S.run && d.vendor !== S.run.vendor) { S.busy = false; S.err = "확장 프로그램이 옛 버전이라 " + VN[S.run.vendor] + "를 읽지 못하고 " + (d.vendor ? VN[d.vendor] : "쿠팡") + " 내용을 가져왔어요. chrome://extensions 에서 확장의 🔄를 누르고 버전이 1.9.23 이상인지 확인한 뒤 이 페이지를 새로고침(F5) 해 주세요."; return view(); }
    if (d.type === "cph-result") { S.ext = true; finishRun(withCache(d)); return; }
    if (d.type === "cph-error") { clearTimeout(L.tm); L.tm = 0; L.q = []; S.busy = false; S.err = d.note || "가져오지 못했어요."; return view(); }
  });

  // ---- 폰 ↔ 맥미니 요청 (이 계정 설정 줄의 cph_req 칸에 주고받음) ----
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function getReq() { try { const { data } = await window.Store.client().from("store_settings").select("cph_req").maybeSingle(); return (data && data.cph_req) || null; } catch (e) { return null; } }
  async function setReq(o) { try { const sb = window.Store.client(), { data: s } = await sb.auth.getSession(); await sb.from("store_settings").upsert({ user_id: s.session.user.id, cph_req: o, updated_at: new Date().toISOString() }, { onConflict: "user_id" }); return true; } catch (e) { return false; } }
  // 맥미니 크롬에 이 화면을 띄워 두면(주소 끝 ?cphagent=1) 폰의 요청을 보고 자동으로 가져옴
  function agent() {
    let busy = false;
    const tick = async () => {
      if (busy || S.busy) return;
      const r = await getReq(); if (!r || r.status !== "want") return;
      busy = true;
      await setReq({ ...r, status: "running", t: Date.now() });
      let n = 0; while (S.ext !== true && n++ < 10) { window.postMessage({ src: "pcb-app", type: "ping" }, location.origin); await sleep(500); }
      if (S.ext !== true) { await setReq({ ...r, status: "err", msg: "가져오는 컴퓨터의 크롬 확장 프로그램이 연결되지 않았어요", t: Date.now() }); busy = false; return; }
      const one = ORDER.includes(r.v) ? r.v : ""; S.all = !one; if (one) S.vendor = one; S.res = null; setQuick(["this", "last", "3m"].includes(r.q) ? r.q : "this"); view(); start();
      const t0 = Date.now(); while (S.busy && Date.now() - t0 < 25 * 60000) await sleep(2000);
      await sleep(3000);
      if (S.res && S.res.rows && S.res.rows.length) await setReq({ ...r, status: "done", t: Date.now() });
      else await setReq({ ...r, status: "err", msg: S.err || "이 기간에는 가져온 구매내역이 없어요", t: Date.now() });
      busy = false;
    };
    setInterval(tick, 10000); tick();
  }

  // ---- 폰: PC에서 저장해 둔 결과를 읽어서 보기만 함 ----
  let ctlTimer = 0, ctlQ = "this", ctlV = "all";
  async function paintCtl(box) {
    if (!box || !document.body.contains(box)) { clearInterval(ctlTimer); return; }
    const r = await getReq(), st = r && r.status, age = r ? Date.now() - (r.t || r.at || 0) : 0, working = st === "want" || st === "running";
    let msg = "";
    if (st === "want") msg = age > 180000 ? "⚠ 가져오는 컴퓨터가 응답하지 않아요. 그 컴퓨터 크롬에 구매내역 화면이 열려 있는지 확인해 주세요." : "⏳ 요청했어요. 곧 시작해요…";
    else if (st === "running") msg = "⏳ " + (VN[r.v] || "모든 구매처") + "을(를) 가져오는 중… (보통 1~3분)";
    else if (st === "err") msg = "⚠ " + esc(r.msg || "가져오지 못했어요");
    else if (st === "done") { const d = new Date(r.t || 0); msg = "✔ 마지막 가져오기 완료 · " + (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
    box.innerHTML = `<div class="card"><div class="cph-lb">어디서</div><div class="cph-chips">${[["all", "전체"], ...ORDER.map((v) => [v, VN[v]])].map(([k, t]) => `<button class="cph-chip${ctlV === k ? " on" : ""}" data-pv="${k}"${working ? " disabled" : ""}>${t}</button>`).join("")}</div><div class="cph-lb">기간</div><div class="cph-chips">${[["this", "이번 달"], ["last", "지난달"], ["3m", "최근 3개월"]].map(([k, t]) => `<button class="cph-chip${ctlQ === k ? " on" : ""}" data-pq="${k}"${working ? " disabled" : ""}>${t}</button>`).join("")}</div><button class="cph-go" id="cph-ask"${working ? " disabled" : ""}>${ctlV === "all" ? "구매내역 가져오기" : VN[ctlV] + "만 가져오기"}</button>${msg ? `<div class="cph-note" style="margin-top:10px">${msg}</div>` : ""}</div>`;
    box.querySelectorAll("[data-pv]").forEach((b) => { b.onclick = () => { ctlV = b.dataset.pv; paintCtl(box); }; });
    box.querySelectorAll("[data-pq]").forEach((b) => { b.onclick = () => { ctlQ = b.dataset.pq; paintCtl(box); }; });
    const ask = box.querySelector("#cph-ask"); if (ask) ask.onclick = async () => { ask.disabled = true; await setReq({ status: "want", q: ctlQ, v: ctlV, at: Date.now(), t: Date.now() }); paintCtl(box); };
    clearInterval(ctlTimer);
    if (working) ctlTimer = setInterval(async () => { const before = st; const n = await getReq(); if (n && n.status !== before) { if (n.status === "done") phoneView(); else paintCtl(box); } else if (age > 0) paintCtl(box); }, 5000);
  }
  async function phoneView() {
    root.innerHTML = '<div id="cph-ctl"></div><div id="cph-body"></div>';
    const body = document.getElementById("cph-body"), ctl = document.getElementById("cph-ctl");
    body.innerHTML = '<div class="card"><p class="muted">불러오는 중…</p></div>';
    paintCtl(ctl);
    let snap = null;
    try { const { data } = await window.Store.client().from("store_settings").select("cph_json").maybeSingle(); snap = data && data.cph_json; } catch (e) {}
    if (!snap || !snap.rows || !snap.rows.length) { body.innerHTML = '<div class="card"><b>아직 가져온 구매내역이 없어요</b><p class="muted">위에서 "구매내역 가져오기"를 누르면, 결과가 여기에 보여요.</p></div>'; return; }
    const rows = snap.rows.map((r) => ({ name: r.n, amount: r.a, date: r.d, cancel: !!r.x, shop: r.s, order: r.o || r.n + r.d, c: r.c }));
    const res = { rows, t0: snap.t0, t1: snap.t1 }, st = stats(res), max = Math.max(1, ...st.months.map((x) => x[1])), top = st.months.reduce((p, c) => (c[1] > p[1] ? c : p), ["", -1])[0];
    const sums = {}; rows.forEach((r) => { if (!r.cancel) sums[r.shop] = (sums[r.shop] || 0) + (r.amount || 0); });
    const sh = snap.shops || {}, fm = (ms) => { const d = new Date(ms); return (d.getMonth() + 1) + "/" + d.getDate() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
    const shops = ORDER.filter((v) => sums[v] || sh[v] || (snap.parts && snap.parts[v])).map((v) => `<span class="cph-cc"><b>${VN[v]}</b> ${won(sums[v] || 0)} ${sh[v] ? `<small>${fm(sh[v].at)}${snap.mixed ? " · " + esc(sh[v].label) : ""}</small>` : ""}</span>`).join("");
    const cs = new Map(); rows.forEach((r) => { if (r.cancel) return; cs.set(r.c, (cs.get(r.c) || 0) + (r.amount || 0)); });
    const cl = [...cs.entries()].sort((a, b) => b[1] - a[1]), cmax = Math.max(1, ...cl.map((x) => x[1]));
    const at = new Date(snap.at), when = (at.getMonth() + 1) + "월 " + at.getDate() + "일 " + (at.getHours() < 12 ? "오전" : "오후") + " " + (at.getHours() % 12 || 12) + ":" + pad(at.getMinutes());
    let shown = 50;
    const paint = () => {
      const list = rows.slice(0, shown).map((r) => `<div class="cph-item${r.cancel ? " off" : ""}"><div class="t">${esc(r.name)}<small>${dstr(r.date)} · ${esc(VN[r.shop] || "")} · ${esc(r.c || "")}</small></div><div class="p">${won(r.amount)}</div></div>`).join("");
      body.innerHTML = `<div class="card"><div class="cph-ok">✔ 가져오기 완료<small>${when}에 가져옴 · ${esc(snap.label || "")}${snap.trunc ? " · 일부만 읽었을 수 있어요" : ""}</small></div>
<div class="cph-cats">${shops}</div><div class="cph-kpi"><div><small>주문</small><b>${st.orders}건</b></div><div><small>합계(취소 제외)</small><b>${won(st.sum)}</b></div>${st.canc ? `<div><small>취소·반품</small><b>${st.canc}건</b></div>` : ""}</div></div>
${st.months.length > 1 && st.months.length <= 36 ? `<div class="card"><b>${isDay(st) ? "일별" : "월별"} 금액</b><div style="margin-top:16px">${barsHtml(st, res, top, max)}</div>${monthTable(st, res)}</div>` : ""}
<div class="card"><b>지출 분류</b>${cl.map(([c, v]) => `<div class="cph-pc"><span class="n">${esc(c)}</span><span class="b"><u style="width:${Math.round(v / cmax * 100)}%"></u></span><span class="v">${won(v)}</span></div>`).join("")}</div>
<div class="card"><b>구매 목록</b><div class="cph-feed done" style="height:auto;overflow:visible">${list}</div>${shown < rows.length ? `<button class="cph-go" id="cph-more" style="margin-top:10px">더 보기 (${rows.length - shown}건 남음)</button>` : ""}</div>`;
      const mb = document.getElementById("cph-more"); if (mb) mb.onclick = () => { shown += 50; paint(); };
    };
    paint();
  }

  function init() {
    css();
    const ok = document.body.classList.contains("role-owner") || document.body.classList.contains("role-master");
    if (!ok) { root.innerHTML = `<div class="card"><p class="muted">사장님·마스터 계정에서만 쓸 수 있어요.</p></div>`; return; }
    if (isPhone()) { phoneView(); return; }
    if (/[?&]cphagent=1/.test(location.search)) agent();
    if (!S.from) setQuick("last");
    window.postMessage({ src: "pcb-app", type: "ping" }, location.origin);
    view();
  }
  window.LazyTab && window.LazyTab("cphist", init);
})();
