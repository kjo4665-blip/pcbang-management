// 출퇴근 저장은 서버(punch 함수)를 거칩니다: PC에서만, 매장 인터넷에서만 저장돼요.
// + 출퇴근 화면에 '매장 인터넷 주소' 등록 칸 (관리자 비밀번호 필요)
(function () {
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const esc = window.Common.esc;
  const call = async (body) => {
    const { data, error } = await Store.client().functions.invoke("punch", { body });
    if (error && !data) throw error;
    return data || {};
  };
  // 반환: {ok, error?}
  async function send(worker, type) {
    if (isMobile) return { ok: false, error: "출근/퇴근은 매장 PC에서 해 주세요. (폰에서는 안 돼요)" };
    try { return await call({ action: "punch", worker, type }); } catch (e) { return { ok: false, error: "서버 연결 실패: " + (e.message || e) }; }
  }
  window.Punch = { send, isMobile };
  if (isMobile) return;

  function askAdmin() { return window.Common.askAdmin({ key: "punch" }); }
  async function paint() {
    const box = document.getElementById("pn-ip"); if (!box) return;
    try {
      const r = await call({ action: "info" });
      box.querySelector("#pn-st").innerHTML = r.store_ips
        ? `등록된 매장 주소 <b>${r.store_ips}개</b> · 지금 접속은 ${r.match ? '<b style="color:#1a8f3c">✅ 매장 주소와 같아요</b>' : '<b style="color:#d9442b">❌ 매장 주소가 아니에요</b>'}`
        : `아직 등록 안 됨 · <b>지금은 어디서든 PC로 출퇴근이 돼요.</b> 매장 PC에서 아래 버튼을 눌러 등록하면 매장 인터넷에서만 되도록 막혀요.`;
    } catch (e) { box.querySelector("#pn-st").textContent = "확인 실패: " + (e.message || e); }
  }
  function mount() {
    const v = document.getElementById("view-attendance"), m = document.getElementById("attendance-msg");
    if (!v || !m || document.getElementById("pn-ip")) return;
    const box = document.createElement("div"); box.id = "pn-ip"; box.className = "pn-ip";
    box.innerHTML = `<b>🌐 매장 인터넷 주소 (출퇴근 허용)</b><p class="muted" id="pn-st">확인 중…</p>
      <div class="row"><button type="button" class="btn small" id="pn-ip-add">지금 접속을 매장 주소로 등록</button><button type="button" class="btn small" id="pn-ip-clr">등록 모두 지우기</button></div><p class="muted" id="pn-m"></p>`;
    m.after(box); paint();
    box.addEventListener("click", async (e) => {
      const add = e.target.closest("#pn-ip-add"), clr = e.target.closest("#pn-ip-clr"); if (!add && !clr) return;
      if (clr && !confirm("등록된 매장 주소를 모두 지울까요? 지우면 어디서든 PC로 출퇴근이 돼요.")) return;
      if (!(await askAdmin())) return;
      try { const r = await call({ action: "register", mode: add ? "add" : "clear" }); box.querySelector("#pn-m").textContent = r.ok ? (add ? "✅ 등록했어요." : "지웠어요.") : "실패: " + (r.error || ""); paint(); }
      catch (err) { box.querySelector("#pn-m").textContent = "실패: " + (err.message || err); }
    });
  }
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true }); mount();
  document.addEventListener("click", (e) => { if (e.target.closest('[data-tab="attendance"], .tab')) setTimeout(paint, 300); });
})();
