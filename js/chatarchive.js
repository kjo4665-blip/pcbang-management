// 사장님 전용 「전체 채팅 기록」: 숨김·삭제된 글까지 포함해 날짜·보낸 사람·내용으로 찾아봅니다. (읽기 전용)
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = window.Common.esc;
  const sb = () => window.Store.client();
  const PAGE = 100;
  let dlg = null, before = null, busy = false;
  const ts = (d) => new Date(d).toLocaleString("ko-KR", { month: "numeric", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit" });

  function build() {
    dlg = document.createElement("dialog"); dlg.className = "ca-dlg";
    dlg.innerHTML = `<div class="ca-top"><b>📜 전체 채팅 기록</b><span class="muted">삭제·숨김된 글까지 모두 보입니다 (읽기 전용)</span><button type="button" class="btn small" data-ca-x>✕ 닫기</button></div>
      <div class="ca-f"><input type="date" id="ca-from" /> ~ <input type="date" id="ca-to" /><input type="text" id="ca-q" placeholder="내용·보낸 사람 검색" /><select id="ca-kind"><option value="">전체</option><option value="ctr">카운터가 보낸 글</option><option value="adm">관리자·직원 폰</option><option value="sys">공지·시스템</option><option value="del">삭제된 글만</option></select><button type="button" class="btn small primary" id="ca-go">검색</button></div>
      <div class="ca-list" id="ca-list"></div><div class="ca-more"><button type="button" class="btn small" id="ca-more" hidden>이전 글 더 보기</button><span class="muted" id="ca-n"></span></div>`;
    document.body.appendChild(dlg);
    dlg.addEventListener("click", (e) => { if (e.target.closest("[data-ca-x]") || e.target === dlg) dlg.close(); });
    $("#ca-go").addEventListener("click", () => run(true));
    $("#ca-q").addEventListener("keydown", (e) => { if (e.key === "Enter") run(true); });
    $("#ca-more").addEventListener("click", () => run(false));
    $("#ca-list").addEventListener("click", async (e) => {
      const b = e.target.closest("[data-ca-img]"); if (!b) return;
      const { data } = await sb().storage.from("chat").createSignedUrl(b.dataset.caImg, 3600);
      if (data && data.signedUrl) window.open(data.signedUrl, "_blank");
    });
  }

  async function run(reset) {
    if (busy) return; busy = true;
    const list = $("#ca-list"), more = $("#ca-more");
    if (reset) { before = null; list.innerHTML = ""; }
    try {
      let q = sb().from("chat_messages").select("*").order("created_at", { ascending: false }).limit(PAGE);
      const f = $("#ca-from").value, t = $("#ca-to").value, kw = $("#ca-q").value.trim().replace(/[,%()]/g, " "), kind = $("#ca-kind").value;
      if (f) q = q.gte("created_at", new Date(f + "T00:00:00+09:00").toISOString());
      if (t) q = q.lt("created_at", new Date(new Date(t + "T00:00:00+09:00").getTime() + 864e5).toISOString());
      if (before) q = q.lt("created_at", before);
      if (kw) q = q.or(`body.ilike.%${kw}%,sender.ilike.%${kw}%`);
      if (kind === "ctr") q = q.eq("from_counter", true);
      else if (kind === "adm") q = q.eq("from_counter", false).not("device", "like", "📢%").not("device", "like", "🤖%");
      else if (kind === "sys") q = q.or("device.like.📢%,device.like.🤖%");
      else if (kind === "del") q = q.not("deleted_at", "is", null);
      const { data, error } = await q;
      if (error) { list.insertAdjacentHTML("beforeend", `<p class="muted">불러오지 못했습니다: ${esc(error.message)}</p>`); return; }
      const rows = data || [];
      let day = list.dataset.lastDay || "";
      if (reset) day = "";
      for (const m of rows) {
        const dk = new Date(m.created_at).toLocaleDateString("sv-SE");
        if (dk !== day) { day = dk; list.insertAdjacentHTML("beforeend", `<div class="ca-day">${esc(new Date(m.created_at).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" }))}</div>`); }
        const dev = String(m.device || ""), sys = /^(📢|🤖)/.test(dev);
        const who = sys ? dev : (m.from_counter ? "카운터" + (m.sender && m.sender !== "카운터" ? " · " + m.sender : "") : (m.sender || dev || "관리자"));
        list.insertAdjacentHTML("beforeend", `<div class="ca-row${m.deleted_at ? " del" : ""}${m.from_counter ? " ctr" : ""}"><div class="ca-m"><b>${esc(who)}</b><span>${esc(ts(m.created_at))}</span>${m.deleted_at ? `<em>🗑 삭제됨 · ${esc(m.deleted_by || "")} · ${esc(ts(m.deleted_at))}</em>` : ""}</div><div class="ca-b">${m.image_path ? `<button type="button" class="btn small" data-ca-img="${esc(m.image_path)}">📷 사진 보기</button> ` : ""}${esc(m.body || "").replace(/\n/g, "<br>")}</div></div>`);
      }
      list.dataset.lastDay = day;
      if (rows.length) before = rows[rows.length - 1].created_at;
      more.hidden = rows.length < PAGE;
      const n = list.querySelectorAll(".ca-row").length;
      $("#ca-n").textContent = n ? `${n}건 표시 중` : "";
      if (reset && !rows.length) list.innerHTML = '<p class="muted" style="padding:14px">조건에 맞는 글이 없습니다.</p>';
    } finally { busy = false; }
  }

  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-chat-archive]")) return;
    if (!dlg) build();
    dlg.showModal(); run(true);
  });
})();
