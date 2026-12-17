"use client";

import { useRouter } from "next/navigation";
import { NativeSelect } from "@/components/native-select";

/** A select that navigates by setting one query parameter. */
export function NativeSelectNav({
  label,
  value,
  basePath,
  param,
  options,
}: {
  label: string;
  value: string;
  basePath: string;
  param: string;
  options: { value: string; label: string }[];
}) {
  const router = useRouter();
  return (
    <div className="w-56">
      <NativeSelect
        aria-label={label}
        value={value}
        onChange={(e) => router.push(e.target.value ? `${basePath}?${param}=${encodeURIComponent(e.target.value)}` : basePath)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
