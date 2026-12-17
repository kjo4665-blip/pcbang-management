// 알림은 기본 켜짐: 모든 기기에서 첫 터치 때 알림 권한을 묻고, 허용되면 푸시를 자동 등록합니다.
// 알림 끄기(소리·상단 알림·푸시 끄기)는 마스터 계정만 할 수 있고, 그 밖의 계정은 스위치가 잠깁니다.
// 알림이 꺼진 기기에는 화면 위에 "알림 켜기" 안내 줄이 계속 보입니다.
(function () {
  const $ = (s) => document.querySelector(s);
  const KEY = "pcbang.alerts";
  const isMaster = () => document.body.classList.contains("role-master");
  const loggedIn = () => /\brole-(owner|master|staff)\b/.test(document.body.className);
  const b64 = (s) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };
  const perm = () => ("Notification" in window ? Notification.permission : "unsupported");

  async function subscribe() {
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || perm() !== "granted") return;
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64((window.APP_CONFIG || {}).vapidPublicKey) });
      const j = sub.toJSON();
      const sb = window.Store.client(), uid = await window.Store.uid();
      // 같은 기기·계정이면 하루 한 번만 서버에 다시 등록 (예전엔 1분마다 보내서 데이터 사용량이 컸음)
      const mark = uid + "|" + j.endpoint; try { const o = JSON.parse(localStorage.getItem("pcbang.pushsub") || "{}"); if (o.k === mark && Date.now() - o.t < 86400000) return; } catch (e) {}
      const { error } = await sb.from("push_subs").upsert({ user_id: uid, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: "endpoint" });
      if (!error) try { localStorage.setItem("pcbang.pushsub", JSON.stringify({ k: mark, t: Date.now() })); } catch (e) {}
    } catch (e) {}
  }
  async function enable() {
    try { if ("Notification" in window && perm() === "default") await Notification.requestPermission(); } catch (e) {}
    await subscribe(); paint();
  }

  function lockToggles() {
    if (isMaster()) { ["al-sound", "al-browser", "al-push-off"].forEach((id) => { const el = document.getElementById(id); if (el) { el.disabled = false; } }); return; }
    try { const c = JSON.parse(localStorage.getItem(KEY) || "{}"); if (c.sound === false || c.browser === false) { c.sound = true; c.browser = true; localStorage.setItem(KEY, JSON.stringify(c)); } } catch (e) {}
    ["al-sound", "al-browser"].forEach((id) => { const el = document.getElementById(id); if (el) { el.checked = true; el.disabled = true; } });
    const off = document.getElementById("al-push-off"); if (off) { off.disabled = true; off.title = "알림 끄기는 마스터만 할 수 있어요"; }
    const pan = document.getElementById("al-panel");
    if (pan && !document.getElementById("nf-note")) { const p = document.createElement("p"); p.id = "nf-note"; p.className = "muted"; p.textContent = "🔒 알림 소리·푸시 끄기는 마스터 계정만 할 수 있어요."; pan.appendChild(p); }
  }

  let bar = null;
  function paint() {
    lockToggles();
    const need = loggedIn() && perm() !== "granted" && perm() !== "unsupported";
    if (!need) { if (bar) { bar.remove(); bar = null; } return; }
    if (!bar) { bar = document.createElement("div"); bar.id = "nf-bar"; document.body.insertBefore(bar, document.body.firstChild); }
    bar.innerHTML = perm() === "denied"
      ? "⚠ 이 기기는 알림이 차단돼 있어요. 브라우저(주소창 옆 자물쇠) 설정에서 알림을 허용해 주세요."
      : '⚠ 이 기기는 알림이 꺼져 있어요. 채팅·일정 알림을 받으려면 켜 주세요. <button type="button" id="nf-on">알림 켜기</button>';
    const b = bar.querySelector("#nf-on"); if (b) b.onclick = enable;
  }
  // 첫 터치 때 한 번 자동으로 권한 요청 (브라우저는 터치 없이는 권한 창을 못 띄움)
  const first = () => { document.removeEventListener("pointerdown", first, true); if (loggedIn() && perm() === "default") enable(); };
  document.addEventListener("pointerdown", first, true);
  new MutationObserver(() => paint()).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("click", (e) => { if (e.target.closest("#btn-alerts")) setTimeout(lockToggles, 50); });
  setInterval(() => { paint(); if (loggedIn() && perm() === "granted") subscribe(); }, 60000);
  window.addEventListener("load", () => setTimeout(() => { paint(); if (perm() === "granted") subscribe(); }, 3000));
})();
