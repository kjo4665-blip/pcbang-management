// PC ↔ 폰 채팅: 같은 계정으로 로그인한 기기끼리 실시간으로 글·링크·사진을 주고받습니다 (Supabase Realtime)
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sb = () => Store.client();
  const isChatWin = new URLSearchParams(location.search).get("chatwin") === "1";
  if (isChatWin) document.documentElement.classList.add("chatwin");
  const DEVICE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ? "📱 폰" : "💻 PC";
  const sentIds = new Set(), seen = new Set(), urlCache = new Map();
  let uid = null, started = false, lastAt = null, unread = 0, myEndpoint = "", pendingImg = null;
  const box = () => $("#chat-box"), listEl = () => $("#chat-list");

  const linkify = (t) => esc(t).replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`).replace(/\n/g, "<br>");
  const hm = (d) => new Date(d).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
  const dayKey = (d) => new Date(d).toLocaleDateString("sv-SE");
  const dayLabel = (d) => new Date(d).toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" });

  async function imgUrl(path) {
    if (urlCache.has(path)) return urlCache.get(path);
    const { data } = await sb().storage.from("chat").createSignedUrl(path, 3600);
    const u = data ? data.signedUrl : ""; urlCache.set(path, u); return u;
  }
  // 표시용 이름·아이콘 (저장된 값은 그대로 두고 화면에서만 바꿔 보여줍니다)
  const names = { pc: "까치산 레벨업PC", phone: "관리자" }; // 이름은 언제든 ✎ 이름 바꾸기로 변경 (서버에 저장되어 PC·폰에 같이 적용)
  const who = (d) => (String(d || "").startsWith("💻") ? { name: names.pc, ic: '<i class="lv-ic">LV</i>' } : { name: names.phone, ic: '<i class="ph-ic">📱</i>' });
  async function loadNames() {
    const { data } = await sb().from("chat_settings").select("pc_name,phone_name").maybeSingle();
    if (data) { names.pc = data.pc_name || names.pc; names.phone = data.phone_name || names.phone; }
    document.querySelectorAll(".cm").forEach((el) => { const w = who(el.dataset.dev); const f = el.querySelector(".cm-from"); if (f) f.innerHTML = `${w.ic}<span>${esc(w.name)}</span>`; });
  }
  async function renameDevices() {
    const a = prompt("💻 PC 이름 (채팅에 표시됩니다)", names.pc); if (a === null) return;
    const b = prompt("📱 폰 이름 (채팅에 표시됩니다)", names.phone); if (b === null) return;
    names.pc = a.trim() || names.pc; names.phone = b.trim() || names.phone;
    const { error } = await sb().from("chat_settings").upsert({ user_id: uid, pc_name: names.pc, phone_name: names.phone, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) alert("이름을 저장하지 못했습니다: " + error.message);
    loadNames();
  }
  function bubble(m) {
    const mine = m.device === DEVICE;
    const el = document.createElement("div");
    el.className = "cm " + (mine ? "me" : "other"); el.dataset.id = m.id; el.dataset.dev = m.device || ""; el.dataset.day = dayKey(m.created_at);
    el.innerHTML = `<div class="cm-from">${who(m.device).ic}<span>${esc(who(m.device).name)}</span></div><div class="cm-b">${m.image_path ? `<img class="cm-img" alt="사진" />` : ""}${m.body ? `<div class="cm-t">${linkify(m.body)}</div>` : ""}</div><div class="cm-meta"><span>${hm(m.created_at)}</span><button class="cm-del" title="삭제" data-del="${m.id}">삭제</button></div>`;
    if (m.image_path) imgUrl(m.image_path).then((u) => { const im = $(".cm-img", el); if (im && u) { im.src = u; im.addEventListener("click", () => window.open(u, "_blank")); im.addEventListener("load", scrollEnd, { once: true }); } });
    return el;
  }
  function scrollEnd() { const l = listEl(); if (l) l.scrollTop = l.scrollHeight; }
  function nearEnd() { const l = listEl(); return !l || l.scrollHeight - l.scrollTop - l.clientHeight < 140; }
  function add(m, opts) {
    if (seen.has(m.id)) return; seen.add(m.id);
    const l = listEl(); if (!l) return;
    const empty = $(".chat-empty", l); if (empty) empty.remove();
    const stick = nearEnd() || (opts && opts.initial);
    const last = l.lastElementChild;
    if (!last || last.dataset.day !== dayKey(m.created_at)) { const s = document.createElement("div"); s.className = "cm-day"; s.dataset.day = dayKey(m.created_at); s.textContent = dayLabel(m.created_at); l.appendChild(s); }
    l.appendChild(bubble(m)); lastAt = m.created_at;
    if (stick) scrollEnd();
  }
  const chatVisible = () => document.visibilityState === "visible" && (isChatWin || ($("#view-chat") && $("#view-chat").classList.contains("is-active")) || !$("#chat-panel").hidden);
  function badge() {
    const b = $("#chat-badge"), t = $('.tab[data-tab="chat"] .tb'), n = unread > 0 ? (unread > 99 ? "99+" : String(unread)) : "";
    [b, t].forEach((e) => { if (e) { e.textContent = n; e.hidden = !n; } });
    document.title = (unread ? `(${unread}) ` : "") + document.title.replace(/^\(\d+\)\s*/, "");
  }
  function beep() { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.setValueAtTime(.15, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + .25); o.start(); o.stop(a.currentTime + .25); } catch (e) {} }
  function onIncoming(m) {
    const wasSeen = seen.has(m.id);
    add(m);
    if (wasSeen || m.device === DEVICE || sentIds.has(m.id)) return;
    if (chatVisible()) { beep(); } else { unread++; badge(); }
  }
  function markRead() { unread = 0; badge(); }

  async function load() {
    const { data, error } = await sb().from("chat_messages").select("*").order("created_at", { ascending: false }).limit(200);
    if (error) { const l = listEl(); if (l) l.innerHTML = `<div class="chat-empty">채팅을 불러오지 못했습니다: ${esc(error.message)}</div>`; return; }
    const l = listEl(); l.innerHTML = ""; seen.clear();
    (data || []).reverse().forEach((m) => add(m, { initial: true }));
    if (!(data || []).length) l.innerHTML = `<div class="chat-empty">아직 대화가 없습니다.<br>아래에 글을 쓰면 PC와 폰에 같이 나타납니다.</div>`;
    scrollEnd();
  }
  async function catchUp() {
    loadNames();
    if (!lastAt) return load();
    const { data } = await sb().from("chat_messages").select("*").gt("created_at", lastAt).order("created_at");
    (data || []).forEach(onIncoming);
  }
  function subscribe() {
    sb().channel("chat-" + uid).on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages", filter: "user_id=eq." + uid }, (p) => onIncoming(p.new))
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat_messages" }, (p) => { const id = p.old && p.old.id; if (!id) return; const el = $(`.cm[data-id="${id}"]`, listEl()); if (el) el.remove(); })
      .subscribe();
  }

  async function resizeImage(file) {
    const bmp = await createImageBitmap(file), max = 1280, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
  }
  function setPending(f) {
    pendingImg = f; const pv = $("#chat-pv");
    if (!f) { pv.hidden = true; pv.innerHTML = ""; return; }
    pv.hidden = false; pv.innerHTML = `<img src="${URL.createObjectURL(f)}" alt="" /><button class="btn small" id="chat-pv-x">✕ 빼기</button>`;
    $("#chat-pv-x").addEventListener("click", () => setPending(null));
  }
  async function send() {
    const inp = $("#chat-input"), text = inp.value.trim();
    if (!text && !pendingImg) return;
    const btn = $("#chat-send"); btn.disabled = true;
    try {
      let image_path = null;
      if (pendingImg) {
        const blob = await resizeImage(pendingImg);
        image_path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error: ue } = await sb().storage.from("chat").upload(image_path, blob, { contentType: "image/jpeg" });
        if (ue) throw ue;
      }
      const { data, error } = await sb().from("chat_messages").insert({ user_id: uid, device: DEVICE, body: text, image_path }).select().single();
      if (error) throw error;
      sentIds.add(data.id); inp.value = ""; inp.style.height = ""; setPending(null);
      add(data, { initial: true }); scrollEnd();
      pushOther(data);
    } catch (e) { alert("보내지 못했습니다: " + (e.message || e)); }
    btn.disabled = false; inp.focus();
  }
  async function pushOther(m) {
    try {
      if (!myEndpoint) { const reg = await navigator.serviceWorker.ready; const s = await reg.pushManager.getSubscription(); myEndpoint = s ? s.endpoint : ""; }
      await sb().functions.invoke("send-push", { body: { msgs: [{ key: "chat:" + m.id, title: "💬 " + who(m.device).name + " 메시지", body: m.body || "📷 사진을 보냈습니다", url: "#chat" }], exclude_endpoint: myEndpoint } });
    } catch (e) {}
  }

  function wire() {
    const inp = $("#chat-input");
    document.querySelectorAll("[data-chat-rename]").forEach((b) => b.addEventListener("click", renameDevices));
    $("#chat-send").addEventListener("click", send);
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
    inp.addEventListener("input", () => { inp.style.height = "auto"; inp.style.height = Math.min(inp.scrollHeight, 120) + "px"; });
    inp.addEventListener("paste", (e) => { const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); setPending(f); } });
    $("#chat-file").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) setPending(f); e.target.value = ""; });
    $("#chat-attach").addEventListener("click", () => $("#chat-file").click());
    listEl().addEventListener("click", async (e) => {
      const b = e.target.closest("[data-del]"); if (!b) return;
      if (!confirm("이 메시지를 지울까요? (PC와 폰 모두에서 지워집니다)")) return;
      const { error } = await sb().from("chat_messages").delete().eq("id", b.dataset.del);
      if (!error) { const el = b.closest(".cm"); if (el) el.remove(); }
    });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && started) { catchUp(); if (chatVisible()) markRead(); } });
    window.addEventListener("online", () => started && catchUp());
    setInterval(() => { if (started && document.visibilityState === "visible") catchUp(); }, 30000);
    // 채팅 말풍선 · 별도 창
    const panel = $("#chat-panel");
    const openPanel = () => { panel.hidden = false; $("#chat-panel-body").appendChild(box()); markRead(); scrollEnd(); inp.focus(); };
    const closePanel = () => { panel.hidden = true; const v = $("#view-chat"); if (v) v.appendChild(box()); };
    $("#chat-fab").addEventListener("click", () => (panel.hidden ? openPanel() : closePanel()));
    $("#chat-panel-x").addEventListener("click", closePanel);
    document.querySelectorAll("[data-chat-win]").forEach((b) => b.addEventListener("click", () => { window.open(location.pathname + "?chatwin=1#chat", "pcbchat", "width=400,height=680,menubar=no,toolbar=no,location=no"); if (!panel.hidden) closePanel(); }));
    document.addEventListener("click", (e) => { if (e.target.closest('.tab[data-tab="chat"]')) setTimeout(() => { const v = $("#view-chat"); if (v && !panel.hidden) closePanel(); markRead(); scrollEnd(); }, 0); });
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.type === "go" && e.data.hash === "#chat") { const t = $('.tab[data-tab="chat"]'); if (t) t.click(); } });
    if (isChatWin) { document.body.classList.add("chatwin"); const t = $('.tab[data-tab="chat"]'); if (t) t.click(); }
  }

  async function start() {
    if (started) return; const s = await Store.session(); if (!s) return;
    uid = s.user.id; started = true; wire(); await load(); await loadNames(); subscribe();
    $("#chat-fab").hidden = isChatWin;
  }
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); start(); };
  window.ChatModule = { markRead };
})();
