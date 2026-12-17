// 🔐 (이 매장에서 꺼 둔 구매처는 빼고) 쿠팡·네이버·빅푸드 로그인이 풀려서 주문내역 확인이 실패했을 때 화면 위에 알려 줍니다 (가장 최근 확인이 '로그인 필요'로 끝난 업체만)
(function () {
  const VN = { coupang: "쿠팡", naver: "네이버", bigfood: "빅푸드" };
  const SITE = { coupang: "coupang.com", naver: "naver.com", bigfood: "100woon.com" };
  let shown = "";
  async function check() {
    try {
      if (typeof Store === "undefined" || !Store.client) return;
      const since = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
      const { data } = await Store.client().from("order_scans").select("id,vendor,status,note,created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(30);
      if (!data) return;
      if (window.VendorUse) await window.VendorUse.load().catch(() => {});
      const seen = new Set(), bad = [];
      data.forEach((x) => { if (seen.has(x.vendor)) return; seen.add(x.vendor); if (x.status === "failed" && /로그인/.test(x.note || "") && !(window.VendorUse && window.VendorUse.isOff(x.vendor))) bad.push(x); });
      const key = bad.map((x) => x.id).join(",");
      let bar = document.getElementById("lw-bar");
      if (!bad.length) { if (bar) bar.hidden = true; shown = ""; return; }
      if (sessionStorage.getItem("pcb_lw_x") === key) return;
      if (!bar) { bar = document.createElement("div"); bar.id = "lw-bar"; bar.className = "lw-bar"; document.body.appendChild(bar); bar.addEventListener("click", (e) => { if (e.target.closest("[data-lwx]")) { try { sessionStorage.setItem("pcb_lw_x", bar.dataset.k); } catch (x) {} bar.hidden = true; } }); }
      bar.dataset.k = key; bar.hidden = false;
      bar.innerHTML = `<span>🔐 <b>${bad.map((x) => VN[x.vendor]).join("·")}</b> 로그인이 풀렸어요. 카운터 PC 크롬에서 ${bad.map((x) => SITE[x.vendor]).join(", ")}에 로그인해 주세요. (그동안 주문내역 확인이 안 돼요)</span><button type="button" data-lwx aria-label="닫기">✕</button>`;
    } catch (e) {}
  }
  setTimeout(check, 4000); setInterval(check, 3 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(check, 1500); });
})();
