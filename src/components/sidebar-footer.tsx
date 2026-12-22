import { LanguageSwitcher } from "@/components/language-switcher";
import { getMessages } from "@/i18n/server";
import { aiStatus } from "@/lib/ai/gemini-client";
import { requireSession } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { SignOutButton } from "./sign-out-button";

/** Signed-in user and AI status. Reads the session, so it renders inside a Suspense boundary. */
export async function SidebarFooter() {
  const { email } = await requireSession();
  const t = (await getMessages()).shell;
  const ai = aiStatus();
  const label = ai.provider === "gemini" ? t.ai.gemini : ai.provider === "mock" ? t.ai.mock : t.ai.none;
  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center gap-1.5">
        <span className={cn("size-1.5 rounded-full", ai.provider === "gemini" ? "bg-emerald-500" : "bg-amber-500")} />
        <span className="text-muted-foreground">{label}</span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-foreground" title={email}>
          {email}
        </span>
        <SignOutButton />
      </div>
      <LanguageSwitcher className="text-muted-foreground" />
    </div>
  );
}

export function SidebarFooterFallback() {
  return <div className="h-12 animate-pulse rounded-md bg-muted" />;
}
