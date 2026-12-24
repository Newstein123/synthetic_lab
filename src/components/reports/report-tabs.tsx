"use client";

import { useEffect, useState } from "react";
import { useMessages } from "@/i18n/client";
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
 * links to "#finding-<id>" open the Evidence tab at that finding, and links to
 * "#issue-<n>" open the Issues tab at that issue.
 */
export function ReportTabs({ tabs, evidenceTab = "evidence" }: { tabs: ReportTab[]; evidenceTab?: string }) {
  const t = useMessages().reports;
  const [active, setActive] = useState(tabs[0]?.id);

  useEffect(() => {
    const apply = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (hash.startsWith("tab-") && tabs.some((tab) => tab.id === hash.slice(4))) {
        setActive(hash.slice(4));
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (hash.startsWith("finding-") || (hash.startsWith("issue-") && tabs.some((tab) => tab.id === "issues"))) {
        setActive(hash.startsWith("issue-") ? "issues" : evidenceTab);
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
        aria-label={t.sectionsNav}
        className="sticky top-0 z-10 -mx-4 mb-6 overflow-x-auto border-b bg-background/95 px-4 backdrop-blur lg:top-0 print:hidden"
      >
        <div className="flex gap-1" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active === tab.id}
              onClick={() => {
                setActive(tab.id);
                history.replaceState(null, "", `#tab-${tab.id}`);
              }}
              className={cn(
                "shrink-0 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap transition-colors",
                active === tab.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
              {tab.count !== undefined && <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs">{tab.count}</span>}
            </button>
          ))}
        </div>
      </nav>
      {tabs.map((tab) => (
        <section key={tab.id} role="tabpanel" aria-label={tab.label} className={cn("space-y-6 print:mb-10 print:block", active !== tab.id && "hidden")}>
          <h2 className="hidden text-xl font-semibold print:block">{tab.label}</h2>
          {tab.content}
        </section>
      ))}
    </div>
  );
}
