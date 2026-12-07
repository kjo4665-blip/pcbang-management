// 🛠 관리자 설정: 관리자만 쓰는 기능을 한 곳에 모은 화면. 버튼은 기존 기능으로 이동하거나 창을 엽니다.
(function () {
  const $ = (q) => document.querySelector(q);
  const tab = (n) => document.querySelector('.tab[data-tab="' + n + '"]');
  const msg = (t) => { const m = $("#adm-msg"); if (m) m.textContent = t || ""; };
  const go = (n, then, wait) => { const t = tab(n); if (t) t.click(); if (then) setTimeout(then, wait || 400); };
  const press = (sel) => { const b = $(sel); if (b) b.click(); else msg("이 기능을 지금 열 수 없어요. 새로고침 후 다시 눌러 주세요."); };
  const ACT = {
    staff: () => go("staff"),
    ip: () => go("attendance", () => { const b = $("#pn-ip"); if (b) b.scrollIntoView({ block: "center", behavior: "smooth" }); else msg("출퇴근 화면 아래에서 매장 주소를 등록하세요."); }, 500),
    navsort: () => press("#nav-sort"),
    home: () => { go("home"); msg("홈으로 이동했어요. 카드·타일 칸의 선택 버튼(＋)을 눌러 위치를 바꾸세요."); },
    checklist: () => go("checklist"),
    backup: () => press("#btn-backup"),
    import: () => press("#btn-goto-import"),
    alerts: () => press("#btn-alerts"),
    adminpw: () => press("#tab-adminpw"),
    storename: () => press("#store-edit"),
  };
  const view = $("#view-admin"); if (!view) return;
  view.addEventListener("click", (e) => { const b = e.target.closest("[data-adm]"); if (!b) return; msg(""); const f = ACT[b.dataset.adm]; if (f) f(); });
  const t = tab("admin");
  if (t) t.addEventListener("click", () => { msg(""); setTimeout(() => { window.AttendanceModule && window.AttendanceModule.render(); }, 50); });
})();
