// 채팅 자동 알림: 앱에서 일어난 일을 "🤖 시스템" 메시지로 채팅창에 남깁니다.
//  - 매장별: chat_messages 는 지금 보는 매장의 데이터라 그 매장 채팅에만 올라갑니다.
//  - 종류별 켜기/끄기, 폰 푸시 켜기/끄기: store_settings.chatlog_json 에 저장 (관리자 설정 화면)
//  - 같은 종류가 몇 초 안에 여러 번 일어나면 한 줄로 묶어 올립니다.
(function () {
  const sb = () => window.Store.client();
  const DEVICE = "🤖 시스템";
  const TYPES = {
    stockaudit: { label: "재고조사 저장", on: true, push: false },
    receive:    { label: "입고 처리", on: true, push: false },
    order:      { label: "발주 요청", on: true, push: false },
    pay:        { label: "발주 결제 완료", on: true, push: false },
    cancel:     { label: "발주 취소", on: true, push: false },
    settle:     { label: "정산 저장", on: true, push: true },
    handover:   { label: "인수인계 작성", on: true, push: true },
    notice:     { label: "공지 등록·수정", on: true, push: true },
    suggest:    { label: "건의·오류 접수", on: true, push: false },
    repair:     { label: "고장 접수", on: true, push: true },
    fixed:      { label: "고장 처리 완료", on: true, push: false },
    schedule:   { label: "근무 스케줄 변경", on: true, push: false },
    attendance: { label: "출근·퇴근", on: false, push: false },
    reqstock:   { label: "필수 재고조사 미완료", on: true, push: true },
  };
  let cfg = null, cfgAt = 0;
  const who = () => { const s = window.Staff && window.Staff.name; return s && s !== "관리자" ? s : ""; };
  const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
  async function getCfg(force) {
    if (cfg && !force && Date.now() - cfgAt < 60000) return cfg;
    let saved = {};
    try { const { data } = await sb().from("store_settings").select("chatlog_json").maybeSingle(); saved = (data && data.chatlog_json) || {}; } catch (e) {}
    cfg = {}; Object.keys(TYPES).forEach((k) => { const s = saved[k] || {}; cfg[k] = { on: s.on === undefined ? TYPES[k].on : !!s.on, push: s.push === undefined ? TYPES[k].push : !!s.push }; });
    cfgAt = Date.now(); return cfg;
  }
  async function post(type, text) {
    try {
      const c = (await getCfg())[type]; if (!c || !c.on) return;
      const uid = await window.Store.uid();
      const w = who(); const nl = type === "stockaudit" ? text.indexOf("\n") : -1;
      const body = nl > 0 ? text.slice(0, nl) + (w ? " (" + w + ")" : "") + text.slice(nl) : text + (w ? " (" + w + ")" : "");   // 재고조사는 여러 줄이라 저장자 이름을 첫 줄 끝에
      const { data, error } = await sb().from("chat_messages").insert({ user_id: uid, device: DEVICE, body, sender: w }).select().single();
      if (error || !data) return;
      if (c.push) { try { await sb().functions.invoke("send-push", { body: { msgs: [{ key: "sys:" + data.id, title: "🤖 " + TYPES[type].label, body: text, url: "#chat" }] } }); } catch (e) {} }
    } catch (e) {}
  }
  // 같은 종류를 묶어서 올리기
  const bag = {};
  function queue(type, item, delay) {
    const b = bag[type] || (bag[type] = { items: [], t: 0 });
    b.items.push(item); clearTimeout(b.t);
    b.t = setTimeout(() => { const its = b.items.splice(0); post(type, FMT[type](its)); }, delay || 6000);
  }
  const names = (arr, n) => { const u = [...new Set(arr.filter(Boolean))]; return u.length <= (n || 3) ? u.join(", ") : u.slice(0, n || 3).join(", ") + " 외 " + (u.length - (n || 3)) + "개"; };
  const FMT = {
    stockaudit: (a) => {   // 품목 이름과 저장한 뒤의 현재 수량까지 보여줌 (같은 품목이 두 번 들어와도 한 번만)
      const ids = [...new Set(a.map((x) => String(x.id)))], ps = ids.map(prodOf).filter(Boolean), MAX = 15;
      return `📋 재고조사 저장 · ${ids.length}개 품목` + (ps.length ? "\n" + ps.slice(0, MAX).map((p) => `· ${p.name} ${p.qty}${p.unit || "개"}`).join("\n") + (ps.length > MAX ? `\n외 ${ps.length - MAX}개` : "") : "");
    },
    receive: (a) => `🚚 입고 완료 · ${names(a.map((x) => x.name))}${a.length === 1 && a[0].n ? " " + a[0].n + "개" : ""}`,
    order: (a) => `🛒 발주 요청 · ${names(a.map((x) => x.name))}`,
    pay: (a) => `💳 발주 결제 완료 · ${a.length}건`,
    cancel: (a) => `🚫 발주 취소 · ${a.length}건`,
    settle: (a) => a.map((x) => { const d = String(x.date || "").replace(/^\d{4}-0?(\d+)-0?(\d+)$/, "$1/$2"); const t = (x.at || new Date()).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" }); return `💰 정산 · ${x.actor ? x.actor + " · " : ""}${d} ${t} · ${won(x.total)}${x.diff ? " (차액 " + won(x.diff) + ")" : ""}`; }).join("\n"),
    handover: (a) => a.map((x) => `📝 인수인계 · ${x.title}${x.urgent ? " (긴급)" : ""}`).join("\n"),
    notice: (a) => a.map((x) => `📢 공지 ${x.edit ? "수정" : "등록"} · ${x.title}`).join("\n"),
    suggest: (a) => a.map((x) => `💡 ${x.kind || "건의"} 접수 · ${x.title}`).join("\n"),
    repair: (a) => a.map((x) => `🖥️ ${x.pc}번 PC 고장 접수${x.desc ? " · " + x.desc : ""}`).join("\n"),
    fixed: (a) => a.map((x) => `🔧 ${x.pc}번 PC 고장 처리 완료`).join("\n"),
    schedule: () => "🗓️ 근무 스케줄이 변경되었습니다",
    attendance: (a) => a.map((x) => `${x.type === "in" ? "🟢 출근" : "🔴 퇴근"} · ${x.worker}`).join("\n"),
  };
  const prodOf = (id) => { try { return window.StockChange && window.StockChange.products().find((x) => String(x.id) === String(id)) || null; } catch (e) { return null; } };
  const prodName = (id) => { try { const p = window.StockChange && window.StockChange.products().find((x) => String(x.id) === String(id)); return p ? p.name : ""; } catch (e) { return ""; } };

  function onInsert(table, row, res) {
    row = row || {};
    switch (table) {
      case "cash_settlements": queue("settle", { date: row.date, actor: row.actor, total: row.counter_total, diff: row.difference, at: new Date() }, 1500); break;
      case "handovers": queue("handover", { title: row.title, urgent: row.urgent }, 1500); break;
      case "notices": queue("notice", { title: row.title }, 1500); break;
      case "suggestions": queue("suggest", { title: row.title, kind: row.kind === "bug" ? "기능 오류" : row.kind === "inconv" ? "매장 불편" : "건의" }, 1500); break;
      case "repairs": queue("repair", { pc: row.pc, desc: row.description && row.description !== "고장 화면" ? row.description : "" }, 1500); break;
      case "repair_history": queue("fixed", { pc: row.pc }, 1500); break;
      case "orders": if (row.received === false) queue("order", { name: prodName(row.product_id) }); break;
      case "stock_moves": if (row.reason === "입고") queue("receive", { name: row.product_name, n: row.delta }); break;
      case "attendance": queue("attendance", { type: row.type, worker: row.worker }, 1500); break;
    }
  }
  function onUpdate(table, id, patch) {
    patch = patch || {};
    if (table === "products" && patch.audited_at) queue("stockaudit", { id });
    else if (table === "orders" && patch.cancelled === true) queue("cancel", { id });
    else if (table === "orders" && patch.paid === true && patch.received_qty === undefined) queue("pay", { id });
    else if (table === "notices" && patch.title !== undefined) queue("notice", { title: patch.title, edit: true }, 1500);
    else if (/^(schedule_weeks|schedule_week|schedules?)$/.test(table) || table === "schedule_defaults") scheduleChanged();
  }
  let schedAt = 0;
  function scheduleChanged() { if (Date.now() - schedAt < 600000) return; schedAt = Date.now(); queue("schedule", {}, 4000); }

  function wrap() {
    const S = window.Store; if (!S || S.__chatlog) return; S.__chatlog = true;
    const ins = S.insert, upd = S.update;
    S.insert = async function (table, row) { const r = await ins.apply(this, arguments); try { onInsert(table, row, r); } catch (e) {} return r; };
    S.update = async function (table, id, patch) { const r = await upd.apply(this, arguments); try { onUpdate(table, id, patch); } catch (e) {} return r; };
  }
  wrap();

  // ---- 관리자 설정 화면 ----
  const $ = (s) => document.querySelector(s);
  async function render() {
    const box = $("#cl-card"); if (!box) return;
    const c = await getCfg(true);
    const rows = Object.keys(TYPES).map((k) => `<tr><td>${TYPES[k].label}</td><td><input type="checkbox" data-cl="on" data-k="${k}"${c[k].on ? " checked" : ""}></td><td><input type="checkbox" data-cl="push" data-k="${k}"${c[k].push ? " checked" : ""}></td></tr>`).join("");
    box.innerHTML = `<h3>🤖 채팅 자동 알림</h3>
      <p class="muted">앱에서 일이 생기면 채팅창에 「🤖 시스템」 줄로 알려요. 이 매장 채팅에만 올라가요. 폰 알림을 켠 종류만 폰이 울려요.</p>
      <table><thead><tr><th>종류</th><th>채팅에 알림</th><th>폰 푸시</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="row"><button type="button" class="btn primary" id="cl-save">저장</button><button type="button" class="btn" id="cl-reset">처음 설정으로</button></div>
      <p class="muted" id="cl-msg">같은 종류가 몇 초 안에 여러 번 생기면 한 줄로 묶어서 올려요.</p>`;
  }
  async function save(reset) {
    const msg = $("#cl-msg"); msg.textContent = "저장 중…";
    const v = {}; Object.keys(TYPES).forEach((k) => { v[k] = reset ? { on: TYPES[k].on, push: TYPES[k].push } : { on: !!($(`#cl-card input[data-cl="on"][data-k="${k}"]`) || {}).checked, push: !!($(`#cl-card input[data-cl="push"][data-k="${k}"]`) || {}).checked }; });
    try {
      const { data: row } = await sb().from("store_settings").select("user_id").maybeSingle();
      let er;
      if (row) ({ error: er } = await sb().from("store_settings").update({ chatlog_json: v, updated_at: new Date().toISOString() }).eq("user_id", row.user_id));
      else { const { data: s } = await sb().auth.getSession(); ({ error: er } = await sb().from("store_settings").insert({ user_id: s.session.user.id, chatlog_json: v })); }
      if (er) throw er;
      cfg = null; await render(); const m = $("#cl-msg"); if (m) m.textContent = reset ? "✅ 처음 설정으로 돌리고 저장했어요." : "✅ 저장했어요.";
    } catch (e) { msg.textContent = "저장하지 못했어요: " + (e.message || e); }
  }
  document.addEventListener("click", (e) => { if (e.target.closest("#cl-save")) save(false); else if (e.target.closest("#cl-reset")) save(true); });
  const adm = document.getElementById("view-admin");
  if (adm) new MutationObserver(() => { if (adm.classList.contains("is-active")) render(); }).observe(adm, { attributes: true, attributeFilter: ["class"] });

  window.ChatLog = { post, queue };
  // 모바일 재고조사 등 다른 화면에서 직접 부를 수 있게
})();
