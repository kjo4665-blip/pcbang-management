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

const sms = document.getElementById("sms");
chrome.storage.local.get("smCred", ({ smCred }) => { if (smCred && smCred.id) { document.getElementById("smid").value = smCred.id; sms.textContent = "저장됨 ✅ (" + smCred.id + ")"; } });
document.getElementById("smsave").onclick = () => {
  const id = document.getElementById("smid").value.trim(), pw = document.getElementById("smpw").value;
  if (!id || !pw) { sms.textContent = "아이디와 비밀번호를 모두 넣어 주세요"; return; }
  chrome.storage.local.set({ smCred: { id, pw }, smLoginAt: 0 }, () => { document.getElementById("smpw").value = ""; sms.textContent = "저장됨 ✅ (" + id + ")"; });
};
document.getElementById("smdel").onclick = () => chrome.storage.local.remove("smCred", () => { document.getElementById("smid").value = ""; sms.textContent = "지웠어요"; });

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
  delete accts[uid].coupang; delete accts[uid].fg; delete accts[uid].fgName; delete accts[uid].fgUser; chrome.storage.local.set({ accts }, paintAcct);
});

// ---- 푸드가이드 사진 채우기 ----
const fgphs = document.getElementById("fgphs");
document.getElementById("fgph").onclick = () => { chrome.storage.local.set({ fgPhoto: "시작…" }); chrome.runtime.sendMessage({ type: "fg-photos" }); };
const paintFgPhoto = () => chrome.storage.local.get("fgPhoto", ({ fgPhoto }) => { if (fgPhoto) fgphs.textContent = fgPhoto; });
paintFgPhoto(); setInterval(paintFgPhoto, 1000);

// ---- 푸드가이드 아이디 (이 매장, 이 크롬에만 저장) ----
const fgus = document.getElementById("fgusers");
const paintFgUser = () => chrome.storage.local.get(["accts", "sess"], ({ accts, sess }) => {
  const uid = sess ? uidOf(sess) : "", m = (accts && accts[uid]) || {};
  fgus.textContent = !uid ? "앱을 한 번 열면 매장이 표시돼요" : m.fgUser ? "등록됨 ✅ (…" + String(m.fgUser).slice(-4) + ")" : "아직 등록 안 됨 (처음 담을 때 자동 등록돼요)";
});
paintFgUser();
document.getElementById("fguserSave").onclick = () => chrome.storage.local.get(["accts", "sess"], ({ accts, sess }) => {
  const uid = sess ? uidOf(sess) : "", v = document.getElementById("fguser").value.trim();
  if (!uid) { fgus.textContent = "앱을 한 번 열어 매장을 확인해 주세요"; return; }
  if (v && !/^\d{4,20}$/.test(v)) { fgus.textContent = "숫자만 넣어 주세요"; return; }
  accts = accts || {}; accts[uid] = accts[uid] || {};
  if (v) accts[uid].fgUser = v; else delete accts[uid].fgUser;
  chrome.storage.local.set({ accts }, () => { document.getElementById("fguser").value = ""; paintFgUser(); });
});
