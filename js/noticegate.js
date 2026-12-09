// 출근하면 안 읽은 공지를 전체 화면으로 띄우고, 모두 체크해야 닫힙니다 (음성 안내 반복).
// 다 읽으면 사장님께 "OOO 근무자가 공지사항을 확인하였습니다" 푸시가 갑니다. 새 공지만 대상(고쳐 쓴 공지는 다시 묻지 않음).
(function () {
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const esc = window.Common.esc;
  const sb = () => window.Store.client();
  const KEY = "pcbang.noticegate", DAYS = 30 * 864e5;
  const fmt = (d) => new Date(d).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
  let open = false, timer = null;

  const clockedIn = () => window.Common.clockedIn();
  async function unread(worker) {
    const [ns, rs] = await Promise.all([
      Store.list("notices", { order: "created_at", ascending: false, limit: 100 }),
      sb().from("notice_reads").select("notice_id").eq("worker", worker).then((r) => { if (r.error) throw r.error; return r.data || []; }),
    ]);
    const seen = new Set(rs.map((r) => r.notice_id)), now = Date.now();
    return ns.filter((n) => !seen.has(n.id) && (n.pinned || now - new Date(n.created_at).getTime() < DAYS)).sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }
  const speak = (t) => { try { if (!window.speechSynthesis) return; const u = new SpeechSynthesisUtterance(t); u.lang = "ko-KR"; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} };

  async function run(worker) {
    if (!worker || open) return;
    let list;
    try { list = await unread(worker); } catch (e) { return; }
    if (!list.length) { try { localStorage.removeItem(KEY); } catch (e) {} return; }
    open = true;
    const urls = {}; const ps = [...new Set(list.flatMap((n) => (Array.isArray(n.photos) ? n.photos : [])))];
    if (ps.length) { try { const r = await sb().storage.from("chat").createSignedUrls(ps, 3600); (r.data || []).forEach((x) => { if (x.signedUrl) urls[x.path] = x.signedUrl; }); } catch (e) {} }
    const ph = (n) => (Array.isArray(n.photos) && n.photos.length ? '<span class="ng-ph">' + n.photos.map((p) => (urls[p] ? `<img src="${esc(urls[p])}" alt="공지 사진" loading="lazy" />` : "")).join("") + "</span>" : "");
    try { localStorage.setItem(KEY, worker); } catch (e) {}
    const ov = document.createElement("div"); ov.id = "ng-ov";
    ov.innerHTML = `<div class="ng-box"><h2>📢 공지사항을 확인해 주세요</h2><p class="muted"><b>${esc(worker)}</b>님, 아래 공지를 읽고 칸마다 체크해야 화면을 쓸 수 있어요.</p>
      <ul class="ng-list">${list.map((n) => `<li><label><input type="checkbox" data-id="${n.id}" /><span><b>${n.pinned ? "📌 " : ""}${esc(n.title)}</b> <span class="muted">· ${fmt(n.created_at)}</span>${n.body ? '<br /><span class="ng-body">' + esc(n.body).replace(/\n/g, "<br />") + "</span>" : ""}${ph(n)}</span></label></li>`).join("")}</ul>
      <p id="ng-msg" class="muted"></p><button class="btn primary big" id="ng-ok" disabled>✔ 모두 확인했어요</button></div>`;
    document.body.appendChild(ov);
    document.body.classList.add("ng-lock");
    const say = () => speak(`${worker}님, 공지사항을 확인 후 체크박스에 체크해 주세요`);
    say(); timer = setInterval(say, 25000);
    const ok = ov.querySelector("#ng-ok"), boxes = [...ov.querySelectorAll("input[type=checkbox]")];
    const upd = () => { ok.disabled = !boxes.every((b) => b.checked); };
    boxes.forEach((b) => b.addEventListener("change", upd));
    ok.onclick = async () => {
      ok.disabled = true; const m = ov.querySelector("#ng-msg"); m.textContent = "저장 중…";
      try {
        const rows = list.map((n) => ({ notice_id: n.id, worker }));
        const { error } = await sb().from("notice_reads").upsert(rows, { onConflict: "notice_id,worker", ignoreDuplicates: true });
        if (error) throw error;
      } catch (e) { m.textContent = "저장 실패: " + (e.message || e) + " (다시 눌러 주세요)"; ok.disabled = false; return; }
      clearInterval(timer); timer = null; try { speechSynthesis.cancel(); } catch (e) {}
      try { localStorage.removeItem(KEY); } catch (e) {}
      ov.remove(); document.body.classList.remove("ng-lock"); open = false;
      push(worker, list);
      renderStatus();
    };
  }
  async function push(worker, list) {
    try {
      let ep = ""; try { const reg = await navigator.serviceWorker.ready; const s = await reg.pushManager.getSubscription(); ep = s ? s.endpoint : ""; } catch (e) {}
      const titles = list.map((n) => n.title).slice(0, 3).join(", ") + (list.length > 3 ? " 외 " + (list.length - 3) + "건" : "");
      await sb().functions.invoke("send-push", { body: { msgs: [{ key: "ntread:" + worker + ":" + Date.now(), title: "📢 공지 확인", body: `${worker} 근무자가 공지사항을 확인하였습니다 (${titles})`, url: "#notice" }], exclude_endpoint: ep } });
    } catch (e) {}
  }

  // ---- 공지 화면: 누가 읽었는지 ----
  async function renderStatus() {
    const box = document.getElementById("nt-status"); if (!box) return;
    if (!window.Store.client()) return;
    try {
      const [ns, emps, rs] = await Promise.all([
        Store.list("notices", { order: "created_at", ascending: false, limit: 10 }),
        Store.list("employees", { order: "name", ascending: true }),
        sb().from("notice_reads").select("notice_id,worker,read_at").then((r) => r.data || []),
      ]);
      const act = emps.filter((e) => e.active).map((e) => e.name);
      if (!ns.length) { box.innerHTML = ""; return; }
      box.innerHTML = '<h3>👀 공지 확인 현황</h3><ul class="list">' + ns.map((n) => {
        const got = rs.filter((r) => r.notice_id === n.id), who = new Set(got.map((r) => r.worker));
        const no = act.filter((a) => !who.has(a));
        return `<li class="prod"><span><b>${esc(n.title)}</b><br /><span class="ng-ok">✔ ${got.length ? got.map((r) => esc(r.worker) + " " + fmt(r.read_at)).join(" · ") : "아직 없음"}</span>${no.length ? '<br /><span class="ng-no">✘ 안 읽음: ' + no.map(esc).join(", ") + "</span>" : ""}</span></li>`;
      }).join("") + "</ul>";
    } catch (e) { box.innerHTML = ""; }
  }

  window.NoticeGate = { run, renderStatus };

  const prev = window.loadAllModules;
  window.loadAllModules = function () {
    prev && prev();
    renderStatus();
    let w = ""; try { w = localStorage.getItem(KEY) || ""; } catch (e) {}
    if (w) setTimeout(() => run(w), 1500);   // 새로고침으로 빠져나가도 다시 띄움
  };
  document.addEventListener("click", (e) => { if (e.target.closest('.tab[data-tab="notice"]')) renderStatus(); });

  // 폰: 직원 로그인 후, 출근 중이면 안 읽은 공지 확인
  if (isMobile) {
    let last = "";
    setInterval(async () => {
      const s = window.Staff, name = s ? s.name : "";
      if (name === last) return; last = name; if (!name) return;
      try { if ((await clockedIn()).includes(name)) run(name); } catch (e) {}
    }, 2000);
  }
})();
