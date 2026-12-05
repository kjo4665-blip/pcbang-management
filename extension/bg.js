const SB = "https://edtkhjtqgrkkgvrnewsg.supabase.co";
const KEY = "sb_publishable__dd7LnlZZ9ftkDoJjpbSUw_gOXcKaCX";
let S = { access: "", refresh: "" };
let running = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function refreshTok() {
  const r = await fetch(SB + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: S.refresh }) });
  if (!r.ok) throw new Error("로그인이 만료되었습니다. 재고 앱에서 다시 시작해 주세요.");
  const j = await r.json(); S = { access: j.access_token, refresh: j.refresh_token };
}
async function api(path, opt = {}, retry = true) {
  const r = await fetch(SB + path, Object.assign({}, opt, { headers: Object.assign({ apikey: KEY, Authorization: "Bearer " + S.access, "Content-Type": "application/json" }, opt.headers || {}) }));
  if (r.status === 401 && retry) { await refreshTok(); return api(path, opt, false); }
  if (!r.ok) throw new Error(await r.text());
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const patch = (id, o) => api(`/rest/v1/cart_jobs?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(Object.assign({ updated_at: new Date().toISOString() }, o)) });

function waitComplete(tabId, ms) {
  return new Promise((res) => {
    const t = setTimeout(done, ms);
    function done() { clearTimeout(t); chrome.tabs.onUpdated.removeListener(on); res(); }
    function on(id, info) { if (id === tabId && info.status === "complete") done(); }
    chrome.tabs.onUpdated.addListener(on);
    chrome.tabs.get(tabId).then((tb) => { if (tb.status === "complete") done(); }).catch(() => {});
  });
}

async function doJob(j) {
  const tab = await chrome.tabs.create({ url: j.link, active: false });
  try {
    await waitComplete(tab.id, 30000);
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: "MAIN", func: () => { window.__pcb = []; window.alert = (m) => { window.__pcb.push(String(m)); }; window.confirm = (m) => { window.__pcb.push(String(m)); return true; }; } });
    let res = null;
    for (let i = 0; i < 8 && !res; i++) { try { res = await chrome.tabs.sendMessage(tab.id, { type: "add", qty: j.qty }); } catch (e) { await sleep(1000); } }
    if (!res) return { status: "failed", note: "페이지가 응답하지 않음" };
    let al = "";
    try { al = ((await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: "MAIN", func: () => window.__pcb || [] }))[0].result || []).join(" | "); } catch (e) {}
    if (res.status === "clicked") {
      if (/품절/.test(al)) return { status: "soldout", note: al.slice(0, 80) };
      if (/로그인/.test(al)) return { status: "failed", note: "로그인 필요" };
      if (/담[겼았기]|추가/.test(al)) return { status: "added", note: al.slice(0, 80) };
      return { status: "failed", note: "담김 확인 못함" + (al ? " (" + al.slice(0, 60) + ")" : "") };
    }
    return res;
  } finally { chrome.tabs.remove(tab.id).catch(() => {}); }
}

async function run(msg, appTabId) {
  if (running) return;
  running = true;
  const say = (p) => { if (appTabId) chrome.tabs.sendMessage(appTabId, { pcb: p }).catch(() => {}); chrome.storage.local.set({ last: Object.assign({ at: Date.now() }, p) }); };
  const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  try {
    await chrome.storage.local.set({ stop: false });
    S = { access: msg.access, refresh: msg.refresh };
    const jobs = await api(`/rest/v1/cart_jobs?batch_id=eq.${msg.batch}&status=eq.pending&order=created_at`);
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const ids = jobs.map((j) => j.product_id).filter(Boolean);
    const recent = ids.length ? await api(`/rest/v1/cart_jobs?status=eq.added&updated_at=gte.${since}&product_id=in.(${ids.join(",")})&select=product_id`) : [];
    const recentSet = new Set(recent.map((r) => r.product_id));
    let n = 0;
    for (const j of jobs) {
      n++;
      if ((await chrome.storage.local.get("stop")).stop) { await patch(j.id, { status: "skipped", note: "중지됨" }); continue; }
      if (recentSet.has(j.product_id)) { await patch(j.id, { status: "skipped", note: "최근 24시간 내 이미 담음" }); say({ type: "progress", n, total: jobs.length, name: j.product_name }); continue; }
      say({ type: "progress", n, total: jobs.length, name: j.product_name, doing: true });
      let r;
      try { r = await doJob(j); } catch (e) { r = { status: "failed", note: String(e.message || e).slice(0, 80) }; }
      await patch(j.id, { status: r.status, note: r.note || "" });
      say({ type: "progress", n, total: jobs.length, name: j.product_name });
      await sleep(2000 + Math.random() * 2500);
    }
    say({ type: "done", total: jobs.length });
  } catch (e) { say({ type: "error", note: String(e.message || e) }); }
  finally { clearInterval(keep); running = false; }
}

chrome.runtime.onMessage.addListener((m, sender) => {
  if (m.type === "cart-start") run(m, sender.tab && sender.tab.id);
  if (m.type === "cart-stop") chrome.storage.local.set({ stop: true });
});
