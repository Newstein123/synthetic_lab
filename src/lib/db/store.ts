import type { TableName, Tables } from "./types";

export type Filter<T extends TableName> = Partial<{
  [K in keyof Tables[T]]: Tables[T][K] | Tables[T][K][];
}>;

export interface ListOptions<T extends TableName> {
  orderBy?: keyof Tables[T] & string;
  ascending?: boolean;
  limit?: number;
}

/**
 * Minimal table-oriented storage contract. Implemented by a local JSON file
 * store (default for development) and a Supabase/PostgreSQL store.
 * A filter value given as an array means "column IN (...)".
 */
export interface DataStore {
  readonly kind: "json" | "supabase";
  list<T extends TableName>(
    table: T,
    filter?: Filter<T>,
    options?: ListOptions<T>,
  ): Promise<Tables[T][]>;
  get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null>;
  insert<T extends TableName>(table: T, rows: Tables[T][]): Promise<Tables[T][]>;
  update<T extends TableName>(
    table: T,
    id: string,
    patch: Partial<Tables[T]>,
  ): Promise<Tables[T] | null>;
  remove<T extends TableName>(table: T, filter: Filter<T>): Promise<number>;
  count<T extends TableName>(table: T, filter?: Filter<T>): Promise<number>;
}

export function matches<T extends TableName>(row: Tables[T], filter?: Filter<T>): boolean {
  if (!filter) return true;
  for (const [key, expected] of Object.entries(filter)) {
    if (expected === undefined) continue;
    const actual = (row as unknown as Record<string, unknown>)[key];
    if (Array.isArray(expected)) {
      if (!expected.includes(actual as never)) return false;
    } else if (actual !== expected) {
      return false;
    }
  }
  return true;
}
