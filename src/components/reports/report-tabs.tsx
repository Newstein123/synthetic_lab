"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface ReportTab {
  id: string;
  label: string;
  count?: number;
  content: React.ReactNode;
}

/**
 * Tabbed report body. All panels are rendered (only the active one is shown on
 * screen; print shows every panel in order). Links to "#tab-<id>" switch tabs,
 * and links to "#finding-<id>" open the Evidence tab at that finding.
 */
export function ReportTabs({ tabs, evidenceTab = "evidence" }: { tabs: ReportTab[]; evidenceTab?: string }) {
  const [active, setActive] = useState(tabs[0]?.id);

  useEffect(() => {
    const apply = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (hash.startsWith("tab-") && tabs.some((t) => t.id === hash.slice(4))) {
        setActive(hash.slice(4));
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (hash.startsWith("finding-")) {
        setActive(evidenceTab);
        requestAnimationFrame(() => {
          const el = document.getElementById(hash);
          if (el instanceof HTMLDetailsElement) el.open = true;
          el?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
    };
    // Printing (PDF) shows every tab; also expand collapsed evidence so nothing is hidden.
    const expand = () => document.querySelectorAll("details").forEach((d) => (d.open = true));
    apply();
    window.addEventListener("hashchange", apply);
    window.addEventListener("beforeprint", expand);
    return () => {
      window.removeEventListener("hashchange", apply);
      window.removeEventListener("beforeprint", expand);
    };
  }, [tabs, evidenceTab]);

  return (
    <div>
      <nav
        aria-label="Report sections"
        className="sticky top-0 z-10 -mx-4 mb-6 overflow-x-auto border-b bg-background/95 px-4 backdrop-blur lg:top-0 print:hidden"
      >
        <div className="flex gap-1" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active === t.id}
              onClick={() => {
                setActive(t.id);
                history.replaceState(null, "", `#tab-${t.id}`);
              }}
              className={cn(
                "shrink-0 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap transition-colors",
                active === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              {t.count !== undefined && <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs">{t.count}</span>}
            </button>
          ))}
        </div>
      </nav>
      {tabs.map((t) => (
        <section key={t.id} role="tabpanel" aria-label={t.label} className={cn("space-y-6 print:mb-10 print:block", active !== t.id && "hidden")}>
          <h2 className="hidden text-xl font-semibold print:block">{t.label}</h2>
          {t.content}
        </section>
      ))}
    </div>
  );
}
