import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DataStore, Filter, ListOptions } from "./store";
import type { TableName, Tables } from "./types";

/**
 * Supabase/PostgreSQL implementation. Uses the service-role key, so it must
 * only ever run on the server. Schema: supabase/migrations/0001_init.sql.
 */
export class SupabaseStore implements DataStore {
  readonly kind = "supabase" as const;
  private client: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  // supabase-js's generated-schema generics are too deep to express against our
  // table map; rows are validated by our own types at the repository boundary.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private from(table: TableName): any {
    return this.client.from(table);
  }

  private applyFilter<Q extends FilterableQuery>(query: Q, filter?: Record<string, unknown>): Q {
    if (!filter) return query;
    let q = query;
    for (const [key, value] of Object.entries(filter)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) q = q.in(key, value) as Q;
      else if (value === null) q = q.is(key, null) as Q;
      else q = q.eq(key, value) as Q;
    }
    return q;
  }

  async list<T extends TableName>(table: T, filter?: Filter<T>, options?: ListOptions<T>) {
    let q = this.applyFilter(this.from(table).select("*"), filter);
    if (options?.orderBy) q = q.order(options.orderBy, { ascending: options.ascending !== false });
    if (options?.limit) q = q.limit(options.limit);
    const { data, error } = await q;
    if (error) throw new Error(`[supabase] list ${table}: ${error.message}`);
    return (data ?? []) as Tables[T][];
  }

  async get<T extends TableName>(table: T, id: string) {
    const { data, error } = await this.from(table).select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`[supabase] get ${table}: ${error.message}`);
    return (data ?? null) as Tables[T] | null;
  }

  async insert<T extends TableName>(table: T, rows: Tables[T][]) {
    if (!rows.length) return [];
    const { data, error } = await this.from(table).insert(rows).select("*");
    if (error) throw new Error(`[supabase] insert ${table}: ${error.message}`);
    return (data ?? []) as Tables[T][];
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>) {
    const { data, error } = await this.from(table)
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(`[supabase] update ${table}: ${error.message}`);
    return (data ?? null) as Tables[T] | null;
  }

  async remove<T extends TableName>(table: T, filter: Filter<T>) {
    const q = this.applyFilter(this.from(table).delete({ count: "exact" }), filter);
    const { error, count } = await q;
    if (error) throw new Error(`[supabase] delete ${table}: ${error.message}`);
    return count ?? 0;
  }

  async count<T extends TableName>(table: T, filter?: Filter<T>) {
    const q = this.applyFilter(
      this.from(table).select("id", { count: "exact", head: true }),
      filter,
    );
    const { error, count } = await q;
    if (error) throw new Error(`[supabase] count ${table}: ${error.message}`);
    return count ?? 0;
  }
}

interface FilterableQuery {
  eq(column: string, value: unknown): unknown;
  in(column: string, values: readonly unknown[]): unknown;
  is(column: string, value: null): unknown;
}
