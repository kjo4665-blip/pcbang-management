// 📦 부족 재고 개수의 "한 가지 기준": 홈 칸·부족재고 화면·알림창이 모두 이걸 씁니다.
// 기준 = 재고 ≤ 최소수량(최소수량 0 초과) 이면서, 이미 주문해서 입고를 기다리는 품목과 최근 24시간 안에 자동 담기로 처리된 품목은 제외.
(function () {
  async function handledIds() {
    const ids = new Set();
    try {
      const c = window.Store.client(), since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const [cjr, odr] = await Promise.all([
        window.Store.shared("cj24", () => c.from("cart_jobs").select("product_id,status,note,updated_at").gte("updated_at", since).in("status", ["added", "failed", "skipped", "soldout", "review"]).order("updated_at", { ascending: true }).limit(500)),
        window.Store.shared("openOrders", () => c.from("orders").select("product_id,amount,received_qty,created_at,paid").eq("cancelled", false).eq("received", false).limit(1000)),
      ]);
      (cjr.data || []).forEach((j) => { if (j.product_id && !(j.status === "skipped" && /중지/.test(j.note || ""))) ids.add(j.product_id); });
      (odr.data || []).forEach((o) => { if (o.product_id && Number(o.amount) > Number(o.received_qty || 0)) ids.add(o.product_id); });
    } catch (e) {}
    return ids;
  }
  const isLow = (p) => !p.hidden && Number(p.min_qty) > 0 && Number(p.qty) <= Number(p.min_qty);
  async function list(prods) {
    const h = await handledIds();
    const VU = window.VendorUse; if (VU) await VU.load().catch(() => {});   // 이 매장에서 꺼 둔 구매처 품목은 빼고 셉니다
    return prods.filter((p) => isLow(p) && !h.has(p.id) && !(VU && VU.isOff(p.vendor || "")));
  }
  window.LowCount = { handledIds, isLow, list };
})();
