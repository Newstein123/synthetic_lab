import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getMessages } from "@/i18n/server";
import { fmt } from "@/i18n/format";
import { cn } from "cn";

/** Previous / next links for a list paged with ?page=N; keeps the page's other query parameters. */
export async function Pagination({
  page,
  pageSize,
  total,
  path,
  params = {},
}: {
  page: number;
  pageSize: number;
  total: number;
  path: string;
  params?: Record<string, string | undefined>;
}) {
  const t = (await getMessages()).shell.pagination;
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  const href = (n: number) => {
    const query = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])));
    if (n > 1) query.set("page", String(n));
    const qs = query.toString();
    return qs ? `${path}?${qs}` : path;
  };
  // cn() so the outline's border wins over the base border-transparent.
  const button = cn(buttonVariants({ variant: "outline", size: "sm" }));
  const link = (n: number, label: string, icon: React.ReactNode, disabled: boolean) =>
    disabled ? (
      <span aria-disabled className={cn(button, "pointer-events-none opacity-50")}>
        {icon}
        {label}
      </span>
    ) : (
      <Link href={href(n)} className={button}>
        {icon}
        {label}
      </Link>
    );
  return (
    <nav aria-label={t.label} className="mt-4 flex items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        {fmt(t.range, { from: (page - 1) * pageSize + 1, to: Math.min(page * pageSize, total), total })}
      </p>
      <div className="flex gap-2">
        {link(page - 1, t.previous, <ChevronLeft />, page <= 1)}
        {link(page + 1, t.next, <ChevronRight className="order-last" />, page >= pages)}
      </div>
    </nav>
  );
}
