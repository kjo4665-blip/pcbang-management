// 데이터 저장소. 지금은 이 기기 브라우저(localStorage)에 저장합니다.
// 나중에 Supabase를 연결할 때 이 파일 안의 함수만 바꾸면 됩니다.
window.Store = (function () {
  const key = (table) => "pcbang." + table;

  function list(table) {
    try { return JSON.parse(localStorage.getItem(key(table))) || []; } catch (e) { return []; }
  }
  function save(table, rows) {
    localStorage.setItem(key(table), JSON.stringify(rows));
  }
  function insert(table, row) {
    const rows = list(table);
    const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...row, createdAt: new Date().toISOString() };
    rows.push(item);
    save(table, rows);
    return item;
  }
  function update(table, id, patch) {
    const rows = list(table).map((r) => (r.id === id ? { ...r, ...patch } : r));
    save(table, rows);
  }
  function remove(table, id) {
    save(table, list(table).filter((r) => r.id !== id));
  }
  return { list, save, insert, update, remove };
})();
