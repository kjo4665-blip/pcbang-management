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

// ---- 프로필 이름 ----
const pfs = document.getElementById("pfs");
chrome.storage.local.get("profileName", ({ profileName }) => { if (profileName) { document.getElementById("pfn").value = profileName; pfs.textContent = "저장됨 ✅ (" + profileName + ")"; } });
document.getElementById("pfsave").onclick = () => {
  const v = document.getElementById("pfn").value.trim();
  chrome.storage.local.set({ profileName: v }, () => { pfs.textContent = v ? "저장됨 ✅ (" + v + ") — 앱을 새로고침하면 위쪽에 보여요" : "지웠어요"; });
};
// ---- 등록된 쇼핑몰 계정 (이 매장 것만) ----
const uidOf = (S) => { try { return JSON.parse(atob(S.access.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub || ""; } catch (e) { return ""; } };
function paintAcct() {
  chrome.storage.local.get(["accts", "sess"], ({ accts, sess }) => {
    const uid = sess ? uidOf(sess) : "", m = (accts && accts[uid]) || {};
    document.getElementById("acs").textContent = !uid ? "앱을 한 번 열면 매장이 표시돼요" : m.coupang ? "쿠팡: " + m.coupang : "쿠팡: 아직 등록 안 됨 (처음 담을 때 자동 등록)";
  });
}
paintAcct();
document.getElementById("acdel").onclick = () => chrome.storage.local.get(["accts", "sess"], ({ accts, sess }) => {
  const uid = sess ? uidOf(sess) : ""; if (!uid || !accts || !accts[uid]) return;
  delete accts[uid].coupang; delete accts[uid].fg; delete accts[uid].fgName; chrome.storage.local.set({ accts }, paintAcct);
});

// ---- 푸드가이드 사진 채우기 ----
const fgphs = document.getElementById("fgphs");
document.getElementById("fgph").onclick = () => { chrome.storage.local.set({ fgPhoto: "시작…" }); chrome.runtime.sendMessage({ type: "fg-photos" }); };
const paintFgPhoto = () => chrome.storage.local.get("fgPhoto", ({ fgPhoto }) => { if (fgPhoto) fgphs.textContent = fgPhoto; });
paintFgPhoto(); setInterval(paintFgPhoto, 1000);
