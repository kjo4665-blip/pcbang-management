// 숫자 입력칸: 마우스를 올리거나 칸을 누르면 기존 숫자가 전부 선택되어, 바로 새 숫자를 치면 덮어써집니다 (드래그 불필요)
(function () {
  const HOVER = "#prod-min, #prod-target, [data-ms-min], [data-ms-tg], .ua-q, [data-rq]";
  const isNum = (el) => el && el.tagName === "INPUT" && el.type === "number";
  document.addEventListener("focusin", (e) => { if (isNum(e.target)) setTimeout(() => { try { e.target.select(); } catch (x) {} }, 0); });
  document.addEventListener("click", (e) => { if (isNum(e.target)) { try { e.target.select(); } catch (x) {} } });
  document.addEventListener("mouseover", (e) => {
    const el = e.target.closest && e.target.closest(HOVER); if (!isNum(el) || el === document.activeElement || el.disabled || el.readOnly) return;
    const a = document.activeElement; if (a && a !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value !== "" && a !== el && a.dataset && a.dataset.keep) return;
    try { el.focus({ preventScroll: true }); el.select(); } catch (x) {}
  });
})();
