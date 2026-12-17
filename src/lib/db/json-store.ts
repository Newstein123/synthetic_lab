import { promises as fs, readFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { matches, type DataStore, type Filter, type ListOptions } from "./store";
import { TABLE_NAMES, type TableName, type Tables } from "./types";

type Data = { [K in TableName]: Tables[K][] };

/**
 * Single-process JSON file store. Keeps data in memory and persists with
 * atomic, coalesced writes. Intended for local development and demos only.
 */
export class JsonStore implements DataStore {
  readonly kind = "json" as const;
  private data: Data;
  private writing: Promise<void> | null = null;
  private dirty = false;

  constructor(private readonly file: string) {
    mkdirSync(path.dirname(file), { recursive: true });
    const empty = Object.fromEntries(TABLE_NAMES.map((t) => [t, []])) as unknown as Data;
    if (existsSync(file)) {
      const parsed = JSON.parse(readFileSync(file, "utf8")) as Partial<Data>;
      this.data = { ...empty, ...parsed };
    } else {
      this.data = empty;
    }
  }

  async list<T extends TableName>(table: T, filter?: Filter<T>, options?: ListOptions<T>) {
    let rows = (this.data[table] as Tables[T][]).filter((r) => matches(r, filter));
    if (options?.orderBy) {
      const key = options.orderBy;
      const dir = options.ascending === false ? -1 : 1;
      rows = [...rows].sort((a, b) => {
        const av = a[key] as unknown as string | number;
        const bv = b[key] as unknown as string | number;
        return av < bv ? -dir : av > bv ? dir : 0;
      });
    }
    if (options?.limit) rows = rows.slice(0, options.limit);
    return structuredClone(rows);
  }

  async get<T extends TableName>(table: T, id: string) {
    const row = (this.data[table] as Tables[T][]).find(
      (r) => (r as { id: string }).id === id,
    );
    return row ? structuredClone(row) : null;
  }

  async insert<T extends TableName>(table: T, rows: Tables[T][]) {
    (this.data[table] as Tables[T][]).push(...structuredClone(rows));
    this.schedulePersist();
    return structuredClone(rows);
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>) {
    const list = this.data[table] as Tables[T][];
    const idx = list.findIndex((r) => (r as { id: string }).id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...structuredClone(patch) };
    this.schedulePersist();
    return structuredClone(list[idx]);
  }

  async remove<T extends TableName>(table: T, filter: Filter<T>) {
    const list = this.data[table] as Tables[T][];
    const keep = list.filter((r) => !matches(r, filter));
    const removed = list.length - keep.length;
    (this.data as Record<string, unknown>)[table] = keep;
    if (removed) this.schedulePersist();
    return removed;
  }

  async count<T extends TableName>(table: T, filter?: Filter<T>) {
    return (this.data[table] as Tables[T][]).filter((r) => matches(r, filter)).length;
  }

  /** Resolves once all pending writes are on disk. */
  async flush() {
    while (this.writing) await this.writing;
  }

  private schedulePersist() {
    this.dirty = true;
    if (this.writing) return;
    this.writing = (async () => {
      while (this.dirty) {
        this.dirty = false;
        const tmp = `${this.file}.${process.pid}.tmp`;
        await fs.writeFile(tmp, JSON.stringify(this.data));
        await fs.rename(tmp, this.file);
      }
      this.writing = null;
    })();
  }
}
