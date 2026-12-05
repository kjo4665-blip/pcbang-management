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

  // 같은 목록을 동시에 여러 모듈이 요청하면(로그인 직후) 한 번만 서버에 물어보고 결과를 나눠 씁니다.
  // 응답이 오면 바로 지우므로 오래된 데이터를 쓰는 일은 없습니다.
  const inflight = new Map();
  function list(table, { order = "created_at", ascending = true, limit } = {}) {
    const key = [table, order, ascending, limit || 0].join("|");
    if (inflight.has(key)) return inflight.get(key).then((d) => d.slice());
    const p = (async () => {
      let q = sb.from(table).select("*").order(order, { ascending });
      if (limit) q = q.limit(limit);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    })();
    inflight.set(key, p);
    const done = () => inflight.delete(key);
    p.then(done, done);
    return p.then((d) => d.slice());
  }
  async function insert(table, row) {
    const { data, error } = await sb.from(table).insert(row).select().single();
    if (error) throw error;
    return data;
  }
  async function update(table, id, patch) {
    const { error } = await sb.from(table).update(patch).eq("id", id);
    if (error) throw error;
  }
  async function remove(table, id) {
    const { error } = await sb.from(table).delete().eq("id", id);
    if (error) throw error;
  }
  async function uid() {
    const s = await session();
    return s ? s.user.id : null;
  }
  async function upsert(table, rows, onConflict) {
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await sb.from(table).upsert(rows.slice(i, i + 200), { onConflict });
      if (error) throw error;
    }
  }
  return { init, client, session, signIn, signUp, signOut, list, insert, update, remove, uid, upsert };
})();
