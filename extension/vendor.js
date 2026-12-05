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


  // 네이버: 옵션이 필수인 상품은 옵션을 골라야 장바구니가 활성화됩니다. hint가 "62호 / 백색"처럼 오면 단계별로 해당 글자가 들어간 항목을 고르고, 없으면 실패로 알려 줍니다.
  async function pickNaverOptions(hint) {
    const need = () => /옵션\s*선택\s*\(?필수/.test(bodyText());
    if (!need()) return null;
    const parts = String(hint || "").split(/[\/|>]/).map((x) => x.trim()).filter(Boolean);
    const NOT = /(선물|구매하기|장바구니|찜|톡톡|문의|공유|리뷰)/;
    const selectedBox = () => /총\s*\d+\s*개/.test(bodyText()) && /총\s*(상품|금액)/.test(bodyText());
    for (let level = 0; level < 4 && !selectedBox(); level++) {
      const trg = [...document.querySelectorAll("a[role=button],button,[aria-haspopup]")].filter((e) => vis(e) && !NOT.test(txt(e)) && e.getAttribute("aria-disabled") !== "true" && !e.disabled && e.closest("div,fieldset,section") && /(상품명|선택|수량)/.test(txt(e)) && txt(e).length < 40);
      const t = trg[0]; if (!t) break;
      t.click(); await sleep(500);
      const items = [...document.querySelectorAll("[role=option],ul[role=listbox] li,ul li a,ul li")].filter((e) => vis(e) && txt(e) && txt(e).length < 120 && !NOT.test(txt(e)));
      const ok = items.filter((e) => !/(품절|판매\s*중지)/.test(txt(e)));
      if (!items.length) return { status: "failed", note: "옵션 목록을 열지 못함" };
      const want = parts[level] || (parts.length === 0 ? null : parts[parts.length - 1]);
      let pick = want ? ok.find((e) => txt(e).replace(/\s/g, "").includes(want.replace(/\s/g, ""))) : null;
      if (!pick && !want) return { status: "failed", note: "옵션 선택 필요 — 상품 수정에서 '네이버 옵션'을 입력하세요" };
      if (!pick) return { status: ok.length ? "failed" : "soldout", note: ok.length ? `옵션 '${want}' 없음` : "품절(옵션 모두 품절)" };
      (pick.querySelector("a,button") || pick).click(); await sleep(600);
    }
    if (!selectedBox()) return { status: "failed", note: "옵션 선택 확인 못함" };
    return null;
  }

  let pendingBtn = null;
  async function add(qty, option) {
    if (/login|nidlogin|nid\.naver\.com/i.test(location.href) && !/\/vp\/products/.test(location.href)) return { status: "failed", note: "로그인 필요" };
    if (H.includes("naver.com")) { await sleep(800); const r = await pickNaverOptions(option); if (r) return r; }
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
    if (H.includes("coupang.com")) {
      const ok = await waitFor(() => { const c = cartCount(); return (before != null && c != null && c > before) || /장바구니에 (상품을 )?담[았겼]/.test(bodyText()); }, 7000);
      return ok ? { status: "added", note: "" } : { status: "failed", note: "담김 확인 못함(이미 담겨 있을 수 있음)" };
    }
    await sleep(400);
    return { status: "clicked", note: "" }; // 네이버: 성공 여부는 확장 프로그램 본체가 네트워크 응답으로 확인합니다
  }

  chrome.runtime.onMessage.addListener((m, _s, send) => {
    if (!m || m.type !== "add") return;
    add(Number(m.qty) || 1, m.option).then((r) => { send(r); if (r && r.status === "nav-click" && pendingBtn) setTimeout(() => pendingBtn.click(), 120); }).catch((e) => send({ status: "failed", note: String(e.message || e).slice(0, 80) }));
    return true;
  });
})();
