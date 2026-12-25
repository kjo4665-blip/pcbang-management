// 스타일 F·D: 화면의 이모지를 시안의 선 아이콘으로 보이게 표시만 붙입니다. 글자(textContent)는 그대로라서 다른 스타일·메뉴 동작은 그대로입니다.
(function () {
  const MAP = {"🙈": "ban", "🎨": "gear", "🔴": "out", "📸": "camera", "📗": "save", "📄": "save", "📜": "list", "🏭": "store", "🌐": "store", "👤": "user", "🕒": "clock", "⬇": "inbox", "↗": "out", "✎": "edit", "✏": "edit", "🚫": "ban", "🔎": "search", "📃": "list", "🏠": "home", "🏪": "store", "📦": "box", "💬": "chat", "📅": "cal", "🗓": "cal", "☰": "more", "💰": "won", "📢": "bell", "🔔": "bell", "🟢": "clock", "⏱": "clock", "🕘": "clock", "🖥": "pc", "⚠": "alert", "📋": "list", "📝": "list", "🛒": "cart", "🛍": "cart", "🚚": "truck", "✅": "check", "👥": "user", "🛠": "tool", "🔑": "lock", "🔓": "lock", "🧾": "card", "💳": "card", "📖": "book", "🍳": "book", "🥣": "box", "🧮": "chart", "📊": "chart", "🖼": "image", "💡": "bulb", "📮": "mail", "❓": "alert", "🔄": "refresh", "💾": "save", "📥": "inbox", "📬": "mail", "🚪": "out", "⚙": "gear"};
  const keys = Object.keys(MAP);
  const find = (t) => keys.find((k) => t.startsWith(k));
  const ICON = ".hm-ico, #tabs .ti, #mnav .mi, #mnav-sheet .mi, .btn .ico, .lf-e, .pc-photo.none, .sc-photo.none, .lr-ph.none, .chat-in .chat-ic, .lf-card .sc-photo.none";
  const LEAD = ".subnav-title, .view h2, .view h3, .oc-box h3, .oc-ttl, .view button, .oc-box button, .topbar button, .hm-todo h3, summary, .hero-chips .chip, .lf-sub button, .sc-onebtn, .chat-head b, .st2-memo b, .pn-ip > b";
  const PRE = /^\s*/;

  function lead(el) {   // 글자 맨 앞의 이모지를 따로 감쌉니다 ("📦 재고" → [📦 ]재고)
    const n = el.firstChild; if (!n || n.nodeType !== 3) return;
    const raw = n.textContent, sp = raw.match(PRE)[0].length, k = find(raw.slice(sp)); if (!k) return;
    let cut = sp + k.length;
    while (cut < raw.length && /[\uFE0F\s]/.test(raw[cut])) cut++;
    const s = document.createElement("span"); s.className = "lf-e"; s.textContent = raw.slice(0, cut);
    n.textContent = raw.slice(cut); el.insertBefore(s, n); mark(s);
  }
  function mark(el) {
    const k = find(el.textContent.trim()), name = k && MAP[k];
    if (name) { if (el.dataset.lf !== name) el.dataset.lf = name; } else if (el.dataset.lf) delete el.dataset.lf;
  }
  function clock(el) {   // 출퇴근 시계를 "날짜 / 큰 시각" 두 줄로 보이게 (글자는 그대로)
    const m = el.textContent.match(/^(.*?)\s*((?:오전|오후)\s*\d+:\d+)/);
    if (m) { el.dataset.d = m[1]; el.dataset.t = m[2]; }
  }
  const initial = (li) => { const c = li.querySelector(".emp-chip"); if (c) li.dataset.ini = c.textContent.trim().slice(0, 1); };

  // 바뀐 부분만 다시 봅니다 (시계가 매초 바뀌고 재고 목록이 커서 전체를 다시 훑지 않음)
  function scan(root) {
    const each = (sel, fn) => { if (root.matches(sel)) fn(root); root.querySelectorAll(sel).forEach(fn); };
    each(LEAD, lead);
    each(ICON, mark);
    each("#att-now li", initial);
    if (root.id === "clock-now") clock(root);
    else { const c = root.querySelector("#clock-now"); if (c) clock(c); }
  }
  const dirty = new Set(); let pending = false;
  const on = () => document.body.dataset.look === "f" || document.body.dataset.skin === "d";   // D 도 선 아이콘
  function run() {
    pending = false;
    if (on()) dirty.forEach((el) => { if (el.isConnected) scan(el); });
    dirty.clear();
  }
  const add = (el) => { if (!el || el.nodeType !== 1) return; dirty.add(el); if (!pending) { pending = true; requestAnimationFrame(run); } };
  new MutationObserver((list) => { if (on()) list.forEach((m) => add(m.target)); }).observe(document.body, { subtree: true, childList: true });
  new MutationObserver(() => { if (on()) add(document.body); }).observe(document.body, { attributes: true, attributeFilter: ["data-look", "data-skin"] });
  if (on()) add(document.body);
})();
