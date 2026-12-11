chrome.storage.local.get("last", ({ last }) => {
  const s = document.getElementById("s");
  if (!last) return;
  s.textContent = last.type === "done" ? `완료 (${last.total}건)` : last.type === "error" ? "오류: " + last.note : `${last.n}/${last.total} · ${last.name || ""}`;
});
document.getElementById("stop").onclick = () => { chrome.storage.local.set({ stop: true }); document.getElementById("s").textContent = "중지 요청됨"; };

const bfs = document.getElementById("bfs");
chrome.storage.local.get("bfCred", ({ bfCred }) => { if (bfCred && bfCred.id) { document.getElementById("bfid").value = bfCred.id; bfs.textContent = "저장됨 ✅ (" + bfCred.id + ")"; } });
document.getElementById("bfsave").onclick = () => {
  const id = document.getElementById("bfid").value.trim(), pw = document.getElementById("bfpw").value;
  if (!id || !pw) { bfs.textContent = "아이디와 비밀번호를 모두 넣어 주세요"; return; }
  chrome.storage.local.set({ bfCred: { id, pw }, bfLoginAt: 0 }, () => { document.getElementById("bfpw").value = ""; bfs.textContent = "저장됨 ✅ (" + id + ")"; });
};
document.getElementById("bfdel").onclick = () => chrome.storage.local.remove("bfCred", () => { document.getElementById("bfid").value = ""; bfs.textContent = "지웠어요"; });
