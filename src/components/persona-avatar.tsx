import { cn } from "@/lib/utils";

const COLORS = ["#4f46e5", "#0d9488", "#d97706", "#db2777", "#2563eb", "#7c3aed", "#059669", "#dc2626"];

function colorFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function PersonaAvatar({
  name,
  seed,
  size = "md",
  className,
}: {
  name: string;
  /** Stable identifier (persona id) that picks the colour. */
  seed?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const initials = name
    .replace(/^mock persona /i, "")
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const sizes = { sm: "size-7 text-[11px]", md: "size-10 text-sm", lg: "size-12 text-base" };
  return (
    <div
      className={cn("flex shrink-0 items-center justify-center rounded-full font-semibold text-white", sizes[size], className)}
      style={{ backgroundColor: colorFor(seed ?? name) }}
      aria-hidden
    >
      {initials}
    </div>
  );
}
