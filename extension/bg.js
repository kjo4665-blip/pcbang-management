const SB = "https://edtkhjtqgrkkgvrnewsg.supabase.co";
const KEY = "sb_publishable__dd7LnlZZ9ftkDoJjpbSUw_gOXcKaCX";
const APP = ["https://kjo4665-blip.github.io/pcbang-management/*", "https://admin.pcsuper.shop/*"];
let running = false;
const MAX_PER_RUN = 30, COOLDOWN_MS = 3 * 60 * 1000;
const BLOCK = /(access denied|captcha|보안\s*문자|로봇이 아닙니다|비정상적인 (접근|트래픽)|접근이 (제한|차단)|자동 ?입력 ?방지|잠시 후 다시 시도|too many requests|request blocked|보안 확인)/i;
// ---- 크롬 프로필 이름: 확장 프로그램 아이콘에서 한 번 적어 두면 배지·제목·앱 위쪽에 표시됩니다 ----
async function paintBadge() {
  try {
    const { profileName } = await chrome.storage.local.get("profileName"), nm = String(profileName || "").trim();
    await chrome.action.setBadgeText({ text: nm.slice(0, 3) });
    if (nm) chrome.action.setBadgeBackgroundColor({ color: "#1c6fd1" });
    chrome.action.setTitle({ title: nm ? "자동 담기 · 프로필: " + nm : "자동 담기" });
  } catch (e) {}
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hms = () => new Date().toLocaleTimeString("ko-KR", { hour12: false });

// ---- 로그인 정보(재고 앱을 열 때마다 앱이 보내 줌) ----
const getS = async () => (await chrome.storage.local.get("sess")).sess || null;
const setS = (sess) => chrome.storage.local.set({ sess });
// 갱신이 거절된 로그인 정보는 dead 표시를 해 두고, 앱이 새 로그인 정보를 보내 주기 전까지 서버를 부르지 않습니다 (몇 초마다 재시도하던 문제 방지)
const needLogin = () => { chrome.action.setBadgeText({ text: "!" }); return new Error("NEEDLOGIN"); };
let refreshing = null;   // 여러 작업이 동시에 갱신하지 않게 한 번만 요청
function refreshTok(S) {
  if (!refreshing) refreshing = doRefresh(S).finally(() => { refreshing = null; });
  return refreshing;
}
async function doRefresh(S) {
  const cur = await getS(); if (!cur) throw new Error("NOSESSION");
  if (cur.dead) throw needLogin();
  if (cur.refresh !== S.refresh) return cur;   // 그사이 새 로그인 정보가 들어온 경우
  const r = await fetch(SB + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: cur.refresh }) });
  if (!r.ok) {
    const now = await getS();
    if (now && now.refresh !== cur.refresh) return now;
    if (now && [400, 401, 403].includes(r.status)) await setS(Object.assign({}, now, { dead: true }));   // 서버 장애(5xx)·429는 다음에 다시 시도
    throw needLogin();
  }
  const j = await r.json(); const n = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  await setS(n); paintBadge(); return n;
}
async function api(path, opt = {}, retry = true) {
  let S = await getS(); if (!S) throw new Error("NOSESSION");
  if (S.dead) throw needLogin();
  if (S.exp && S.exp - Date.now() < 120000) S = await refreshTok(S);
  const r = await fetch(SB + path, Object.assign({}, opt, { headers: Object.assign({ apikey: KEY, Authorization: "Bearer " + S.access, "Content-Type": "application/json" }, opt.headers || {}) }));
  if (r.status === 401 && retry) { await refreshTok(S); return api(path, opt, false); }
  if (!r.ok) throw new Error(await r.text());
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const patch = (id, o) => api(`/rest/v1/cart_jobs?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(Object.assign({ updated_at: new Date().toISOString() }, o)) });

function waitComplete(tabId, ms) {
  return new Promise((res) => {
    let to = false; const t = setTimeout(() => { to = true; done(); }, ms);
    function done() { clearTimeout(t); chrome.tabs.onUpdated.removeListener(on); res(to); }
    function on(id, info) { if (id === tabId && info.status === "complete") done(); }
    chrome.tabs.onUpdated.addListener(on);
    chrome.tabs.get(tabId).then((tb) => { if (tb.status === "complete") done(); }).catch(() => {});
  });
}

// 사이트별 작업 탭: 이미 열려 있는(로그인된) 탭이 있으면 그 탭을 쓰고, 없으면 사이트 첫 화면을 먼저 열어 둡니다.
const wtabs = {}; // host -> { id, created, orig }
function waitNav(tabId, ms) {
  return new Promise((res) => {
    let sawLoading = false, to = false;
    const t = setTimeout(() => { to = true; fin(); }, ms);
    function fin() { clearTimeout(t); chrome.tabs.onUpdated.removeListener(on); res(to); }
    function on(id, info) { if (id !== tabId) return; if (info.status === "loading") sawLoading = true; if (info.status === "complete" && sawLoading) fin(); }
    chrome.tabs.onUpdated.addListener(on);
    wtabs.__arm = () => { if (!sawLoading) setTimeout(() => { if (!sawLoading) { sawLoading = true; chrome.tabs.get(tabId).then((tb) => { if (tb.status === "complete") fin(); }).catch(() => {}); } }, 4000); };
  });
}
async function gotoInPage(tabId, url, ms) {
  const p = waitNav(tabId, ms);
  await chrome.scripting.executeScript({ target: { tabId }, func: (u) => { location.href = u; }, args: [url] }).catch(() => chrome.tabs.update(tabId, { url }));
  if (wtabs.__arm) wtabs.__arm();
  return p;
}
async function getTab(url, L) {
  const host = new URL(url).hostname;
  let w = wtabs[host];
  if (w) { try { await chrome.tabs.get(w.id); } catch (e) { w = wtabs[host] = null; } }
  if (!w) {
    const found = (await chrome.tabs.query({ url: `https://${host}/*` })).filter((t) => !t.discarded);
    const pick = found.find((t) => !t.active) || found[0];
    if (pick) { w = wtabs[host] = { id: pick.id, created: false, orig: pick.url }; L("이미 열려 있는 로그인 탭을 사용: " + host); }
    else {
      const t = await chrome.tabs.create({ url: `https://${host}/`, active: false });
      w = wtabs[host] = { id: t.id, created: true, orig: "" };
      L("사이트 첫 화면을 먼저 열어 둠: " + host);
      await waitComplete(t.id, 20000); await sleep(2000 + Math.random() * 2000);
    }
  }
  return w.id;
}
function closeTabs() {
  for (const h of Object.keys(wtabs)) {
    const w = wtabs[h]; if (!w || !w.id) continue;
    if (h === "hffg.dwhf.co.kr") { delete wtabs[h]; continue; }   // 푸드가이드 탭은 끝나도 닫거나 되돌리지 않고 그대로 둡니다
    if (w.created) chrome.tabs.remove(w.id).catch(() => {});
    else if (w.orig) chrome.tabs.update(w.id, { url: w.orig }).catch(() => {});
    delete wtabs[h];
  }
}

// ---- 쇼핑몰 계정 확인 (쿠팡): 이 크롬의 쿠팡이 이 매장 계정인지 담기 전에 확인 ----
//  쿠팡은 이름 가운데를 *로 가려 보여줘서(예: 김*오) 첫 글자·끝 글자·글자 수로 비교합니다.
//  매장마다(로그인한 계정 id 기준) 따로 저장하고, 처음 읽은 이름은 그 매장 계정으로 자동 등록해 앱에 알려 줍니다.
const acctDone = {};   // 이번 작업에서 이미 확인한 사이트
const maskKey = (n) => { n = String(n || "").replace(/\s*님.*$/, "").trim(); return n ? n[0] + "|" + n[n.length - 1] + "|" + n.length : ""; };
async function myUid() { try { const S = await getS(); return JSON.parse(atob(S.access.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub || ""; } catch (e) { return ""; } }
async function readCoupangName(tabId) {
  try {
    return (await chrome.scripting.executeScript({ target: { tabId }, func: () => {
      const a = document.querySelector(".mycoupang-link"); let t = a ? (a.textContent || "") : "";
      if (!t) { const m = (document.body ? document.body.innerText : "").slice(0, 4000).match(/([^\s]{1,12})\s*님/); t = m ? m[1] : ""; }
      const out = !t && !!document.querySelector('a[href*="login.coupang.com/login"]');
      return { name: t.replace(/\s*님.*$/, "").trim(), loggedOut: out, title: document.title.slice(0, 40) };
    } }))[0].result;
  } catch (e) { return null; }
}
async function checkCoupangAccount(tabId, L) {
  const host = "www.coupang.com"; if (acctDone[host]) return;
  acctDone[host] = true;
  // 상품 페이지가 아닌 쿠팡 첫 화면에서 이름을 읽습니다 (한 번만)
  await gotoInPage(tabId, "https://www.coupang.com/", 25000); await sleep(1200 + Math.random() * 800);
  let r = await readCoupangName(tabId);
  if (!r || (!r.name && !r.loggedOut)) { await sleep(2500); r = await readCoupangName(tabId); }
  const uid = await myUid(), store = (await chrome.storage.local.get("accts")).accts || {}, mine = store[uid] || {};
  if (!r || !r.name) {
    const why = !r ? "쿠팡 화면을 읽지 못했어요" : r.loggedOut ? "이 크롬의 쿠팡에 로그인이 안 돼 있어요" : "쿠팡 화면에서 계정 이름을 찾지 못했어요 (쿠팡 화면이 바뀌었을 수 있어요)";
    L("계정 확인 못 함: " + why);
    await notifyApp({ type: "acct", kind: "warn", vendor: "쿠팡", why, hint: mine.coupang ? "이 매장 쿠팡 계정은 " + mine.coupang + " 로 등록돼 있어요. 직접 확인해 주세요." : "" });
    return;
  }
  if (!mine.coupang) {
    store[uid] = Object.assign(mine, { coupang: r.name }); await chrome.storage.local.set({ accts: store });
    L("쿠팡 계정을 이 매장 계정으로 등록: " + r.name);
    await notifyApp({ type: "acct", kind: "registered", vendor: "쿠팡", name: r.name });
    return;
  }
  if (maskKey(mine.coupang) !== maskKey(r.name)) { const e = new Error("ACCT_MISMATCH"); e.expected = mine.coupang; e.actual = r.name; throw e; }
  L("쿠팡 계정 확인 OK: " + r.name);
}

// ---- 쿠팡 직접 담기 (새 방식) ----
// 상품 페이지를 열지 않고, 쿠팡 페이지 안에서 쿠팡이 쓰는 담기 요청(/next-api/order/add-cart)을 그대로 보냅니다.
// 상품 번호·옵션 번호(vendorItemId)는 저장된 상품 링크에서 읽습니다. 실패하면 「새 방식 실패」로 기록하고,
// 앱이 맨 끝에 한 번만 「예전 방식(버튼 클릭)으로 다시 담을까요?」라고 묻습니다. 예전 방식은 자동으로 이어서 하지 않습니다.
const DIRECT_FAIL_STOP = 3;   // 새 방식이 이만큼 연속 실패하면 나머지도 멈추고 한 번에 묻습니다
let directFails = 0, directBatch = "";
const OLD_TAG = "⟦old⟧";      // 앱이 「예전 방식으로 다시 담기」를 누르면 작업 메모에 이 표시가 붙습니다
function cpIdsOf(link) {
  try {
    const u = new URL(link); const m = u.pathname.match(/\/vp\/products\/(\d+)/);
    const v = u.searchParams.get("vendorItemId"), it = u.searchParams.get("itemId");
    return m && v && /^\d+$/.test(v) ? { productId: m[1], vendorItemId: v, itemId: it && /^\d+$/.test(it) ? it : null } : null;
  } catch (e) { return null; }
}
async function coupangDirect(j, L) {
  const fail = (why) => { L("새 방식 실패: " + why); return { status: "failed", note: "새 방식 실패: " + why, direct: true }; };
  const ids = cpIdsOf(j.link);
  if (!ids) return fail("상품 링크에 옵션 번호(vendorItemId)가 없음");
  const tabId = await getTab("https://www.coupang.com/", L);
  await checkCoupangAccount(tabId, L);
  const qty = Math.max(1, Number(j.qty) || 1);
  let out;
  try {
    out = (await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: async (ids, qty) => {
      try {
        if (location.hostname !== "www.coupang.com") return { err: "쿠팡 탭이 아님" };
        const body = { "items[]": [ids.vendorItemId + ": " + qty], productId: Number(ids.productId), clickProductId: Number(ids.productId), landProductId: String(ids.productId) };
        if (ids.itemId) body.cartItemId = Number(ids.itemId);
        const r = await fetch("/next-api/order/add-cart", { method: "POST", credentials: "include", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch (e) {}
        // 쿠팡은 없는 옵션 번호를 보내도 "success"를 돌려주므로, 실제로 장바구니 목록에 생겼는지 한 번 더 확인합니다 (새로 담은 것이 맨 앞)
        let inCart = null, cq = 0;
        if (r.status >= 200 && r.status < 300 && d && d.resultCode === "OK") {
          try {
            const lr = await fetch("//cart.coupang.com/api/node/cart/miniCart/landing?timeStamp=" + Date.now(), { credentials: "include" });
            const ld = await lr.json(); const list = (ld && ld.rData && ld.rData.cartItemList) || [];
            const it = list.find((x) => String(x.vendorItemId) === String(ids.vendorItemId)); inCart = !!it; cq = it ? Number(it.quantity) || 0 : 0;
          } catch (e) { inCart = null; }
        }
        return { status: r.status, d, head: t.slice(0, 120), inCart, cq };
      } catch (e) { return { err: String(e && e.message || e).slice(0, 80) }; }
    }, args: [ids, qty] }))[0].result;
  } catch (e) { return fail("쿠팡 탭에서 실행하지 못함"); }
  if (!out || out.err) return fail(out ? out.err : "응답 없음");
  if (out.status === 403 || out.status === 429) { const e = new Error("BLOCKED"); throw e; }
  const d = out.d;
  if (out.status >= 200 && out.status < 300 && d && d.resultCode === "OK") {
    const hit = (d.resultContents || []).find((x) => String(x.vendorItemId) === ids.vendorItemId);
    if (!hit) return fail("응답에 이 상품이 없음");
    if (out.inCart === true) { L(`완료: 담음 (직접 요청, 장바구니 안 수량 ${out.cq || hit.quantity})`); directFails = 0; return { status: "added", note: "", direct: true }; }
    return fail(out.inCart === false ? "담긴 것이 장바구니 목록에 없음(옵션 번호가 바뀌었을 수 있음)" : "요청은 접수됐지만 장바구니 목록을 확인하지 못함(이미 담겼을 수 있음)");
  }
  const msg = d && d.resultMessage ? String(d.resultMessage).slice(0, 60) : out.head.slice(0, 60);
  if (/품절|sold ?out/i.test(msg)) { L("품절 표시 (직접 요청)"); directFails = 0; return { status: "soldout", note: "품절", direct: true }; }
  return fail(`HTTP ${out.status} ${msg}`);
}


// ---- 푸드가이드(동원홈푸드 hffg.dwhf.co.kr) 직접 담기 ----
// 푸드가이드 화면의 「담기」 버튼이 보내는 요청(save)을 로그인된 탭 안에서 그대로 보냅니다. 주문 확정·결제는 하지 않습니다(확정은 사람이 직접).
// 상품은 링크의 itemCode로 찾고, 없으면 상품 이름으로 찾습니다. 이름으로 딱 하나만 맞으면(괄호 설명이 없는 이름일 때) 코드를 링크 칸에 저장하고,
// 여러 개면 「확인 필요」(후보 목록)로 돌려 앱에서 한 번 고르게 합니다. 이 확장은 푸드가이드 주문내역을 지우는 요청은 절대 보내지 않습니다.
const FG_HOME = "https://hffg.dwhf.co.kr/";
const FG_LINK = (code) => FG_HOME + "?menuCd=36&itemCode=" + code;
const hostOf = (link) => { try { return new URL(link).hostname; } catch (e) { return ""; } };
const isFG = (j) => j.vendor === "동원홈푸드" && (!j.link || /(^|\.)dwhf\.co\.kr$/.test(hostOf(j.link)));
const fgCodeOf = (link) => { try { const u = new URL(link); return /(^|\.)hffg\.dwhf\.co\.kr$/.test(u.hostname) && /^\d{3,10}$/.test(u.searchParams.get("itemCode") || "") ? u.searchParams.get("itemCode") : ""; } catch (e) { return ""; } };
async function fgPage(a) {
  // a: { code: "상품코드"|"", name: "우리 상품 이름", qty: 1, probe: 사업장만 확인, dry: 담기 직전까지만 }
  const U = "/websquare/serviceController.do";
  const H = { "Content-Type": "application/json;charset=UTF-8", Accept: "application/json", submissionid: "mf_tac_layout_contents_36_body_sbm_ItemOrderService" };
  const KEYS = ["COMMON_REQUEST_MENU_CODE", "COMMON_SERVICE_NAME", "COMMON_METHOD_NAME", "COMMON_START", "COMMON_ROWS_PER_PAGE", "COMMON_QUERY_ID", "UPJANG", "NEED_DATE", "EMP_NO", "I_KUNNR", "I_KKBER", "G_UPJANG", "G_EMPNO", "DOC_SRC", "DOC_SRC1", "DOC_SRC2", "QTY_CONTROL_YN", "ADDTIME", "AP_UNITPRICE_UPJANG", "OTCUST_PRICE_UPJANG", "CONSUM_YN", "CENTER_CODE", "SEQ", "FIRSTSEARCH", "UJ_BATCH_CD", "DAE", "JUNG", "SO", "TAB_INDEX", "ONLY_YN", "ITEM_NAME", "SEARCH_FLAG", "ITEM_CODE", "EDU_ORDER_TYPE", "STR_INDEX", "ZB_CD", "ITEM_NAME_ARR1", "ITEM_NAME_ARR2", "ORDER_COPY", "FIX_YN", "O_LIMIT_DELTA", "ATTR01", "G_PORTAL", "PR_ID", "AI_CHK"];
  const mk = (method, o, extra) => {
    const pv = {}; KEYS.forEach((k) => (pv[k] = ""));
    Object.assign(pv, { COMMON_REQUEST_MENU_CODE: "36", COMMON_SERVICE_NAME: "ItemOrderService", COMMON_METHOD_NAME: method }, o || {});
    return Object.assign({ ItemOrderListTemp: [], ItemOrderList_save: [], ItemPin: { UPJANG: "", ITEM_CODE: "", ATTR01: "", ATTR02: "", ATTR03: "", ATTR04: "" }, ParamVO: pv, ItemSearchList_save: [], messageCHList_save: [] }, extra || {});
  };
  const post = async (b) => {
    const r = await fetch(U, { method: "POST", credentials: "include", headers: H, body: JSON.stringify(b) });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
    return { ok: r.ok, s: r.status, j, t };
  };
  const emsg = (r) => (r.j && r.j.message ? String(r.j.message).replace(/\s+/g, " ").slice(0, 120) : "HTTP " + r.s + " " + String(r.t || "").slice(0, 60).replace(/\s+/g, " "));
  try {
    if (!/hffg\.dwhf\.co\.kr$/.test(location.hostname)) return { err: "푸드가이드 탭이 아님" };
    let mem = null; try { mem = JSON.parse(sessionStorage.getItem("memberList") || "null"); } catch (e) {}
    if (!mem || !mem.G_UPJANG) return { loggedOut: true, err: "푸드가이드 로그인 정보를 읽지 못함" };
    const up = String(mem.G_UPJANG), emp = String(mem.G_EMPNO || "");
    const store = { up, nm: String(mem.G_UPJANGNM || "").slice(0, 30), uid: String(mem.USER_ID || "").slice(0, 20) };
    if (a.probe) return { store };   // 사업장 확인용: 아무것도 보내지 않음
    // 1) 전체 상품 목록(한 번만 받아 15분간 보관, 약 6.6MB)
    let L = window.__fgL && window.__fgL.up === up && Date.now() - window.__fgL.t < 15 * 60000 ? window.__fgL.L : null;
    if (!L) {
      const r = await post(mk("selectItemSearch", { UPJANG: up, NEED_DATE: "", ONLY_YN: "true", ORDER_COPY: "false", FIX_YN: "N", G_PORTAL: "20", AI_CHK: "N" }));
      if (!r.ok || !r.j || !Array.isArray(r.j.ItemSearchList)) return { err: "상품 목록을 못 받음: " + emsg(r), store };
      L = r.j.ItemSearchList; window.__fgL = { up, t: Date.now(), L };
    }
    if (!L.length) return { err: "상품 목록이 비어 있음", store };
    if (a.photos) {   // 사진만 가져오기(장바구니는 건드리지 않음): [{id, code}] → { imgs: { id: 그림데이터 } }
      const imgs = {}, miss = [];
      for (const t of a.photos) {
        const it = L.find((x) => String(x.B) === String(t.code));
        if (!it || !it.M) { miss.push(t.id); continue; }
        try {
          const r = await fetch("/websquare/imageViewController.do?savePath=ItemImageRegist&&saveFileNm=" + it.M, { credentials: "include" });
          const b = r.ok ? await r.blob() : null; if (!b || !b.size || b.size > 80000) { miss.push(t.id); continue; }   // (사진이 없는 상품은 푸드가이드가 같은 기본 그림을 줘서 아래에서 걸러냄)
          const du = await new Promise((res) => { const f = new FileReader(); f.onload = () => res(String(f.result).replace(/^data:[^;]*;/, "data:image/jpeg;")); f.onerror = () => res(""); f.readAsDataURL(b); });
          if (du.length === 9171) { miss.push(t.id); continue; }   // 푸드가이드 기본 그림(사진 없음)
          imgs[t.id] = du;
        } catch (e) { miss.push(t.id); }
      }
      return { imgs, miss, store };
    }
    // 2) 상품 정하기: 코드가 있으면 그것, 없으면 이름으로 찾기 (우리 상품 이름은 짧은 별명이라 가운데 글자 포함 여부로 봄)
    const strip = (s) => String(s || "").replace(/\([^)]*\)/g, "").replace(/\[[^\]]*\]/g, "");
    const nz = (s) => String(s || "").toLowerCase().replace(/[\s()[\]{}.,*\/\-_·~:;'"]/g, "");
    const fav = (x) => !!x.H;   // 이 사업장이 평소 주문하는 상품(내 상품)
    const brief = (x) => ({ code: String(x.B), name: String(x.C || "").trim().slice(0, 50), size: String(x.D || "").slice(0, 16), price: Number(x.A1) || 0, fav: fav(x) });
    let item = null, linked = "";
    if (a.code) {
      item = L.find((x) => String(x.B) === String(a.code));
      if (!item) return { err: "푸드가이드에 이 상품 코드가 없음(단종·변경됐을 수 있어요)", store, gone: true };
    } else {
      const raw = String(a.name || ""), core = nz(strip(raw)) || nz(raw);
      if (core.length < 2) return { err: "상품 이름이 너무 짧아 찾을 수 없음", store };
      const hasHint = /\([^)]*\)/.test(raw);
      const inc = (arr) => arr.filter((x) => nz(strip(x.C)).includes(core));
      const pool = L.filter(fav);
      const h1 = inc(pool);
      if (h1.length === 1 && !hasHint && inc(L).length === 1) { item = h1[0]; linked = String(item.B); }   // 전체에서도 하나뿐일 때만 자동
      else {
        let c = h1.concat(inc(L).filter((x) => !fav(x)));
        if (!c.length) {   // 포함되는 게 없으면 두 글자씩 겹치는 정도로 비슷한 것
          const bg = (s) => { const r = new Set(); for (let i = 0; i < s.length - 1; i++) r.add(s.slice(i, i + 2)); return r; };
          const mb = bg(core);
          c = L.map((x) => { const fb = bg(nz(strip(x.C))); let n = 0; mb.forEach((g) => { if (fb.has(g)) n++; }); return { x, s: (mb.size ? n / mb.size : 0) + (fav(x) ? 0.2 : 0) }; }).filter((o) => o.s >= 0.5).sort((p, q) => q.s - p.s).map((o) => o.x);
        }
        if (!c.length) return { err: "푸드가이드에서 비슷한 상품을 못 찾음", store, nomatch: true };
        return { pick: c.slice(0, 6).map(brief), more: Math.max(0, c.length - 6), store };
      }
    }
    // 3) 배송 날짜 (서버 시각 기준: 마감 전이면 내일, 마감 후면 모레)
    const getImg = async () => {   // 푸드가이드 상품 사진(200x200, 약 6KB)을 그림 데이터로 받아 우리 상품 사진 칸에 넣을 수 있게 돌려줌 (사진이 비어 있을 때만 요청)
      if (!a.wantImg || !item.M) return "";
      try {
        const r = await fetch("/websquare/imageViewController.do?savePath=ItemImageRegist&&saveFileNm=" + item.M, { credentials: "include" });
        if (!r.ok) return ""; const b = await r.blob(); if (!b.size || b.size > 80000) return "";
        const du = await new Promise((res) => { const f = new FileReader(); f.onload = () => res(String(f.result).replace(/^data:[^;]*;/, "data:image/jpeg;")); f.onerror = () => res(""); f.readAsDataURL(b); });
        return du.length === 9171 ? "" : du;   // 푸드가이드 기본 그림(사진 없음)은 저장 안 함
      } catch (e) { return ""; }
    };
    const qty = Math.max(1, Number(a.qty) || 1);
    const cur = await post(mk("selectCurrDate", { UPJANG: up, NEED_DATE: "" }));
    const c0 = cur.j && cur.j.currDateList && cur.j.currDateList[0];
    if (!c0 || !/^\d{14}$/.test(c0.YMD_TM || "")) return { err: "서버 시각을 못 읽음: " + emsg(cur), store };
    const hhmm = Number(c0.YMD_TM.slice(8, 12)), cutoff = Number(item.J) || 1700;
    const d = new Date(Date.UTC(+c0.YMD.slice(0, 4), +c0.YMD.slice(4, 6) - 1, +c0.YMD.slice(6, 8)));
    d.setUTCDate(d.getUTCDate() + (hhmm >= cutoff ? 2 : 1) + 0);
    const need = d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, "0") + String(d.getUTCDate()).padStart(2, "0");
    const center = Number(item.B1) || 0;
    const readList = async () => {
      const r = await post(mk("select", { UPJANG: up, NEED_DATE: need, G_UPJANG: Number(up), G_EMPNO: emp, DOC_SRC: "07 FM(상품)", DOC_SRC1: "07 FM", DOC_SRC2: "01 BO", QTY_CONTROL_YN: "1", ADDTIME: "0", CENTER_CODE: center }));
      if (!r.ok || !r.j || !Array.isArray(r.j.ItemOrderList)) throw new Error("주문내역을 못 읽음: " + emsg(r));
      return r.j.ItemOrderList;
    };
    const before = await readList();
    const had = before.find((x) => String(x.ITEM_CODE) === String(item.B));
    if (had) return { exists: true, qty: Number(had.PR_QTY) || 0, linked, store, need, img: await getImg() };
    if (a.dry) return { dry: true, item: brief(item), linked, store, need };   // 시험용: 담기 직전에 멈춤(읽기만 함)
    // 4) 담기 (푸드가이드 화면의 「담기」 버튼과 같은 요청)
    const row = {
      BEST_NO: "", CEIL_VAL: "", CENTER_CODE: center, CENTER_FLAG: "", CHECK: "1", CLS_STATUS: "", CONSUM_YN: "", CONVERT_QTY: "", CUSTCD: "", DOC_SRC: "07 FM(상품)", D_DAYS: item.I, D_DAY_DISP: "", D_TIMES: item.J, D_TIMES_DISP: "",
      EDU_ORDER_TYPE: "", FEATURE_NAME: "", G_EMPNO: "", G_PRICE: item.W, G_UPJANG: "", IMAGE_LINK: "/websquare/imageViewController.do?savePath=ItemImageRegist&&saveFileNm=" + (item.L || ""), IMAGE_PATH: "", INVAT_FLAG: "", ITEM_CHARACTER: "AI추천_미적용",
      ITEM_CODE: item.B, ITEM_NAME: item.C, ITEM_SIZE: item.D, KG_CONVERT_RATE: "", LINE_STATUS: "", MAIN_FILE_NM: "", MARGIN_PRICE: item.A1, MAX_ORD_QTY: "", MIN_ORD_QTY: "", MULTIPLIER_QTY: "", NEED_DATE: need,
      OP_AMOUNT: "", OP_PRICE: item.A1, OP_PRICE_SAP: "", OP_RATE_SAP: "", OTCUSTCD: "", OTCUSTNM: "", OUTVAT_FLAG: "", PDAY_SIGN: "", POINT_FLAG: "N", PO_UOM: item.F, PR_DATE: "", PR_ID: "", PR_QTY: qty, PR_REMARK: "", PR_UPJANG: "",
      RC_UPJANG: up, SALE_AMOUNT: "", SALE_PRICE: item.A1, SAVE_PATH: "", SUBINV_CODE: up, TAX_CODE: item.G, UNIT_PRICE: item.A1, WEEK_ITEM_CODE: "", WONBON_FILE_NM: "", WEEK_ITEM_CODE_: undefined, rowStatus: "U",
    };
    delete row.WEEK_ITEM_CODE_;
    const sv = await post(mk("save", { NEED_DATE: need, ITEM_CODE: String(item.B) }, { ItemSearchList_save: [row] }));
    if (!sv.ok) return { err: "담기 거절: " + emsg(sv), store, linked, need };
    const after = await readList();
    const now = after.find((x) => String(x.ITEM_CODE) === String(item.B));
    if (!now) return { err: "담기 요청은 받았지만 주문내역에 안 보임", store, linked, need };
    return { added: true, qty: Number(now.PR_QTY) || 0, prId: now.PR_ID, linked, store, need, item: brief(item), img: await getImg() };
  } catch (e) { return { err: String((e && e.message) || e).slice(0, 120) }; }
}

async function fgRun(tabId, a) {
  return (await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: fgPage, args: [a] }))[0].result;
}
// 🖼 푸드가이드 사진 채우기: 코드가 저장된 동원홈푸드 상품 중 사진이 빈 것만, 푸드가이드 사진을 받아 사진 칸에 저장 (장바구니·주문은 건드리지 않음)
async function fgPhotos() {
  const say = (t) => chrome.storage.local.set({ fgPhoto: t });
  try {
    await say("상품 확인 중…");
    const rows = await api("/rest/v1/products?vendor=eq.동원홈푸드&or=(photo_url.is.null,photo_url.eq.)&select=id,name,link&limit=500");
    const targets = (rows || []).map((r) => ({ id: r.id, name: r.name, code: fgCodeOf(r.link || "") })).filter((t) => t.code);
    if (!targets.length) return say("채울 상품이 없어요 (사진이 비어 있고 푸드가이드 코드가 저장된 상품 없음)");
    await say(`${targets.length}개 사진 받는 중… (푸드가이드 탭을 사용해요)`);
    const tabId = await getTab(FG_HOME, () => {});
    let out = null;
    for (let i = 0; i < 4; i++) { try { out = await fgRun(tabId, { photos: targets.map((t) => ({ id: t.id, code: t.code })) }); } catch (e) { out = null; } if (out && (out.imgs || out.err || out.loggedOut)) break; await sleep(1500); }
    if (!out || out.err || out.loggedOut) return say("실패: " + ((out && out.err) || "푸드가이드 화면을 읽지 못함 (로그인 확인)"));
    let ok = 0; const bad = [];
    for (const t of targets) {
      const d = out.imgs[t.id];
      if (!d || !/^data:image\/jpeg;base64,/.test(d)) { bad.push(t.name); continue; }
      try { await api(`/rest/v1/products?id=eq.${t.id}&or=(photo_url.is.null,photo_url.eq.)`, { method: "PATCH", body: JSON.stringify({ photo_url: d }) }); ok++; } catch (e) { bad.push(t.name); }
    }
    return say(`완료: ${ok}개 저장` + (bad.length ? ` · 못 받음 ${bad.length}개 (${bad.slice(0, 4).join(", ")})` : "") + " — 앱을 새로고침하면 보여요");
  } catch (e) { return say("실패: " + String((e && e.message) || e).slice(0, 80)); }
}
async function fgDirect(j, L) {
  const fail = (why, extra) => { L("실패: " + why); return Object.assign({ status: "failed", note: why, direct: true }, extra || {}); };
  const tabId = await getTab(FG_HOME, L);
  // 사업장 확인(처음 한 번): 이 크롬의 푸드가이드가 이 매장 계정인지. 처음 본 사업장은 이 매장 것으로 등록하고, 다르면 담지 않습니다.
  if (typeof acctDone["hffg.dwhf.co.kr"] === "string") return fail(acctDone["hffg.dwhf.co.kr"]);   // 이번 작업에서 이미 막힌 이유(로그인 등)는 건마다 다시 시도하지 않습니다
  if (!acctDone["hffg.dwhf.co.kr"]) {
    let pr = null;
    for (let i = 0; i < 4; i++) { try { pr = await fgRun(tabId, { probe: true }); } catch (e) { pr = null; } if (pr && pr.store) break; await sleep(1500); }
    if (!pr || !pr.store) { const why = pr && pr.loggedOut ? "이 크롬의 푸드가이드에 로그인이 안 돼 있어요 (hffg.dwhf.co.kr 로그인 후 다시)" : "푸드가이드 화면을 읽지 못함" + (pr && pr.err ? ": " + pr.err : ""); acctDone["hffg.dwhf.co.kr"] = why; return fail(why); }
    const uid = await myUid(), store = (await chrome.storage.local.get("accts")).accts || {}, mine = store[uid] || {};
    const last4 = (x) => "…" + String(x || "").slice(-4);
    if (mine.fgUser && pr.store.uid && mine.fgUser !== pr.store.uid) { const e = new Error("ACCT_MISMATCH_FG"); e.expected = "아이디 " + last4(mine.fgUser); e.actual = "아이디 " + last4(pr.store.uid); acctDone["hffg.dwhf.co.kr"] = "푸드가이드 아이디가 달라요 (이 매장 " + e.expected + " / 지금 크롬 " + e.actual + ") — 이 매장 크롬 프로필에서 로그인해 주세요"; throw e; }
    if (!mine.fgUser && pr.store.uid) { store[uid] = Object.assign(mine, { fgUser: pr.store.uid }); await chrome.storage.local.set({ accts: store }); }
    if (!mine.fg) { store[uid] = Object.assign(mine, { fg: pr.store.up, fgName: pr.store.nm }); await chrome.storage.local.set({ accts: store }); L("푸드가이드 사업장을 이 매장 계정으로 등록: " + pr.store.nm); await notifyApp({ type: "acct", kind: "registered", vendor: "푸드가이드", name: pr.store.nm }); }
    else if (mine.fg !== pr.store.up) { const e = new Error("ACCT_MISMATCH_FG"); e.expected = mine.fgName || mine.fg; e.actual = pr.store.nm || pr.store.up; acctDone["hffg.dwhf.co.kr"] = "푸드가이드 사업장이 달라요 (이 매장 " + e.expected + " / 지금 크롬 " + e.actual + ")"; throw e; }
    else L("푸드가이드 사업장 확인 OK: " + pr.store.nm);
    if (typeof acctDone["hffg.dwhf.co.kr"] !== "string") acctDone["hffg.dwhf.co.kr"] = true;
  }
  const code = fgCodeOf(j.link), qty = Math.max(1, Number(j.qty) || 1);
  let out;
  let wantImg = false;
  if (j.product_id) { try { const pp = await api(`/rest/v1/products?id=eq.${j.product_id}&select=photo_url`); wantImg = !!pp && !!pp[0] && !pp[0].photo_url; } catch (e) {} }
  try { out = await fgRun(tabId, { code, name: j.product_name, qty, wantImg }); } catch (e) { return fail("푸드가이드 탭에서 실행하지 못함"); }
  if (!out) return fail("응답 없음");
  const saveLink = async (c) => { if (!c || !j.product_id) return; try { await api(`/rest/v1/products?id=eq.${j.product_id}`, { method: "PATCH", body: JSON.stringify({ link: FG_LINK(c) }) }); L("푸드가이드 상품 코드 저장: " + c); } catch (e) { L("상품 코드를 링크 칸에 저장하지 못함"); } };
  const saveImg = async () => { if (!out.img || !j.product_id || !/^data:image\/jpeg;base64,/.test(out.img)) return; try { await api(`/rest/v1/products?id=eq.${j.product_id}&or=(photo_url.is.null,photo_url.eq.)`, { method: "PATCH", body: JSON.stringify({ photo_url: out.img }) }); L("푸드가이드 상품 사진을 사진 칸에 저장"); } catch (e) { L("사진을 저장하지 못함"); } };
  if (out.pick) {
    L(`확인 필요: 후보 ${out.pick.length}${out.more ? "+" + out.more : ""}개 (앱에서 맞는 상품을 골라 주세요)`);
    return { status: "review", note: "FGPICK:" + JSON.stringify({ c: out.pick.map((x) => [x.code, x.name, x.size, x.price, x.fav ? 1 : 0]), m: out.more || 0 }), direct: true };
  }
  if (out.err) return fail(out.err);
  if (out.exists) { await saveLink(out.linked); await saveImg(); L(`푸드가이드 주문내역에 이미 있음 (수량 ${out.qty})`); return { status: "skipped", note: "푸드가이드 주문내역에 이미 있음(수량 " + out.qty + ")", direct: true }; }
  if (out.added) { await saveLink(out.linked); await saveImg(); L(`완료: 담음 (푸드가이드 ${out.need} 배송분, 수량 ${out.qty})`); return { status: "added", note: "", direct: true }; }
  return fail("알 수 없는 응답");
}

async function doJob(j, L) {
  if (j.link && !/^[a-z][a-z0-9+.-]*:\/\//i.test(j.link)) j.link = "https://" + (/^coupang\.com\//i.test(j.link) ? "www." : "") + j.link.replace(/^\/+/, "");   // 주소 앞의 https:// 가 빠진 링크도 처리
  if (isFG(j)) return fgDirect(j, L);
  if (sammaIdOf(j.link)) return sammaDirect(j, L);
  if (/(^|\.)coupang\.com$/.test((() => { try { return new URL(j.link).hostname; } catch (e) { return ""; } })()) && !String(j.note || "").startsWith(OLD_TAG)) {
    if (directBatch !== j.batch_id) { directBatch = j.batch_id; directFails = 0; }   // 묶음(배치)마다 따로 셉니다
    if (directFails >= DIRECT_FAIL_STOP) { L("새 방식이 연속 실패해 멈춤"); return { status: "failed", note: "새 방식 실패: 앞선 " + directFails + "건이 연속 실패해 멈춤", direct: true }; }
    const r = await coupangDirect(j, L);
    if (r.status === "failed") directFails++;
    return r;
  }
  L("상품 페이지로 이동");
  const t0 = Date.now();
  const tabId = await getTab(j.link, L);
  if (/(^|\.)coupang\.com$/.test(new URL(j.link).hostname)) await checkCoupangAccount(tabId, L);
  const timedOut = await gotoInPage(tabId, j.link, 30000);
  if (timedOut) L("지연: 페이지가 30초 넘게 로딩 중 (계속 진행)");
  else if (Date.now() - t0 > 12000) L(`지연: 페이지 로딩 ${Math.round((Date.now() - t0) / 1000)}초`);
  await sleep(/100woon\.com/.test(j.link || "") ? 300 + Math.random() * 500 : 800 + Math.random() * 1200);
  let info = { title: "", text: "" };
  try { info = (await chrome.scripting.executeScript({ target: { tabId }, func: () => ({ title: document.title, text: (document.body ? document.body.innerText : "").slice(0, 600) }) }))[0].result; } catch (e) {}
  if (BLOCK.test(info.title + " " + info.text) && !/장바구니 담기|장바구니/.test(info.text.slice(0, 600))) { L("차단 감지: " + (info.title || info.text).slice(0, 60)); const e = new Error("BLOCKED"); throw e; }
  await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: () => {
    window.__pcb = []; window.__pcbNet = [];
    window.alert = (m) => { window.__pcb.push(String(m)); }; window.confirm = (m) => { window.__pcb.push(String(m)); return true; };
    try {
      const _f = window.fetch;
      window.fetch = function (...a) { const u = String((a[0] && a[0].url) || a[0]); const mt = (a[1] && a[1].method) || (a[0] && a[0].method) || "GET"; const p = _f.apply(this, a); if (/cart|basket/i.test(u) && /POST|PUT/i.test(mt)) p.then((r) => window.__pcbNet.push({ u: u.slice(0, 60), s: r.status })).catch(() => window.__pcbNet.push({ u: u.slice(0, 60), s: 0 })); return p; };
      const xo = XMLHttpRequest.prototype.open, xs = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function (m, u) { this.__m = m; this.__u = String(u); return xo.apply(this, arguments); };
      XMLHttpRequest.prototype.send = function () { this.addEventListener("loadend", () => { if (/cart|basket/i.test(this.__u) && /POST|PUT/i.test(this.__m)) window.__pcbNet.push({ u: this.__u.slice(0, 60), s: this.status }); }); return xs.apply(this, arguments); };
    } catch (e) {}
  } });
  let res = null, last = "";
  if (/naver\.com/.test(j.link || "") && j.product_id) { try { const lj = await api(`/rest/v1/cart_jobs?product_id=eq.${j.product_id}&status=eq.added&note=like.${encodeURIComponent("옵션:*")}&order=updated_at.desc&limit=1&select=note`); if (lj[0]) last = lj[0].note.replace(/^옵션:\s*/, ""); } catch (e) {} }
  for (let i = 0; i < 8 && !res; i++) {
    try { res = await chrome.tabs.sendMessage(tabId, { type: "add", qty: j.qty, last, option: j.option_hint || (/몬스터/.test(j.product_name || "") ? "단품" : "") }); }
    catch (e) { if (/closed|port/i.test(String(e.message))) { res = { status: "nav-click" }; break; } if (i === 3) L("지연: 페이지 스크립트 응답 대기 중"); await sleep(1000); }
  }
  if (!res) { L("실패: 페이지가 응답하지 않음 (로그인/차단 페이지일 수 있음)"); return { status: "failed", note: "페이지가 응답하지 않음" }; }
  if (res.status === "review") { L("확인 필요: " + res.note); return res; }
  const optNote = res.option ? "옵션: " + res.option : "";
  if (res.status === "nav-click") {
    // 클릭하면 장바구니 페이지로 이동하는 사이트(빅푸드): 주소가 장바구니로 바뀌면 담긴 것
    // 클릭 후 주소가 바뀌면(장바구니 페이지로 이동) 바로 담김 처리하고 다음 상품으로
    let ok = false, bad = false; const before = ((await chrome.tabs.get(tabId).catch(() => ({}))).url || "").split("#")[0];
    for (let i = 0; i < 40 && !ok && !bad; i++) { await sleep(250); try { const u = ((await chrome.tabs.get(tabId)).url || "").split("#")[0]; if (u && u !== before) { if (/login|member\/(join|login)/i.test(u)) bad = true; else ok = true; } } catch (e) { break; } }
    if (ok) { L("완료: 담음 (장바구니로 이동 확인)"); return { status: "added", note: "" }; }
    if (bad) { L("실패: 로그인 페이지로 이동함"); return { status: "failed", note: "로그인 필요" }; }
    L("실패: 클릭 후 장바구니로 이동하지 않음"); return { status: "failed", note: "담김 확인 못함" };
  }
  const readAfter = async () => { try { return (await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: () => ({ al: (window.__pcb || []).join(" | "), net: window.__pcbNet || [], text: (document.body ? document.body.innerText : "").slice(0, 4000) }) }))[0].result; } catch (e) { return { al: "", net: [], text: "" }; } };
  if (res.status === "clicked") {
    let info2 = { al: "", net: [], text: "" };
    for (let i = 0; i < 10; i++) { await sleep(600); info2 = await readAfter(); if (info2.net.length || info2.al || /장바구니에 (상품을 )?담[았겼]/.test(info2.text)) break; }
    const okNet = info2.net.find((x) => x.s >= 200 && x.s < 300);
    if (info2.al) L("사이트 안내창: " + info2.al.slice(0, 80));
    if (info2.net.length) L("장바구니 요청 응답: " + info2.net.map((x) => x.s).join(","));
    if (okNet) res = { status: "added", note: "" };
    else if (/품절/.test(info2.al)) res = { status: "soldout", note: "품절" };
    else if (/로그인/.test(info2.al)) res = { status: "failed", note: "로그인 필요" };
    else if (/담[겼았기]|추가/.test(info2.al) || /장바구니에 (상품을 )?담[았겼]|장바구니 (바로가기|이동)/.test(info2.text)) res = { status: "added", note: "" };
    else if (/(필수\s*옵션|옵션을\s*선택)/.test(info2.al + info2.text.slice(0, 1500)) && !info2.net.length) res = { status: "failed", note: "옵션 선택 필요" };
    else res = { status: "failed", note: "담김 확인 못함" };
  }
  if (res.status === "added" && optNote && !res.note) res.note = optNote;
  L((res.status === "added" ? "완료: 담음" : res.status === "soldout" ? "품절 표시" : "실패: ") + (res.note || ""));
  return res;
}

async function notifyApp(p) {
  chrome.storage.local.set({ last: Object.assign({ at: Date.now() }, p) });
  const tabs = await chrome.tabs.query({ url: APP }).catch(() => []);
  tabs.forEach((t) => chrome.tabs.sendMessage(t.id, { pcb: p }).catch(() => {}));
}

// 담기 작업은 「앱에 켜져 있는 매장」과 「이 크롬의 프로필 이름」이 맞을 때만 가져갑니다.
// 같은 계정으로 로그인한 크롬이 둘이면 서로 나눠 담아 두 쇼핑몰 계정의 장바구니에 흩어지기 때문입니다. 매장이 하나면 그대로 담습니다.
async function storeGate() {
  let stores;
  try { stores = await api("/rest/v1/rpc/my_stores", { method: "POST", body: "{}" }); } catch (e) { if (["NEEDLOGIN", "NOSESSION"].includes(String(e.message))) throw e; return { ok: false }; }   // 확인 못 하면 담지 않고 다음 차례에 다시 (로그인 만료는 바깥에서 안내)
  if (!Array.isArray(stores) || !stores.length) return { ok: false };
  if (stores.length === 1) return { ok: true };
  const norm = (s) => String(s || "").replace(/[\s·.\-_]/g, "").toLowerCase();
  const nm = norm((await chrome.storage.local.get("profileName")).profileName);
  const key = (s) => norm(String(s.name || "").trim().split(/\s+/)[0]);   // 「까치산 관리자」 → 까치산
  const mine = nm ? stores.filter((s) => norm(s.name) === nm || (key(s) && nm.includes(key(s)))) : [];
  const active = stores.find((s) => s.is_active) || {};
  if (mine.length === 1) return { ok: mine[0].id === active.id };   // 다른 매장용 크롬은 조용히 지나갑니다
  const names = stores.map((s) => key(s)).join(" / ");
  return { ok: false, why: `이 크롬은 어느 매장용인지 몰라 담지 않았어요. 확장 프로그램 아이콘에서 프로필 이름을 ${names} 중 이 크롬의 매장으로 저장해 주세요.` };
}

// 서버에 쌓인 '대기' 작업을 하나씩 가져와(선점) 처리합니다. 폰에서 만든 작업도 여기서 처리됩니다.
// 담기에 성공하면 입고 대기 주문(결제 전)을 만들어 줍니다. 이미 입고 대기 중인 같은 상품이 있으면 새로 만들지 않습니다.
async function makePendingOrder(j) {
  if (!j.product_id) return;
  const open = await api(`/rest/v1/orders?product_id=eq.${j.product_id}&cancelled=eq.false&received=eq.false&select=id,amount,received_qty&limit=5`);
  if ((open || []).some((o) => Number(o.amount) > Number(o.received_qty || 0))) return;
  const p = ((await api(`/rest/v1/products?id=eq.${j.product_id}&select=id,unit,qty,min_qty,target_qty,vendor`)) || [])[0]; if (!p) return;
  const amount = Math.max(1, (Number(p.target_qty) || Number(p.min_qty) * 2 || 1) - Number(p.qty || 0));
  await api(`/rest/v1/orders`, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ product_id: p.id, amount, unit: p.unit || "", supplier: j.vendor || p.vendor || "", actor: "", note: "자동 담기", received: false, received_qty: 0, paid: false, cancelled: false }) });
  await api(`/rest/v1/products?id=eq.${p.id}`, { method: "PATCH", body: JSON.stringify({ ordered_at: new Date().toISOString(), order_qty: amount }) }).catch(() => {});
}
async function pollAndRun() {
  if (running) return;
  const cd = (await chrome.storage.local.get("cooldownUntil")).cooldownUntil || 0;
  if (Date.now() < cd) return;
  running = true; directFails = 0; Object.keys(acctDone).forEach((k) => delete acctDone[k]);
  const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  try {
    const gate = await storeGate();
    if (!gate.ok) {
      await chrome.storage.local.remove("stop");   // 이 크롬에서 눌린 중지가 남아 다음 담기를 건너뛰지 않게
      if (gate.why) { const w = await api(`/rest/v1/cart_jobs?status=eq.pending&select=id&limit=1`).catch(() => []); if (w && w.length) await notifyApp({ type: "error", note: gate.why }); }
      return;
    }
    const old = new Date(Date.now() - 10 * 60000).toISOString();
    try {   // 멈춘 작업은 다시 대기로 돌리되, 「예전 방식」 표시는 지우지 않습니다
      const stuck = await api(`/rest/v1/cart_jobs?status=eq.running&updated_at=lt.${old}&select=id,note`);
      for (const k of stuck || []) await api(`/rest/v1/cart_jobs?id=eq.${k.id}`, { method: "PATCH", body: JSON.stringify({ status: "pending", note: String(k.note || "").startsWith(OLD_TAG) ? OLD_TAG : "재시도(이전 작업이 멈춤)" }) }).catch(() => {});
    } catch (e) {}
    let n = 0, slow = 0, any = false;   // slow: 쿠팡 새 방식(바로 담기)이 아닌, 페이지를 여는 느린 담기만 세어 30개 제한을 둡니다
    for (;;) {
      if ((await chrome.storage.local.get("stop")).stop) {
        await api(`/rest/v1/cart_jobs?status=eq.pending`, { method: "PATCH", body: JSON.stringify({ status: "skipped", note: "중지됨" }) }).catch(() => {});
        await chrome.storage.local.set({ stop: false }); break;
      }
      if (slow >= MAX_PER_RUN) { await chrome.storage.local.set({ cooldownUntil: Date.now() + COOLDOWN_MS }); await notifyApp({ type: "progress", name: `한 번에 ${MAX_PER_RUN}개까지 담았습니다. 3분 쉰 뒤 남은 상품을 이어서 담습니다.`, n }); break; }
      if (n && !(await storeGate()).ok) break;   // 담는 도중 앱에서 매장을 바꾸면 멈춥니다
      const next = await api(`/rest/v1/cart_jobs?status=eq.pending&order=created_at&limit=1`);
      if (!next.length) break;
      const claimed = await api(`/rest/v1/cart_jobs?id=eq.${next[0].id}&status=eq.pending`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "running", updated_at: new Date().toISOString() }) });
      if (!claimed || !claimed.length) continue;
      any = true; n++;
      const j = claimed[0], lines = [];
      const L = (m) => lines.push(hms() + " " + m);
      await notifyApp({ type: "progress", name: j.product_name, n });
      let r;
      try {
        const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
        const po = j.product_id && !j.force ? await api(`/rest/v1/orders?product_id=eq.${j.product_id}&cancelled=eq.false&received=eq.false&paid=eq.true&select=id&limit=1`).catch(() => []) : [];
        const dup = po.length ? [] : j.product_id && !j.force ? await api(`/rest/v1/cart_jobs?status=eq.added&updated_at=gte.${since}&product_id=eq.${j.product_id}&id=neq.${j.id}&select=id&limit=1`) : [];
        if (po.length) { L("이미 결제한 주문이 입고 대기 중이라 건너뜀 (입고 확인 후 다시 담거나 '다시 담기'를 누르세요)"); r = { status: "skipped", note: "이미 결제됨(입고 대기 중)" }; }
        else if (dup.length) { L("최근 24시간 안에 이미 담아서 건너뜀 (장바구니를 비웠다면 '다시 담기'를 누르세요)"); r = { status: "skipped", note: "최근 24시간 내 이미 담음" }; }
        else r = await doJob(j, L);
      } catch (e) {
        if (String(e.message) === "BLOCKED") {
          await patch(j.id, { status: "failed", note: "사이트 차단/로봇 확인 감지", log: lines.join("\n") });
          await api(`/rest/v1/cart_jobs?status=eq.pending`, { method: "PATCH", body: JSON.stringify({ status: "skipped", note: "차단 감지로 중지됨" }) }).catch(() => {});
          await chrome.storage.local.set({ cooldownUntil: Date.now() + 30 * 60 * 1000 });
          await notifyApp({ type: "error", note: "사이트가 접근을 막았습니다(로봇 확인 등). 담기를 중지했고 30분간 쉽니다. 크롬에서 사이트를 직접 열어 확인해 주세요." });
          break;
        }
        if (String(e.message) === "ACCT_MISMATCH_FG") {
          const note = `푸드가이드 사업장이 달라요 (이 매장 ${e.expected} / 지금 크롬 ${e.actual})`;
          L("중단: " + note); r = { status: "failed", note };
          await api(`/rest/v1/cart_jobs?status=eq.pending&vendor=eq.${encodeURIComponent("동원홈푸드")}&or=(link.like.*dwhf.co.kr*,link.eq.)`, { method: "PATCH", body: JSON.stringify({ status: "skipped", note: "푸드가이드 사업장 확인 필요로 중지됨" }) }).catch(() => {});
          await notifyApp({ type: "acct", kind: "mismatch", vendor: "푸드가이드", expected: e.expected, actual: e.actual });
        } else if (String(e.message) === "ACCT_MISMATCH") {
          const note = `쿠팡 계정이 달라요 (이 매장 ${e.expected} / 지금 크롬 ${e.actual})`;
          L("중단: " + note); r = { status: "failed", note };
          await api(`/rest/v1/cart_jobs?status=eq.pending&link=like.*coupang.com*`, { method: "PATCH", body: JSON.stringify({ status: "skipped", note: "쿠팡 계정 확인 필요로 중지됨" }) }).catch(() => {});
          await notifyApp({ type: "acct", kind: "mismatch", vendor: "쿠팡", expected: e.expected, actual: e.actual });
        } else { L("오류: " + String(e.message || e).slice(0, 100)); r = { status: "failed", note: String(e.message || e).slice(0, 80) }; }
      }
      if (!r.direct) slow++;
      await patch(j.id, { status: r.status, note: r.note || "", log: lines.join("\n") });
      if (r.status === "added") await makePendingOrder(j).catch(() => {}); // 담은 상품은 「결제 전 입고 대기」로 넘깁니다
      await notifyApp({ type: "progress", name: j.product_name, n });
      // 빅푸드는 조금 빠르게(1.5~3.5초), 쿠팡·네이버는 차단 방지를 위해 4~9초
      await sleep(r.direct ? 1200 + Math.random() * 1300 : /100woon\.com/.test(j.link || "") ? 1500 + Math.random() * 2000 : 4000 + Math.random() * 5000);
    }
    if (any) await notifyApp({ type: "done" });
  } catch (e) {
    if (!["NOSESSION", "NEEDLOGIN"].includes(String(e.message))) notifyApp({ type: "error", note: String(e.message || e).slice(0, 100) });
    else if (e.message === "NEEDLOGIN") notifyApp({ type: "error", note: "로그인이 만료되었습니다. PC에서 재고 앱을 한 번 열어 주세요." });
  } finally { clearInterval(keep); closeTabs(); running = false; }
}


// ---- 재료 원가: 링크에서 가격 읽기 (price_jobs) ----
const BEV = /(음료|콜라|사이다|스프라이트|펩시|환타|밀키스|칠성|몬스터|레드불|핫식스|에너지|주스|쥬스|커피|아메리카노|라떼|이온|포카리|파워에이드|게토레이|에이드|탄산|생수|워터|삼다수|아이시스|맥주|소주|막걸리|우유|두유|식혜|차\b|티\b|음료수)/;
function parsePack(title, bev) {
  const t = String(title || "");
  const out = {};
  // 1) "40개", "24개입", "12병", "30봉" 처럼 낱개 수량이 제목에 있으면 그 수로 나눕니다 (개당 원가)
  // "20개*10봉", "10봉 x 20팩" 처럼 수량이 곱해져 있으면 곱한 값이 총 낱개 수
  const UNIT = "(?:개입|개|입|봉|팩|병|캔|ea|EA|롤|매|장|포|세트|박스|box|BOX)";
  const prod = t.match(new RegExp("(\\d{1,4})\\s*" + UNIT + "\\s*[*xX×]\\s*(\\d{1,4})\\s*" + UNIT));
  const cnt = prod ? [prod[0], String(Number(prod[1]) * Number(prod[2]))] : ([...t.matchAll(/(\d{1,4})\s*(?:개입|개|입|봉|팩|병|캔|ea|EA|롤|매|장|포|세트|박스)(?![가-힣a-zA-Z]*당)/g)].find((m) => Number(m[1]) >= 2) || t.match(/(\d{1,4})\s*(?:개입|개|입|봉|팩|병|캔|ea|EA|롤|매|장|포|세트|박스)(?![가-힣a-zA-Z]*당)/));
  const sz = t.match(/(\d+(?:\.\d+)?)\s*(kg|㎏|g|㎖|ml|mL|ℓ|L|l|리터)\b/);
  const mul = t.match(/[x×*]\s*(\d{1,3})\b/i);
  if (bev) {
    // 음료는 항상 개당(병·캔) 원가: 제목의 N개/N병/N캔 또는 x N 으로 나누고, 없으면 1개
    const n = (cnt && Number(cnt[1]) >= 1 ? Number(cnt[1]) : 0) || (mul ? Number(mul[1]) : 0) || 1;
    out.per_qty = n; out.unit = "개"; out.buy_count = 1;
    out._note = "음료 " + (sz ? sz[0].replace(/\s/g, "") + " " : "") + n + "개 → 개당";
  } else if (cnt && Number(cnt[1]) >= 2) {
    out.per_qty = Number(cnt[1]); out.unit = "개"; out.buy_count = 1;
    out._note = (sz ? sz[0].replace(/\s/g, "") + " " : "") + cnt[0].replace(/\s/g, "") + " 묶음 → 개당";
  } else if (sz) {
    let u = sz[2]; u = /^(kg|㎏)$/.test(u) ? "kg" : /^g$/.test(u) ? "g" : /(ml|mL|㎖)/.test(u) ? "ml" : "L";
    out.per_qty = Number(sz[1]); out.unit = u; out.buy_count = mul ? Number(mul[1]) : 1;
    out._note = sz[0].replace(/\s/g, "") + (mul ? " ×" + mul[1] : "") + " 기준";
  } else if (mul) { out.per_qty = Number(mul[1]); out.unit = "개"; out.buy_count = 1; out._note = mul[0] + " 기준"; }
  return out;
}
async function pollPrices() {
  if (running) return;
  let first; try { first = await api(`/rest/v1/price_jobs?status=eq.pending&order=created_at&limit=1`); } catch (e) { return; }
  if (!first || !first.length) return;
  running = true;
  const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  try {
    await api(`/rest/v1/price_jobs?status=eq.running&updated_at=lt.${new Date(Date.now() - 10 * 60000).toISOString()}`, { method: "PATCH", body: JSON.stringify({ status: "pending" }) }).catch(() => {});
    let n = 0, blocked = false;
    for (;;) {
      if ((await chrome.storage.local.get("stop")).stop) { await chrome.storage.local.remove("stop"); break; }
      if (blocked) { await api(`/rest/v1/price_jobs?status=eq.pending`, { method: "PATCH", body: JSON.stringify({ status: "failed", note: "차단 감지로 중지됨" }) }).catch(() => {}); break; }
      if (n >= 120) break;
      const next = await api(`/rest/v1/price_jobs?status=eq.pending&order=created_at&limit=1`);
      if (!next.length) break;
      const claimed = await api(`/rest/v1/price_jobs?id=eq.${next[0].id}&status=eq.pending`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "running", updated_at: new Date().toISOString() }) });
      if (!claimed || !claimed.length) continue;
      n++;
      const j = claimed[0], lines = [];
      // 단계마다 서버에 바로 기록해서 앱 화면에서 실시간으로 볼 수 있게 합니다
      const L = (m) => { lines.push(hms() + " " + m); api(`/rest/v1/price_jobs?id=eq.${j.id}`, { method: "PATCH", body: JSON.stringify({ note: m.slice(0, 80), log: lines.join("\n"), updated_at: new Date().toISOString() }) }).catch(() => {}); };
      let res = { status: "failed", note: "알 수 없는 오류" };
      try {
        L("상품 페이지로 이동 중… (" + (new URL(j.link).hostname) + ")");
        const tabId = await getTab(j.link, L);
        const t1 = Date.now();
        const to = await gotoInPage(tabId, j.link, 30000);
        L(to ? "페이지 로딩이 30초 넘게 걸림 — 계속 진행" : `페이지 열림 (${Math.round((Date.now() - t1) / 100) / 10}초)`);
        await sleep(600 + Math.random() * 800);
        L("가격 찾는 중…");
        let r = null;
        for (let i = 0; i < 6 && !r; i++) { try { r = await chrome.tabs.sendMessage(tabId, { type: "price" }); } catch (e) { if (i >= 1) L(`페이지 응답 대기 ${i + 1}/6`); await sleep(1000); } }
        if (!r) res = { status: "failed", note: "페이지가 응답하지 않음 (로그인/차단 확인)" };
        else if (r.price) {
          res = { status: "done", price: r.price, title: r.title, note: "" };
          L("가격 " + r.price + "원 · " + (r.title || "").slice(0, 40));
          if (j.ic_id) {
            const cur = (await api(`/rest/v1/ingredient_costs?id=eq.${j.ic_id}&select=buy_count,per_qty,unit,auto_note,name,category,vendor`))[0] || {};
            const fresh = (Number(cur.per_qty || 1) === 1 && (cur.unit || "개") === "개" && Number(cur.buy_count || 1) === 1) || /추정/.test(cur.auto_note || "") || !!j.overwrite; // 한 줄 버튼으로 직접 누른 경우는 용량·개수도 다시 채웁니다
            const bev = BEV.test((cur.name || "") + " " + (cur.category || "") + " " + (r.title || ""));
            // 입수(상품 정보 표)가 있으면 그 값을 먼저 쓰고, 없으면 제목에서 추정합니다
            let pk = fresh ? parsePack(r.pack || "", bev) : {}; let src = "입수 " + (r.pack || "");
            if (fresh && (!pk.per_qty || !String(r.pack || "").trim())) { pk = parsePack(r.title, bev); src = "제목"; } // 입수 칸이 비어 있으면(네이버 등) 제목에서 N개를 읽는다
            const pnote = pk._note ? src + ": " + pk._note : ""; delete pk._note;
            await api(`/rest/v1/ingredient_costs?id=eq.${j.ic_id}`, { method: "PATCH", body: JSON.stringify(Object.assign({ price: r.price, auto_title: r.title || "", auto_at: new Date().toISOString(), auto_note: fresh && pk.per_qty ? "추정(" + pnote + ") — 확인하세요" : (fresh ? "용량은 직접 입력하세요" : "") , updated_at: new Date().toISOString() }, pk)) });
          }
        } else if (r.sold) res = { status: "soldout", note: "품절(가격 없음)", title: r.title };
        else res = { status: "failed", note: "가격을 찾지 못함" };
      } catch (e) { res = { status: "failed", note: String(e.message || e).slice(0, 80) }; }
      if (res.status === "failed") L("실패: " + res.note);
      await api(`/rest/v1/price_jobs?id=eq.${j.id}`, { method: "PATCH", body: JSON.stringify({ status: res.status, price: res.price || null, title: res.title || "", note: res.note || "", log: lines.join("\n"), updated_at: new Date().toISOString() }) }).catch(() => {});
      await notifyApp({ type: "price-progress", n });
      await sleep(/100woon\.com/.test(j.link || "") ? 300 + Math.random() * 500 : 1500 + Math.random() * 1500);
    }
    await notifyApp({ type: "price-done" });
  } catch (e) {
    if (e.message === "NEEDLOGIN") notifyApp({ type: "error", note: "로그인이 만료되었습니다. PC에서 재고 앱을 한 번 열어 주세요." });
  } finally { clearInterval(keep); closeTabs(); running = false; }
}

// ---- 주문내역 읽기: 결제 완료·배송 상태 확인용 (order_scans) — 읽기만 하며 주문·결제는 건드리지 않습니다 ----
const ORDER_URL = { coupang: "https://mc.coupang.com/ssr/desktop/order/list", naver: "https://shopping.naver.com/my/order", bigfood: "https://www.100woon.com/shop/orderinquiry.php" };
const LOGIN_RE = /(login\.coupang\.com|nid\.naver\.com\/nidlogin|nid\.naver\.com\/login|\/bbs\/login|login\.php|foodspring\.co\.kr\/(member\/|user\/|auth\/)?(login|signin))/i;
// 아래 파서 함수들은 페이지 안에서 실행되므로 서로 독립적이어야 합니다
function pgGeneric(kind) {
  const lines = document.body.innerText.split("\n").map((s) => s.trim()).filter(Boolean);
  const ST = kind === "coupang"
    ? /^(결제완료|상품준비중|배송준비중|배송시작|배송중|배송완료|주문취소|취소완료|반품.*|교환.*|환불.*|결제실패)$/
    : /^(결제완료|결제대기|입금대기|입금확인중|배송준비중?|상품준비중|발송대기|배송중|배송완료|구매확정|취소완료|취소요청|반품.*|교환.*|환불.*|배송지연.*)$/;
  const SKIP = /(분리 ?배송|주문 ?상세|배송 ?조회|주문 ?· ?배송 ?취소|리뷰|장바구니|교환, ?반품|도착( ?예정)?|^\d+개$|^수량|^주문번호|^결제금액|더보기|바로가기|영수증|문의)/;
  const PRICE = /^([\d,]+)\s*원$/, QTY = /^(?:수량\s*)?(\d+)\s*개$/;
  const items = []; let date = "", status = "", name = "", eta = "";
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]; let m;
    if ((m = l.match(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/)) && /주문|결제|\.\s*\d{1,2}\.\s*\d{1,2}\.?$/.test(l) && l.length < 30) { date = `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`; continue; }
    if (ST.test(l)) { status = l; eta = ""; const nx = lines[i + 1] || ""; if (nx.length <= 30 && /도착/.test(nx) && !/예정일/.test(nx)) eta = nx.replace(/\s*도착(\s*예정)?$/, "").trim() + " 도착"; continue; }
    if ((m = l.match(PRICE)) && name) {
      let q = 0;
      for (let k = 1; k <= 3 && !q; k++) { const qm = (lines[i + k] || "").match(QTY); if (qm) q = Number(qm[1]); }
      items.push({ date, status, eta, name, price: Number(m[1].replace(/,/g, "")), qty: q || 1 });
      name = ""; continue;
    }
    if (l.length >= 4 && l.length <= 160 && !SKIP.test(l) && !PRICE.test(l) && !ST.test(l)) name = l;
  }
  return { items, sample: document.body.innerText.slice(0, 3000) };
}
// 네이버 주문/배송내역 전용: "자주 구매한 상품" 앞쪽의 실제 주문만 읽고, 상태·날짜를 주문에 맞게 붙입니다
async function pgNaver() {
  // 접혀 있는 다품목 주문을 펼칩니다
  const opens = [...document.querySelectorAll("button,a,[role=button]")].filter((e) => /주문\s*펼쳐보기/.test((e.innerText || "").trim()));
  opens.slice(0, 20).forEach((e) => { try { e.click(); } catch (x) {} });
  if (opens.length) await new Promise((r) => setTimeout(r, 1500));
  const all = document.body.innerText.split("\n").map((s) => s.trim()).filter(Boolean);
  const stop = all.findIndex((l) => /^자주 구매한 상품/.test(l));
  const lines = stop >= 0 ? all.slice(0, stop) : all;
  const DATE = /^(\d{1,2})\.\s*(\d{1,2})\.\s*\d{1,2}:\d{2}\s*주문$/;
  const ST = /^(배송준비중?|상품준비중|발송대기|배송중|배송완료|결제완료|결제대기|입금대기|구매확정완료|취소완료|취소요청|반품완료|교환완료|환불완료|배송지연.*)$/;
  const PRICE = /^([\d,]+)\s*원$/;
  const SKIPL = /^(포함|판매자|정보\/문의|상세보기|네이버페이플러스|내역 삭제|옵션 더보기|리뷰쓰기|장바구니 담기|바로 ?구매하기?|주문 펼쳐보기|오늘배송|반품요청|교환요청|구매확정|총 \d+건|\d+|.*적립.*|최대 .*|.*자동 구매확정.*|.*도착.*)$/;
  const now = new Date(), items = []; let date = "", status = "", pend = "", name = "", seg = null;
  for (const l of lines) {
    let m;
    if ((m = l.match(DATE))) {
      let y = now.getFullYear(), d = new Date(y, Number(m[1]) - 1, Number(m[2])); if (d.getTime() > now.getTime() + 864e5) y -= 1;
      date = y + "-" + String(m[1]).padStart(2, "0") + "-" + String(m[2]).padStart(2, "0"); status = pend; pend = ""; name = ""; seg = { date, status, total: 0, n: items.length }; continue;
    }
    if (ST.test(l)) { if (seg) { if (!status) status = l; } pend = l; continue; }
    if (!seg) continue;
    if ((m = l.match(/^총\s*([\d,]+)\s*원$/))) { seg.total = Number(m[1].replace(/,/g, "")); continue; }
    if ((m = l.match(PRICE)) && name) { items.push({ date, status, name, price: Number(m[1].replace(/,/g, "")), qty: 1 }); name = ""; continue; }
    if (!SKIPL.test(l) && !PRICE.test(l) && l.length >= 4 && l.length <= 160 && !name) name = l;
  }
  return { items, sample: all.slice(0, 120).join(" | ").slice(0, 3000), stopAt: stop };
}
function pgBigList() {
  const out = [];
  document.body.innerText.split("\n").forEach((l) => {
    const m = l.trim().match(/(\d{16})\s+(\d\d)-(\d\d)-(\d\d)\s+(\d\d:\d\d)\s*\(.\)\s+(\d+)\s+([\d,]+)원\s*(.*)$/);
    if (m) out.push({ id: m[1], date: `20${m[2]}-${m[3]}-${m[4]}`, time: m[5], count: Number(m[6]), amount: Number(m[7].replace(/,/g, "")), status: (m[8].trim().split(/\s+/).pop() || "") });
  });
  return { orders: out, sample: document.body.innerText.slice(0, 600) };
}
function pgBigDetail() {
  const items = [];
  document.body.innerText.split("\n").forEach((l) => {
    const m = l.trim().match(/^(.+?)\s+(\d+)\s+([\d,]+)\s+([\d,]+)\s+(선불|착불|무료|포함)/);
    if (m) items.push({ name: m[1], qty: Number(m[2]), price: Number(m[3].replace(/,/g, "")) });
  });
  const t = document.body.innerText;
  return { items, unpaid: /아직 입금되지 않았거나/.test(t), cancelled: /주문\s*취소됨|취소완료/.test(t) };
}
// ---- 빅푸드 자동 로그인: 다른 곳에서 로그인하면 풀리므로, 확장 프로그램 설정에 저장한 아이디·비밀번호로 다시 로그인합니다 ----
// 비밀번호는 이 PC 크롬 안(chrome.storage.local)에만 저장되고 서버로 보내지 않습니다
async function bigfoodLogin(tabId, L) {
  const { bfCred, bfLoginAt } = await chrome.storage.local.get(["bfCred", "bfLoginAt"]);
  if (!bfCred || !bfCred.id || !bfCred.pw) { L("빅푸드 자동 로그인 정보가 없음 (확장 프로그램 아이콘에서 저장)"); return false; }
  if (bfLoginAt && Date.now() - bfLoginAt < 3 * 60000) { L("방금 자동 로그인을 시도했음 — 3분 뒤 다시"); return false; }
  await chrome.storage.local.set({ bfLoginAt: Date.now() });
  L("빅푸드 로그인이 풀려 있어 자동으로 다시 로그인합니다…");
  let ok = false;
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId }, args: [bfCred.id, bfCred.pw], func: (id, pw) => {
      const pwEl = document.querySelector("input[type=password]"); if (!pwEl) return false;
      const scope = pwEl.form || document;
      const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
      const idEl = scope.querySelector("input[name=mb_id]") || [...scope.querySelectorAll("input")].find((e) => e !== pwEl && /^(text|email|tel|)$/i.test(e.type || "") && vis(e));
      if (!idEl) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      const put = (el, v) => { el.focus(); setter.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
      put(idEl, id); put(pwEl, pw);
      const btn = scope.querySelector("button[type=submit],input[type=submit],input[type=image]") || [...document.querySelectorAll("button,a,input[type=button]")].find((b) => /로그인/.test((b.innerText || b.value || "").trim()) && vis(b));
      setTimeout(() => { if (btn) btn.click(); else if (pwEl.form) { if (pwEl.form.requestSubmit) pwEl.form.requestSubmit(); else pwEl.form.submit(); } }, 400);
      return true;
    } });
    ok = !!(r && r.result);
  } catch (e) { L("자동 로그인 실패: " + String(e.message || e).slice(0, 60)); return false; }
  if (!ok) { L("자동 로그인 실패: 로그인 칸을 찾지 못함"); return false; }
  await sleep(2500); await waitComplete(tabId, 20000).catch(() => {}); await sleep(1500);
  const u = (await chrome.tabs.get(tabId)).url || "";
  if (LOGIN_RE.test(u)) { L("자동 로그인 후에도 로그인 화면 — 아이디·비밀번호를 확인해 주세요"); return false; }
  L("빅푸드 자동 로그인 성공"); return true;
}
// 쿠팡 주문 데이터에서 상품 번호를 읽어 주문내역 화면의 상품 줄에 링크를 붙입니다 (읽기만, 최대 3쪽)
async function pgCpLinks() {
  const out = [];
  try {
    const mt = document.querySelector('meta[name="csrf-token"]'), h = { Accept: "application/json, text/plain, */*" }, v = mt && mt.getAttribute("content"); if (v) h["csrf-token"] = v;
    for (let i = 0; i < 3; i++) {
      const res = await fetch("/ssr/api/myorders/model/page?requestYear=" + new Date().getFullYear() + "&pageIndex=" + i + "&size=5", { credentials: "include", headers: h });
      if (!res.ok) break;
      const j = JSON.parse((await res.text()).replace(/([:\[,]\s*)(-?[0-9]{16,})(?=\s*[,\]}])/g, '$1"$2"'));
      const list = j.orderList || []; if (!list.length) break;
      for (const o of list) for (const g of o.deliveryGroupList || []) for (const p of g.productList || []) out.push({ names: [p.vendorItemName, p.productName].filter(Boolean).map(String), pid: String(p.productId || ""), vid: String(p.vendorItemId || "") });
      await new Promise((r) => setTimeout(r, 700));
    }
  } catch (e) {}
  return out;
}
function addCpLinks(items, rows) {
  for (const it of items) {
    const a = normN(it.name); if (!a) continue;
    const same = (n) => { const b = normN(n); return !!b && (a === b || (Math.min(a.length, b.length) >= 10 && (a.startsWith(b) || b.startsWith(a)))); };
    let hit = rows.filter((r) => /^\d+$/.test(r.pid) && r.names.some((n) => normN(n) === a));
    if (!hit.length) hit = rows.filter((r) => /^\d+$/.test(r.pid) && r.names.some(same));
    // 서로 다른 상품이 함께 걸리면 링크를 붙이지 않음 (잘못 연결 방지)
    if (!hit.length || new Set(hit.map((r) => r.pid + "/" + r.vid)).size !== 1) continue;
    it.link = "https://www.coupang.com/vp/products/" + hit[0].pid + (/^\d+$/.test(hit[0].vid) ? "?vendorItemId=" + hit[0].vid : "");
  }
}
async function scanPage(url, func, args, L, tries, after) {
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    await waitComplete(tab.id, 30000); await sleep(600);
    const cur = (await chrome.tabs.get(tab.id)).url || "";
    if (LOGIN_RE.test(cur)) {
      let back = false;
      if (/100woon\.com/.test(url) && await bigfoodLogin(tab.id, L || (() => {}))) {
        await chrome.tabs.update(tab.id, { url }); await sleep(800); await waitComplete(tab.id, 30000); await sleep(2500 + Math.random() * 1500);
        back = !LOGIN_RE.test((await chrome.tabs.get(tab.id)).url || "");
      }
      if (!back) { const e = new Error("로그인 필요"); e.login = true; throw e; }
    }
    let data = null;
    for (let i = 0; i < (tries || 5); i++) {
      const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args: args || [] });
      data = r && r.result;
      if (data && ((data.items && data.items.length) || (data.orders && data.orders.length))) break;
      L("내용 기다리는 중… " + (i + 1)); await sleep(1200);
    }
    if (after && data && data.items && data.items.length) {
      try { const [r2] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: after }); data.extra = (r2 && r2.result) || []; } catch (e) {}
    }
    return data || {};
  } finally { chrome.tabs.remove(tab.id).catch(() => {}); }
}
// ---- 주문내역 결과 처리: 결제 확인·배송 도착 푸시 알림, 실제 결제 금액 기록 ----
const vkeyOf = (v) => /쿠팡/.test(v || "") ? "coupang" : /네이버|naver|스마트스토어/i.test(v || "") ? "naver" : /빅푸드|백운|100woon/.test(v || "") ? "bigfood" : "";
const normN = (x) => String(x || "").toLowerCase().replace(/[\s\[\]()\-_,./·*~!+]/g, "");
const nameHitN = (pname, iname) => {
  const a = normN(pname), b = normN(iname); if (!a || !b) return false;
  if (b.includes(a)) return true;
  const toks = String(pname).split(/[\s/]+/).map(normN).filter((t) => t.length >= 2);
  return toks.length >= 2 && toks.every((t) => b.includes(t));
};
const VNAME = { coupang: "쿠팡", naver: "네이버", bigfood: "빅푸드" };
async function pendingOrders() {
  const os = await api(`/rest/v1/orders?cancelled=eq.false&received=eq.false&select=id,product_id,amount,received_qty,paid,created_at,supplier,ship_status,ship_eta&order=created_at.asc`);
  return (os || []).filter((o) => Number(o.amount) > Number(o.received_qty || 0));
}
async function productsOf(orders) {
  const ids = [...new Set(orders.map((o) => o.product_id).filter(Boolean))]; if (!ids.length) return new Map();
  const ps = await api(`/rest/v1/products?id=in.(${ids.join(",")})&select=id,name,vendor`);
  return new Map((ps || []).map((p) => [p.id, p]));
}
async function processOrders(vendor, items, L) {
  const pend = await pendingOrders(); if (!pend.length) return;
  const pm = await productsOf(pend);
  const used = new Set(), paidNow = [], delivered = [], hist = [], shipUp = [];
  items.forEach((it, i) => (it.uid = vendor + i));
  pend.forEach((o) => {
    const p = pm.get(o.product_id); if (!p) return;
    const vk = vkeyOf(p.vendor || o.supplier); if (vk && vk !== vendor) return;
    const d0 = new Date(o.created_at).toLocaleDateString("sv-SE");   // 주문(담은) 날짜 이후의 내역만 매칭 — 전날 주문이 잘못 이어지지 않게
    const cand = items.filter((it) => !used.has(it.uid) && (!it.date || it.date >= d0) && nameHitN(p.name, it.name)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    if (!cand.length) return;
    const it = cand[0]; used.add(it.uid);
    { const ss = /배송완료|구매확정/.test(it.status || "") ? "배송완료" : /배송중|배송시작/.test(it.status || "") ? "배송중" : /배송준비|상품준비|발송대기/.test(it.status || "") ? "배송준비" : (it.paid !== false ? "결제완료" : "");
      const ee = ss === "배송완료" ? "" : (it.eta || "");
      if (ss && it.date && (o.ship_status !== ss || (o.ship_eta || "") !== ee)) shipUp.push({ id: o.id, ss, ee }); }
    if (it.paid !== false) {
      if (!o.paid) paidNow.push({ o, p, it });
      hist.push({ product_id: p.id, name: p.name, vendor, price: (vendor === "naver" && Number(it.qty) > 1 ? Math.round(it.price / it.qty) : it.price), qty: it.qty, bought_at: it.date || null, status: it.status || "", order_key: [vendor, it.order_id || it.date, it.name, it.price, it.uid].join("|").slice(0, 240) });
      if (/배송완료/.test(it.status || "")) delivered.push({ o, p, it });
    }
  });
  for (const u of shipUp) await api(`/rest/v1/orders?id=eq.${u.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ship_status: u.ss, ship_eta: u.ee || null, ship_at: new Date().toISOString() }) }).catch(() => {});
  const msgs = [];
  const nm = (arr) => arr.slice(0, 3).map((x) => x.p.name).join(", ") + (arr.length > 3 ? ` 외 ${arr.length - 3}건` : "");
  if (paidNow.length) msgs.push({ key: "ordpaid:" + paidNow.map((x) => x.o.id).sort().join(",").slice(0, 150), title: `💳 ${VNAME[vendor]} 결제 확인 ${paidNow.length}건`, body: nm(paidNow) + " — 앱에서 결제완료로 넘기세요" });
  if (delivered.length) msgs.push({ key: "orddel:" + delivered.map((x) => x.o.id).sort().join(",").slice(0, 150), title: `📬 ${VNAME[vendor]} 배송 도착 ${delivered.length}건`, body: nm(delivered) + " — 입고 확인하세요" });
  if (hist.length) await api(`/rest/v1/price_history?on_conflict=user_id,order_key`, { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(hist) }).catch(() => {});
  if (msgs.length) { await api(`/functions/v1/send-push`, { method: "POST", body: JSON.stringify({ msgs }) }).catch(() => {}); L && L(`알림 ${msgs.length}건 보냄 (결제 ${paidNow.length} · 도착 ${delivered.length})`); }
  else L && L("새로 알릴 결제·도착 건 없음");
}
// 하루 몇 번 자동 확인: 입고 대기 주문이 있고 PC 크롬이 켜져 있을 때 3시간마다(24시간)
async function maybeAutoScan() {
  if (running) return;
  const st = await chrome.storage.local.get(["lastAuto", "autoOff"]); if (st.autoOff) return;
  if (Date.now() - (st.lastAuto || 0) < 175 * 60000) return;
  let pend; try { pend = await pendingOrders(); } catch (e) { return; }
  await chrome.storage.local.set({ lastAuto: Date.now() });
  if (!pend.length) return;
  const pm = await productsOf(pend);
  const vs = new Set(); pend.forEach((o) => { const p = pm.get(o.product_id); const k = p ? vkeyOf(p.vendor || o.supplier) : ""; if (k) vs.add(k); else ["coupang", "naver", "bigfood"].forEach((x) => vs.add(x)); });
  try {   // 매장에서 꺼 둔 구매처(앱 부족재고/발주 맨 위 체크)는 확인하지 않음
    const ss = await api(`/rest/v1/store_settings?select=opts_json&limit=1`);
    const off = (ss && ss[0] && ss[0].opts_json && ss[0].opts_json.vendorsOff) || [];
    const KN = { coupang: "쿠팡", naver: "네이버", bigfood: "빅푸드" };
    [...vs].forEach((v) => { if (off.includes(KN[v])) vs.delete(v); });
  } catch (e) {}
  if (!vs.size) return;
  const batch = crypto.randomUUID();
  await api(`/rest/v1/order_scans`, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify([...vs].map((v) => ({ batch_id: batch, vendor: v, note: "days=3" }))) }).catch(() => {});
  await pollOrders();
}

// ---- 쿠팡 입고확인 빠른 읽기: 쿠팡 자동 확인과 같은 방식(주문 목록 데이터를 바로 받음). 실패하면 예전 화면 읽기로 넘어갑니다 ----
async function cpScanApi(days, L) {
  let tab = null;
  try {
    tab = await chrome.tabs.create({ url: ORDER_URL.coupang, active: false });
    await cphReady(tab.id, 30000, true);
    const ti = await chrome.tabs.get(tab.id);
    if (/access\s*denied/i.test(ti.title || "")) throw Object.assign(new Error("접속이 잠시 차단됨(Access Denied) — 1시간 쉽니다"), { block: true });
    if (/login|signin|sign-in|member/i.test(ti.url || "")) throw Object.assign(new Error("쿠팡 로그인 필요"), { login: true });
    const cutMs = Date.now() - days * 86400000 - 86400000;
    const years = [new Date().getFullYear()]; if (new Date(cutMs).getFullYear() !== years[0]) years.push(new Date(cutMs).getFullYear());
    const items = []; let stop = false, noPrice = 0;
    for (const y of years) { if (stop) break; for (let i = 0; i < 20; i++) {
      const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [y, i], func: async (y, i) => {
        try { const mt = document.querySelector('meta[name="csrf-token"]'), h = { Accept: "application/json, text/plain, */*" }, v = mt && mt.getAttribute("content"); if (v) h["csrf-token"] = v;
          const res = await fetch("/ssr/api/myorders/model/page?requestYear=" + y + "&pageIndex=" + i + "&size=5", { credentials: "include", headers: h }); if (!res.ok) return { err: res.status };
          const t = await res.text(); return { j: JSON.parse(t.replace(/([:\[,]\s*)(-?[0-9]{16,})(?=\s*[,\]}])/g, '$1"$2"')) }; } catch (e) { return { err: String(e).slice(0, 40) }; } } });
      const v = r && r.result;
      if (v && (v.err === 403 || v.err === 429)) throw Object.assign(new Error("쿠팡이 접속을 막음(" + v.err + ") — 1시간 쉽니다"), { block: true });
      if (v && (v.err === 401)) throw Object.assign(new Error("쿠팡 로그인 필요"), { login: true });
      if (!v || !v.j) throw new Error("빠른 읽기 응답 없음" + (v && v.err ? " (" + v.err + ")" : ""));
      const list = v.j.orderList || []; if (!list.length) break;
      for (const o of list) {
        const at = typeof o.orderedAt === "number" ? o.orderedAt : Date.parse(o.orderedAt); if (!isFinite(at)) continue;
        const lines = []; for (const g of o.deliveryGroupList || []) for (const p of (g || {}).productList || []) lines.push({ g, p });
        const rows = cphRows(o);   // 구매내역 읽어오기와 같은 해석(가격·이름·상태)
        if (!lines.length || rows.length !== lines.length) { noPrice++; continue; }
        lines.forEach(({ g, p }, k) => {
          const rw = rows[k], price = Number(rw.amount) || 0;
          let lab = rw.cancel ? "취소완료" : rw.status || ""; if (/결제시도중/.test(lab)) lab = "결제대기";
          if (!price && lab !== "취소완료") noPrice++;
          const pdd = (g.pddMessage && g.pddMessage.message) || "";
          const eta = lab === "배송완료" || lab === "취소완료" ? "" : pdd ? pdd.replace(/\s*도착(\s*예정)?$/, "").trim() + " 도착" : (g.estimatedDeliveryDate ? new Date(g.estimatedDeliveryDate + 9 * 3600000).toISOString().slice(5, 10).replace("-", "/") + " 도착" : "");
          const pid = String(p.productId || ""), vid = String(p.vendorItemId || "");
          items.push({ date: kstDay(at), status: lab, eta, name: String(rw.name || "").slice(0, 160), price, qty: Number(rw.qty) || 1, link: /^\d+$/.test(pid) ? "https://www.coupang.com/vp/products/" + pid + (/^\d+$/.test(vid) ? "?vendorItemId=" + vid : "") : "" });
        });
      }
      const times = list.map((o) => (typeof o.orderedAt === "number" ? o.orderedAt : Date.parse(o.orderedAt))).filter(isFinite);
      if (times.length && Math.min(...times) < cutMs) { stop = true; break; }
      await sleep(250 + Math.random() * 250);
    } }
    if (!items.length) throw new Error("빠른 읽기에서 주문을 못 찾음");
    if (noPrice) throw new Error("빠른 읽기에 가격 칸이 없음 (" + noPrice + "개)");
    return { items, sample: "", extra: [] };
  } finally { if (tab) chrome.tabs.remove(tab.id).catch(() => {}); }
}
// ---- 빠른 대기: 폰에서 만든 확인 요청도 몇 초 안에 이어받습니다 (크롬 알람은 30초가 최소라 짧게 따로 확인) ----
let fastOn = false;
async function fastLoop() {
  if (fastOn) return; fastOn = true;
  try {
    for (;;) {
      await sleep(4000);
      chrome.runtime.getPlatformInfo(() => {});   // 확장 프로그램이 잠들지 않게 함
      if (running) continue;
      try { const f = await api(`/rest/v1/order_scans?status=eq.pending&select=id&limit=1`); if (f && f.length) await pollOrders(); } catch (e) {}
    }
  } finally { fastOn = false; }
}

async function pollOrders() {
  if (running) return;
  let first; try { first = await api(`/rest/v1/order_scans?status=eq.pending&order=created_at&limit=1`); } catch (e) { return; }
  if (!first || !first.length) return;
  running = true;
  const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  try {
    await api(`/rest/v1/order_scans?status=eq.running&updated_at=lt.${new Date(Date.now() - 5 * 60000).toISOString()}`, { method: "PATCH", body: JSON.stringify({ status: "pending" }) }).catch(() => {});
    for (let n = 0; n < 10; n++) {
      const next = await api(`/rest/v1/order_scans?status=eq.pending&order=created_at&limit=1`);
      if (!next.length) break;
      const claimed = await api(`/rest/v1/order_scans?id=eq.${next[0].id}&status=eq.pending`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "running", updated_at: new Date().toISOString() }) });
      if (!claimed || !claimed.length) continue;
      const j = claimed[0], lines = [];
      const dm = String(j.note || "").match(/days=(\d+)/), days = dm ? Math.min(30, Number(dm[1])) : 3;
      const cutoff = new Date(Date.now() - days * 86400000).toLocaleDateString("sv-SE");
      const L = (m) => { lines.push(hms() + " " + m); api(`/rest/v1/order_scans?id=eq.${j.id}`, { method: "PATCH", body: JSON.stringify({ note: m.slice(0, 80), log: lines.join("\n"), updated_at: new Date().toISOString() }) }).catch(() => {}); };
      let res = { status: "failed", note: "알 수 없는 오류" };
      try {
        if (!ORDER_URL[j.vendor]) throw new Error("모르는 업체: " + j.vendor);
        // 업체 보호: 접속 차단 중이면 요청하지 않고, 같은 업체를 너무 자주 읽지 않으며, 업체 사이에 천천히 쉽니다
        const gs = (await chrome.storage.local.get("ordGuard")).ordGuard || {}, gv = gs[j.vendor] || {};
        if (gv.blockedUntil && gv.blockedUntil > Date.now()) throw new Error(`접속 차단(Access Denied) 상태라 쉬는 중 — 약 ${Math.ceil((gv.blockedUntil - Date.now()) / 60000)}분 뒤 다시`);
        gs[j.vendor] = Object.assign({}, gv, { lastAt: Date.now() }); await chrome.storage.local.set({ ordGuard: gs });
        L("주문내역 여는 중… (" + new URL(ORDER_URL[j.vendor]).hostname + ")");
        let items = [], sample = "";
        if (j.vendor === "bigfood") {
          const lst = await scanPage(ORDER_URL.bigfood, pgBigList, [], L, 3);
          const orders = (lst.orders || []).filter((o) => o.date >= cutoff).slice(0, 12); sample = lst.sample || "";
          L(`최근 ${days}일(${cutoff}~) 주문 ${orders.length}건, 상세 읽는 중…`);
          for (const o of orders) {
            const d = await scanPage("https://www.100woon.com/shop/orderinquiryview.php?od_id=" + o.id, pgBigDetail, [], () => {}, 2);
            const paidSt = /입금확인중|준비|배송|완료/.test(o.status); // 빅푸드: 입금확인중·준비중이면 결제는 한 것
            const unpaid = !paidSt && (/미입금|주문$/.test(o.status) || d.unpaid);
            (d.items || []).forEach((it) => items.push({ date: o.date, status: d.cancelled ? "취소" : unpaid ? "주문(미입금)" : o.status, name: it.name, price: it.price, qty: it.qty, order_id: o.id, paid: !unpaid && !d.cancelled }));
            L(`${o.id.slice(-8)} ${o.status} · 품목 ${(d.items || []).length}개`);
          }
        } else {
          let r = null;
          if (j.vendor === "coupang") {
            try { r = await cpScanApi(days, L); L("쿠팡 빠른 읽기 성공"); }
            catch (e) { if (e.login || e.block) { if (e.block) { const g3 = (await chrome.storage.local.get("ordGuard")).ordGuard || {}; g3.coupang = Object.assign({}, g3.coupang, { blockedUntil: Date.now() + 60 * 60000 }); await chrome.storage.local.set({ ordGuard: g3 }); } throw e; } L("빠른 읽기 안 됨 → 화면 읽기로 전환: " + String(e.message || e).slice(0, 60)); r = null; }
          }
          if (!r) r = await scanPage(ORDER_URL[j.vendor], j.vendor === "naver" ? pgNaver : pgGeneric, j.vendor === "naver" ? [] : [j.vendor], L, 5, j.vendor === "coupang" ? pgCpLinks : null);
          // 교환·반품·환불·취소 건과 가짜 줄(상세보기, 쿠팡캐시 등)은 제외합니다
          const BAD_ST = /(교환|반품|환불|취소)/, BAD_NM = /^(상세보기|쿠페이\s*머니|쿠팡캐시|쿠팡\s*캐시)$/;
          items = (r.items || []).filter((it) => (!it.date || it.date >= cutoff) && !BAD_ST.test(it.status || "") && !BAD_NM.test(String(it.name || "").trim()) && Number(it.price) > 0).map((it) => Object.assign(it, { paid: !/(취소|입금대기|결제대기|결제실패|입금확인중)/.test(it.status) })); sample = r.sample || "";
          if (!items.length && /access\s*denied|Reference\s*#\d|요청이 차단|비정상적인 접근/i.test(sample || "")) {
            const g2 = (await chrome.storage.local.get("ordGuard")).ordGuard || {}; g2[j.vendor] = Object.assign({}, g2[j.vendor], { blockedUntil: Date.now() + 60 * 60000 }); await chrome.storage.local.set({ ordGuard: g2 });
            throw new Error("접속이 잠시 차단됨(Access Denied) — 1시간 쉽니다");
          }
          if (j.vendor === "coupang") { addCpLinks(items, r.extra || []); L(`상품 링크 ${items.filter((x) => x.link).length}개 찾음`); }
          L(`최근 ${days}일 상품 ${items.length}개 읽음`);
          if (!items.length) L("읽은 내용 일부: " + sample.replace(/\s+/g, " ").slice(0, 300));
        }
        res = { status: "done", note: `상품 ${items.length}개 읽음`, result: { items: items.slice(0, 200), at: new Date().toISOString(), sample: items.length && j.vendor !== "naver" ? "" : sample.slice(0, 3000) } };
      } catch (e) { res = { status: "failed", note: e.login ? (j.vendor === "bigfood" ? "로그인 필요: 자동 로그인 실패 — 확장 프로그램 아이콘에서 빅푸드 아이디·비밀번호를 확인해 주세요" : "로그인 필요: 이 PC 크롬에서 로그인 후 다시 시도") : String(e.message || e).slice(0, 100) }; }
      if (res.status === "done" && res.result) { try { await processOrders(j.vendor, res.result.items || [], L); } catch (e) { L("알림 처리 실패: " + String(e.message || e).slice(0, 60)); } }
      await api(`/rest/v1/order_scans?id=eq.${j.id}`, { method: "PATCH", body: JSON.stringify({ status: res.status, note: res.note, result: res.result || null, log: lines.join("\n"), updated_at: new Date().toISOString() }) }).catch(() => {});
      await sleep(300);
    }
  } catch (e) {} finally { clearInterval(keep); running = false; }
}

// ---- 쿠팡 자동 확인: 쿠팡 주문 데이터를 몇 분마다 읽어서 우리 주문의 결제·배송 상태를 맞춥니다 (읽기만 함, 재고는 건드리지 않음) ----
// 기본은 저장함(상태·결제 칸만). 미리보기로 바꾸려면 확장 프로그램 콘솔에서 chrome.storage.local.set({cpWrite:false})
const CP_STATE = { WAIT_PAYMENT: "결제전", BEFORE_PAYMENT: "결제전", ASYNC_REQUESTED: "결제전", ASYNC_REPAYMENT: "결제전", ACCEPT: "결제완료", INSTRUCT: "배송준비", DEPARTURE_3P: "배송준비", DEPARTURE: "배송중", DELIVERING: "배송중", NON_TRACKING: "배송중", FINAL_DELIVERY: "배송완료" };
const kstDay = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
function cpItems(list) {   // 쿠팡 주문 목록 → 상품 줄 (개인정보 칸은 읽지 않음)
  const out = [];
  for (const o of list || []) {
    const at = typeof o.orderedAt === "number" ? o.orderedAt : Date.parse(o.orderedAt); if (!isFinite(at)) continue;
    for (const g of o.deliveryGroupList || []) for (const p of g.productList || []) out.push({
      at, raw: String(p.vendorItemName || p.productName || "").replace(/[⟦⟧|]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60), vid: String(p.vendorItemId || ""), pid: String(p.productId || ""), nm: normN(p.vendorItemName || p.productName), qty: Number(p.quantity) || 1,
      lost: (Number(p.cancelQuantity) || 0) + (Number(p.oosCancelQuantity) || 0), st: (g.groupStatus && g.groupStatus.status) || "",
      eta: g.estimatedDeliveryDate || null, pdd: (g.pddMessage && g.pddMessage.message) || "" });
  }
  return out;
}
// pend: [{id, created_at, paid, ship_status, ship_eta, amount, link, note}] → 바꿀 것들 [{id, via, ns, paid, eta, ...}]
function cpMatch(pend, items) {
  const used = new Set(), res = [], none = [];
  const list = pend.slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  for (const o of list) {
    const day = kstDay(new Date(o.created_at).getTime()), t0 = Date.parse(day + "T00:00:00+09:00");
    const nk = (String(o.note || "").match(/⟦site\|coupang\|[^|]*\|([^|⟧]*)/) || [])[1] || "", key = normN(nk);
    const pid = ((o.link || "").match(/\/vp\/products\/(\d+)/) || [])[1] || "", vid = ((o.link || "").match(/vendorItemId=(\d+)/) || [])[1] || "";
    const free = items.map((it, k) => ({ it, k })).filter(({ k }) => !used.has(k));
    let a = [], via = "";
    // 이름 대조는 가져온 주문(스캔 기간 3일)이라 3일 전까지, 번호 대조는 담은 날 이후만 허용
    if (key) { a = free.filter(({ it }) => it.at >= t0 - 3 * 86400000 && it.nm.length >= 8 && (key.startsWith(it.nm.slice(0, 24)) || it.nm.startsWith(key.slice(0, 24)))); if (a.length) via = "name"; }
    if (!a.length && vid) { a = free.filter(({ it }) => it.at >= t0 && it.vid === vid); if (a.length) via = "vid"; }
    if (!a.length && pid) { a = free.filter(({ it }) => it.at >= t0 && it.pid === pid); if (a.length) via = "pid"; }
    if (!a.length) { none.push(o.id); continue; }
    a.sort((x, y) => (x.it.qty === Number(o.amount) ? 0 : 1) - (y.it.qty === Number(o.amount) ? 0 : 1) || Math.abs(x.it.at - t0) - Math.abs(y.it.at - t0));
    const { it, k } = a[0]; used.add(k);
    if (it.lost >= it.qty) continue;   // 전부 취소된 줄은 건드리지 않음
    const ns = CP_STATE[it.st]; if (!ns) continue;
    const eta = ns === "배송완료" ? "" : (it.pdd || (it.eta ? new Date(it.eta + 9 * 3600000).toISOString().slice(5, 10).replace("-", "/") + " 도착" : ""));
    const paid = ns !== "결제전";
    const ship = ns === "결제전" || ns === "결제완료" ? (o.ship_status || "") : ns;   // 결제전·결제완료는 배송 칸을 비워 둠
    const shipNew = ns === "결제완료" ? "결제완료" : ship;
    const tm = new Date(it.at + 9 * 3600000).toISOString(), mark = `⟦cp|${it.raw}|${tm.slice(5, 10).replace("-", "/")} ${tm.slice(11, 16)}⟧`;   // 화면에 보여 줄 쿠팡 주문명·주문 시각
    const noteNew = String(o.note || "").replace(/\s*⟦cp\|[^⟧]*⟧/g, "").trim() + " " + mark;
    if ((paid && !o.paid) || shipNew !== (o.ship_status || "") || (eta || "") !== (o.ship_eta || "") || !String(o.note || "").includes(mark)) res.push({ id: o.id, via, ns, paid, ship: shipNew, eta, wasPaid: !!o.paid, wasShip: o.ship_status || "", note: noteNew.trim() });
  }
  return { changes: res, none };
}
async function coupangAutoSync(force) {
  if (running || cphBusy) return;
  const st = await chrome.storage.local.get(["cpLast", "cpWrite", "autoOff", "ordGuard"]); if (st.autoOff && !force) return;
  const gs0 = st.ordGuard || {}, gv0 = gs0.coupang || {};
  if (gv0.blockedUntil && gv0.blockedUntil > Date.now()) return;   // 쿠팡이 접속을 막은 동안은 건드리지 않음 (주문확인과 같은 쉬는 기록을 공유)
  if (Date.now() - Math.max(st.cpLast || 0, gv0.lastAt || 0) < (force ? 3 : 120) * 60000) return;   // 2시간에 한 번 (이 확인 전에는 서버도 부르지 않음), 주문확인이 방금 읽었으면 쉼
  await chrome.storage.local.set({ cpLast: Date.now(), ordGuard: Object.assign({}, gs0, { coupang: Object.assign({}, gv0, { lastAt: Date.now() }) }) });
  const blockIt = async (why) => { const g = (await chrome.storage.local.get("ordGuard")).ordGuard || {}; g.coupang = Object.assign({}, g.coupang, { blockedUntil: Date.now() + 6 * 3600000 }); await chrome.storage.local.set({ ordGuard: g, cpPreview: { at: Date.now(), error: why + " — 6시간 쉽니다" } }); };
  let pend;
  try {
    const os = await api(`/rest/v1/orders?cancelled=eq.false&received=eq.false&select=id,product_id,amount,paid,created_at,note,ship_status,ship_eta,supplier&order=created_at.asc`);
    const ps = await productsOfLink((os || []).map((o) => o.product_id));
    pend = (os || []).map((o) => { const p = ps.get(o.product_id); return p && vkeyOf(p.vendor || o.supplier) === "coupang" ? Object.assign({}, o, { link: p.link || "" }) : null; }).filter(Boolean);
  } catch (e) { return; }
  if (!pend.length) return;
  const oldest = Math.min(...pend.map((o) => new Date(o.created_at).getTime())) - 3 * 86400000;
  let tab = null, items = [];
  try {
    tab = await chrome.tabs.create({ url: ORDER_URL.coupang, active: false });
    await cphReady(tab.id, 30000, true);
    const tinfo = await chrome.tabs.get(tab.id);
    if (/access\s*denied/i.test(tinfo.title || "")) { await blockIt("쿠팡 접속 차단(Access Denied)"); return; }
    if (/login|signin|sign-in|member/i.test(tinfo.url || "")) throw new Error("쿠팡 로그인 필요");
    const years = [...new Set([new Date().getFullYear(), new Date(oldest).getFullYear()])];
    for (const y of years) for (let i = 0; i < 12; i++) {
      const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [y, i], func: async (y, i) => {
        try { const mt = document.querySelector('meta[name="csrf-token"]'), h = { Accept: "application/json, text/plain, */*" }, v = mt && mt.getAttribute("content"); if (v) h["csrf-token"] = v;
          const res = await fetch("/ssr/api/myorders/model/page?requestYear=" + y + "&pageIndex=" + i + "&size=5", { credentials: "include", headers: h }); if (!res.ok) return { err: res.status };
          const t = await res.text(); return { j: JSON.parse(t.replace(/([:\[,]\s*)(-?[0-9]{16,})(?=\s*[,\]}])/g, '$1"$2"')) }; } catch (e) { return { err: String(e).slice(0, 40) }; } } });
      const v = r && r.result; if (v && (v.err === 403 || v.err === 429 || /JSON|Syntax|Unexpected/i.test(String(v.err || "")))) { await blockIt("쿠팡이 접속을 막음(" + v.err + ")"); return; }
      if (!v || !v.j) throw new Error("쿠팡 응답 없음" + (v && v.err ? " (" + v.err + ")" : ""));
      const L = v.j.orderList || []; if (!L.length) break;
      items = items.concat(cpItems(L));
      const times = L.map((o) => (typeof o.orderedAt === "number" ? o.orderedAt : Date.parse(o.orderedAt))).filter(isFinite);
      if (times.length && Math.min(...times) < oldest) break;
      await sleep(600 + Math.random() * 600);
    }
  } catch (e) { await chrome.storage.local.set({ cpPreview: { at: Date.now(), error: String(e.message || e).slice(0, 80) } }); return; }
  finally { if (tab) chrome.tabs.remove(tab.id).catch(() => {}); }
  const { changes, none } = cpMatch(pend, items);
  const w = st.cpWrite !== false;
  if (w) for (const c of changes) await api(`/rest/v1/orders?id=eq.${c.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ paid: c.paid || c.wasPaid, ship_status: c.ship || null, ship_eta: c.eta || null, note: c.note, ship_at: new Date().toISOString() }) }).catch(() => {});
  await chrome.storage.local.set({ cpPreview: { at: Date.now(), write: w, lines: items.length, pending: pend.length, changes: changes.length, none: none.length, gone: none.filter((id) => (pend.find((o) => o.id === id) || {}).paid && /site\|coupang/.test((pend.find((o) => o.id === id) || {}).note || "")).length } });
}
async function productsOfLink(ids) {
  const u = [...new Set(ids.filter(Boolean))]; if (!u.length) return new Map();
  const ps = await api(`/rest/v1/products?id=in.(${u.join(",")})&select=id,name,vendor,link`);
  return new Map((ps || []).map((p) => [p.id, p]));
}

// 채팅 알림이 오면 최소화된 채팅 창(앱 창)을 복원해서 화면 중앙 맨 앞으로 가져옵니다
async function raiseChat(sender) {
  try {
    let id = sender && sender.tab ? sender.tab.windowId : null;
    if (!id) { const all = await chrome.windows.getAll({ populate: true }); const w = all.find((x) => (x.tabs || []).some((t) => /chatwin=1/.test(t.url || ""))); if (w) id = w.id; }
    if (!id) return;
    const w = await chrome.windows.get(id);
    const upd = { state: "normal", focused: true, drawAttention: true };
    try {
      const ds = await chrome.system.display.getInfo(); const d = ds.find((x) => x.isPrimary) || ds[0];
      if (d) { const wa = d.workArea, W = Math.min(w.width || 400, wa.width), H = Math.min(w.height || 680, wa.height); Object.assign(upd, { width: W, height: H, left: wa.left + Math.round((wa.width - W) / 2), top: wa.top + Math.round((wa.height - H) / 2) }); }
    } catch (e) {}
    await chrome.windows.update(id, upd);
  } catch (e) {}
}
// 별도 채팅창(chatwin=1)이 크롬에 열려 있는지 알려줍니다 (최소화·작업표시줄에 내려가 있어도 "있음")
async function chatWinCheck(sender) {
  try {
    const all = await chrome.windows.getAll({ populate: true });
    const alive = all.some((w) => (w.tabs || []).some((t) => /chatwin=1/.test(t.url || t.pendingUrl || "")));
    if (sender && sender.tab) chrome.tabs.sendMessage(sender.tab.id, { pcb: { type: "chatwin", alive } }).catch(() => {});
  } catch (e) {}
}
// ---- 창 지킴이: 카운터 PC 의 앱 창·채팅창이 비밀번호 없이 닫히면(X 버튼) 같은 창을 바로 다시 엽니다 ----
// 앱이 "이 창을 지켜 주세요(guard-on)"를 20초마다 알려 오고, 관리자 비밀번호로 끄면 "guard-off"를 보냅니다.
const GK = "pcbGuards";
async function guardSet(sender, kind, on) {
  try {
    const tab = sender && sender.tab; if (!tab) return;
    const all = (await chrome.storage.local.get(GK))[GK] || {};
    if (!on) { delete all[tab.windowId]; await chrome.storage.local.set({ [GK]: all }); return; }
    const w = await chrome.windows.get(tab.windowId);
    all[tab.windowId] = { kind, url: tab.url, type: w.type === "normal" ? "normal" : "popup", width: w.width, height: w.height, left: w.left, top: w.top, state: w.state, at: Date.now() };
    // 오래된 기록 정리 (창 번호는 크롬을 다시 켜면 바뀜)
    Object.keys(all).forEach((k) => { if (Date.now() - (all[k].at || 0) > 10 * 60000) delete all[k]; });
    await chrome.storage.local.set({ [GK]: all });
  } catch (e) {}
}
chrome.windows.onRemoved.addListener(async (id) => {
  try {
    const all = (await chrome.storage.local.get(GK))[GK] || {};
    const r = all[id]; if (!r) return;
    delete all[id]; await chrome.storage.local.set({ [GK]: all });
    if (Date.now() - (r.at || 0) > 90000) return;   // 앱이 한동안 신호를 안 보낸 창(꺼진 앱·오래된 기록)은 되살리지 않음
    const now = Date.now(), rl = ((await chrome.storage.local.get("pcbGuardRL")).pcbGuardRL || []).filter((t) => now - t < 60000);
    if (rl.length >= 6) return;                      // 1분에 6번 넘게 닫히면 되살리기를 멈춤(무한 반복 방지)
    rl.push(now); await chrome.storage.local.set({ pcbGuardRL: rl });
    const o = { url: r.url, type: r.type, focused: true };
    if (r.width && r.height) Object.assign(o, { width: r.width, height: r.height, left: r.left, top: r.top });
    await chrome.windows.create(o);
  } catch (e) {}
});
// 상품 링크에서 대표 이미지 주소 찾기 (앱의 「링크에서 이미지 가져오기」): 이 PC 크롬이 직접 페이지를 읽으므로 서버가 막히는 쿠팡도 가능
async function imgFetch(m, sender) {
  const reply = (o) => { try { chrome.tabs.sendMessage(sender.tab.id, { pcb: Object.assign({ type: "img-result", id: m.id }, o) }); } catch (e) {} };
  const fix = (u) => { u = String(u || "").replace(/&amp;/g, "&"); if (u.startsWith("//")) u = "https:" + u; else if (u.startsWith("/")) u = new URL(u, m.url).href; return u; };
  const bad = (u) => !u || /logo_img|\/logo/i.test(u);
  if (!/^https:\/\/(www\.coupang\.com|www\.100woon\.com|brand\.naver\.com|smartstore\.naver\.com|shopping\.naver\.com)\//.test(m.url || "")) return reply({ error: "이 사이트는 확장 프로그램이 읽지 않습니다" });
  let why = "";
  // 1) 페이지를 직접 내려받아 대표 이미지 찾기
  try {
    const r = await fetch(m.url, { credentials: "include", redirect: "follow" });
    if (!r.ok) why = "사이트 응답 " + r.status;
    else {
      const h = await r.text(), pick = (re) => { const x = h.match(re); return x ? x[1] : ""; };
      let u = pick(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
      if (bad(u)) { const im = [...h.matchAll(/<img[^>]+src=["']([^"']*data\/item\/[^"']+_500x500[^"']*)["']/gi)][0]; u = im ? im[1] : ""; }
      if (!bad(u)) return reply({ image: fix(u) });
      why = "대표 이미지를 못 찾음";
    }
  } catch (e) { why = String(e && e.message || e); }
  // 2) 안 되면: 보이지 않는 새 탭에서 상품 페이지를 열어 읽고 닫기 (진짜 접속이라 막히지 않음)
  let tabId = null;
  try {
    const t = await chrome.tabs.create({ url: m.url, active: false }); tabId = t.id;
    for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 500)); const c = await chrome.tabs.get(tabId); if (c.status === "complete") break; }
    await new Promise((r) => setTimeout(r, 1500));
    const [res] = await chrome.scripting.executeScript({ target: { tabId }, func: () => { const q = (s) => { const e = document.querySelector(s); return e ? (e.content || e.src || "") : ""; }; let u = q('meta[property="og:image"]'); if (!u || /logo_img|\/logo/i.test(u)) { const im = [...document.querySelectorAll("img")].map((i) => i.src).find((s) => /data\/item\/.*_500x500/.test(s)); if (im) u = im; } return u; } });
    const u = res && res.result;
    try { await chrome.tabs.remove(tabId); } catch (e) {}
    if (!bad(u)) return reply({ image: fix(u) });
    return reply({ error: "대표 이미지를 찾지 못했습니다 (" + why + ")" });
  } catch (e) { if (tabId) { try { await chrome.tabs.remove(tabId); } catch (x) {} } return reply({ error: String(e && e.message || e) + (why ? " / " + why : "") }); }
}
// ---- 삼마몰(sammamall.com, 삼마유통) ----
// 상품 번호(it_id)는 링크 주소에 들어 있습니다. 담기는 상품 페이지의 「장바구니 담기」 버튼이 보내는 요청(/mall/proc_query_cart)을 로그인된 탭 안에서 그대로 한 번 보냅니다.
// 장바구니 담기만 하고 「박스구매」·주문·결제는 하지 않습니다. 이 요청은 '더하기'라서(이미 1개 있으면 2개가 됨) 같은 상품을 두 번 보내지 않도록 앱의 24시간 중복 확인을 그대로 씁니다.
const sammaIdOf = (link) => { try { const u = new URL(link); return /(^|\.)sammamall\.com$/.test(u.hostname) ? (u.searchParams.get("it_id") || "") : ""; } catch (e) { return ""; } };
// 삼마몰 자동 로그인: 아이디·비밀번호는 이 PC 크롬(chrome.storage.local)에만 저장되고 서버·깃허브로 보내지 않습니다. 삼마몰 로그인 화면이 하는 요청(POST /login)을 그대로 한 번 보냅니다.
async function sammaLogin(tabId, L) {
  const { smCred, smLoginAt } = await chrome.storage.local.get(["smCred", "smLoginAt"]);
  if (!smCred || !smCred.id || !smCred.pw) { L("삼마몰 자동 로그인 정보가 없음 (확장 프로그램 아이콘에서 저장)"); return false; }
  if (smLoginAt && Date.now() - smLoginAt < 3 * 60000) { L("방금 자동 로그인을 시도했음 — 3분 뒤 다시"); return false; }
  await chrome.storage.local.set({ smLoginAt: Date.now() });
  L("삼마몰 로그인이 풀려 있어 자동으로 다시 로그인합니다…");
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", args: [smCred.id, smCred.pw], func: async (id, pw) => {
      try {
        if (location.hostname !== "www.sammamall.com") return false;
        const h = await fetch("/login", { credentials: "include" }).then((x) => x.text());
        const tok = (h.match(/name=["']_token["'][^>]*value=["']([^"']+)["']/i) || h.match(/value=["']([^"']+)["'][^>]*name=["']_token["']/i) || [])[1];
        if (!tok) return false;
        const body = new URLSearchParams({ _token: tok, mb_id: id, mb_password: pw, remember_me: "Y" });
        await fetch("/login", { method: "POST", credentials: "include", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, redirect: "follow" });
        const c = await fetch("/mypage/cart", { credentials: "include", redirect: "follow" });
        return !/\/login/.test(c.url);
      } catch (e) { return false; }
    } });
    if (r && r.result) { L("삼마몰 자동 로그인 성공"); await sleep(800); return true; }
  } catch (e) { L("삼마몰 자동 로그인 실패: " + String(e.message || e).slice(0, 60)); return false; }
  L("삼마몰 자동 로그인 실패 — 아이디·비밀번호를 확인해 주세요"); return false;
}
async function sammaDirect(j, L) {
  const fail = (why) => { L("삼마몰 실패: " + why); return { status: "failed", note: "삼마몰: " + why, direct: true }; };
  const id = sammaIdOf(j.link);
  if (!/^[A-Za-z0-9_-]{3,24}$/.test(id)) return fail("상품 링크에 상품 번호(it_id)가 없음");
  const tabId = await getTab("https://www.sammamall.com/", L);
  const qty = Math.max(1, Number(j.qty) || 1);
  let out;
  const attempt = async () => {
    return (await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: async (id, qty) => {
      try {
        if (location.hostname !== "www.sammamall.com") return { err: "삼마몰 탭이 아님" };
        if (/^\/(login|join)/.test(location.pathname)) return { login: true };
        const tokOf = (h) => { const m = String(h).match(/<meta[^>]+name=["']csrf-token["'][^>]+content=["']([^"']+)["']/i); return m ? m[1] : ""; };
        const send = async (tok) => {
          const r = await fetch("/mall/proc_query_cart", { method: "POST", credentials: "include", headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest", "X-CSRF-TOKEN": tok, Accept: "application/json" }, body: new URLSearchParams({ mode: "cart_insert", it_id: id, ct_qty: String(qty) }) });
          const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch (e) {}
          return { status: r.status, d, head: t.slice(0, 80) };
        };
        const m0 = document.querySelector('meta[name="csrf-token"]');
        let res = await send(m0 ? m0.content : "");
        if (!res.d) {   // 열어 둔 탭의 토큰이 오래됐을 수 있어 새 토큰으로 한 번만 다시
          const h = await fetch("/", { credentials: "include" }).then((r) => r.text());
          const tok = tokOf(h); if (tok) res = await send(tok);
        }
        let item = null;
        if (res.d && res.d.status === "success") {
          const groups = (res.d.data && res.d.data.cart_items) || {};
          for (const k of Object.keys(groups)) for (const x of (groups[k] || [])) if (String(x.it_id) === id) item = x;
        }
        return { status: res.status, d: res.d ? { status: res.d.status, message: res.d.message } : null, head: res.head, item: item ? { qty: Number(item.ct_qty) || 0 } : null };
      } catch (e) { return { err: String(e && e.message || e).slice(0, 80) }; }
    }, args: [id, qty] }))[0].result;
  };
  try { out = await attempt(); } catch (e) { return fail("삼마몰 탭에서 실행하지 못함"); }
  // 매장에서 다른 곳으로 로그인하면 풀리므로, 풀려 있으면 확장 설정에 저장된 아이디·비밀번호로 한 번 다시 로그인한 뒤 같은 요청을 다시 보냅니다
  if (out && (out.login || (!out.err && !out.d && out.status !== 403 && out.status !== 429))) {
    if (await sammaLogin(tabId, L)) { try { out = await attempt(); } catch (e) { return fail("삼마몰 탭에서 실행하지 못함"); } }
  }
  if (!out || out.err) return fail(out ? out.err : "응답 없음");
  if (out.login) return fail("로그인 필요: 자동 로그인 실패 — 확장 프로그램 아이콘에서 삼마몰 아이디·비밀번호를 확인해 주세요");
  if (out.status === 403 || out.status === 429) { const e = new Error("BLOCKED"); throw e; }
  if (!out.d) return fail("로그인이 풀렸거나 사이트가 요청을 받지 않음 (HTTP " + out.status + ")");
  if (out.d.status === "success") {
    if (out.item) { L(`완료: 담음 (직접 요청, 장바구니 안 수량 ${out.item.qty})`); await sleep(1500 + Math.random() * 1500); return { status: "added", note: "", direct: true }; }
    return fail("요청은 접수됐지만 장바구니 목록에서 이 상품을 찾지 못함 (이미 담겼을 수 있음)");
  }
  const msg = String(out.d.message || "").slice(0, 60);
  if (/품절|재고/.test(msg)) { L("품절 표시 (삼마몰)"); return { status: "soldout", note: "품절", direct: true }; }
  if (/로그인/.test(msg)) return fail("로그인 필요 (삼마몰에 로그인해 주세요)");
  return fail(msg || "담기 실패(사유 없음)");
}
// 삼마몰 상품 페이지에서 이름·규격·사진을 읽기 (페이지에 그대로 들어 있어 한 번 받아 읽기만 함)
async function sammaInfo(url, reply) {
  try {
    const r = await fetch(url, { credentials: "include", redirect: "follow" });
    if (!r.ok) return reply({ error: "사이트 응답 " + r.status });
    const h = await r.text();
    const dec = (t) => String(t || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
    const t = (h.match(/id=["']sit_title["'][^>]*>([^<]+)</i) || [])[1], d = (h.match(/id=["']sit_desc["'][^>]*>([^<]*)</i) || [])[1];
    let img = (h.match(/class=["']pv-img[^"']*["'][^>]*>\s*<img[^>]+src=["']([^"']+)["']/i) || [])[1] || "";
    if (img.startsWith("//")) img = "https:" + img; else if (img.startsWith("/")) img = new URL(img, url).href;
    const title = dec(t) ? dec(t) + (dec(d) ? " " + dec(d) : "") : "";
    if (!title) return reply({ error: "삼마몰 상품 페이지에서 이름을 찾지 못함 (없는 상품 번호이거나 사이트가 바뀜)" });
    reply({ title, image: img });
  } catch (e) { reply({ error: String(e && e.message || e).slice(0, 80) }); }
}
// 🔗 링크로 상품 추가: 상품 링크에서 이름·대표 사진을 읽어 앱에 돌려줍니다 (읽기만 함). 먼저 페이지를 받아 보고, 안 되면 보이지 않는 탭에서 열어 읽습니다.
async function linkInfo(m, sender) {
  const reply = (o) => { try { chrome.tabs.sendMessage(sender.tab.id, { pcb: Object.assign({ type: "link-result", id: m.id }, o) }); } catch (e) {} };
  const url = String(m.url || "");
  if (!/^https:\/\/([^/]*\.)?(coupang\.com|naver\.com|100woon\.com|foodspring\.co\.kr|sammamall\.com)\//.test(url)) return reply({ error: "이 사이트는 확장 프로그램이 읽지 않습니다" });
  if (/^https:\/\/([^/]*\.)?sammamall\.com\//.test(url)) return sammaInfo(url, reply);
  const fix = (u) => { u = String(u || "").replace(/&amp;/g, "&"); if (u.startsWith("//")) u = "https:" + u; else if (u.startsWith("/")) u = new URL(u, url).href; return u; };
  const dec = (t) => String(t || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
  const badImg = (u) => !u || /logo_img|\/logo/i.test(u);
  let title = "", image = "", why = "";
  try {
    const r = await fetch(url, { credentials: "include", redirect: "follow" });
    if (!r.ok) why = "사이트 응답 " + r.status;
    else {
      const h = await r.text(), pick = (re) => { const x = h.match(re); return x ? x[1] : ""; };
      title = dec(pick(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) || pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) || pick(/<title[^>]*>([^<]+)<\/title>/i));
      let u = pick(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
      if (badImg(u)) { const im = [...h.matchAll(/<img[^>]+src=["']([^"']*data\/item\/[^"']+_500x500[^"']*)["']/gi)][0]; u = im ? im[1] : ""; }
      if (!badImg(u)) image = fix(u);
      if (BLOCK.test(title)) { title = ""; why = "사이트가 접근을 막음"; }
    }
  } catch (e) { why = String(e && e.message || e); }
  if (!title || !image) {
    let tabId = null;
    try {
      const t = await chrome.tabs.create({ url, active: false }); tabId = t.id;
      for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 500)); const c = await chrome.tabs.get(tabId); if (c.status === "complete") break; }
      await new Promise((r) => setTimeout(r, 1800));
      const [res] = await chrome.scripting.executeScript({ target: { tabId }, func: () => {
        const q = (s) => { const e = document.querySelector(s); return e ? (e.content || e.src || e.textContent || "") : ""; };
        let u = q('meta[property="og:image"]');
        if (!u || /logo_img|\/logo/i.test(u)) { const im = [...document.querySelectorAll("img")].map((i) => i.src).find((s) => /data\/item\/.*_500x500/.test(s)); if (im) u = im; }
        const h1 = document.querySelector("h1");
        return { title: q('meta[property="og:title"]') || (h1 ? h1.textContent : "") || document.title, image: u, login: /로그인|login/i.test(location.href) };
      } });
      const v = (res && res.result) || {};
      try { await chrome.tabs.remove(tabId); } catch (e) {}
      if (!title && v.title && !BLOCK.test(v.title)) title = dec(v.title);
      if (!image && !badImg(v.image)) image = fix(v.image);
      if (v.login && !title) why = "로그인이 필요해요";
    } catch (e) { if (tabId) { try { await chrome.tabs.remove(tabId); } catch (x) {} } why = String(e && e.message || e); }
  }
  if (!title && !image) return reply({ error: why || "상품 정보를 찾지 못했습니다" });
  reply({ title, image, note: why });
}

// ---- 쿠팡 구매내역 (기간·월 지정) — 읽기 전용. 주문·결제는 건드리지 않고, 결과만 앱으로 돌려줍니다 ----
let cphStop = false, cphBusy = false;
let cphTab = 0, cphRunId = "";   // 가져오기를 시작한 관리자 탭 (결과는 그 탭에만 보냄)
async function cphEmit(p) {
  const q = Object.assign({}, p, { run: cphRunId });
  if (cphTab) { chrome.tabs.sendMessage(cphTab, { pcb: q }).catch(() => {}); return; }
  const tabs = await chrome.tabs.query({ url: APP }).catch(() => []); tabs.forEach((t) => chrome.tabs.sendMessage(t.id, { pcb: q }).catch(() => {}));
}
const CPH_ST = { ALL_CANCEL_SOLD_OUT: "품절", ASYNC_REQUESTED: "결제시도중", ASYNC_REPAYMENT: "결제대기중", ORDER_CANCEL: "주문취소", BEFORE_PAYMENT: "결제대기중", WAIT_PAYMENT: "입금대기중", ACCEPT: "결제완료", INSTRUCT: "상품준비중", DEPARTURE: "배송시작", DEPARTURE_3P: "배송준비중", DELIVERING: "배송중", FINAL_DELIVERY: "배송완료", NON_TRACKING: "업체직접배송", CANCELED: "취소완료", CANCEL_APPROVAL: "취소중", CANCEL_RECEIPT: "취소접수", RETURN_COMPLETE: "반품완료", RETURN_PROGRESS: "반품중", RETURN_RECEIPT: "반품접수", PAY_CANCEL_WAIT: "결제취소대기", EXCHANGE_RECEIPT: "교환접수", EXCHANGE_PROGRESS: "교환중", EXCHANGE_COMPLETE: "교환완료", EXCHANGE_CANCEL: "교환취소", EXCHANGE_REJECT: "교환거부" };
const CPH_OFF = " ORDER_CANCEL CANCELED CANCEL_APPROVAL CANCEL_RECEIPT ALL_CANCEL_SOLD_OUT RETURN_COMPLETE RETURN_PROGRESS RETURN_RECEIPT PAY_CANCEL_WAIT ";
function cphRows(o) {   // 주문 하나 → 상품 줄들 (배송지·전화번호 같은 개인정보는 가져오지 않음)
  const num = (v) => { if (v === null || v === undefined || v === "") return null; const x = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.\-]/g, "")); return isFinite(x) ? x : null; };
  const str = (v) => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());
  const code = (x) => (!x ? "" : typeof x === "string" ? x : str(x.status));
  const when = (() => { const v = o.orderedAt; if (typeof v === "number") return v > 1e11 ? v : v * 1000; const t = Date.parse(v); return isNaN(t) ? null : t; })();
  const groups = o.deliveryGroupList || [], all = o.allCanceled === true;
  const lines = [];
  for (const g of groups) for (const p of ((g || {}).productList || [])) lines.push({ g, p });
  // 금액 칸이 '개당'인지 '줄 합계'인지: 주문 전체 상품금액(totalProductPrice)과 맞춰 보고 정함
  const tp = num(o.totalProductPrice); let sc = 0, scq = 0;
  for (const { p } of lines) { const c = num(p.combinedUnitPrice), q = num(p.quantity) || 1; if (c !== null) { sc += c; scq += c * q; } }
  const perUnit = tp !== null && scq === tp && sc !== tp;
  const out = [];
  for (const { g, p } of lines) {
    const v = g.vendor || {}, gcode = code(g.groupStatus), pcode = code(p.cancelReturnStatus), cd = pcode || gcode;
    let qty = num(p.quantity); if (qty === null) qty = 1;
    const u = num(p.discountedUnitPrice) > 0 ? num(p.discountedUnitPrice) : num(p.unitPrice), c = num(p.combinedUnitPrice);
    const lost = (num(p.cancelQuantity) || 0) + (num(p.oosCancelQuantity) || 0), part = lost > 0 && lost < qty && !all;
    let st = CPH_ST[part ? gcode : cd] || cd;
    const off = !part && (all || CPH_OFF.indexOf(" " + cd + " ") >= 0 || /취소|반품|환불/.test(st));
    if (part) st += " · " + lost + "개 " + (/RETURN/.test(pcode) ? "반품" : "취소");
    const amount = c !== null ? (perUnit ? c * qty : c) : (u === null ? null : u * qty);
    const name = str(p.productName), opt = str(p.vendorItemName);
    out.push({ date: when, order: str(o.orderId), seller: str(v.vendorName), name, opt: opt === name ? "" : opt, qty, unit: perUnit && c !== null ? c : u, amount, status: st, cancel: off, img: str(p.imagePath) });
  }
  if (!out.length) out.push({ date: when, order: str(o.orderId), seller: "", name: str(o.title), opt: "", qty: null, unit: null, amount: num(o.totalProductPrice), status: all ? "주문취소" : "", cancel: all, img: "" });
  return out;
}


// ---- 로그인 안내: 로그인이 안 돼 있으면 그 사이트 창을 앞으로 띄우고, 사장님이 직접 로그인하면 자동으로 이어서 진행합니다 ----
const CPH_V = {
  coupang: { name: "쿠팡", url: "https://mc.coupang.com/ssr/desktop/order/list", ok: (u) => /^https:\/\/mc\.coupang\.com\//.test(u) },
  naver: { name: "네이버", url: "https://pay.naver.com/pc/history", ok: (u) => /^https:\/\/(new-m\.)?pay\.naver\.com\//.test(u) },
  gmarket: { name: "G마켓", url: "https://my.gmarket.co.kr/ko/pc/list/all", ok: (u) => /^https:\/\/my\.gmarket\.co\.kr\//.test(u) },
  st11: { name: "11번가", url: "https://buy.11st.co.kr/my11st/order/OrderList.tmall", ok: (u) => /^https:\/\/buy\.11st\.co\.kr\//.test(u) },
  bigfood: { name: "빅푸드", url: "https://www.100woon.com/shop/orderinquiry.php", ok: (u) => /^https:\/\/(www\.)?100woon\.com\//.test(u) },
  foodspring: { name: "식봄", url: "https://www.foodspring.co.kr/order/list", ok: (u) => /^https:\/\/(www\.)?foodspring\.co\.kr\//.test(u) },
};
async function cphLogin(tab, key) {
  const V = CPH_V[key], cur = async () => (await chrome.tabs.get(tab.id)).url || "";
  const good = (u) => V.ok(u) && !LOGIN_RE.test(u);
  if (good(await cur())) return;
  cphEmit({ type: "cph-progress", text: "🔐 " + V.name + " 로그인이 필요해요. 방금 뜬 " + V.name + " 창에서 직접 로그인해 주세요. 로그인하시면 자동으로 이어서 가져옵니다. (5분 안에)" });
  try { await chrome.tabs.update(tab.id, { active: true }); await chrome.windows.update(tab.windowId, { focused: true }); } catch (e) {}
  for (let i = 0; i < 150; i++) {
    if (cphStop) throw new Error("멈췄어요.");
    await sleep(2000);
    let u; try { u = await cur(); } catch (e) { throw new Error("로그인 창이 닫혔어요. 다시 눌러 주세요."); }
    if (!good(u)) continue;
    await sleep(1500);
    await chrome.tabs.update(tab.id, { url: V.url }); await waitComplete(tab.id, 30000); await sleep(2500);
    if (good(await cur())) { cphEmit({ type: "cph-progress", text: "로그인 확인! 이어서 가져오는 중…" }); return; }
  }
  throw Object.assign(new Error(V.name + " 로그인을 5분 안에 마치지 못했어요. 다시 눌러 주세요."), { login: true });
}
async function cphOpen(key) {
  const V = CPH_V[key];
  cphEmit({ type: "cph-progress", text: V.name + " 주문내역 창을 여는 중…" });
  const tab = await chrome.tabs.create({ url: V.url, active: false });
  await cphReady(tab.id, 30000, false); await sleep(400);
  await cphLogin(tab, key);
  return tab;
}
// 페이지 안에서 실행되는 함수 (서로 독립적이어야 함)
async function cphPgGm(n, startIso, endIso) {
  try {
    const u = "/api/pays/paging?pageNo=" + n + "&pageSize=5&searchKindEnum=All&searchStartDate=" + encodeURIComponent(startIso) + "&searchEndDate=" + encodeURIComponent(endIso) + "&searchWord=";
    const res = await fetch(u, { credentials: "include", headers: { "Content-Type": "application/json", Accept: "application/json, text/plain, */*" } });
    if (!res.ok) return { err: res.status };
    return { j: await res.json() };
  } catch (e) { return { err: String(e && e.message || e).slice(0, 60) }; }
}
async function cphPg11(n, from, to) {
  try {
    const u = "/my11st/order/BuyManager.tmall?method=getCancelRequestListAjax&type=orderList2nd&pageNumber=" + n + "&rows=10&shDateFrom=" + from + "&shDateTo=" + to + "&ver=02&shPrdNm=&shOrdprdStat=&pageNumberPendingFail=null&pageNumberPendingDone=null";
    const res = await fetch(u, { credentials: "include" });
    if (!res.ok) return { err: res.status };
    const buf = await res.arrayBuffer(), ct = res.headers.get("content-type") || "", cs = (ct.match(/charset=([\w-]+)/i) || [])[1] || "utf-8";
    let html; try { html = new TextDecoder(cs).decode(buf); } catch (e) { html = new TextDecoder("utf-8").decode(buf); }
    const txt = (el) => (el ? String(el.textContent || "").replace(/\s+/g, " ").trim() : "");
    const ownText = (el) => { let t = ""; if (!el) return ""; for (const c of el.childNodes) if (c.nodeType === 3) t += c.textContent; return t.replace(/\s+/g, " ").trim(); };
    const num = (t) => { const m = String(t || "").match(/-?\d[\d,]*/); return m ? parseInt(m[0].replace(/,/g, ""), 10) : null; };
    const picOf = (box) => { const im = box.querySelector("img"); let u = im ? (im.getAttribute("src") || im.getAttribute("data-src") || "") : ""; if (u.indexOf("//") === 0) u = "https:" + u; return /^https:\/\/cdn\.011st\.com\//.test(u) ? u : ""; };
    const doc = new DOMParser().parseFromString(html, "text/html");
    const nodes = doc.querySelectorAll(".odr_date a.bt_detailview, .orderProdInfo_v2, p.fnt_1, p.fnt_2, a.shop_box_seller, .my-list-sell > span");
    const out = []; let cur = null, order = "", date = null;
    for (const el of nodes) {
      if (el.matches("a.bt_detailview")) {
        order = ""; date = null;
        const m = txt(el).match(/(\d{4})-(\d{2})-(\d{2}).*?\((\d{10,})\)/);
        if (m) { const dt = new Date(+m[1], +m[2] - 1, +m[3]); if (dt.getMonth() === +m[2] - 1 && dt.getDate() === +m[3]) { date = dt.getTime(); order = m[4]; } }
        continue;
      }
      if (el.matches(".orderProdInfo_v2")) {
        cur = { order, date, name: txt(el.querySelector(".cont a")), opt: txt(el.querySelector("p.op")).replace(/^옵션명\s*\d*\s*[:：]\s*/, ""), qty: null, amount: null, seller: "", status: "", img: picOf(el) };
        out.push(cur); continue;
      }
      if (!cur) continue;
      if (el.matches("p.fnt_1")) { if (cur.amount === null) { cur.amount = num(txt(el.querySelector("strong"))); const m = txt(el).match(/\((\d+)\s*개\)/); cur.qty = m ? +m[1] : null; } }
      else if (el.matches("p.fnt_2")) { /* 배송비 등: 사용 안 함 */ }
      else if (el.matches("a.shop_box_seller")) { if (!cur.seller) cur.seller = ownText(el); }
      else if (!cur.status) cur.status = txt(el);
    }
    const loginForm = out.length === 0 && /로그인/.test(html) && /password|passwd/i.test(html);
    const shape = out.length === 0 && (html.indexOf("odr_date") >= 0 || html.indexOf("orderProdInfo") >= 0);
    return { lines: out, loginForm, shape };
  } catch (e) { return { err: String(e && e.message || e).slice(0, 60) }; }
}
async function cphInPage(tab, func, args, what) {
  for (let tries = 0; ; tries++) {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, args, func });
    const v = r && r.result;
    if (v && !v.err) return v;
    if (v && (v.err === 429 || v.err === 503) && tries < 2) { await sleep(4000 * (tries + 1)); continue; }
    if (v && (v.err === 401 || v.err === 403)) throw Object.assign(new Error(what + " 로그인이 풀린 것 같아요. 로그인한 뒤 다시 눌러 주세요."), { login: true });
    throw new Error(what + "이(가) 응답하지 않았어요" + (v && v.err ? " (" + v.err + ")" : "") + ". 잠시 뒤 다시 시도해 주세요.");
  }
}
async function cphGmarket(m) {
  const t0 = Number(m.t0), t1 = Number(m.t1); let tab = null;
  const str = (v) => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());
  const num = (v) => { if (v === null || v === undefined || v === "") return null; const x = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.\-]/g, "")); return isFinite(x) ? x : null; };
  const when = (v) => { if (v === null || v === undefined || v === "") return null; if (typeof v === "number") return v > 1e11 ? v : v * 1000; const t = Date.parse(v); return isNaN(t) ? null : t; };
  try {
    tab = await cphOpen("gmarket");
    const seen = new Set(); let rows = [], truncated = false;
    const y0 = new Date(t0).getFullYear(), y1 = new Date(t1 - 1).getFullYear();
    for (let y = y1; y >= y0 && !cphStop; y--) {
      const a = Math.max(new Date(y, 0, 1).getTime(), t0), b = Math.min(new Date(y + 1, 0, 1).getTime() - 1, t1 - 1, Date.now());
      if (b < a) continue;
      let last = 0;
      for (let n = 1; n <= 400 && !cphStop; n++) {
        cphEmit({ type: "cph-progress", text: "G마켓 " + y + "년 " + n + (last ? "/" + last : "") + "쪽 읽는 중… (상품 " + rows.length + "건)" });
        const v = await cphInPage(tab, cphPgGm, [n, new Date(a).toISOString(), new Date(b).toISOString()], "G마켓"), j = v.j;
        const code = j && typeof j.code === "string" ? j.code : "";
        if (code === "NotFound" || code === "NoContent") break;
        if (code === "Unauthorized" || code === "Forbidden") throw Object.assign(new Error("G마켓 로그인이 풀린 것 같아요. 로그인한 뒤 다시 눌러 주세요."), { login: true });
        if (code && code !== "Success") throw new Error("G마켓 응답 코드가 달라요 (" + code.slice(0, 30) + ")");
        const d = j && Array.isArray(j.payBundleList) ? j : j && j.data;
        if (code === "Success" && (d === null || d === undefined)) break;
        const list = d && d.payBundleList;
        if (!Array.isArray(list)) throw new Error("G마켓 응답 모양이 달라요. (확장 업데이트가 필요할 수 있어요)");
        const count = Number(d.totalCount); if (count > 0) last = Math.ceil(count / (Number(d.pageSize) || 5));
        let fresh = 0; const pageRows = [];
        for (const pay of list) {
          const id = str((pay || {}).payNo); if (!id || seen.has(id)) continue; seen.add(id); fresh++;
          const dt = when(pay.payDate); if (dt !== null && (dt < t0 || dt >= t1)) continue;
          for (const o of (pay.orderList || [])) {
            const it = o.orderItem || {}, sl = it.seller || {}, pm = o.orderPayment || {}, oos = (o.orderClaim || {}).outOfStock || {};
            let st = str(o.displayOrderStatusName); const q = num(o.orderQuantity), lost = num(oos.outOfStockQuantity) || 0;
            const off = /취소|반품|환불|CANCEL|RETURN|REFUND/i.test(st + " " + str(o.displayOrderStatusEnum));
            if (lost > 0 && q !== null && lost < q && !off) st += (st ? " · " : "") + lost + "개 품절";
            const no = str(it.itemNo);
            pageRows.push({ date: dt, order: str(o.orderNo), seller: str(sl.sellerName || sl.brandName), name: str(it.itemName), opt: "", qty: q, unit: null, amount: num(pm.payedAmount), status: st, cancel: off, img: /^[0-9]{5,15}$/.test(no) ? "https://gdimg.gmarket.co.kr/" + no + "/still/160" : "" });
          }
        }
        rows = rows.concat(pageRows);
        if (pageRows.length) cphEmit({ type: "cph-rows", rows: pageRows, orders: rows.length });
        if (!list.length || !fresh) break;
        if (last && n >= last) break;
        if (n === 400) truncated = true;
        await cphGap();
      }
    }
    rows.sort((x, z) => (z.date || 0) - (x.date || 0));
    await cphEmit({ type: "cph-result", vendor: "gmarket", rows, orders: rows.length, t0, t1, stopped: cphStop, truncated });
  } catch (e) { await cphEmit({ type: "cph-error", note: String(e && e.message || e).slice(0, 160), login: !!(e && e.login) }); }
  finally { if (tab) chrome.tabs.remove(tab.id).catch(() => {}); cphBusy = false; cphTab = 0; }
}
async function cphSt11(m) {
  const t0 = Number(m.t0), t1 = Number(m.t1); let tab = null;
  const p2 = (x) => (x < 10 ? "0" : "") + x, ymd = (ms) => { const d = new Date(ms); return "" + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()); };
  try {
    tab = await cphOpen("st11");
    const from = ymd(t0), to = ymd(Math.min(t1 - 1, Date.now())), seen = new Set(); let rows = [], truncated = false;
    for (let n = 1; n <= 400 && !cphStop; n++) {
      cphEmit({ type: "cph-progress", text: "11번가 " + n + "쪽 읽는 중… (상품 " + rows.length + "건)" });
      const v = await cphInPage(tab, cphPg11, [n, from, to], "11번가");
      if (!v.lines.length) {
        if (n === 1 && v.loginForm) throw Object.assign(new Error("11번가 로그인이 풀린 것 같아요. 로그인한 뒤 다시 눌러 주세요."), { login: true });
        if (v.shape) throw new Error("11번가 화면 모양이 달라요. (확장 업데이트가 필요할 수 있어요)");
        break;
      }
      const sig = v.lines.map((x) => [x.order, x.name, x.opt, x.amount, x.qty, x.status, x.seller].join("|")).join("~");
      if (seen.has(sig)) break; seen.add(sig);
      const pageRows = v.lines.filter((x) => x.order && x.date !== null).map((x) => ({ date: x.date, order: x.order, seller: x.seller, name: x.name, opt: x.opt, qty: x.qty, unit: null, amount: x.amount, status: x.status, cancel: /취소|반품|환불/.test(x.status || ""), img: x.img }));
      rows = rows.concat(pageRows);
      if (pageRows.length) cphEmit({ type: "cph-rows", rows: pageRows, orders: rows.length });
      if (n === 400) truncated = true;
      await cphGap();
    }
    rows.sort((x, z) => (z.date || 0) - (x.date || 0));
    await cphEmit({ type: "cph-result", vendor: "st11", rows, orders: rows.length, t0, t1, stopped: cphStop, truncated });
  } catch (e) { await cphEmit({ type: "cph-error", note: String(e && e.message || e).slice(0, 160), login: !!(e && e.login) }); }
  finally { if (tab) chrome.tabs.remove(tab.id).catch(() => {}); cphBusy = false; cphTab = 0; }
}
// ---- 빅푸드(백운) 구매내역: 목록(15건/쪽, 최신순)에서 날짜를 보고 기간 안의 주문만 상세를 열어 상품 줄을 읽습니다 (읽기 전용) ----
async function cphPgBigList(n) {
  try {
    const res = await fetch("/shop/orderinquiry.php?&page=" + n, { credentials: "include" });
    if (!res.ok) return { err: res.status };
    if (res.redirected && /login/i.test(res.url)) return { err: 401 };
    const html = await res.text(), doc = new DOMParser().parseFromString(html, "text/html");
    const txt = (el) => String(el.textContent || "").replace(/\s+/g, " ").trim();
    const orders = [];
    doc.querySelectorAll('a[href*="orderinquiryview.php"]').forEach((a) => {
      const tr = a.closest("tr"); if (!tr) return;
      const td = [...tr.children].map(txt), m = (td[1] || "").match(/(\d\d)-(\d\d)-(\d\d)\s+(\d\d):(\d\d)/); if (!m) return;
      orders.push({ id: td[0], date: new Date(2000 + +m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime(), amount: parseInt(String(td[3] || "").replace(/[^0-9]/g, ""), 10) || 0, status: td[6] || "", href: new URL(a.getAttribute("href"), location.href).href });
    });
    const loginForm = !orders.length && /type=["']?password/i.test(html);
    return { orders, loginForm };
  } catch (e) { return { err: String(e && e.message || e).slice(0, 60) }; }
}
async function cphPgBigDet(href) {
  try {
    const res = await fetch(href, { credentials: "include" });
    if (!res.ok) return { err: res.status };
    const html = await res.text(), doc = new DOMParser().parseFromString(html, "text/html");
    const txt = (el) => String(el.textContent || "").replace(/\s+/g, " ").trim(), items = [];
    doc.querySelectorAll("tr").forEach((tr) => {
      const c = [...tr.children]; if (c.length !== 6) return;
      const t = c.map(txt); if (!/^\d+$/.test(t[1]) || !/^[\d,]+$/.test(t[2])) return;
      const im = tr.previousElementSibling && tr.previousElementSibling.querySelector("img"); let u = im ? (im.getAttribute("src") || "") : ""; if (u && u.indexOf("http") !== 0) { try { u = new URL(u, location.href).href; } catch (e) { u = ""; } }
      items.push({ name: t[0], qty: +t[1], price: parseInt(t[2].replace(/,/g, ""), 10), amount: parseInt(t[3].replace(/[^0-9]/g, ""), 10) || 0, status: t[5], img: u });
    });
    return { items };
  } catch (e) { return { err: String(e && e.message || e).slice(0, 60) }; }
}
async function cphBigfood(m) {
  const t0 = Number(m.t0), t1 = Number(m.t1); let tab = null;
  try {
    tab = await cphOpen("bigfood");
    let rows = [], truncated = false, done = false, seen = 0;
    for (let n = 1; n <= 60 && !cphStop && !done; n++) {
      cphEmit({ type: "cph-progress", text: "빅푸드 주문 목록 " + n + "쪽 읽는 중… (상품 " + rows.length + "건)" });
      const v = await cphInPage(tab, cphPgBigList, [n], "빅푸드");
      if (!v.orders.length) { if (n === 1 && v.loginForm) throw Object.assign(new Error("빅푸드 로그인이 풀린 것 같아요. 로그인한 뒤 다시 눌러 주세요."), { login: true }); break; }
      for (const o of v.orders) {
        if (cphStop) break;
        if (o.date < t0) { done = true; continue; }   // 최신순이라 시작일보다 오래되면 이후는 모두 기간 밖
        if (o.date >= t1) continue;
        seen++;
        cphEmit({ type: "cph-progress", text: "빅푸드 주문 상세 읽는 중… (" + seen + "번째 주문 · 상품 " + rows.length + "건)" });
        const d = await cphInPage(tab, cphPgBigDet, [o.href], "빅푸드");
        const cancelled = /취소|반품|환불/.test(o.status);
        const pageRows = d.items.map((x) => { const b = x.name.match(/^\[([^\]]+)\]\s*(.*)$/); return { date: o.date, order: o.id, seller: b ? b[1] : "", name: b ? b[2] : x.name, opt: "", qty: x.qty, unit: x.price, amount: x.amount, status: /취소|반품|환불/.test(x.status) ? x.status : (o.status || x.status), cancel: cancelled || /취소|반품|환불/.test(x.status), img: x.img }; });
        if (!pageRows.length) pageRows.push({ date: o.date, order: o.id, seller: "", name: "(상품 정보를 읽지 못함)", opt: "", qty: null, unit: null, amount: o.amount, status: o.status, cancel: cancelled, img: "" });
        rows = rows.concat(pageRows);
        cphEmit({ type: "cph-rows", rows: pageRows, orders: seen });
        await cphGap();
      }
      if (n === 60) truncated = true;
    }
    rows.sort((x, z) => (z.date || 0) - (x.date || 0));
    await cphEmit({ type: "cph-result", vendor: "bigfood", rows, orders: seen, t0, t1, stopped: cphStop, truncated });
  } catch (e) { await cphEmit({ type: "cph-error", note: String(e && e.message || e).slice(0, 160), login: !!(e && e.login) }); }
  finally { if (tab) chrome.tabs.remove(tab.id).catch(() => {}); cphBusy = false; cphTab = 0; }
}
// ---- 식봄 구매내역: 주문내역 화면이 쓰는 /API/order/list-v2 (JSON)를 로그인된 탭에서 기간을 정해 불러옵니다 (읽기 전용) ----
async function cphPgFs(start, end, idx) {
  try {
    const body = new URLSearchParams({ search_keyword: "", order_status: "ALL", start_index: String(idx), max_result: "50", start, end, template: "desktop" });
    const res = await fetch("/API/order/list-v2", { method: "POST", credentials: "include", headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" }, body });
    if (!res.ok) return { err: res.status };
    const j = JSON.parse(await res.text());
    if (j.rc !== 0 || !j.data) return { err: 401 };
    return { orders: j.data.orders || [], next: Number(j.data.next_index) || 0 };
  } catch (e) { return { err: String(e && e.message || e).slice(0, 60) }; }
}
async function cphFoodspring(m) {
  const t0 = Number(m.t0), t1 = Number(m.t1); let tab = null;
  const p2 = (x) => (x < 10 ? "0" : "") + x, dot = (ms) => { const d = new Date(ms); return d.getFullYear() + "." + p2(d.getMonth() + 1) + "." + p2(d.getDate()); };
  try {
    tab = await cphOpen("foodspring");
    const from = dot(t0), to = dot(Math.min(t1 - 1, Date.now())), seen = new Set(); let rows = [], truncated = false, idx = 0, n = 0;
    for (let guard = 0; guard < 200 && !cphStop; guard++) {
      cphEmit({ type: "cph-progress", text: "식봄 주문 읽는 중… (상품 " + rows.length + "건)" });
      const v = await cphInPage(tab, cphPgFs, [from, to, idx], "식봄");
      const pageRows = [];
      for (const o of v.orders) {
        if (seen.has(o.order_master_id)) continue; seen.add(o.order_master_id); n++;
        const when = Date.parse(String(o.regist_dt || "").replace(" ", "T")), date = isNaN(when) ? null : when;
        if (date !== null && (date < t0 || date >= t1)) continue;
        for (const vd of o.vendor || []) for (const g of vd.goods || []) {
          const qty = Number(g.qty) || 1, unit = Number(g.price) || 0, st = String(g.order_status || "");
          pageRows.push({ date, order: String(o.order_master_code || o.order_master_id), seller: String(g.vendor_name || vd.intro_brand || ""), name: String(g.goods_name || "").replace(/\s+/g, " ").trim(), opt: String(g.goods_info || ""), qty, unit, amount: unit * qty, status: st, cancel: !!(g.cancel || g.is_cancel) || /취소|반품|환불/.test(st), img: String(g.imageUrl || g.image || "") });
        }
      }
      rows = rows.concat(pageRows);
      if (pageRows.length) cphEmit({ type: "cph-rows", rows: pageRows, orders: n });
      if (!v.next || !v.orders.length) break;
      idx = v.next; if (guard === 199) truncated = true;
      await cphGap();
    }
    rows.sort((x, z) => (z.date || 0) - (x.date || 0));
    await cphEmit({ type: "cph-result", vendor: "foodspring", rows, orders: n, t0, t1, stopped: cphStop, truncated });
  } catch (e) { await cphEmit({ type: "cph-error", note: String(e && e.message || e).slice(0, 160), login: !!(e && e.login) }); }
  finally { if (tab) chrome.tabs.remove(tab.id).catch(() => {}); cphBusy = false; cphTab = 0; }
}
// 네이버페이 결제내역 (기간·월 지정) — 읽기 전용. 결과만 앱으로 돌려줍니다.
async function cphNaver(m) {
  const t0 = Number(m.t0), t1 = Number(m.t1);
  let tab = null;
  try {
    cphEmit({ type: "cph-progress", text: "네이버페이 결제내역 창을 여는 중…" });
    tab = await chrome.tabs.create({ url: "https://pay.naver.com/pc/history", active: false });
    await waitComplete(tab.id, 30000); await sleep(3000);
    await cphLogin(tab, "naver");
    const page = async (n) => {
      for (let tries = 0; ; tries++) {
        const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [n], func: async (n) => {
          try {
            const u = "https://new-m.pay.naver.com/api/timeline/v2/search?page=" + n + "&requestUrl=" + encodeURIComponent("https://new-m.pay.naver.com/historybenefit/paymenthistory?page=1") + "&from=MOBILE_PAYMENT_HISTORY";
            const res = await fetch(u, { credentials: "include", headers: { Accept: "application/json, text/plain, */*" } });
            if (!res.ok) return { err: res.status };
            return { j: await res.json() };
          } catch (e) { return { err: String(e && e.message || e).slice(0, 60) }; }
        } });
        const v = r && r.result;
        if (v && v.j) return v.j;
        if (v && (v.err === 429 || v.err === 503) && tries < 2) { await sleep(4000 * (tries + 1)); continue; }
        throw new Error("네이버가 응답하지 않았어요" + (v && v.err ? " (" + v.err + ")" : "") + ". 로그인 상태를 확인하고 다시 시도해 주세요.");
      }
    };
    const str = (v) => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());
    const num = (v) => { if (v === null || v === undefined || v === "") return null; const x = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.\-]/g, "")); return isFinite(x) ? x : null; };
    const when = (v) => { if (v === null || v === undefined || v === "") return null; if (typeof v === "number") return v > 1e11 ? v : v * 1000; const t = Date.parse(v); return isNaN(t) ? null : t; };
    const findKey = (v, k, depth) => { if (!v || typeof v !== "object" || depth <= 0) return undefined; if (Object.prototype.hasOwnProperty.call(v, k)) return v[k]; for (const x of Object.keys(v).slice(0, 50)) { const r = findKey(v[x], k, depth - 1); if (r !== undefined) return r; } return undefined; };
    const seen = new Set(); let rows = [], total = 0, truncated = false;
    for (let n = 1; n <= 600 && !cphStop; n++) {
      cphEmit({ type: "cph-progress", text: "네이버페이 " + n + (total ? "/" + total : "") + "쪽 읽는 중… (결제 " + rows.length + "건)" });
      const j = await page(n), items = j && j.result && j.result.items;
      if (!Array.isArray(items)) throw new Error("네이버 응답 모양이 달라요. (확장 업데이트가 필요할 수 있어요)");
      total = Number(findKey(j, "totalPage", 4)) || total;
      if (!items.length) break;
      let fresh = 0, older = 0; const pageRows = [];
      for (const it of items) {
        const id = str((it || {})._id), d = when(it.date);
        if (d !== null && d < t0) older++;
        if (!id || seen.has(id)) continue;
        seen.add(id); fresh++;
        if (d !== null && (d < t0 || d >= t1)) continue;
        const p = it.product || {}, a = it.additionalData || {}, st = it.status || {}, label = str(st.text || st.name);
        let price = num(p.price); if (price === null) price = num(a.orderAmount);
        pageRows.push({ date: d, order: id, seller: str(it.merchantName), name: str(p.name), opt: "", qty: null, unit: null, amount: price, status: label, cancel: /취소|반품|환불|CANCEL|RETURN|REFUND/i.test(label + " " + str(st.name)), img: str(p.imgUrl) });
      }
      rows = rows.concat(pageRows);
      if (pageRows.length) cphEmit({ type: "cph-rows", rows: pageRows, orders: rows.length });
      if (!fresh || older === items.length) break;
      if (total && n >= total) break;
      if (n === 600) truncated = true;
      await cphGap();
    }
    rows.sort((a, b) => (b.date || 0) - (a.date || 0));
    await cphEmit({ type: "cph-result", vendor: "naver", rows, orders: rows.length, t0, t1, stopped: cphStop, truncated });
  } catch (e) { await cphEmit({ type: "cph-error", note: String(e && e.message || e).slice(0, 160), login: !!(e && e.login) }); }
  finally { if (tab) chrome.tabs.remove(tab.id).catch(() => {}); cphBusy = false; cphTab = 0; }
}
// 주문내역 창이 "다 로드될 때까지" 기다리지 않고, 쓸 수 있게 되는 즉시(문서 준비 + 쿠팡은 보안 토큰) 다음으로 넘어갑니다.
// 읽는 간격: "응답이 온 뒤 더 쉬는" 방식이 아니라 요청을 시작한 시점부터 재서 일정하게 맞춥니다. 처음엔 빠르게, 응답이 1.5초 넘게 느려지면 천천히.
let cphMark = 0, cphQuick = true;
async function cphGap() {
  const now = Date.now(), took = now - cphMark;
  if (cphMark && took > 1500) cphQuick = false;
  const want = cphQuick ? 150 + Math.random() * 150 : 350 + Math.random() * 250, w = cphMark ? Math.max(0, want - took) : 0;
  if (w) await sleep(w);
  cphMark = Date.now();
}
async function cphReady(tabId, ms, needCsrf) {
  const t0 = Date.now(); let seenInteractive = 0;
  while (Date.now() - t0 < ms && !cphStop) {
    try {
      const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: () => ({ rs: document.readyState, url: location.href, csrf: !!document.querySelector('meta[name="csrf-token"]') }) });
      const v = r && r.result;
      if (v) {
        if (/login|signin|sign-in|member/i.test(v.url)) { await sleep(300); return; }   // 로그인 화면이면 곧바로 로그인 안내로
        if (v.rs !== "loading") { seenInteractive = seenInteractive || Date.now(); if (!needCsrf || v.csrf || Date.now() - seenInteractive > 6000) return; }
      }
    } catch (e) {}
    await sleep(250);
  }
}
async function cphRun(m, sender) {
  if (cphBusy) { if (sender && sender.tab) chrome.tabs.sendMessage(sender.tab.id, { pcb: { type: "cph-error", note: "다른 탭에서 이미 가져오는 중이에요. 끝난 뒤에 눌러 주세요.", run: m.run || "" } }).catch(() => {}); return; }
  cphTab = sender && sender.tab ? sender.tab.id : 0; cphRunId = String(m.run || "");
  const t0 = Number(m.t0), t1 = Number(m.t1);
  if (!isFinite(t0) || !isFinite(t1) || t1 <= t0) return cphEmit({ type: "cph-error", note: "날짜가 올바르지 않아요." });
  cphBusy = true; cphStop = false; cphMark = 0; cphQuick = true;
  if (m.vendor === "naver") return cphNaver(m);
  if (m.vendor === "gmarket") return cphGmarket(m);
  if (m.vendor === "st11") return cphSt11(m);
  if (m.vendor === "bigfood") return cphBigfood(m);
  if (m.vendor === "foodspring") return cphFoodspring(m);
  let tab = null;
  try {
    cphEmit({ type: "cph-progress", text: "쿠팡 주문내역 창을 여는 중…" });
    tab = await chrome.tabs.create({ url: ORDER_URL.coupang, active: false });
    await cphReady(tab.id, 30000, true);
    await cphLogin(tab, "coupang");
    const page = async (y, i) => {
      for (let tries = 0; ; tries++) {
        const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [y, i], func: async (y, i) => {
          try {
            const mt = document.querySelector('meta[name="csrf-token"]'), h = { Accept: "application/json, text/plain, */*" }, v = mt && mt.getAttribute("content"); if (v) h["csrf-token"] = v;
            const res = await fetch("/ssr/api/myorders/model/page?requestYear=" + y + "&pageIndex=" + i + "&size=5", { credentials: "include", headers: h });
            if (!res.ok) return { err: res.status };
            const t = await res.text(), safe = t.replace(/([:\[,]\s*)(-?[0-9]{16,})(?=\s*[,\]}])/g, '$1"$2"');
            try { return { j: JSON.parse(safe) }; } catch (e) { return { j: JSON.parse(t) }; }
          } catch (e) { return { err: String(e && e.message || e).slice(0, 60) }; }
        } });
        const v = r && r.result;
        if (v && v.j) return v.j;
        if (v && (v.err === 429 || v.err === 503) && tries < 2) { await sleep(4000 * (tries + 1)); continue; }
        throw new Error("쿠팡이 응답하지 않았어요" + (v && v.err ? " (" + v.err + ")" : "") + ". 잠시 뒤 다시 시도해 주세요.");
      }
    };
    const y0 = new Date(t0).getFullYear(), y1 = new Date(t1 - 1).getFullYear();
    const seen = new Set(); let rows = [], orders = 0, truncated = false;
    for (let y = y1; y >= y0 && !cphStop; y--) {
      let i = 0;
      for (let turn = 0; turn < 400 && !cphStop; turn++) {
        cphEmit({ type: "cph-progress", text: y + "년 " + (turn + 1) + "쪽 읽는 중… (주문 " + orders + "건)" });
        const j = await page(y, i), list = j && j.orderList;
        if (!Array.isArray(list)) throw new Error("쿠팡 응답 모양이 달라요. (확장 업데이트가 필요할 수 있어요)");
        let fresh = 0, newest = Infinity, oldest = Infinity; const pageRows = [];
        for (const o of list) {
          const id = String((o || {}).orderId || ""); if (!id || seen.has(id)) continue;
          seen.add(id); fresh++;
          const rs = cphRows(o), d = rs[0] && rs[0].date;
          if (d !== null && d !== undefined) { oldest = Math.min(oldest, d); newest = Math.min(newest, d); }
          if (d !== null && (d < t0 || d >= t1)) continue;
          orders++; rows = rows.concat(rs); pageRows.push(...rs);
        }
        if (pageRows.length) cphEmit({ type: "cph-rows", rows: pageRows, orders });   // 읽는 즉시 화면에 보여 주기 위해 쪽마다 보냄
        if (!list.length || !fresh) break;
        if (j.hasNext === false && list.length < 5) break;
        if (oldest !== Infinity && oldest < t0) break;   // 이 쪽의 주문이 이미 시작일보다 옛것이면 더 읽을 필요 없음(최신순)
        i = typeof j.nextPageIndex === "number" && j.nextPageIndex > i ? j.nextPageIndex : i + 1;
        if (turn === 399) truncated = true;
        await cphGap();
      }
    }
    rows.sort((a, b) => (b.date || 0) - (a.date || 0));
    await cphEmit({ type: "cph-result", vendor: "coupang", rows, orders, t0, t1, stopped: cphStop, truncated });
  } catch (e) { await cphEmit({ type: "cph-error", note: String(e && e.message || e).slice(0, 160), login: !!(e && e.login) }); }
  finally { if (tab) chrome.tabs.remove(tab.id).catch(() => {}); cphBusy = false; cphTab = 0; }
}
chrome.runtime.onMessage.addListener((m, sender) => {
  if (m.type === "link-info") { linkInfo(m, sender); return; }
  if (m.type === "img-fetch") imgFetch(m, sender);
  if (m.type === "guard-on") guardSet(sender, m.kind, true);
  if (m.type === "guard-off") guardSet(sender, m.kind, false);
  if (m.type === "chatwin-check") chatWinCheck(sender);
  if (m.type === "raise-chat") raiseChat(sender);
  if (m.type === "gm-stash") chrome.storage.local.set({ gmPending: { n: m.n, t: m.t, s: m.s ? 1 : 0, at: Date.now() } });
  if (m.type === "price-start") pollPrices();
  if (m.type === "order-start") pollOrders();
  if (m.type === "cph-start") cphRun(m, sender);
  if (m.type === "cph-stop" && (!cphTab || (sender && sender.tab && sender.tab.id === cphTab))) cphStop = true;
  if (m.type === "price-stop") chrome.storage.local.set({ stop: true });
  if (m.type === "session") setS({ access: m.access, refresh: m.refresh, exp: m.exp || 0 }).then(() => paintBadge());
  if (m.type === "fg-photos") fgPhotos();
  if (m.type === "cart-start") pollAndRun();
  if (m.type === "cart-stop") chrome.storage.local.set({ stop: true });
  if (m.type === "reload-ext") setTimeout(() => chrome.runtime.reload(), 300); // 앱이 새 버전을 감지하면 확장 프로그램을 스스로 다시 불러옵니다
});
// 30초마다 서버를 확인합니다 (폰에서 만든 작업도 이어받기 위해)
function setAlarm() { chrome.alarms.create("poll", { periodInMinutes: 0.5, delayInMinutes: 0.1 }); }
chrome.runtime.onInstalled.addListener(() => { setAlarm(); fastLoop(); paintBadge(); chrome.storage.local.set({ cooldownUntil: 0 }); });   // 새 버전을 불러오면 쉬는 시간도 풀려 바로 이어서 담습니다
chrome.runtime.onStartup.addListener(() => { setAlarm(); fastLoop(); paintBadge(); });
chrome.storage.onChanged.addListener((c) => { if (c.profileName) paintBadge(); });
paintBadge();
// 💓 "나 살아 있어요": 30초마다 이 매장 DB에 마지막 응답 시각을 남김 → 앱이 맥미니 크롬이 멈췄는지 알려 줌
async function beat() {
  try {
    const uid = await myUid(); if (!uid) return;
    const prof = String((await chrome.storage.local.get("profileName")).profileName || "").slice(0, 12);
    await api("/rest/v1/ext_heartbeat?on_conflict=user_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: uid, seen_at: new Date().toISOString(), ver: chrome.runtime.getManifest().version, profile: prof }) });
  } catch (e) {}
}
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "poll") fastLoop(); if (a.name === "poll") beat(); if (a.name === "poll") pollAndRun().then(() => pollPrices()).then(() => pollOrders()).then(() => maybeAutoScan()).then(() => coupangAutoSync()).catch(() => {}); });
