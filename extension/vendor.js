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
    const inp = document.querySelector("input.prod-quantity__input, .prod-quantity input, input[name=quantity], input[id*=quantity i]");
    if (inp) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(inp, String(q)); inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); }
  }
  const SOLD = /(일시\s*품절|품절|판매\s*(종료|중지|중단)|재고\s*없음|SOLD\s*OUT)/i;

  async function add(qty) {
    if (/login|nidlogin|nid\.naver\.com/i.test(location.href) && !/\/vp\/products/.test(location.href)) return { status: "failed", note: "로그인 필요" };
    const btn = await waitFor(findCartBtn, 10000);
    if (!btn) {
      if (SOLD.test(bodyText())) return { status: "soldout", note: "품절" };
      return { status: "failed", note: "장바구니 담기 버튼을 찾지 못함" };
    }
    if (btn.disabled || btn.getAttribute("aria-disabled") === "true") return { status: "soldout", note: "품절(버튼 비활성)" };
    setQty(qty);
    const before = cartCount();
    btn.click();
    if (H.includes("coupang.com")) {
      const ok = await waitFor(() => { const c = cartCount(); return (before != null && c != null && c > before) || /장바구니에 (상품을 )?담[았겼]/.test(bodyText()); }, 7000);
      return ok ? { status: "added", note: "" } : { status: "failed", note: "담김 확인 못함(이미 담겨 있을 수 있음)" };
    }
    await sleep(2500);
    const t = bodyText();
    if (/옵션.*(선택|필수)/.test(t) && !/장바구니에 (상품을 )?담[았겼]/.test(t)) return { status: "failed", note: "옵션 선택 필요" };
    if (/장바구니에 (상품을 )?담[았겼]|장바구니 (바로가기|이동)|장바구니로 이동/.test(t)) return { status: "added", note: "" };
    return { status: "clicked", note: "" };
  }

  chrome.runtime.onMessage.addListener((m, _s, send) => {
    if (!m || m.type !== "add") return;
    add(Number(m.qty) || 1).then(send).catch((e) => send({ status: "failed", note: String(e.message || e).slice(0, 80) }));
    return true;
  });
})();
