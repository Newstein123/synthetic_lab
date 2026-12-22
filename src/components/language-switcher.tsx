"use client";

import { useLocale, useMessages } from "@/i18n/client";
import { LOCALE_COOKIE, LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

function saveLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

/** EN / 日本語 toggle. Saves the choice in a cookie and reloads, so every server-rendered page switches too. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useMessages().common;

  function choose(next: Locale) {
    if (next === locale) return;
    saveLocale(next);
    window.location.reload();
  }

  return (
    <div role="group" aria-label={t.language} className={cn("inline-flex items-center gap-1 text-xs", className)}>
      {LOCALES.map((l, i) => (
        <span key={l} className="inline-flex items-center gap-1">
          {i > 0 && <span aria-hidden className="opacity-40">/</span>}
          <button
            type="button"
            lang={l}
            onClick={() => choose(l)}
            aria-pressed={l === locale}
            className={cn("rounded px-1 py-0.5 hover:underline", l === locale ? "font-semibold" : "opacity-60")}
          >
            {LOCALE_NAMES[l]}
          </button>
        </span>
      ))}
    </div>
  );
}
