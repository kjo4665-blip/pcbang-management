const SB = "https://edtkhjtqgrkkgvrnewsg.supabase.co";
const KEY = "sb_publishable__dd7LnlZZ9ftkDoJjpbSUw_gOXcKaCX";
const APP = "https://kjo4665-blip.github.io/pcbang-management/*";
let running = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hms = () => new Date().toLocaleTimeString("ko-KR", { hour12: false });

// ---- 로그인 정보(재고 앱을 열 때마다 앱이 보내 줌) ----
const getS = async () => (await chrome.storage.local.get("sess")).sess || null;
const setS = (sess) => chrome.storage.local.set({ sess });
async function refreshTok(S) {
  const r = await fetch(SB + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: S.refresh }) });
  if (!r.ok) { chrome.action.setBadgeText({ text: "!" }); throw new Error("NEEDLOGIN"); }
  const j = await r.json(); const n = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  await setS(n); chrome.action.setBadgeText({ text: "" }); return n;
}
async function api(path, opt = {}, retry = true) {
  let S = await getS(); if (!S) throw new Error("NOSESSION");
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

async function doJob(j, L) {
  L("상품 페이지 여는 중");
  const t0 = Date.now();
  const tab = await chrome.tabs.create({ url: j.link, active: false });
  try {
    const timedOut = await waitComplete(tab.id, 30000);
    if (timedOut) L("지연: 페이지가 30초 넘게 로딩 중 (계속 진행)");
    else if (Date.now() - t0 > 12000) L(`지연: 페이지 로딩 ${Math.round((Date.now() - t0) / 1000)}초`);
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: "MAIN", func: () => { window.__pcb = []; window.alert = (m) => { window.__pcb.push(String(m)); }; window.confirm = (m) => { window.__pcb.push(String(m)); return true; }; } });
    let res = null;
    for (let i = 0; i < 8 && !res; i++) { try { res = await chrome.tabs.sendMessage(tab.id, { type: "add", qty: j.qty }); } catch (e) { if (i === 3) L("지연: 페이지 스크립트 응답 대기 중"); await sleep(1000); } }
    if (!res) { L("실패: 페이지가 응답하지 않음 (로그인/차단 페이지일 수 있음)"); return { status: "failed", note: "페이지가 응답하지 않음" }; }
    let al = "";
    try { al = ((await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: "MAIN", func: () => window.__pcb || [] }))[0].result || []).join(" | "); } catch (e) {}
    if (al) L("사이트 안내창: " + al.slice(0, 80));
    if (res.status === "clicked") {
      if (/품절/.test(al)) res = { status: "soldout", note: "품절" };
      else if (/로그인/.test(al)) res = { status: "failed", note: "로그인 필요" };
      else if (/담[겼았기]|추가/.test(al)) res = { status: "added", note: "" };
      else res = { status: "failed", note: "담김 확인 못함" };
    }
    L((res.status === "added" ? "완료: 담음" : res.status === "soldout" ? "품절 표시" : "실패: ") + (res.note || ""));
    return res;
  } finally { chrome.tabs.remove(tab.id).catch(() => {}); }
}

async function notifyApp(p) {
  chrome.storage.local.set({ last: Object.assign({ at: Date.now() }, p) });
  const tabs = await chrome.tabs.query({ url: APP }).catch(() => []);
  tabs.forEach((t) => chrome.tabs.sendMessage(t.id, { pcb: p }).catch(() => {}));
}

// 서버에 쌓인 '대기' 작업을 하나씩 가져와(선점) 처리합니다. 폰에서 만든 작업도 여기서 처리됩니다.
async function pollAndRun() {
  if (running) return;
  running = true;
  const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  try {
    const old = new Date(Date.now() - 10 * 60000).toISOString();
    await api(`/rest/v1/cart_jobs?status=eq.running&updated_at=lt.${old}`, { method: "PATCH", body: JSON.stringify({ status: "pending", note: "재시도(이전 작업이 멈춤)" }) }).catch(() => {});
    let n = 0, any = false;
    for (;;) {
      if ((await chrome.storage.local.get("stop")).stop) {
        await api(`/rest/v1/cart_jobs?status=eq.pending`, { method: "PATCH", body: JSON.stringify({ status: "skipped", note: "중지됨" }) }).catch(() => {});
        await chrome.storage.local.set({ stop: false }); break;
      }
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
        const dup = j.product_id ? await api(`/rest/v1/cart_jobs?status=eq.added&updated_at=gte.${since}&product_id=eq.${j.product_id}&id=neq.${j.id}&select=id&limit=1`) : [];
        if (dup.length) { L("최근 24시간 안에 이미 담아서 건너뜀"); r = { status: "skipped", note: "최근 24시간 내 이미 담음" }; }
        else r = await doJob(j, L);
      } catch (e) { L("오류: " + String(e.message || e).slice(0, 100)); r = { status: "failed", note: String(e.message || e).slice(0, 80) }; }
      await patch(j.id, { status: r.status, note: r.note || "", log: lines.join("\n") });
      await notifyApp({ type: "progress", name: j.product_name, n });
      await sleep(2000 + Math.random() * 2500);
    }
    if (any) await notifyApp({ type: "done" });
  } catch (e) {
    if (!["NOSESSION", "NEEDLOGIN"].includes(String(e.message))) notifyApp({ type: "error", note: String(e.message || e).slice(0, 100) });
    else if (e.message === "NEEDLOGIN") notifyApp({ type: "error", note: "로그인이 만료되었습니다. PC에서 재고 앱을 한 번 열어 주세요." });
  } finally { clearInterval(keep); running = false; }
}

chrome.runtime.onMessage.addListener((m) => {
  if (m.type === "session") setS({ access: m.access, refresh: m.refresh, exp: m.exp || 0 }).then(() => chrome.action.setBadgeText({ text: "" }));
  if (m.type === "cart-start") pollAndRun();
  if (m.type === "cart-stop") chrome.storage.local.set({ stop: true });
});
// 30초마다 서버를 확인합니다 (폰에서 만든 작업도 이어받기 위해)
function setAlarm() { chrome.alarms.create("poll", { periodInMinutes: 0.5, delayInMinutes: 0.1 }); }
chrome.runtime.onInstalled.addListener(setAlarm);
chrome.runtime.onStartup.addListener(setAlarm);
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "poll") pollAndRun().catch(() => {}); });
