chrome.storage.local.get("last", ({ last }) => {
  const s = document.getElementById("s");
  if (!last) return;
  s.textContent = last.type === "done" ? `완료 (${last.total}건)` : last.type === "error" ? "오류: " + last.note : `${last.n}/${last.total} · ${last.name || ""}`;
});
document.getElementById("stop").onclick = () => { chrome.storage.local.set({ stop: true }); document.getElementById("s").textContent = "중지 요청됨"; };
