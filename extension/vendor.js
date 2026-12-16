// 쿠팡 / 네이버 / 빅푸드(100woon) 상품 페이지에서 '장바구니 담기'를 누르는 코드
(function () {
  const H = location.hostname;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const txt = (e) => (e.value || e.innerText || e.textContent || "").replace(/\s+/g, " ").trim();
  const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const bodyText = () => (document.body ? document.body.innerText : "");
  async function waitFor(fn, ms) { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(300); } return null; }

  function findCartBtn() {
    const ok = (e) => { const t = txt(e); if (t.length > 14 || !t.includes("장바구니")) return false; return !/(보기|가기|이동|전체|목록|\d)/.test(t); };
    const pick = (sel) => [...document.querySelectorAll(sel)].filter(vis);
    if (H.includes("coupang.com")) return pick("button").find((e) => txt(e) === "장바구니 담기");
    if (H.includes("foodspring.co.kr")) return pick("button").find((e) => txt(e) === "장바구니" && /primary/.test(e.className) && !/Outline/i.test(e.className));   // 식봄: 파란 「장바구니」 버튼 (옆의 「바로구매」는 누르지 않음)
    return pick("button").find(ok) || pick("input[type=button],input[type=submit]").find(ok) || (H.includes("naver.com") ? null : pick("a").find(ok));
  }
  function cartCount() {
    if (!H.includes("coupang.com")) return null;
    const a = [...document.querySelectorAll("a")].find((x) => /^\s*\d+\s*장바구니\s*$/.test((x.getAttribute("aria-label") || "") + "") || /^\s*\d+\s*장바구니\s*$/.test(txt(x)));
    const m = a && (txt(a) + " " + (a.getAttribute("aria-label") || "")).match(/(\d+)/);
    return m ? Number(m[1]) : null;
  }
  function setQty(q) {
    if (q <= 1) return;
    const inp = document.querySelector("input[data-testid=quantity-input], input.prod-quantity__input, .prod-quantity input, input[name=quantity], input[id*=quantity i]");
    if (inp) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(inp, String(q)); inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); }
  }
  const SOLD = /(일시\s*품절|품절|판매\s*(종료|중지|중단)|재고\s*없음|SOLD\s*OUT)/i;


  // 네이버 옵션 선택 규칙
  // 1) 상품 수정에 적어 둔 옵션 글자(hint)가 있으면 그 글자가 든 판매 중 항목을 고른다
  // 2) 수량 입력칸(선택된 옵션 박스)이 이미 보이면 현재 옵션 그대로 쓴다
  // 3) 아니면 품절·비활성을 뺀 옵션이 딱 1개일 때만 고른다 (지난번에 고른 옵션과 다르면 확인 필요)
  // 4) 0개 또는 2개 이상이면 담지 않고 확인 필요
  async function pickNaverOptions(hint, last) {
    const bt = () => bodyText();
    if (!/옵션\s*선택\s*\(?필수/.test(bt())) return {};
    const selectedBox = () => /총\s*\d+\s*개/.test(bt()) && /총\s*(상품|금액)/.test(bt());
    const parts = String(hint || "").split(/[\/|>]/).map((x) => x.trim()).filter(Boolean);
    const NOT = /(선물|구매하기|장바구니|찜|톡톡|문의|공유|리뷰)/;
    const dis = (e) => e.getAttribute("aria-disabled") === "true" || e.disabled || /disabled|soldout/i.test(e.className || "") || !!e.closest("[aria-disabled=true]");
    const chosen = [];
    if (!parts.length && selectedBox()) return {};
    for (let level = 0; level < 4 && !selectedBox(); level++) {
      const trg = [...document.querySelectorAll("a[role=button],button,[aria-haspopup]")].filter((e) => vis(e) && !NOT.test(txt(e)) && !dis(e) && txt(e).length < 40 && /(상품명|선택|수량|옵션)/.test(txt(e)));
      const t = trg[0]; if (!t) break;
      const before = new Set(document.querySelectorAll("[role=option],ul[role=listbox] li,ul li"));
      t.click(); await sleep(600);
      // 클릭 전에 이미 있던 항목(상단 메뉴·마이페이지 등)은 제외하고, 클릭 뒤 새로 열린 목록만 옵션으로 본다
      let items = [...document.querySelectorAll("[role=option],ul[role=listbox] li,ul li")].filter((e) => !before.has(e) && vis(e) && txt(e) && txt(e).length < 150 && !NOT.test(txt(e)));
      if (!items.length) items = [...document.querySelectorAll("[role=option],ul[role=listbox] li")].filter((e) => vis(e) && txt(e) && txt(e).length < 150 && !NOT.test(txt(e)) && !e.closest("header,nav,#gnb,[class*=gnb],[class*=header]"));
      if (!items.length) return { fail: { status: "review", note: "옵션 목록을 열지 못함 — 직접 확인" } };
      const ok = items.filter((e) => !dis(e) && !/(품절|판매\s*중지|재고\s*없음)/.test(txt(e)));
      const want = parts[level];
      let pick = null;
      if (want) pick = ok.find((e) => txt(e).replace(/\s/g, "").includes(want.replace(/\s/g, "")));
      else if (ok.length === 1) pick = ok[0];
      if (!pick) {
        const names = ok.slice(0, 6).map((e) => txt(e).slice(0, 30)).join(" / ");
        if (want) return { fail: ok.length ? { status: "review", note: `옵션 '${want}' 없음 — 있는 옵션: ${names}` } : { status: "soldout", note: "품절(옵션 모두 품절)" } };
        return { fail: { status: "review", note: ok.length ? `옵션 ${ok.length}개 중 선택 필요: ${names}` : "선택 가능한 옵션 없음(모두 품절)" } };
      }
      chosen.push(txt(pick).slice(0, 60));
      (pick.querySelector("a,button") || pick).click(); await sleep(700);
    }
    if (!selectedBox()) return { fail: { status: "review", note: "옵션 선택 확인 못함 — 직접 확인" } };
    const opt = chosen.join(" / ");
    if (!parts.length && last && opt && last !== opt) return { fail: { status: "review", note: `지난번 옵션(${last})과 달라서 확인 필요: ${opt}` } };
    return { option: opt };
  }


  // ----- 가격 읽기 (재료 원가 자동 계산용) -----
  function readPriceOnce() {
    let price = null, title = (document.title || "").split(/[>|]/)[0].trim(), sold = false;
    const num = (x) => { const n = Number(String(x).replace(/[^\d.]/g, "")); return n > 0 ? n : null; };
    const walk = (o, out) => { if (!o || typeof o !== "object") return; if (Array.isArray(o)) return o.forEach((x) => walk(x, out)); if (/Product/i.test(String(o["@type"] || ""))) out.push(o); Object.values(o).forEach((x) => walk(x, out)); };
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const out = []; walk(JSON.parse(s.textContent), out);
        for (const p of out) {
          if (p.name) title = String(p.name);
          const o = Array.isArray(p.offers) ? p.offers[0] : p.offers;
          if (o) { price = price || num(o.price) || num(o.lowPrice); if (/OutOfStock|SoldOut/i.test(String(o.availability || ""))) sold = true; }
        }
      } catch (e) {}
    }
    const meta = (p) => { const e = document.querySelector(`meta[property="${p}"]`); return e ? e.getAttribute("content") : null; };
    price = price || num(meta("product:price:amount")) || num(meta("og:price:amount"));
    if (!price && H.includes("100woon.com")) { const i = document.querySelector("#it_price,input[name=it_price]"); if (i) price = num(i.value); }
    if (!price && H.includes("coupang.com")) { const e = document.querySelector(".total-price strong,.prod-sale-price .total-price"); if (e) price = num(e.innerText); }
    if (!price && H.includes("naver.com")) { const m = document.documentElement.innerHTML.match(/"(?:discountedSalePrice|salePrice)"\s*:\s*(\d{3,9})/); if (m) price = num(m[1]); }
    if (!price) { const m = bodyText().match(/(?:판매\s*가격?|판매가|가격)\s*[:：]?\s*([\d,]{3,})\s*원/); if (m) price = num(m[1]); }
    if (!sold && SOLD.test(bodyText().slice(0, 3000)) && !findCartBtn()) sold = true;
    // 빅푸드: 상품 정보 표의 "입수" 칸 (예: 1000개)
    let pack = "";
    if (H.includes("100woon.com")) { const th = [...document.querySelectorAll("th,dt")].find((e) => txt(e) === "입수"); if (th && th.nextElementSibling) pack = txt(th.nextElementSibling).slice(0, 40); }
    return { price, title: title.slice(0, 120), sold, pack, text: price ? "" : bodyText().slice(0, 500) };
  }
  async function readPrice() {
    let r = readPriceOnce();
    for (let i = 0; i < 20 && !r.price && !r.sold; i++) { await sleep(500); r = readPriceOnce(); }
    return r;
  }

  let pendingBtn = null, naverOpt = "";
  async function add(qty, option, last) {
    if (/login|nidlogin|nid\.naver\.com/i.test(location.href) && !/\/vp\/products/.test(location.href)) return { status: "failed", note: "로그인 필요" };
    if (H.includes("naver.com")) { await sleep(800); const r = await pickNaverOptions(option, last); if (r.fail) return r.fail; naverOpt = r.option || ""; }
    const btn = await waitFor(findCartBtn, 10000);
    if (!btn) {
      if (SOLD.test(bodyText())) return { status: "soldout", note: "품절" };
      return { status: "failed", note: "장바구니 담기 버튼을 찾지 못함" };
    }
    if (btn.disabled || btn.getAttribute("aria-disabled") === "true") return { status: "soldout", note: "품절(버튼 비활성)" };
    setQty(qty);
    const before = cartCount();
    // 빅푸드: 버튼을 누르면 장바구니 페이지로 넘어가므로, 먼저 응답을 보낸 뒤 누릅니다
    if (H.includes("100woon.com")) { pendingBtn = btn; return { status: "nav-click", note: "" }; }
    btn.click();
    if (H.includes("foodspring.co.kr")) {
      const ok = await waitFor(() => /장바구니에 (상품을 |상품이 )?(담|추가)|장바구니 (바로가기|이동)/.test(bodyText()), 6000);
      if (ok) return { status: "added", note: "" };
      if (/로그인/.test(bodyText().slice(0, 1500)) && /(로그인이 필요|로그인 후)/.test(bodyText())) return { status: "failed", note: "로그인 필요" };
      return { status: "clicked", note: "" };   // 못 읽으면 확장 본체가 네트워크 응답으로 다시 확인
    }
    if (H.includes("coupang.com")) {
      const ok = await waitFor(() => { const c = cartCount(); return (before != null && c != null && c > before) || /장바구니에 (상품을 )?담[았겼]/.test(bodyText()); }, 7000);
      return ok ? { status: "added", note: "" } : { status: "failed", note: "담김 확인 못함(이미 담겨 있을 수 있음)" };
    }
    await sleep(400);
    return { status: "clicked", note: "", option: naverOpt }; // 네이버: 성공 여부는 확장 프로그램 본체가 네트워크 응답으로 확인합니다
  }

  chrome.runtime.onMessage.addListener((m, _s, send) => {
    if (m && m.type === "price") { readPrice().then((r) => send(r)).catch((e) => send({ error: String(e.message || e).slice(0, 80) })); return true; }
    if (!m || m.type !== "add") return;
    add(Number(m.qty) || 1, m.option, m.last).then((r) => { send(r); if (r && r.status === "nav-click" && pendingBtn) setTimeout(() => pendingBtn.click(), 120); }).catch((e) => send({ status: "failed", note: String(e.message || e).slice(0, 80) }));
    return true;
  });
})();
