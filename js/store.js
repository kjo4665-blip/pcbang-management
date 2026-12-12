// 데이터 저장소 (Supabase). 화면 코드는 이 함수들만 사용합니다.
window.Store = (function () {
  let sb = null;

  function init() {
    const cfg = window.APP_CONFIG;
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
    return sb;
  }
  const client = () => sb;

  async function session() {
    const { data } = await sb.auth.getSession();
    return data.session || null;
  }
  const signIn = (email, password) => sb.auth.signInWithPassword({ email, password });
  const signUp = (email, password) => sb.auth.signUp({ email, password });
  const signOut = () => sb.auth.signOut();

  // 같은 목록을 여러 모듈이 (거의) 동시에 요청하면 한 번만 서버에 물어보고 결과를 나눠 씁니다.
  // - 개수 제한(limit)이 달라도 같은 표·정렬이면, 더 많이(또는 전부) 받는 요청 하나로 합쳐서 앞에서부터 잘라 줍니다.
  // - 응답이 온 뒤에는 앱이 막 켜진 20초 동안만 1.5초간 재사용하고, 그 뒤에는 항상 서버에서 새로 받습니다.
  // - 이 파일의 저장·수정·삭제를 하면 그 표의 모아둔 값은 바로 버립니다.
  const inflight = new Map();   // "표|정렬|방향" → {limit(0=전부), p, doneAt}
  const dropTable = (table) => { for (const k of [...inflight.keys()]) if (k.startsWith(table + "|")) inflight.delete(k); };
  function list(table, { order = "created_at", ascending = true, limit } = {}) {
    const key = [table, order, ascending].join("|");
    const L = limit || 0;
    const e = inflight.get(key);
    if (e && (e.limit === 0 || (L && e.limit >= L))) {
      const fresh = !e.doneAt || (performance.now() < 20000 && Date.now() - e.doneAt < 1500);
      if (fresh) return e.p.then((d) => (L ? d.slice(0, L) : d.slice()));
    }
    const p = (async () => {
      let q = sb.from(table).select("*").order(order, { ascending });
      if (L) q = q.limit(L);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    })();
    const ent = { limit: L, p, doneAt: 0 };
    inflight.set(key, ent);
    const done = (ok) => { ent.doneAt = Date.now(); if (!ok && inflight.get(key) === ent) inflight.delete(key); };
    p.then(() => done(true), () => done(false));
    return p.then((d) => d.slice());
  }
  // 같은 조회를 여러 화면이 동시에 하면 한 번만 보내고 나눠 씁니다 (진행 중일 때 + 앱을 연 직후 20초 동안 1.5초). 결과는 읽기 전용으로 쓰세요.
  const shares = new Map();
  function shared(key, fn) {
    const e = shares.get(key);
    if (e && (!e.doneAt || (performance.now() < 20000 && Date.now() - e.doneAt < 1500))) return e.p;
    const ent = { p: Promise.resolve().then(fn), doneAt: 0 };
    shares.set(key, ent);
    const done = (ok) => { ent.doneAt = Date.now(); if (!ok && shares.get(key) === ent) shares.delete(key); };
    ent.p.then(() => done(true), () => done(false));
    return ent.p;
  }
  async function insert(table, row) {
    dropTable(table);
    const { data, error } = await sb.from(table).insert(row).select().single();
    dropTable(table);
    if (error) throw error;
    return data;
  }
  async function update(table, id, patch) {
    dropTable(table);
    const { error } = await sb.from(table).update(patch).eq("id", id);
    dropTable(table);
    if (error) throw error;
  }
  async function remove(table, id) {
    dropTable(table);
    const { error } = await sb.from(table).delete().eq("id", id);
    dropTable(table);
    if (error) throw error;
  }
  async function uid() {
    const s = await session();
    return s ? s.user.id : null;
  }
  async function upsert(table, rows, onConflict) {
    dropTable(table);
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await sb.from(table).upsert(rows.slice(i, i + 200), { onConflict });
      if (error) throw error;
    }
    dropTable(table);
  }
  return { init, client, session, signIn, signUp, signOut, list, shared, insert, update, remove, uid, upsert };
})();
