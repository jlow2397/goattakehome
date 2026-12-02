"use client";

import { useEffect, useRef, useState } from "react";
import { requestReviews } from "@/lib/reviewClient";
import type { Campaign } from "@/lib/types";
import { parseCampaignFile, type StoredUpload } from "@/lib/uploads";
import { Progress } from "./Progress";

const EXAMPLE = `{
  "campaign_id": "CRM-2001",
  "name": "Dish soap reminder",
  "channel": "push",
  "send_at": "2026-12-08T09:00:00-08:00",
  "audience": "Push opt-ins",
  "featured_skus": ["SH-105"],
  "content": {
    "title": "Running low on dish soap?",
    "body": "{{\${first_name} | default: 'Hi'}}, ...",
    "url": "https://www.sudhaven.com/products/...?utm_source=braze&utm_medium=push&utm_campaign=CRM-2001"
  }
}`;

type Phase = { kind: "idle" } | { kind: "loading"; done: number; total: number } | { kind: "done"; added: number };

export function UploadModal({ onClose, onSaved }: { onClose: () => void; onSaved: (uploads: StoredUpload[]) => void }) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const loading = phase.kind === "loading";

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loading, onClose]);

  async function handle(files: FileList | File[] | null) {
    const list = Array.from(files ?? []);
    if (!list.length || loading) return;
    if (input.current) input.current.value = "";

    const campaigns: Campaign[] = [];
    const errs: string[] = [];
    for (const f of list) {
      if (!f.name.toLowerCase().endsWith(".json")) {
        errs.push(`${f.name}: not a .json file`);
        continue;
      }
      const res = parseCampaignFile(await f.text(), f.name);
      campaigns.push(...res.campaigns);
      errs.push(...res.errors);
    }
    setErrors(errs);
    if (!campaigns.length) return;

    setPhase({ kind: "loading", done: 0, total: campaigns.length });
    try {
      const reviews = await requestReviews(campaigns, (done, total) => setPhase({ kind: "loading", done, total }));
      onSaved(campaigns.map((campaign, i) => ({ campaign, review: reviews[i] ?? null })));
    } catch (e) {
      setErrors([...errs, `Review failed: ${(e as Error).message}`]);
      setPhase({ kind: "idle" });
      return;
    }
    if (errs.length) setPhase({ kind: "done", added: campaigns.length });
    else onClose();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-neutral-900/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && !loading && onClose()}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-title"
        tabIndex={-1}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl ring-1 ring-neutral-200 outline-none"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="upload-title" className="text-base font-semibold">
            Upload messages
          </h2>
          <button onClick={onClose} disabled={loading} aria-label="Close" className="-m-1 p-1 text-neutral-400 hover:text-neutral-700 disabled:opacity-40">
            ✕
          </button>
        </div>

        {phase.kind === "loading" ? (
          <div className="py-14">
            <Progress done={phase.done} total={phase.total} />
          </div>
        ) : phase.kind === "done" ? (
          <div className="py-6 text-sm">
            <p>
              Added {phase.added} message{phase.added === 1 ? "" : "s"}. Some entries were skipped:
            </p>
            <ErrorList errors={errors} />
            <button onClick={onClose} className="mt-5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-neutral-700">
              Done
            </button>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-neutral-500">One campaign per file, or an array of campaigns. Each one is checked against the guidelines and catalog after upload.</p>
            <pre className="mt-4 overflow-x-auto rounded-lg bg-neutral-50 p-3 font-mono text-xs leading-relaxed text-neutral-700 ring-1 ring-neutral-200">{EXAMPLE}</pre>
            <p className="mt-2 text-xs text-neutral-500">
              Email uses <code>subject</code>, <code>preheader</code>, <code>body</code>, <code>cta_text</code>, <code>cta_url</code>. SMS uses <code>body</code>.
            </p>

            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handle(e.dataTransfer.files);
              }}
              className={`mt-5 grid w-full place-items-center gap-1 rounded-xl border-2 border-dashed px-4 py-8 text-sm transition-colors ${
                dragging ? "border-neutral-900 bg-neutral-50" : "border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50"
              }`}
            >
              <span className="font-medium text-neutral-700">Drop .json files here</span>
              <span className="text-neutral-500">or click to choose files</span>
            </button>
            <input ref={input} type="file" accept=".json,application/json" multiple hidden onChange={(e) => handle(e.target.files)} />
            <ErrorList errors={errors} />
          </>
        )}
      </div>
    </div>
  );
}

function ErrorList({ errors }: { errors: string[] }) {
  if (!errors.length) return null;
  return (
    <ul className="mt-3 space-y-1 text-xs font-medium text-neutral-900" role="alert">
      {errors.map((e, i) => (
        <li key={i}>{e}</li>
      ))}
    </ul>
  );
}
