/** Replaces {name} placeholders. */
export function fmt(message: string, vars: Record<string, string | number> = {}) {
  return message.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}

export interface Plural {
  one: string;
  other: string;
}

/** Picks the singular or plural form, then fills in {count} and any other placeholders. */
export function plural(message: Plural, count: number, vars: Record<string, string | number> = {}) {
  return fmt(count === 1 ? message.one : message.other, { count, ...vars });
}
