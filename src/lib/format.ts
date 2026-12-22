import type { Locale } from "@/i18n/config";

export function formatRelative(iso: string | null | undefined, locale: Locale = "en") {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const abs = Math.abs(diff);
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [60_000, "second"],
    [3_600_000, "minute"],
    [86_400_000, "hour"],
    [604_800_000, "day"],
    [2_629_800_000, "week"],
    [Infinity, "month"],
  ];
  const divisors: Record<string, number> = {
    second: 1000,
    minute: 60_000,
    hour: 3_600_000,
    day: 86_400_000,
    week: 604_800_000,
    month: 2_629_800_000,
  };
  const [, unit] = units.find(([limit]) => abs < limit)!;
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
    -Math.round(diff / divisors[unit]),
    unit,
  );
}

export function formatDate(iso: string | null | undefined, locale: Locale = "en") {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(locale === "ja" ? "ja-JP" : "en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDuration(ms: number | null | undefined, locale: Locale = "en") {
  if (ms == null || !Number.isFinite(ms)) return "—";
  const [h, mi, se] = locale === "ja" ? ["時間", "分", "秒"] : ["h ", "m ", "s"];
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}${se}`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}${mi}${s % 60}${se}`;
  return `${Math.floor(m / 60)}${h}${m % 60}${mi.trim()}`;
}

export function pct(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${Math.round(n * 100)}%`;
}
