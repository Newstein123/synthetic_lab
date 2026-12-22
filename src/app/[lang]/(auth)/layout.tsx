import { Sparkles } from "lucide-react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getMessages } from "@/i18n/server";

export default async function AuthLayout({ children }: LayoutProps<"/[lang]">) {
  const t = (await getMessages()).auth;
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-[oklch(0.25_0.06_268)] p-10 text-white lg:flex">
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles className="size-5" /> SyntheticLab
        </div>
        <div className="max-w-md space-y-4">
          <h2 className="text-3xl leading-tight font-semibold">
            {t.panelTitle}
          </h2>
          <p className="text-white/70">
            {t.panelText}
          </p>
        </div>
        <p className="text-xs text-white/50">
          {t.panelNote}
        </p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          {children}
          <LanguageSwitcher className="mt-8 flex justify-center text-muted-foreground" />
        </div>
      </div>
    </div>
  );
}
