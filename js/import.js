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
      });
    }
    await Store.upsert("products", stockRows, "user_id,source_id");
    msg(`품목 ${stockRows.length}개 완료. 출퇴근 기록 옮기는 중...`);

    // 2) 출퇴근 (직원 이름은 employees에서 찾음)
    const empName = new Map(T.employees.map((e) => [e.id, e.name]));
    const att = [];
    for (const a of T.attendance) {
      const worker = empName.get(a.employee_id) || "직원";
      att.push({ user_id: uid, source_id: a.id + "-in", worker, type: "in", at: a.clock_in });
      if (a.clock_out) att.push({ user_id: uid, source_id: a.id + "-out", worker, type: "out", at: a.clock_out });
    }
    await Store.upsert("attendance", att, "user_id,source_id");
    msg(`품목 ${stockRows.length}개, 출퇴근 ${att.length}건 완료. 고장 기록 옮기는 중...`);

    // 3) 고장 중인 PC (고친 것은 이미 지워진 것으로 보고 제외)
    const rep = T.pc_issues
      .filter((r) => !r.resolved)
      .map((r) => ({ user_id: uid, source_id: r.id, pc: r.pc, description: r.body }));
    await Store.upsert("repairs", rep, "user_id,source_id");

    msg(`가져오기 완료: 품목 ${stockRows.length}개, 출퇴근 ${att.length}건, 고장 ${rep.length}건`);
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
