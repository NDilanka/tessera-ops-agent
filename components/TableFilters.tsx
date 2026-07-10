"use client";

// Reusable filter bar that syncs an optional search box and any number of
// dropdowns to the URL query string. Server components read those params and
// re-query, so filtering stays server-driven with shareable URLs.
import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export interface SelectFilter {
  param: string;
  label: string;
  options: { value: string; label: string }[];
}

export function TableFilters({
  searchParam,
  searchPlaceholder,
  selects = [],
}: {
  searchParam?: string;
  searchPlaceholder?: string;
  selects?: SelectFilter[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const setParam = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(params.toString());
      if (value) next.set(key, value);
      else next.delete(key);
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    },
    [params, pathname, router],
  );

  return (
    <div className="toolbar">
      {searchParam && (
        <input
          className="input"
          type="search"
          placeholder={searchPlaceholder ?? "Search…"}
          defaultValue={params.get(searchParam) ?? ""}
          onChange={(e) => setParam(searchParam, e.target.value.trim())}
          aria-label={searchPlaceholder ?? "Search"}
        />
      )}
      {selects.map((s) => (
        <select
          key={s.param}
          className="select"
          value={params.get(s.param) ?? ""}
          onChange={(e) => setParam(s.param, e.target.value)}
          aria-label={s.label}
        >
          <option value="">{s.label}: all</option>
          {s.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ))}
    </div>
  );
}
