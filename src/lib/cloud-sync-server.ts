// Backend Handler untuk Cloudflare D1 Realtime Cloud Sync
// SMART-SNBP-AI — SMA NU Kaplongan

interface D1Result<T = unknown> {
  results?: T[];
  success: boolean;
  error?: string;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<unknown>>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

// Global in-memory cache sebagai fallback transparan jika binding D1 delay
const MEMORY_STORE = new Map<string, { value: string; updated_at: string }>();

function getDatabase(env: unknown, request?: Request): D1Database | null {
  // 1. Direct env parameter
  if (env && typeof env === "object") {
    const casted = env as Record<string, unknown>;
    if (casted.DB && typeof (casted.DB as any).prepare === "function") return casted.DB as D1Database;
    if (casted.smart_snbp_db && typeof (casted.smart_snbp_db as any).prepare === "function") {
      return casted.smart_snbp_db as D1Database;
    }
    for (const v of Object.values(casted)) {
      if (v && typeof v === "object" && typeof (v as any).prepare === "function") {
        return v as D1Database;
      }
    }
  }

  // 2. Request context (Nitro Cloudflare preset stores env in request.runtime.cloudflare.env)
  if (request && typeof request === "object") {
    const r = request as any;
    const cfEnv = r.runtime?.cloudflare?.env || r.env || r.cloudflare?.env;
    if (cfEnv && typeof cfEnv === "object") {
      if (cfEnv.DB && typeof cfEnv.DB.prepare === "function") return cfEnv.DB as D1Database;
      if (cfEnv.smart_snbp_db && typeof cfEnv.smart_snbp_db.prepare === "function") {
        return cfEnv.smart_snbp_db as D1Database;
      }
      for (const v of Object.values(cfEnv)) {
        if (v && typeof v === "object" && typeof (v as any).prepare === "function") {
          return v as D1Database;
        }
      }
    }
  }

  // 3. Global environment (Nitro sets globalThis.__env__ on every request)
  const g = globalThis as any;
  if (g.__env__ && typeof g.__env__ === "object") {
    if (g.__env__.DB && typeof g.__env__.DB.prepare === "function") return g.__env__.DB as D1Database;
    if (g.__env__.smart_snbp_db && typeof g.__env__.smart_snbp_db.prepare === "function") {
      return g.__env__.smart_snbp_db as D1Database;
    }
    for (const v of Object.values(g.__env__)) {
      if (v && typeof v === "object" && typeof (v as any).prepare === "function") {
        return v as D1Database;
      }
    }
  }

  if (g.DB && typeof g.DB === "object" && typeof g.DB.prepare === "function") {
    return g.DB as D1Database;
  }

  return null;
}

export async function handleCloudSyncRequest(request: Request, env: unknown): Promise<Response> {
  const db = getDatabase(env, request);
  const corsHeaders = {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "Content-Type, Authorization",
    "cache-control": "no-store, no-cache, must-revalidate",
  };

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  try {
    if (db) {
      // Pastikan tabel school_store ada di Cloudflare D1
      await db
        .prepare(
          "CREATE TABLE IF NOT EXISTS school_store (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)",
        )
        .run();
    }

    // -------------------------------------------------------------
    // GET: Ambil seluruh data toko sekolah (atau berdasarkan key)
    // -------------------------------------------------------------
    if (request.method === "GET") {
      const url = new URL(request.url);
      const requestedKey = url.searchParams.get("key");

      if (requestedKey) {
        let valStr: string | null = null;
        let updatedAt: string | null = null;

        if (db) {
          const row = await db
            .prepare("SELECT key, value, updated_at FROM school_store WHERE key = ?")
            .bind(requestedKey)
            .first<{ key: string; value: string; updated_at: string }>();
          if (row) {
            valStr = row.value;
            updatedAt = row.updated_at;
          }
        }

        // Fallback ke memory store jika di D1 belum ada
        if (!valStr && MEMORY_STORE.has(requestedKey)) {
          const mem = MEMORY_STORE.get(requestedKey)!;
          valStr = mem.value;
          updatedAt = mem.updated_at;
        }

        let parsed = null;
        if (valStr) {
          try {
            parsed = JSON.parse(valStr);
          } catch {
            parsed = valStr;
          }
        }

        return new Response(
          JSON.stringify({
            ok: true,
            key: requestedKey,
            data: parsed,
            source: db ? "d1" : "memory",
            updatedAt,
          }),
          { status: 200, headers: corsHeaders },
        );
      }

      // Ambil seluruh data sekaligus
      const store: Record<string, unknown> = {};
      const timestamps: Record<string, string> = {};

      // 1. Muat dari in-memory dulu
      for (const [k, v] of MEMORY_STORE.entries()) {
        try {
          store[k] = JSON.parse(v.value);
        } catch {
          store[k] = v.value;
        }
        timestamps[k] = v.updated_at;
      }

      // 2. Timpa dengan data resmi dari D1 jika aktif
      if (db) {
        const allRows = await db
          .prepare("SELECT key, value, updated_at FROM school_store")
          .all<{ key: string; value: string; updated_at: string }>();

        if (allRows.results && Array.isArray(allRows.results)) {
          for (const row of allRows.results) {
            try {
              store[row.key] = JSON.parse(row.value);
            } catch {
              store[row.key] = row.value;
            }
            timestamps[row.key] = row.updated_at;
            // Sinkronkan ke memory cache lokal
            MEMORY_STORE.set(row.key, { value: row.value, updated_at: row.updated_at });
          }
        }
      }

      return new Response(
        JSON.stringify({
          ok: true,
          store,
          timestamps,
          source: db ? "d1" : "memory",
          serverTime: new Date().toISOString(),
        }),
        { status: 200, headers: corsHeaders },
      );
    }

    // -------------------------------------------------------------
    // POST: Simpan / update data real-time ke D1 & Memory
    // -------------------------------------------------------------
    if (request.method === "POST") {
      const body = (await request.json()) as {
        key?: string;
        data?: unknown;
        batch?: Record<string, unknown>;
      };

      const now = new Date().toISOString();

      // Kasus Batch: simpan beberapa key sekaligus
      if (body.batch && typeof body.batch === "object") {
        for (const [k, v] of Object.entries(body.batch)) {
          const valStr = typeof v === "string" ? v : JSON.stringify(v);
          MEMORY_STORE.set(k, { value: valStr, updated_at: now });
        }

        if (db) {
          const statements: D1PreparedStatement[] = [];
          for (const [k, v] of Object.entries(body.batch)) {
            const valStr = typeof v === "string" ? v : JSON.stringify(v);
            statements.push(
              db
                .prepare(
                  "INSERT INTO school_store (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                )
                .bind(k, valStr, now),
            );
          }
          if (statements.length > 0) {
            await db.batch(statements);
          }
        }

        return new Response(
          JSON.stringify({
            ok: true,
            source: db ? "d1" : "memory",
            message: `Berhasil menyinkronkan data ke Cloudflare D1.`,
            syncedAt: now,
          }),
          { status: 200, headers: corsHeaders },
        );
      }

      // Kasus Single Key
      if (!body.key) {
        return new Response(
          JSON.stringify({ ok: false, error: "Parameter 'key' wajib disertakan." }),
          { status: 400, headers: corsHeaders },
        );
      }

      const valStr = typeof body.data === "string" ? body.data : JSON.stringify(body.data);
      MEMORY_STORE.set(body.key, { value: valStr, updated_at: now });

      if (db) {
        await db
          .prepare(
            "INSERT INTO school_store (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
          )
          .bind(body.key, valStr, now)
          .run();
      }

      return new Response(
        JSON.stringify({
          ok: true,
          key: body.key,
          source: db ? "d1" : "memory",
          syncedAt: now,
        }),
        { status: 200, headers: corsHeaders },
      );
    }

    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: corsHeaders,
    });
  } catch (error) {
    console.error("[D1 CLOUD SYNC ERROR]", error);
    return new Response(
      JSON.stringify({
        ok: false,
        error: (error as Error).message || "Internal Cloud Sync Error",
      }),
      { status: 500, headers: corsHeaders },
    );
  }
}
