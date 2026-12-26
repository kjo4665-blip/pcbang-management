// PC ↔ 폰 채팅: 같은 계정으로 로그인한 기기끼리 실시간으로 글·링크·사진을 주고받습니다 (Supabase Realtime)
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = window.Common.esc;
  const sb = () => Store.client();
  const isChatWin = new URLSearchParams(location.search).get("chatwin") === "1";
  if (isChatWin) document.documentElement.classList.add("chatwin");
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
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
  // 보내는 사람 이름: 직원 로그인 이름 → (카운터 PC면) 지금 출근 중인 사람 중 가장 최근 출근자 → 없으면 빈칸("카운터"로 표시)
  async function senderName() {
    const st = window.Staff && window.Staff.name;
    if (st && st !== "관리자") return st;
    if (myCounter) { try { const on = await window.Common.clockedIn(); if (on && on[0]) return on[0]; } catch (e) {} }
    return myCounter ? (st || "") : "사장님";   // 카운터가 아닌 곳(내 PC·폰)에서 사장 아이디로 쓴 글은 늘 "사장님"
  }
  let myCounter = false;   // 이 화면이 매장 카운터(고정 IP)인지 — 서버가 판단
  const isMine = (m) => m.device === DEVICE && !!m.from_counter === myCounter;
  const storeBase = () => String(window.StoreName || (window.Team && window.Team.store() && window.Team.store().name) || "").trim();
  const defPc = () => (storeBase() ? storeBase() + " PC" : "까치산 레벨업PC");
  let savedPc = "";
  const names = { pc: "까치산 레벨업PC", phone: "관리자" }; // 이름은 언제든 ✎ 이름 바꾸기로 변경 (서버에 저장되어 PC·폰에 같이 적용)
  const who = (d, sender, ctr) => { if (ctr) return { name: sender && sender !== "카운터" ? "카운터 · " + sender : "카운터", ic: '<i class="lv-ic ctr-ic">카운터</i>' }; const w = String(d || "").startsWith("💻") ? { name: names.pc, ic: '<i class="lv-ic">LV</i>' } : { name: names.phone, ic: '<i class="ph-ic">📱</i>' }; if (sender) w.name = sender; else w.name = "사장님"; return w; };   // 카운터가 아니고 보낸 사람 이름이 없는 글 = 사장님(예전 글 포함)
  let namesOk = false;
  async function loadNames(again) {
    if (again === true && namesOk) return;
    const { data } = await sb().from("chat_settings").select("pc_name,phone_name").maybeSingle();
    namesOk = true;
    if (data) { savedPc = data.pc_name || ""; names.phone = data.phone_name || names.phone; }
    names.pc = savedPc || defPc();
    document.querySelectorAll(".cm").forEach((el) => { const w = who(el.dataset.dev, el.dataset.sender, el.dataset.ctr); const f = el.querySelector(".cm-from"); if (f) f.innerHTML = `${w.ic}<span>${esc(w.name)}</span>`; });
  }
  setTimeout(() => { Promise.resolve().then(loadNames).catch(() => {}); }, 2500); setTimeout(() => { Promise.resolve().then(() => loadNames(true)).catch(() => {}); }, 6000);
  async function renameDevices() {
    const a = prompt("💻 PC 이름 (채팅에 표시됩니다. 비우면 매장 이름으로 자동)", names.pc); if (a === null) return;
    const b = prompt("📱 폰 이름 (채팅에 표시됩니다)", names.phone); if (b === null) return;
    savedPc = a.trim(); names.pc = savedPc || defPc(); names.phone = b.trim() || names.phone;
    const { error } = await sb().from("chat_settings").upsert({ user_id: uid, pc_name: savedPc, phone_name: names.phone, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) alert("이름을 저장하지 못했습니다: " + error.message);
    loadNames();
  }
  const isNotice = (m) => /^(📢|🤖)/.test(String(m.device || ""));
  function bubble(m) {
    const mine = !!m.from_counter;   // 카운터는 오른쪽, 카운터가 아닌 모든 사람(관리자·직원 폰)은 왼쪽 — 보는 사람과 관계없이 고정
    const el = document.createElement("div");
    if (isNotice(m)) {
      el.className = "cm cm-notice"; el.dataset.id = m.id; el.dataset.dev = m.device || ""; el.dataset.day = dayKey(m.created_at);
      const sys = String(m.device || "").startsWith("🤖");
      el.innerHTML = `<div class="cm-nt${sys ? " cm-sys" : ""}${sys && /입고 완료/.test(m.body || "") ? " cm-in" : ""}">${sys ? "🤖 " : "📢 "}${linkify(m.body || "")} <span class="cm-nt-time">${hm(m.created_at)}</span></div>`;
      return el;
    }
    el.className = "cm " + (mine ? "me" : "other"); el.dataset.id = m.id; el.dataset.dev = m.device || ""; el.dataset.sender = m.sender || ""; el.dataset.ctr = m.from_counter ? "1" : ""; el.dataset.day = dayKey(m.created_at);
    el.innerHTML = `<div class="cm-from">${who(m.device, m.sender, m.from_counter).ic}<span>${esc(who(m.device, m.sender, m.from_counter).name)}</span></div><div class="cm-b">${m.image_path ? `<img class="cm-img" alt="사진" />` : ""}${m.body ? `<div class="cm-t">${linkify(m.body)}</div>` : ""}</div><div class="cm-meta"><span>${hm(m.created_at)}</span><button class="cm-del" title="삭제" data-del="${m.id}">삭제</button></div>`;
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
    if (isNotice(m) && myCounter) setTimeout(recheckCutoff, 1500);   // 출근 공지가 오면 카운터 화면을 새 근무자 기준으로 다시 불러옴
    if (wasSeen || isNotice(m) || isMine(m) || sentIds.has(m.id)) return;
    if (!isChatWin && !isMobile && winAlive()) return;   // 별도 채팅창이 열려 있으면 그 창이 소리·알림을 담당
    if (myCounter && !m.from_counter) { counterAlert(m); } else if (!(myCounter && m.from_counter) && !(isChatWin || chatVisible())) chime();
    if (!chatVisible()) { unread++; badge(); }
  }
  function markRead() { unread = 0; badge(); }

  // 카운터 PC는 "가장 최근 출근" 이후의 글만 보여줍니다(근무자가 바뀌면 전 근무자 대화는 화면에서만 숨김 — 기록은 사장님 '전체 기록'에 그대로 남음).
  let cutoff = null;
  async function fetchCutoff() {
    if (!myCounter) return null;
    try { const { data } = await sb().from("attendance").select("at").eq("type", "in").order("at", { ascending: false }).limit(1); return data && data[0] ? data[0].at : null; } catch (e) { return cutoff; }
  }
  async function recheckCutoff() { if (!myCounter || !started) return; const c = await fetchCutoff(); if (c !== cutoff) load(); }
  async function load() {
    cutoff = await fetchCutoff();
    let qy = sb().from("chat_messages").select("*").is("deleted_at", null);
    if (cutoff) qy = qy.gte("created_at", cutoff);
    const { data, error } = await qy.order("created_at", { ascending: false }).limit(200);
    if (error) { const l = listEl(); if (l) l.innerHTML = `<div class="chat-empty">채팅을 불러오지 못했습니다: ${esc(error.message)}</div>`; return; }
    const l = listEl(); l.innerHTML = ""; seen.clear();
    (data || []).reverse().forEach((m) => add(m, { initial: true }));
    if (!(data || []).length) l.innerHTML = `<div class="chat-empty">아직 대화가 없습니다.<br>아래에 글을 쓰면 PC와 폰에 같이 나타납니다.</div>`;
    scrollEnd();
  }
  async function catchUp() {
    if (!namesOk) loadNames();   // 데이터 줄이기: 이름 설정은 한 번 읽었으면 다시 읽지 않음
    if (!lastAt) return load();
    const { data } = await sb().from("chat_messages").select("*").is("deleted_at", null).gt("created_at", lastAt).order("created_at");
    (data || []).forEach(onIncoming);
  }
  function subscribe() {
    sb().channel("chat-" + uid).on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (p) => onIncoming(p.new))   // 매장 데이터 키로 걸러지는 건 DB 권한(RLS)이 처리 — 마스터·사장 계정은 계정 id 와 매장 데이터 키가 달라 예전 필터로는 실시간 메시지가 안 왔음
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_messages" }, (p) => { const m = p.new; if (!m || !m.deleted_at) return; const el = $(`.cm[data-id="${m.id}"]`, listEl()); if (el) el.remove(); })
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
      const { data, error } = await sb().from("chat_messages").insert({ user_id: uid, device: DEVICE, body: text, image_path, sender: await senderName() }).select().single();
      if (error) throw error;
      sentIds.add(data.id); if (typeof data.from_counter === "boolean") myCounter = data.from_counter; inp.value = ""; inp.style.height = ""; setPending(null);
      add(data, { initial: true }); scrollEnd();
      pushOther(data);
    } catch (e) { alert("보내지 못했습니다: " + (e.message || e)); }
    btn.disabled = false; inp.focus();
  }
  // 이 기기의 푸시 구독에 "카운터 PC" 표시를 남겨 둡니다 (카운터가 보낸 글은 카운터 PC들에 푸시하지 않기 위해)
  async function markMySub() {
    try {
      const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (!sub) return;
      myEndpoint = sub.endpoint;
      await sb().from("push_subs").update({ is_counter: myCounter }).eq("endpoint", sub.endpoint);
    } catch (e) {}
  }
  async function pushOther(m) {
    try {
      if (!myEndpoint) { const reg = await navigator.serviceWorker.ready; const s = await reg.pushManager.getSubscription(); myEndpoint = s ? s.endpoint : ""; }
      await sb().functions.invoke("send-push", { body: { msgs: [{ key: "chat:" + m.id, title: "💬 " + who(m.device, m.sender, m.from_counter).name + " 메시지", body: m.body || "📷 사진을 보냈습니다", url: "#chat" }], exclude_endpoint: myEndpoint, from_counter: m.from_counter === true } });
    } catch (e) {}
  }

  function wire() {
    const inp = $("#chat-input");
    document.querySelectorAll("[data-chat-rename]").forEach((b) => b.addEventListener("click", renameDevices));
    $("#chat-send").addEventListener("click", send);
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
    inp.addEventListener("input", () => { inp.style.height = "auto"; inp.style.height = Math.min(inp.scrollHeight, 120) + "px"; });
    inp.addEventListener("paste", (e) => { const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); setPending(f); } });
    $("#chat-file").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) { setPending(f); setTimeout(() => $("#chat-input").focus(), 0); } e.target.value = ""; });
    $("#chat-attach").addEventListener("click", () => $("#chat-file").click());
    $("#chat-cam").addEventListener("click", () => $("#chat-camfile").click());
    $("#chat-camfile").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) { setPending(f); setTimeout(() => $("#chat-input").focus(), 0); } e.target.value = ""; });
    listEl().addEventListener("click", async (e) => {
      const b = e.target.closest("[data-del]"); if (!b) return;
      if (!confirm("이 메시지를 지울까요? (채팅창에서는 사라지지만 '전체 기록'에는 남습니다)")) return;
      const { error } = await sb().from("chat_messages").update({ deleted_at: new Date().toISOString(), deleted_by: (window.Staff && window.Staff.name) || "사장" }).eq("id", b.dataset.del);
      if (!error) { const el = b.closest(".cm"); if (el) el.remove(); }
    });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && started) { catchUp(); if (chatVisible()) markRead(); } });
    window.addEventListener("online", () => started && catchUp());
    setInterval(() => { if (started && document.visibilityState === "visible") catchUp(); }, 90000);   // 데이터 줄이기: 30초 → 90초 (새 글은 실시간 연결로 바로 옴)
    // 채팅 말풍선 · 별도 창
    const panel = $("#chat-panel");
    const openPanel = () => { panel.hidden = false; $("#chat-panel-body").appendChild(box()); markRead(); scrollEnd(); inp.focus(); };
    const closePanel = () => { panel.hidden = true; const v = $("#view-chat"); if (v) v.appendChild(box()); };
    $("#chat-fab").addEventListener("click", () => (panel.hidden ? openPanel() : closePanel()));
    $("#chat-panel-x").addEventListener("click", closePanel);
    document.querySelectorAll("[data-chat-win]").forEach((b) => b.addEventListener("click", () => { window.open(location.pathname + "?chatwin=1#chat", "pcbchat", "width=400,height=680,menubar=no,toolbar=no,location=no"); if (!panel.hidden) closePanel(); }));
    document.addEventListener("click", (e) => { if (e.target.closest('.tab[data-tab="chat"]')) setTimeout(() => { const v = $("#view-chat"); if (v && !panel.hidden) closePanel(); markRead(); scrollEnd(); }, 0); });
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.type === "go" && e.data.hash === "#chat" && !(e.data.store && window.Team && window.Team.store() && window.Team.store().id !== e.data.store)) { const t = $('.tab[data-tab="chat"]'); if (t) t.click(); } });
    if (isChatWin) {
      document.body.classList.add("chatwin"); const t = $('.tab[data-tab="chat"]'); if (t) t.click();
      // 채팅창은 항상 채팅 화면이어야 함: 어떤 이유로 다른 메뉴(홈 등)로 넘어가면 바로 채팅으로 되돌림
      const keep = () => { const cur = document.querySelector(".tab.is-active"), tb = $('.tab[data-tab="chat"]'); if (tb && (!cur || cur.dataset.tab !== "chat") && !document.querySelector("dialog[open]")) tb.click(); };
      setInterval(keep, 2000); document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(keep, 50); }); window.addEventListener("hashchange", () => setTimeout(keep, 50)); window.addEventListener("focus", () => setTimeout(keep, 50));
    }
  }

  // ---------- 항상 별도 창 · 닫기 보호 · 알림음 ----------
  const ALIVE = "pcbang.chatwin.alive", LOCK = "pcbang.chatLock";
  // 채팅창이 켜져 있는지: 창이 작업표시줄로 내려가면 브라우저가 타이머를 느리게 만들어 "신호"가 끊기므로, 창이 살아 있는 동안 잡고 있는 잠금(Web Locks)으로 확인한다. (창을 닫거나 꺼지면 자동으로 풀림)
  const LOCKNAME = "pcb-chatwin"; let lockHeld = false, lockOk = !!(navigator.locks && navigator.locks.query);
  async function pollLock() { if (!lockOk) return; try { const q = await navigator.locks.query(); lockHeld = (q.held || []).some((x) => x.name === LOCKNAME); } catch (e) { lockOk = false; } }
  // 크롬 확장 프로그램이 있으면 "채팅창 주소가 있는 창이 열려 있나"를 직접 확인해 준다 (최소화돼도 창이 있으면 켜져 있는 것)
  let extWin = false, extAt = 0;
  window.addEventListener("message", (e) => { if (e.source === window && e.data && e.data.src === "pcb-ext" && e.data.type === "chatwin") { extWin = !!e.data.alive; extAt = Date.now(); } });
  const askExt = () => { try { window.postMessage({ src: "pcb-app", type: "chatwin-check" }, location.origin); } catch (e) {} };
  if (!isChatWin && !isMobile) { askExt(); setInterval(askExt, 2000); }
  if (!isChatWin && lockOk) { pollLock(); setInterval(pollLock, 2000); }
  function winAlive() { if (lockHeld) return true; if (extWin && Date.now() - extAt < 10000) return true; try { return Date.now() - Number(localStorage.getItem(ALIVE) || 0) < (lockOk ? 6000 : 20000); } catch (e) { return false; } }
  let chatWinRef = null, closeOK = false, actx = null;
  function openChatWin() {
    if (chatWinRef && !chatWinRef.closed) { chatWinRef.focus(); return chatWinRef; }
    const w = window.open("", "pcbchat", "popup=yes,width=430,height=740,left=40,top=40");
    if (!w) return null;
    let fresh = false; try { fresh = w.location.href === "about:blank"; } catch (e) {}
    if (fresh) w.location.href = location.pathname + "?chatwin=1#chat";
    chatWinRef = w; try { w.focus(); localStorage.setItem(LOCK, "1"); localStorage.setItem(ALIVE, String(Date.now())); } catch (e) {}
    return w;
  }
  if (!isChatWin && !isMobile) {
    document.addEventListener("click", (e) => {
      if (!e.target.closest('.tab[data-tab="chat"], #chat-fab')) return;
      const w = openChatWin(); if (w) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  // 소리
  const getCtx = () => actx || (actx = new (window.AudioContext || window.webkitAudioContext)());
  const unlock = () => { try { getCtx().resume(); } catch (e) {} };
  ["pointerdown", "keydown", "touchstart"].forEach((ev) => document.addEventListener(ev, unlock, { passive: true }));
  function chime(say) {
    try {
      const a = getCtx(); if (a.state !== "running") a.resume(); const t = a.currentTime;
      [[880, 0], [1175, 0.17]].forEach(([f, d]) => { const o = a.createOscillator(), g = a.createGain(); o.type = "sine"; o.frequency.value = f; o.connect(g); g.connect(a.destination);
        g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.35, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.4); o.start(t + d); o.stop(t + d + 0.45); });
    } catch (e) {}
    try { setTimeout(() => { const u = new SpeechSynthesisUtterance(say || "메시지가 도착했습니다"); u.lang = "ko-KR"; speechSynthesis.cancel(); speechSynthesis.speak(u); }, 450); } catch (e) {}
  }
  // 카운터 전용 큰 알림: 사장님(집 PC·폰)이 보낸 글이 오면 "사장님 메시지가 도착했습니다" → 확인 안 하면 5분마다 "채팅창을 확인해주세요"
  // 5분 넘게 확인 안 한 상태에서 사장님이 또 보내면 "채팅창을 확인 후 응답해 주세요"
  const MSG_FIRST = "사장님 메시지가 도착했습니다", MSG_REPEAT = "채팅창을 확인해주세요", MSG_AGAIN = "채팅창을 확인 후 응답해 주세요", REPEAT_MS = 300000;
  let alertEl = null, alertTimer = null, flashTimer = null, baseTitle = "", alertSince = 0;
  function stopAlert() { if (alertTimer) clearInterval(alertTimer); if (flashTimer) clearInterval(flashTimer); alertTimer = flashTimer = null; alertSince = 0; if (alertEl) { alertEl.remove(); alertEl = null; } if (baseTitle) { document.title = baseTitle; baseTitle = ""; } try { speechSynthesis.cancel(); } catch (e) {} }
  function counterAlert(m) {
    const txt = m.body ? m.body : (m.image_path ? "(사진)" : "");
    // 카운터가 이 채팅창을 보고 있거나 글을 쓰는 중이면 방해하지 않는다: 짧은 소리만 내고 큰 알림·창 이동·반복은 하지 않음
    if (document.visibilityState === "visible" && (isChatWin || chatVisible())) { if (alertEl) stopAlert(); return; }   // 채팅창이 열려 있으면 소리·알림 없음
    try { window.postMessage({ src: "pcb-app", type: "raise-chat" }, location.origin); } catch (e) {}   // 확장 프로그램이 있으면 최소화된 창을 중앙 맨 앞으로
    if (!alertEl) {
      alertEl = document.createElement("div"); alertEl.className = "ctr-alert";
      alertEl.innerHTML = '<div class="ctr-alert-box"><div class="ctr-alert-ic">🔔</div><div class="ctr-alert-t">사장님 메시지가 도착했습니다.</div><div class="ctr-alert-m"></div><button class="btn primary" id="ctr-alert-ok">확인</button></div>';
      document.body.appendChild(alertEl);
      alertEl.querySelector("#ctr-alert-ok").addEventListener("click", () => { stopAlert(); const t = document.querySelector('.tab[data-tab="chat"]'); if (t) t.click(); });
      alertEl.style.pointerEvents = "none"; alertEl.querySelector(".ctr-alert-box").style.pointerEvents = "auto";   // 알림 뒤쪽 채팅 입력창도 눌러서 글을 쓸 수 있게
      const ci = document.querySelector("#chat-input"); if (ci) { const quiet = () => { ci.removeEventListener("input", quiet); stopAlert(); }; ci.addEventListener("input", quiet); }   // 글을 쓰기 시작하면 확인한 것으로 보고 알림을 끈다
      alertSince = Date.now(); chime(MSG_FIRST); alertTimer = setInterval(() => { if (document.visibilityState === "visible" && (isChatWin || chatVisible())) return; chime(MSG_REPEAT); try { window.postMessage({ src: "pcb-app", type: "raise-chat" }, location.origin); } catch (e) {} }, REPEAT_MS);   // 확인을 안 누르면 5분마다 반복 (카운터가 채팅창을 쓰는 중이면 건너뜀)
      baseTitle = document.title.replace(/^\(\d+\)\s*/, ""); let on = false;
      flashTimer = setInterval(() => { on = !on; document.title = on ? "🔔 사장님 메시지 도착!" : baseTitle; }, 900);
    } else if (alertSince && Date.now() - alertSince >= REPEAT_MS) {
      // 5분 넘게 확인하지 않았는데 사장님이 또 보냄
      chime(MSG_AGAIN); try { window.postMessage({ src: "pcb-app", type: "raise-chat" }, location.origin); } catch (e) {}
      const tt = alertEl.querySelector(".ctr-alert-t"); if (tt) tt.textContent = MSG_AGAIN + ".";
    }
    const mm = alertEl.querySelector(".ctr-alert-m"); mm.textContent = txt.length > 120 ? txt.slice(0, 120) + "…" : txt;
  }
  // 별도 창 안: 상단 바 + 닫기 보호
  function chatWinSetup() {
    const bar = document.createElement("div"); bar.className = "chatwin-bar";
    bar.innerHTML = '<b>💬 채팅</b><span id="chatwin-snd" class="muted"></span><button class="btn small" id="chatwin-x">🔒 닫기</button>';
    document.body.prepend(bar);
    window.__paintChatWinBar = () => { const nm = (window.StoreName || (window.Team && window.Team.store() && window.Team.store().name) || "").trim(); const b = bar.querySelector("b"); if (b) b.textContent = "💬 채팅" + (nm ? " · " + nm : ""); };
    window.__paintChatWinBar(); setTimeout(window.__paintChatWinBar, 1500); setTimeout(window.__paintChatWinBar, 4000);
    const beat = () => { try { localStorage.setItem(ALIVE, String(Date.now())); } catch (e) {} }; beat(); setInterval(beat, 2000);
    // 크롬 확장 프로그램이 있으면 이 창을 지켜 달라고 알림 (X 로 닫히면 확장이 바로 다시 엽니다 — 비밀번호로 끄면 해제)
    const guard = (on) => { try { window.postMessage({ src: "pcb-app", type: on ? "guard-on" : "guard-off", kind: "chat" }, location.origin); } catch (e) {} };
    const guardTick = () => { let lk = false; try { lk = localStorage.getItem(LOCK) === "1"; } catch (e) {} if (lk && !closeOK) guard(true); }; guardTick(); setInterval(guardTick, 20000);
    try { if (navigator.locks) navigator.locks.request(LOCKNAME, () => new Promise(() => {})); } catch (e) {}   // 이 창이 살아 있는 동안 잠금을 쥐고 있음
    setInterval(() => { const on = actx && actx.state === "running"; $("#chatwin-snd").textContent = on ? "" : "🔕 이 창을 한 번 클릭하면 알림음이 켜져요"; }, 800);
    window.addEventListener("beforeunload", (e) => { if (closeOK) return; try { if (localStorage.getItem(LOCK) !== "1") return; } catch (x) {} e.preventDefault(); e.returnValue = ""; });
    window.addEventListener("pagehide", () => { if (closeOK) { try { localStorage.removeItem(ALIVE); localStorage.removeItem(LOCK); } catch (e) {} } });
    const dlg = document.createElement("dialog"); dlg.id = "chat-close-dlg";
    dlg.innerHTML = '<h3>🔒 채팅창은 끌 수 없습니다</h3><p class="muted">채팅창은 항상 켜 두는 창입니다.<br>끄려면 <b>관리자 비밀번호</b>를 입력하세요.</p><input id="chat-close-pw" type="password" placeholder="관리자 비밀번호" autocomplete="off" /><div class="cc-msg" id="chat-close-msg"></div><div class="row"><button class="btn" id="chat-close-no">취소 (계속 켜 두기)</button><button class="btn primary" id="chat-close-ok">비밀번호 확인 · 끄기</button></div>';
    document.body.appendChild(dlg);
    const msg = (t) => ($("#chat-close-msg").textContent = t);
    $("#chatwin-x").addEventListener("click", () => { $("#chat-close-pw").value = ""; msg(""); dlg.showModal(); $("#chat-close-pw").focus(); });
    $("#chat-close-no").addEventListener("click", () => dlg.close());
    const go = async () => {
      const r = window.AdminPw ? await window.AdminPw.check($("#chat-close-pw").value) : "none";
      if (r === "bad") { $("#chat-close-pw").value = ""; return msg("비밀번호가 맞지 않습니다."); }
      if (r === "none" && !confirm("관리자 비밀번호가 아직 정해지지 않았습니다.\n(직원관리 메뉴에서 정할 수 있어요) 그래도 끌까요?")) return;
      closeOK = true; try { window.postMessage({ src: "pcb-app", type: "guard-off", kind: "chat" }, location.origin); } catch (e) {} dlg.close(); try { localStorage.removeItem(LOCK); localStorage.removeItem(ALIVE); } catch (e) {} window.close();
      // 확장 프로그램이 다시 열어 준 창(또는 크롬을 다시 켜서 복원된 창)은 버튼으로 닫을 수 없게 크롬이 막습니다.
      // 그래서 안 닫혔으면 잠금만 풀어 두고 "오른쪽 위 X로 닫으세요"라고 알려 줍니다 (이때 X로 닫으면 다시 열리지 않음). 2분 안에 안 닫으면 다시 잠급니다.
      setTimeout(() => {
        if (window.closed) return;
        const b = document.querySelector(".chatwin-bar"); if (b) { const n = document.createElement("div"); n.className = "chatwin-unlocked"; n.textContent = "🔓 잠금을 풀었어요. 창 오른쪽 위 ✕ 를 눌러 닫아 주세요 (다시 열리지 않아요)"; b.after(n); setTimeout(() => n.remove(), 120000); }
        setTimeout(() => { if (window.closed) return; closeOK = false; try { localStorage.setItem(LOCK, "1"); } catch (e) {} }, 120000);
      }, 500);
    };
    $("#chat-close-ok").addEventListener("click", go);
    $("#chat-close-pw").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  }
  // 메인 화면: 채팅창이 꺼졌을 때 다시 열기 안내
  function lockWatcher() {
    const ov = document.createElement("div"); ov.id = "chat-lock-ov"; ov.hidden = true;
    ov.innerHTML = '<div class="clo-card"><div class="clo-ic">💬</div><h2>채팅창이 꺼져 있습니다</h2><p>채팅창은 항상 켜 두어야 합니다.<br>자동으로 다시 열어 보는 중이에요. 안 열리면 아래 버튼을 눌러 주세요.<br><small class="muted">(주소창 오른쪽의 팝업 차단 표시에서 “항상 허용”을 선택하면 앞으로 완전히 자동으로 열려요)</small></p><button class="btn primary" id="clo-open">💬 채팅창 다시 열기</button><details><summary class="muted">채팅을 끄려면 (관리자)</summary><div class="row"><input id="clo-pw" type="password" placeholder="관리자 비밀번호" autocomplete="off" /><button class="btn" id="clo-off">확인</button></div><div class="cc-msg" id="clo-msg"></div></details></div>';
    document.body.appendChild(ov);
    $("#clo-open").addEventListener("click", () => { if (!openChatWin()) $("#clo-msg").textContent = "팝업이 차단되었습니다. 주소창 오른쪽에서 팝업을 허용해 주세요."; });
    $("#clo-off").addEventListener("click", async () => {
      const r = window.AdminPw ? await window.AdminPw.check($("#clo-pw").value) : "none";
      if (r === "bad") { $("#clo-pw").value = ""; return ($("#clo-msg").textContent = "비밀번호가 맞지 않습니다."); }
      try { localStorage.removeItem(LOCK); } catch (e) {} ov.hidden = true;
    });
    // 채팅창이 꺼진 걸 알면 자동으로 다시 열어 봅니다. (브라우저가 팝업을 막으면 안내 창에서 버튼으로 / 주소창에서 이 사이트의 팝업을 '항상 허용'하면 완전 자동)
    let lastTry = 0;
    setInterval(() => {
      let lk = false; try { lk = localStorage.getItem(LOCK) === "1"; } catch (e) {}
      const dead = lk && started && !winAlive();
      if (dead && Date.now() - lastTry > 8000) {
        lastTry = Date.now();
        try { const w = openChatWin(); if (w) { ov.hidden = true; return; } } catch (e) {}
      }
      ov.hidden = !dead;
    }, 2000);
  }

  // 상단 버튼: 채팅창 자동 켜기 ON/OFF (끌 때만 관리자 비밀번호)
  function autoToggle() {
    const b = document.getElementById("btn-chatauto"); if (!b) return; b.hidden = false;
    const on = () => { try { return localStorage.getItem(LOCK) === "1"; } catch (e) { return false; } };
    const paint = () => { const v = on(); b.textContent = v ? "💬 채팅 자동켜기: ON" : "💬 채팅 자동켜기: OFF"; b.classList.toggle("is-on", v); };
    paint(); setInterval(() => { if (!document.hidden) paint(); }, 1500); window.addEventListener("storage", paint); document.addEventListener("visibilitychange", () => { if (!document.hidden) paint(); });
    b.addEventListener("click", async () => {
      if (!on()) { try { localStorage.setItem(LOCK, "1"); } catch (e) {} const w = openChatWin(); paint(); if (!w) alert("팝업이 차단되었어요. 주소창 오른쪽에서 이 사이트의 팝업을 '항상 허용'으로 바꿔 주세요."); return; }
      const pw = prompt("자동 켜기를 끄려면 관리자 비밀번호를 입력하세요.");
      if (pw === null) return;
      const r = window.AdminPw ? await window.AdminPw.check(pw) : "none";
      if (r === "bad") return alert("비밀번호가 맞지 않아요.");
      try { localStorage.removeItem(LOCK); } catch (e) {} paint();
    });
  }

  async function start() {
    if (started) return; const s = await Store.session(); if (!s) return;
    uid = s.user.id; started = true; wire(); for (let i = 0; i < 3; i++) { try { const r = await sb().rpc("my_ip_is_counter"); if (!r.error) { myCounter = r.data === true; document.body.classList.toggle("is-counter", myCounter); break; } } catch (e) {} await new Promise((z) => setTimeout(z, 600)); } markMySub(); await load(); await loadNames(); subscribe(); setInterval(recheckCutoff, 60000);
    $("#chat-fab").hidden = isChatWin;
    if (isChatWin) chatWinSetup(); else if (!isMobile) { lockWatcher(); autoToggle(); }
  }
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); start(); };
  // 채팅 위쪽 ⋯ 버튼: 이름 바꾸기·별도 창·전체 기록 메뉴 열고 닫기
  document.addEventListener("click", (e) => {
    const head = document.querySelector("#view-chat .chat-head"); if (!head) return;
    const more = e.target.closest(".chat-more");
    if (more) { const on = head.classList.toggle("open"); more.setAttribute("aria-expanded", on ? "true" : "false"); return; }
    if (head.classList.contains("open")) head.classList.remove("open");
  });
  // ＋ 버튼: 사진 찍기 / 앨범 메뉴 열고 닫기
  document.addEventListener("click", (e) => {
    const menu = document.getElementById("chat-plus-menu"), plus = document.getElementById("chat-plus"); if (!menu || !plus) return;
    if (e.target.closest("#chat-plus")) { menu.hidden = !menu.hidden; plus.setAttribute("aria-expanded", menu.hidden ? "false" : "true"); return; }
    if (!menu.hidden) { menu.hidden = true; plus.setAttribute("aria-expanded", "false"); }
  });
  // 폰(D 화면): 채팅 칸을 아래 메뉴바까지 채우고, 키보드가 뜨면 키보드 바로 위까지 채움
  (function fit() {
    const phone = () => window.matchMedia("(max-width: 759px)").matches && document.body.dataset.skin === "d";
    let base = window.innerHeight;
    function layout() {
      const box = document.getElementById("chat-box"), view = document.getElementById("view-chat");
      if (!box || !view) return;
      const vv = window.visualViewport, vh = vv ? vv.height : window.innerHeight;
      const ae = document.activeElement, typing = !!ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && ae.id === "chat-input";
      if (!typing && !(vv && window.innerHeight - vv.height > 150)) base = Math.max(base, window.innerHeight);
      const kbNow = (!!vv && window.innerHeight - vv.height > 150) || window.innerHeight < base - 150;
      const kb = typing && kbNow;
      const panelOpen = !!document.getElementById("chat-panel") && !document.getElementById("chat-panel").hidden;
      document.body.classList.toggle("kb-open", phone() && kb && (panelOpen || view.classList.contains("is-active")));
      if (!phone() || !view.classList.contains("is-active")) { box.style.removeProperty("height"); return; }
      box.style.removeProperty("height");
      const top = box.getBoundingClientRect().top + window.scrollY;
      if (kb) { box.style.setProperty("height", Math.max(220, vh - 16) + "px", "important"); window.scrollTo(0, Math.max(0, top - 8)); }
      else box.style.setProperty("height", Math.max(320, window.innerHeight - top - 82) + "px", "important");
    }
    let t; const soon = () => { clearTimeout(t); t = setTimeout(layout, 60); };
    window.addEventListener("resize", soon); window.addEventListener("hashchange", () => setTimeout(layout, 300)); window.addEventListener("orientationchange", soon);
    if (window.visualViewport) window.visualViewport.addEventListener("resize", soon);
    document.addEventListener("focusin", (e) => { if (e.target.id === "chat-input") setTimeout(layout, 350); });
    document.addEventListener("focusout", (e) => { if (e.target.id === "chat-input") setTimeout(layout, 350); });
    setInterval(layout, 1500);
    window.addEventListener("load", () => setTimeout(layout, 800));
  })();
  window.ChatModule = { markRead, isCounter: () => myCounter === true };
})();
