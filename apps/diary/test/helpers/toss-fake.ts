// 앱인토스 창구 시험용 가짜 Supabase (service role 클라이언트 자리). 메모리 안의 표 + 일어난 일 기록.
// 실제 DB · 인증 서버 · 모델을 부르지 않는다. 필요한 만큼만 흉내 낸다: select/eq/gte/lt/in/not/order/limit/maybeSingle, upsert, insert, update, delete, auth.admin.
type Row = Record<string, unknown>;
type Err = { code?: string; message: string } | null;

export interface Op {
  table: string;
  op: "select" | "upsert" | "insert" | "update" | "delete";
  filters: [string, unknown][];
  row?: Row;
}

/** insert가 지켜야 하는 unique 열 */
const UNIQUE: Record<string, string[]> = { night_toss_users: ["toss_key", "user_id"] };

export function createTossFake() {
  const tables: Record<string, Row[]> = {};
  const ops: Op[] = [];
  const users: { id: string; email?: string; user_metadata?: unknown }[] = [];
  const authLog: string[] = [];
  const state = {
    /** 인증 서버처럼 이메일 없는 사용자 생성을 거절할지 (실제 서버는 거절한다) */
    rejectEmailless: true,
    /** 이 표 · 이 동작에서 오류를 낸다 */
    failOn: null as { table: string; op: Op["op"]; error?: Err } | null,
    seq: 0,
  };
  const rowsOf = (t: string): Row[] => (tables[t] ??= []);
  const failing = (table: string, op: Op["op"]): Err => (state.failOn && state.failOn.table === table && state.failOn.op === op ? state.failOn.error ?? { message: "boom: 내부 사정" } : null);

  function filtered(table: string, entry: Op, tests: ((r: Row) => boolean)[]) {
    const match = () => rowsOf(table).filter((r) => tests.every((t) => t(r)));
    const chain = {
      eq(col: string, val: unknown) {
        entry.filters.push([col, val]);
        tests.push((r) => r[col] === val);
        return chain;
      },
      gte(col: string, val: string) {
        tests.push((r) => String(r[col]) >= val);
        return chain;
      },
      lt(col: string, val: string) {
        tests.push((r) => String(r[col]) < val);
        return chain;
      },
      in(col: string, vals: unknown[]) {
        tests.push((r) => vals.includes(r[col]));
        return chain;
      },
      not() {
        return chain;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        sort = { col, asc: opts?.ascending !== false };
        return chain;
      },
      limit(n: number) {
        max = n;
        return chain;
      },
      match,
    };
    let sort: { col: string; asc: boolean } | null = null;
    let max = Infinity;
    const sorted = () => {
      const list = match().map((r) => ({ ...r }));
      const s = sort as { col: string; asc: boolean } | null;
      if (s) list.sort((a, b) => (String(a[s.col]) < String(b[s.col]) ? -1 : 1) * (s.asc ? 1 : -1));
      return list.slice(0, max);
    };
    return { chain, sorted };
  }

  function from(table: string) {
    return {
      select(_cols: string, _opts?: unknown) {
        const entry: Op = { table, op: "select", filters: [] };
        ops.push(entry);
        const { chain, sorted } = filtered(table, entry, []);
        const error = failing(table, "select");
        return Object.assign(chain, {
          maybeSingle: () => Promise.resolve(error ? { data: null, error } : { data: sorted()[0] ?? null, error: null }),
          then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
            Promise.resolve(error ? { data: null, error, count: null } : { data: sorted(), error: null, count: sorted().length }).then(res, rej),
        });
      },
      upsert(row: Row, opts?: { onConflict?: string; ignoreDuplicates?: boolean }) {
        ops.push({ table, op: "upsert", filters: [], row });
        const error = failing(table, "upsert");
        if (error) return Promise.resolve({ error });
        const keys = (opts?.onConflict ?? "").split(",").map((s) => s.trim()).filter(Boolean);
        const hit = keys.length ? rowsOf(table).find((r) => keys.every((k) => r[k] === row[k])) : undefined;
        if (hit) {
          if (!opts?.ignoreDuplicates) Object.assign(hit, row);
        } else rowsOf(table).push({ ...row });
        return Promise.resolve({ error: null });
      },
      insert(row: Row) {
        ops.push({ table, op: "insert", filters: [], row });
        const error = failing(table, "insert");
        if (error) return Promise.resolve({ error });
        for (const col of UNIQUE[table] ?? []) {
          if (rowsOf(table).some((r) => r[col] === row[col])) return Promise.resolve({ error: { code: "23505", message: `duplicate key value violates unique constraint (${col})` } });
        }
        rowsOf(table).push({ ...row });
        return Promise.resolve({ error: null });
      },
      update(patch: Row) {
        const entry: Op = { table, op: "update", filters: [], row: patch };
        ops.push(entry);
        const { chain } = filtered(table, entry, []);
        const error = failing(table, "update");
        return Object.assign(chain, {
          then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => {
            if (!error) for (const r of chain.match()) Object.assign(r, patch);
            return Promise.resolve({ error }).then(res, rej);
          },
        });
      },
      delete() {
        const entry: Op = { table, op: "delete", filters: [] };
        ops.push(entry);
        const { chain } = filtered(table, entry, []);
        const error = failing(table, "delete");
        return Object.assign(chain, {
          then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => {
            if (!error) {
              const gone = new Set(chain.match());
              tables[table] = rowsOf(table).filter((r) => !gone.has(r));
            }
            return Promise.resolve({ error }).then(res, rej);
          },
        });
      },
    };
  }

  const auth = {
    admin: {
      createUser(attrs: { email?: string; password?: string; user_metadata?: unknown; email_confirm?: boolean }) {
        authLog.push(`createUser ${attrs.email ? "email" : "no-email"}${attrs.password ? " password" : ""}`);
        if (!attrs.email && state.rejectEmailless) {
          return Promise.resolve({ data: { user: null }, error: { message: "Cannot create a user without either an email or phone" } });
        }
        const user = { id: `user-${++state.seq}`, email: attrs.email, user_metadata: attrs.user_metadata };
        users.push(user);
        return Promise.resolve({ data: { user }, error: null });
      },
      deleteUser(id: string) {
        authLog.push(`deleteUser ${id}`);
        const i = users.findIndex((u) => u.id === id);
        if (i >= 0) users.splice(i, 1);
        // auth.users 삭제에 딸린 cascade (0008_toss_users.sql)
        tables.night_toss_users = rowsOf("night_toss_users").filter((r) => r.user_id !== id);
        return Promise.resolve({ data: {}, error: null });
      },
    },
  };

  return {
    client: { from, auth },
    tables,
    rowsOf,
    ops,
    users,
    authLog,
    state,
    reset() {
      for (const k of Object.keys(tables)) delete tables[k];
      ops.length = 0;
      users.length = 0;
      authLog.length = 0;
      state.rejectEmailless = true;
      state.failOn = null;
      state.seq = 0;
    },
  };
}

/**
 * 사용자 자료 표(night_toss_users 빼고)에 일어난 모든 일이 이 사용자로 걸렸는가.
 * 읽기 · 고치기 · 지우기는 user_id 조건, 넣기는 행의 user_id. 하나라도 아니면 그 일을 돌려준다.
 */
export function unscopedOps(ops: readonly Op[], userId: string): Op[] {
  return ops.filter((o) => {
    if (o.table === "night_toss_users") return false;
    if (o.op === "upsert" || o.op === "insert") return o.row?.user_id !== userId;
    return !o.filters.some(([col, val]) => col === "user_id" && val === userId);
  });
}
