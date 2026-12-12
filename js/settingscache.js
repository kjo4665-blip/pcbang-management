// ⚡ 매장 설정(store_settings) 읽기 합치기
// 화면을 열 때 설정 값을 모듈마다 따로(약 12번) 읽던 것을, 한 번만 읽어서 나눠 씁니다.
// - 읽기(.select("컬럼").maybeSingle())만 모아 줍니다. 저장(update/insert/upsert/delete)은 그대로 서버로 보내고, 저장하는 순간 모아 둔 값을 버립니다.
// - 다른 조건(.eq 등)을 붙인 읽기나 알 수 없는 사용법은 원래 방식 그대로 서버에 물어봅니다 (안전하게 비켜 감).
(function () {
  if (!window.Store || !window.Store.init) return;
  const TTL = 20000;   // 20초 안에서만 재사용
  const origInit = window.Store.init;
  let cache = null, at = 0, patched = null;

  function patch(c) {
    if (!c || patched === c) return; patched = c;
    const realFrom = c.from.bind(c);
    const drop = () => { cache = null; at = 0; };
    const full = () => {
      if (cache && Date.now() - at < TTL) return cache;
      at = Date.now();
      const p = Promise.resolve(realFrom("store_settings").select("*").maybeSingle()).then((r) => { if (!r || r.error) drop(); return r; }, (e) => { drop(); throw e; });
      cache = p; return p;
    };
    const pick = (row, cols) => {
      if (!row) return null;
      const names = String(cols || "*").split(",").map((s) => s.trim()).filter(Boolean);
      if (!names.length || names.includes("*")) return Object.assign({}, row);
      const o = {}; names.forEach((n) => { o[n] = row[n]; }); return o;
    };
    const serve = (cols) => full().then((r) => (r.error ? r : { data: pick(r.data, cols), error: null }));
    // 저장 요청: 그대로 보내되, 시작할 때와 끝났을 때 모아 둔 값을 버림
    const wrapWrite = (builder) => new Proxy(builder, {
      get(t, k) {
        if (k === "then") { const th = t.then.bind(t); return (f, r) => th((x) => { drop(); return f ? f(x) : x; }, r); }
        const v = t[k]; return typeof v === "function" ? (...a) => { const o = v.apply(t, a); return o && typeof o.then === "function" ? wrapWrite(o) : o; } : v;
      },
    });
    c.from = function (table) {
      if (table !== "store_settings") return realFrom(table);
      return new Proxy({}, {
        get(_, m) {
          if (m === "select") {
            return (cols, opts) => new Proxy({}, {
              get(__, k) {
                if (!opts && (k === "maybeSingle" || k === "single")) return () => serve(cols);   // 흔한 읽기: 모아 둔 값에서 꺼냄
                const real = realFrom("store_settings").select(cols, opts); const v = real[k];
                return typeof v === "function" ? v.bind(real) : v;                                   // 그 밖의 읽기는 원래대로
              },
            });
          }
          return (...a) => { drop(); const b = realFrom("store_settings")[m](...a); return b && typeof b.then === "function" ? wrapWrite(b) : b; };
        },
      });
    };
    window.StoreSettings = { drop, get: () => full().then((r) => (r.error ? null : r.data)) };
  }
  window.Store.init = function () { const c = origInit.apply(this, arguments); patch(c); return c; };
})();
