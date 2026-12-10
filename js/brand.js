// 매장 이름 바꾸기: 화면 상단 이름 옆 ✎ → 바꾸면 화면 제목·홈·푸시 알림 제목에 같이 적용됩니다.
(function () {
  const { $ } = window.UI;
  const sb = () => window.Store.client();
  const DEFAULT = (window.APP_CONFIG && window.APP_CONFIG.storeName) || "";
  // 제목표시줄용 짧은 매장 이름: "레벨업 PC CAFE 까치산역점" → "까치산역점"
  window.shortStore = (n) => { const s = String(n || "").trim(); const t = s.replace(/^.*?CAFE\s*[·\-]?\s*/i, "").trim(); return t || s; };
  window.pageTitle = (n) => (document.documentElement.classList.contains("chatwin") ? "채팅" : "PC방관리") + " - " + window.shortStore(n);
  function apply(name) {
    window.StoreName = name || "";
    const show = name || (window.Team && window.Team.store() && window.Team.store().name) || DEFAULT;
    $("#store-name").textContent = show;
    document.title = window.pageTitle(show);
    const d = $("#hm-date"); if (d && d.textContent.includes(" · ")) d.textContent = d.textContent.replace(/ · [^·]*$/, " · " + (name || "팝콘 PC CAFE 까치산점"));
  }
  async function load() {
    try { const { data } = await sb().from("store_settings").select("store_name").maybeSingle(); apply((data && data.store_name || "").trim()); } catch (e) {}
  }
  function dialog() {
    let dlg = $("#store-dlg");
    if (!dlg) {
      dlg = document.createElement("dialog"); dlg.id = "store-dlg";
      dlg.innerHTML = '<h3>✎ 매장 이름 바꾸기</h3><p class="muted">화면 맨 위 이름과 <b>푸시 알림 제목</b>에 이 이름이 나옵니다.<br>예: 레벨업 PC CAFE · 까치산점</p><input id="store-in" maxlength="40" placeholder="매장 이름" /><div class="muted" id="store-msg"></div><div class="row"><button class="btn" id="store-reset">기본 이름으로</button><button class="btn" id="store-no">취소</button><button class="btn primary" id="store-ok">저장</button></div>';
      document.body.appendChild(dlg);
      const save = async (v) => {
        try {
          const { data: s } = await sb().auth.getSession();
          const { error } = await sb().from("store_settings").upsert({ user_id: s.session.user.id, store_name: v, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
          if (error) throw error; apply(v); dlg.close();
        } catch (e) { $("#store-msg").textContent = "저장 실패: " + (e.message || e); }
      };
      $("#store-ok").addEventListener("click", () => { const v = $("#store-in").value.trim(); if (!v) return ($("#store-msg").textContent = "이름을 입력해 주세요."); save(v); });
      $("#store-reset").addEventListener("click", () => save(""));
      $("#store-no").addEventListener("click", () => dlg.close());
      $("#store-in").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#store-ok").click(); });
    }
    $("#store-in").value = window.StoreName || DEFAULT; $("#store-msg").textContent = ""; dlg.showModal(); $("#store-in").select();
  }
  $("#store-edit").addEventListener("click", dialog);
  const prev = window.loadAllModules;
  window.loadAllModules = function () { prev && prev(); load(); };
})();
