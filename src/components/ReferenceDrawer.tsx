"use client";

import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { ISSUE_LABEL } from "@/lib/issues";
import { RULE_GROUPS, type RuleSeverity } from "@/lib/ruleCatalog";
import type { Product } from "@/lib/types";

export type CatalogRow = Omit<Product, "featured_review">;
export type ReferenceTab = "guidelines" | "catalog" | "rules";

const TITLES: Record<ReferenceTab, string> = { guidelines: "Brand guidelines", catalog: "Catalog", rules: "Rules" };

const LOW_STOCK = 50;

/**
 * Right-hand panel with the two sources every message is checked against, and the rules that check it. It sits inside the card next to
 * the messages (they shrink to make room), so both can be read at once. Full width on small screens.
 */
export function ReferencePanel({
  tab,
  onClose,
  guidelines,
  catalog,
}: {
  tab: ReferenceTab;
  onClose: () => void;
  guidelines: string;
  catalog: CatalogRow[];
}) {
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    // Block body on purpose: newer browsers return a Promise from scrollTo, which React would treat as a cleanup.
    body.current?.scrollTo({ top: 0 });
  }, [tab]);

  return (
    <aside
      data-reference-panel
      aria-label={TITLES[tab]}
      className="flex min-h-0 w-full shrink-0 flex-col border-neutral-200 bg-white lg:w-[440px] lg:border-l xl:w-[520px]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-5 py-3">
        <h2 className="text-sm font-semibold text-neutral-900">{TITLES[tab]}</h2>
        <button onClick={onClose} aria-label="Close" className="-m-1 p-1 text-neutral-400 hover:text-neutral-800">
          ✕
        </button>
      </div>

      <div ref={body} className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {tab === "guidelines" ? <Markdown text={guidelines} /> : tab === "catalog" ? <CatalogTable rows={catalog} /> : <RulesView />}
      </div>
    </aside>
  );
}

/* ---- Rules ---- */

const SEVERITY: Record<RuleSeverity, { label: string; chip: string }> = {
  blocks: { label: "Blocks sending", chip: "bg-red-50 text-red-700 ring-red-200" },
  look: { label: "Needs a look", chip: "bg-white text-neutral-700 ring-neutral-300" },
  fyi: { label: "Note only", chip: "bg-neutral-100 text-neutral-500 ring-transparent" },
};

function Chip({ severity, children }: { severity: RuleSeverity; children: ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ${SEVERITY[severity].chip}`}>
      {children}
    </span>
  );
}

function RulesView() {
  return (
    <div className="text-sm text-neutral-700">
      <div className="flex flex-wrap gap-2 text-xs">
        {(["blocks", "look", "fyi"] as const).map((s) => (
          <Chip key={s} severity={s}>
            {SEVERITY[s].label}
          </Chip>
        ))}
      </div>

      <div className="mt-4 divide-y divide-neutral-200 overflow-hidden rounded-lg ring-1 ring-neutral-200">
        {RULE_GROUPS.map((g) => (
          <details key={g.section} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 select-none hover:bg-neutral-50 [&::-webkit-details-marker]:hidden">
              <svg
                viewBox="0 0 16 16"
                className="h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform group-open:rotate-90"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M6 3.5 10.5 8 6 12.5" />
              </svg>
              <span className="flex-1 font-medium text-neutral-900">{g.section}</span>
              <span className="text-xs text-neutral-400 tabular-nums">{g.rules.length}</span>
            </summary>
            <ul className="divide-y divide-neutral-100 border-t border-neutral-100 bg-neutral-50/50">
              {g.rules.map((r, i) => (
                <li key={i} className="flex flex-col gap-1.5 py-2.5 pr-3 pl-8 sm:flex-row sm:items-start sm:gap-3">
                  <div className="sm:w-44 sm:shrink-0">
                    <Chip severity={r.severity}>{r.code ? ISSUE_LABEL[r.code] : "Note"}</Chip>
                  </div>
                  <p className="text-neutral-700">{r.checks}</p>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      <p className="mt-4 text-xs text-neutral-400">Source: src/lib/checks.ts</p>
    </div>
  );
}

/* ---- Catalog ---- */

function CatalogTable({ rows }: { rows: CatalogRow[] }) {
  if (!rows.length) return <p className="text-sm text-neutral-500">catalog.csv wasn&apos;t found.</p>;
  const sorted = [...rows].sort((a, b) => a.sku.localeCompare(b.sku));
  return (
    <div className="-mx-6 overflow-x-auto px-6">
      {/* Fixed widths so every row lines up; only the product column flexes. */}
      <table className="w-full min-w-[440px] table-fixed text-left text-sm">
        <colgroup>
          <col className="w-14" />
          <col />
          <col className="w-28" />
          <col className="w-12" />
          <col className="w-12" />
          <col className="w-12" />
        </colgroup>
        <thead className="text-xs text-neutral-500">
          <tr className="border-b border-neutral-200">
            <th className="py-2 pr-3 font-medium">SKU</th>
            <th className="py-2 pr-3 font-medium">Product</th>
            <th className="py-2 pr-3 font-medium">Size</th>
            <th className="py-2 pr-3 text-right font-medium">Price</th>
            <th className="py-2 pr-3 text-right font-medium">Stock</th>
            <th className="py-2 font-medium" title="Biodegradable">
              Bio.
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.sku} className="border-b border-neutral-100 align-top">
              <td className="py-2 pr-3 font-mono text-xs whitespace-nowrap text-neutral-500">{p.sku}</td>
              <td className="py-2 pr-3">
                <span className="text-neutral-900">{p.product_name}</span>
                <span className="block text-xs text-neutral-500">{p.category}</span>
                <span title={p.product_url} className="block truncate text-xs text-neutral-400 underline decoration-neutral-300 underline-offset-2">
                  {p.product_url.replace(/^https?:\/\/(www\.)?sudhaven\.com/, "")}
                </span>
              </td>
              <td className="py-2 pr-3 text-neutral-600">{p.size}</td>
              <td className="py-2 pr-3 text-right whitespace-nowrap tabular-nums">${Number.isInteger(p.price) ? p.price : p.price.toFixed(2)}</td>
              <td className="py-2 pr-3 text-right whitespace-nowrap tabular-nums">
                {p.stock <= 0 ? (
                  <span title="Out of stock" className="font-medium text-red-600">
                    0
                  </span>
                ) : (
                  <span title={p.stock <= LOW_STOCK ? "Low stock" : undefined} className={p.stock <= LOW_STOCK ? "font-semibold text-yellow-700" : undefined}>
                    {p.stock}
                  </span>
                )}
              </td>
              <td className="py-2 text-neutral-900">
                {p.biodegradable?.trim().toLowerCase() === "yes" ? (
                  <svg viewBox="0 0 16 16" className="mt-0.5 h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Biodegradable">
                    <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                  </svg>
                ) : (
                  <span className="sr-only">Not biodegradable</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---- Minimal markdown for brand_guidelines.md: headings, bullets, paragraphs, **bold**, `code` ---- */

function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`"))
      return (
        <code key={i} className="rounded bg-neutral-100 px-1 py-0.5 font-mono text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

function Markdown({ text }: { text: string }) {
  if (!text.trim()) return <p className="text-sm text-neutral-500">brand_guidelines.md wasn&apos;t found.</p>;
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) {
      blocks.push(
        <p key={blocks.length} className="text-sm leading-relaxed text-neutral-700">
          {inline(para.join(" "))}
        </p>,
      );
      para = [];
    }
    if (list.length) {
      blocks.push(
        <ul key={blocks.length} className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-neutral-700 marker:text-neutral-400">
          {list.map((li, i) => (
            <li key={i}>{inline(li)}</li>
          ))}
        </ul>,
      );
      list = [];
    }
  };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const h = line.match(/^(#{1,3})\s+(.*)/);
    if (h) {
      flush();
      blocks.push(
        h[1].length === 1 ? (
          <h2 key={blocks.length} className="text-lg font-semibold text-neutral-900">
            {inline(h[2])}
          </h2>
        ) : (
          <h3 key={blocks.length} className="pt-3 text-sm font-semibold text-neutral-900">
            {inline(h[2])}
          </h3>
        ),
      );
    } else if (/^\s*[-*]\s+/.test(line)) {
      if (para.length) flush();
      list.push(line.replace(/^\s*[-*]\s+/, ""));
    } else if (!line.trim()) {
      flush();
    } else {
      if (list.length) flush();
      para.push(line.trim());
    }
  }
  flush();
  return <div className="max-w-prose space-y-3">{blocks}</div>;
}
