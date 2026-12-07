// 이용 가이드: 목차 버튼을 누르면 해당 설명으로 부드럽게 이동
(function () {
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-gd]"); if (!a) return;
    e.preventDefault(); const t = document.getElementById(a.dataset.gd); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
  });
})();
