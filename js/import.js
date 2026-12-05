// 원본 사이트 "전체 데이터 백업" 파일 가져오기.
// 파일은 브라우저에서만 읽고, 로그인한 본인 계정의 DB로만 저장합니다. 파일 자체는 저장소에 올리지 않습니다.
(function () {
  const { $ } = window.UI;
  const msg = (t) => { $("#import-msg").textContent = t; };

  async function run(file) {
    msg("파일 읽는 중...");
    const data = JSON.parse(await file.text());
    if (data.format !== "levelup-database-backup-v1") throw new Error("이 앱의 백업 파일이 아닙니다.");
    const T = Object.fromEntries(data.tables.map((t) => [t.name, t.rows || []]));
    const uid = await Store.uid();
    if (!uid) throw new Error("먼저 로그인해 주세요.");

    // 1) 재고 품목
    const cat = new Map((window.CATALOG || []).map(([id, name, c]) => [id, { name, cat: c }]));
    const prod = new Map(T.products.map((p) => [p.id, p]));
    const link = {};
    for (const l of T.purchase_links) if (l.url && !link[l.id]) link[l.id] = l;
    const photo = {};
    for (const ph of T.order_product_photos || []) {
      if (ph.url && /^https?:\/\//.test(ph.url) && ph.url.length < 1000) photo[ph.item_id] = ph.url;
    }
    const stockRows = [];
    for (const s of T.stock) {
      const p = prod.get(s.id);
      if (p && p.archived) continue;
      const c = cat.get(s.id);
      const name = p ? p.name : c ? c.name : s.id;
      const category = p ? p.category : c ? c.cat : "미분류";
      const l = link[s.id];
      stockRows.push({
        user_id: uid, source_id: s.id, name, cat: category,
        qty: s.qty ?? 0, min_qty: s.minimum ?? 0, target_qty: s.target ?? 0,
        unit: s.unit || "개", vendor: l ? l.provider || "" : "", link: l ? l.url : "",
        photo_url: photo[s.id] || "",
      });
    }
    await Store.upsert("products", stockRows, "user_id,source_id");
    msg(`품목 ${stockRows.length}개 완료. 출퇴근 기록 옮기는 중...`);

    // 1-b) 입고 기록 (품목 DB id로 연결)
    const pmap = new Map((await Store.list("products")).map((p) => [p.source_id, p.id]));
    const orderRows = [];
    for (const o of T.orders || []) {
      const pid = pmap.get(o.item_id);
      if (!pid) continue;
      orderRows.push({
        user_id: uid, source_id: o.id, product_id: pid, amount: o.amount || 0, unit: o.unit || "",
        supplier: o.supplier || "", actor: o.actor || "", note: o.note || "",
        received: Number(o.received || 0) >= Number(o.amount || 0), received_qty: Number(o.received || 0), cancelled: !!o.cancelled,
      });
    }
    await Store.upsert("orders", orderRows, "user_id,source_id");

    // 2) 출퇴근 (직원 이름은 employees에서 찾음)
    const empName = new Map(T.employees.map((e) => [e.id, e.name]));
    const att = [];
    const emps = (T.employees || []).filter((e) => e.name).map((e) => ({ user_id: uid, source_id: e.id, name: e.name, active: !!e.active }));
    if (emps.length) await Store.upsert("employees", emps, "user_id,name");
    for (const a of T.attendance) {
      const worker = empName.get(a.employee_id) || "직원";
      att.push({ user_id: uid, source_id: a.id + "-in", worker, type: "in", at: a.clock_in });
      if (a.clock_out) att.push({ user_id: uid, source_id: a.id + "-out", worker, type: "out", at: a.clock_out });
    }
    await Store.upsert("attendance", att, "user_id,source_id");
    msg(`품목 ${stockRows.length}개, 입고 ${orderRows.length}건 완료. 출퇴근 옮기는 중...`);

    // 3) 고장 중인 PC (고친 것은 이미 지워진 것으로 보고 제외)
    const rep = T.pc_issues
      .filter((r) => !r.resolved)
      .map((r) => ({ user_id: uid, source_id: r.id, pc: r.pc, description: r.body }));
    await Store.upsert("repairs", rep, "user_id,source_id");

    // 4) 인수인계, 공지, 레시피, 시재 정산
    const hand = T.handovers.map((h) => ({
      user_id: uid, source_id: h.id, title: h.title, body: h.body || "", author: h.author || "",
      assignee: h.assignee || "", due: h.due || "", urgent: !!h.urgent,
      done: !!h.resolved_at, resolution: h.resolution || "",
    }));
    await Store.upsert("handovers", hand, "user_id,source_id");

    const notice = T.notices.filter((n) => !n.deleted).map((n) => ({
      user_id: uid, source_id: n.id, title: n.title, body: n.body || "", author: n.author || "",
    }));
    await Store.upsert("notices", notice, "user_id,source_id");

    const recipes = T.recipe_entries.filter((r) => !r.deleted).map((r) => {
      let p = {};
      try { p = JSON.parse(r.payload) || {}; } catch (e) {}
      return {
        user_id: uid, source_id: r.id, name: p.name || "이름 없음", category: p.category || "",
        ingredients: p.ingredients || "", steps: p.steps || [], notes: p.notes || "",
      };
    });
    await Store.upsert("recipes", recipes, "user_id,source_id");

    const cash = T.cash_settlements.map((c) => {
      let p = {};
      try { p = JSON.parse(c.payload) || {}; } catch (e) {}
      return {
        user_id: uid, source_id: c.id, date: c.date, shift: c.shift || "", actor: c.actor || "",
        system_cash: p.systemCash || 0, counter_total: c.counter_total || 0, kiosk_total: c.kiosk_total || 0,
        difference: c.difference || 0, vault_total: c.vault_total || 0, note: p.note || "", voided: !!c.voided_at, payload: p,
      };
    });
    await Store.upsert("cash_settlements", cash, "user_id,source_id");
    const cm = (T.cost_menus || []).filter((m) => !m.archived).map((m) => {
      let comps = []; try { comps = JSON.parse(m.components || "[]"); } catch (e) {}
      return { user_id: uid, source_id: m.id, name: m.name, category: m.category || "", selling_price: m.selling_price || 0, components: comps };
    });
    if (cm.length) await Store.upsert("cost_menus", cm, "user_id,source_id");

    msg(`가져오기 완료: 품목 ${stockRows.length}, 출퇴근 ${att.length}, 고장 ${rep.length}, 인수인계 ${hand.length}, 공지 ${notice.length}, 레시피 ${recipes.length}, 정산 ${cash.length}`);
    window.StockModule && window.StockModule.render();
    window.RepairModule && window.RepairModule.render();
    window.loadAllModules && window.loadAllModules();
  }

  $("#btn-import").addEventListener("click", async () => {
    const f = $("#import-file").files[0];
    if (!f) return msg("백업 파일을 선택해 주세요.");
    try { await run(f); } catch (e) { msg("가져오기 실패: " + e.message); }
  });
})();
