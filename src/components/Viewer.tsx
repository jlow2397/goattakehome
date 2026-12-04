"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ISSUE_LABEL, type IssueCode, type Review } from "@/lib/issues";
import { renderTemplate } from "@/lib/personalization";
import { requestReviews } from "@/lib/reviewClient";
import type { Campaign } from "@/lib/types";
import { clearUploads, decodeUploads, readUploadsRaw, saveUploads, subscribeUploads, type StoredUpload } from "@/lib/uploads";
import { Progress } from "./Progress";
import { ReferencePanel, type CatalogRow, type ReferenceTab } from "./ReferenceDrawer";
import { UploadModal } from "./UploadModal";

const CHANNEL_LABEL: Record<string, string> = {
  email: "Email",
  push: "Push",
  sms: "SMS",
};
const CHANNEL_FILTERS = [
  { id: "all", label: "All" },
  { id: "email", label: "Email" },
  { id: "push", label: "Push" },
  { id: "sms", label: "SMS" },
] as const;
const STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "approved", label: "Approved" },
  { id: "changes", label: "Needs changes" },
] as const;
type ChannelFilter = (typeof CHANNEL_FILTERS)[number]["id"];
type StatusFilter = (typeof STATUS_FILTERS)[number]["id"];

type Item = { key: string; c: Campaign; review: Review | null };

const isApproved = (i: Item) => i.review?.status === "ready";

/**
 * One card: title + upload button + filter chips on top, message list on the left, the selected
 * message with its review on the right. Starts empty; messages arrive through uploads (localStorage).
 */
export function Viewer({
  samples,
  aiEnabled,
  guidelines,
  catalog,
}: {
  samples: Campaign[];
  aiEnabled: boolean;
  guidelines: string;
  catalog: CatalogRow[];
}) {
  const uploadsRaw = useSyncExternalStore(subscribeUploads, readUploadsRaw, () => null);
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const items: Item[] = useMemo(
    () =>
      decodeUploads(uploadsRaw).map((u) => ({
        key: u.campaign.campaign_id,
        c: u.campaign,
        review: u.review,
      })),
    [uploadsRaw],
  );

  const [channel, setChannel] = useState<ChannelFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const visible = useMemo(
    () =>
      items.filter(
        (i) => (channel === "all" || i.c.channel === channel) && (status === "all" || (status === "approved" ? isApproved(i) : !isApproved(i))),
      ),
    [items, channel, status],
  );

  const [key, setKey] = useState<string>();
  const index = Math.max(
    0,
    visible.findIndex((i) => i.key === key),
  );
  const selected = visible[index];

  const [modalOpen, setModalOpen] = useState(false);
  const [drawer, setDrawer] = useState<ReferenceTab | null>(null);
  const closeDrawer = useCallback(() => setDrawer(null), []);
  const [sampleState, setSampleState] = useState<{
    progress: { done: number; total: number } | null;
    error?: string;
  }>({ progress: null });
  const listRef = useRef<HTMLUListElement>(null);
  const paneRef = useRef<HTMLElement>(null);

  const select = useCallback(
    (next: number) => {
      if (!visible.length) return;
      const i = Math.min(visible.length - 1, Math.max(0, next));
      setKey(visible[i].key);
      listRef.current?.querySelectorAll("button")[i]?.scrollIntoView({ block: "nearest" });
      paneRef.current?.scrollTo({ top: 0 });
    },
    [visible],
  );

  // Keyboard: ↑/↓ or j/k to move, Home/End to jump, u to upload.
  useEffect(() => {
    if (modalOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      // Inside the reference panel, arrows scroll the panel.
      if (t?.closest("[data-reference-panel]")) return;
      const moves: Record<string, number> = {
        ArrowDown: index + 1,
        j: index + 1,
        ArrowUp: index - 1,
        k: index - 1,
        Home: 0,
        End: visible.length - 1,
      };
      if (e.key in moves) {
        e.preventDefault();
        select(moves[e.key]);
      } else if (e.key === "u") {
        e.preventDefault();
        setModalOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, visible.length, modalOpen, select]);

  const [summary, setSummary] = useState<{ id: number; total: number; good: number } | null>(null);
  const clearSummary = useCallback(() => setSummary(null), []);

  function afterSave(saved: StoredUpload[]) {
    if (!saved.length) return;
    setChannel("all");
    setStatus("all");
    setKey(saved[0].campaign.campaign_id);
    setSummary({ id: Date.now(), total: saved.length, good: saved.filter((u) => u.review?.status === "ready").length });
  }

  async function loadSamples() {
    setSampleState({ progress: { done: 0, total: samples.length } });
    try {
      const reviews = await requestReviews(samples, (done, total) => setSampleState({ progress: { done, total } }));
      const uploads = samples.map((campaign, i) => ({ campaign, review: reviews[i] ?? null }));
      saveUploads(uploads);
      afterSave(uploads);
      setSampleState({ progress: null });
    } catch (e) {
      setSampleState({ progress: null, error: (e as Error).message });
    }
  }

  const toggleDrawer = (t: ReferenceTab) => setDrawer((open) => (open === t ? null : t));

  function onClearAll() {
    if (!window.confirm(`Clear all ${items.length} message${items.length === 1 ? "" : "s"}? This can't be undone.`)) return;
    clearUploads();
    setKey(undefined);
  }

  return (
    <div className="min-h-screen bg-white p-3 sm:p-5">
      <div className="flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white md:h-[calc(100vh-2.5rem)]">
        {/* Card header: title, upload, filters */}
        <div className="border-b border-neutral-200 px-5 pt-5 pb-4 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">SudHaven Marketing Review</h1>
            <UploadButton onClick={() => setModalOpen(true)} />
          </div>
          {items.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
              <FilterGroup label="Channel" options={CHANNEL_FILTERS} value={channel} onChange={setChannel} />
              <FilterGroup label="Status" options={STATUS_FILTERS} value={status} onChange={setStatus} />
            </div>
          )}
        </div>

        {/* Body and, when open, the reference panel beside it: the panel squeezes the body instead of covering it. */}
        <div className="flex min-h-0 flex-1">
          <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${drawer ? "max-lg:hidden" : ""}`}>
            {!hydrated ? (
              <div className="flex-1" />
            ) : items.length === 0 ? (
              <EmptyState onUpload={() => setModalOpen(true)} onLoadSamples={loadSamples} sampleCount={samples.length} {...sampleState} />
            ) : (
              <div className="grid min-h-0 flex-1 md:grid-cols-[280px_minmax(0,1fr)]">
                <aside className="flex min-h-0 flex-col border-b border-neutral-200 bg-neutral-50 md:border-r md:border-b-0">
                  <ul ref={listRef} className="max-h-72 flex-1 space-y-0.5 overflow-y-auto p-2 md:max-h-none">
                    {visible.map((i, n) => (
                      <li key={i.key}>
                        <button
                          onClick={() => select(n)}
                          aria-current={i.key === selected?.key}
                          className={`flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm ${
                            i.key === selected?.key
                              ? "bg-white font-medium text-neutral-900 ring-1 ring-neutral-200"
                              : "text-neutral-600 hover:bg-white"
                          }`}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{i.c.name}</span>
                            <span className="block text-xs font-normal text-neutral-500">
                              {i.c.campaign_id} · {CHANNEL_LABEL[i.c.channel] ?? i.c.channel}
                            </span>
                          </span>
                          <StatusDot review={i.review} />
                        </button>
                      </li>
                    ))}
                    {visible.length === 0 && <li className="px-3 py-6 text-sm text-neutral-500">No messages match these filters.</li>}
                  </ul>
                </aside>

                <section ref={paneRef} className="@container min-h-0 min-w-0 overflow-y-auto p-6 sm:p-8">
                  {selected ? (
                    <>
                      <ReviewSummary review={selected.review} aiEnabled={aiEnabled} />
                      <Comparison c={selected.c} review={selected.review} />
                    </>
                  ) : (
                    <p className="text-sm text-neutral-500">No messages match these filters.</p>
                  )}
                </section>
              </div>
            )}
          </div>
          {drawer && <ReferencePanel tab={drawer} onClose={closeDrawer} guidelines={guidelines} catalog={catalog} />}
        </div>

        {/* Card footer: housekeeping on the left, reference material on the right */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-neutral-200 px-3 py-2.5 text-sm sm:px-4">
          <div className="flex items-center gap-3">
            {items.length > 0 && (
              <button onClick={onClearAll} className="rounded-md px-2 py-1 text-neutral-600 hover:bg-red-50 hover:text-red-700">
                Clear all
              </button>
            )}
            <span className="hidden px-2 text-xs text-neutral-400 md:inline">↑ ↓ to move · u to upload</span>
          </div>
          <div className="flex items-center gap-1">
            <FooterLink active={drawer === "guidelines"} onClick={() => toggleDrawer("guidelines")}>
              Brand guidelines
            </FooterLink>
            <FooterLink active={drawer === "catalog"} onClick={() => toggleDrawer("catalog")}>
              Catalog
            </FooterLink>
            <FooterLink active={drawer === "rules"} onClick={() => toggleDrawer("rules")}>
              Rules
            </FooterLink>
          </div>
        </div>
      </div>

      {modalOpen && (
        <UploadModal
          onClose={() => setModalOpen(false)}
          onSaved={(uploads) => {
            saveUploads(uploads);
            afterSave(uploads);
          }}
        />
      )}

      {summary && <UploadSummary key={summary.id} total={summary.total} good={summary.good} onDone={clearSummary} />}
    </div>
  );
}

const SUMMARY_MS = 5000;
const FADE_MS = 300;

/** "You uploaded 12 messages…": fades in after an upload is reviewed, fades out after 5 seconds. */
function UploadSummary({ total, good, onDone }: { total: number; good: number; onDone: () => void }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    // Mount hidden, then flip to shown on the next tick so the fade-in transition runs.
    const show = setTimeout(() => setShown(true), 20);
    const hide = setTimeout(() => setShown(false), SUMMARY_MS);
    const done = setTimeout(onDone, SUMMARY_MS + FADE_MS);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
      clearTimeout(done);
    };
  }, [onDone]);

  const review = total - good;
  const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        style={{ transitionDuration: `${FADE_MS}ms` }}
        className={`rounded-xl bg-neutral-900 px-4 py-3 text-sm text-white shadow-lg transition-all ease-out motion-reduce:transition-none ${
          shown ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
        }`}
      >
        <p className="font-medium">
          You uploaded {total} {plural(total, "message", "messages")}.
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-neutral-300">
          {review > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              {review === total && total > 1 ? "All" : review} {plural(review, "needs", "need")} a review
            </span>
          )}
          {good > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {good === total && total > 1 ? "All" : good} {plural(good, "is", "are")} good to send
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

function UploadButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-sm font-medium text-neutral-900 shadow-sm ring-1 ring-neutral-200 hover:bg-neutral-50 hover:shadow"
    >
      <svg
        viewBox="0 0 16 16"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M8 10.5V2.5M5 5.5l3-3 3 3M2.5 10.5v2a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-2" />
      </svg>
      Upload messages
    </button>
  );
}

function FilterGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-2.5" role="group" aria-label={label}>
      <span className="text-xs font-medium text-neutral-500">{label}</span>
      <div className="inline-flex rounded-lg bg-neutral-100 p-0.5">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => onChange(o.id)}
            aria-pressed={value === o.id}
            className={`rounded-md px-3 py-1 text-xs font-medium ${
              value === o.id ? "bg-white text-neutral-900 shadow-sm ring-1 ring-neutral-200" : "text-neutral-500 hover:text-neutral-900"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function FooterLink({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-md px-2 py-1 hover:bg-neutral-100 hover:text-neutral-900 ${active ? "bg-neutral-100 font-medium text-neutral-900" : "text-neutral-600"}`}
    >
      {children}
    </button>
  );
}

function EmptyState({
  onUpload,
  onLoadSamples,
  sampleCount,
  progress,
  error,
}: {
  onUpload: () => void;
  onLoadSamples: () => void;
  sampleCount: number;
  progress: { done: number; total: number } | null;
  error?: string;
}) {
  return (
    <div className="grid flex-1 place-items-center px-5 py-10 sm:px-6">
      <div className="w-full max-w-md rounded-xl bg-neutral-50 p-8 ring-1 ring-neutral-100 sm:p-10">
        {progress ? (
          <Progress done={progress.done} total={progress.total} />
        ) : (
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">No messages yet</h2>
            <p className="mt-1.5 text-sm text-neutral-500">Upload campaign JSON files to check them against the brand guidelines and catalog.</p>
            <div className="mt-5">
              <UploadButton onClick={onUpload} />
            </div>
            {sampleCount > 0 && (
              <p className="mt-3 text-xs text-neutral-500">
                or{" "}
                <button onClick={onLoadSamples} className="underline underline-offset-2 hover:text-neutral-900">
                  load the sample {sampleCount} drafts
                </button>
              </p>
            )}
            {error && (
              <p className="mt-3 text-xs font-medium text-neutral-900" role="alert">
                Couldn&apos;t load them: {error}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function StatusDot({ review }: { review: Review | null }) {
  if (!review) return <span title="Not reviewed" className="mt-1.5 h-2 w-2 shrink-0 rounded-full border border-neutral-300" />;
  if (review.status === "ready") return null;
  return (
    <span
      title={review.status === "blocked" ? "Has issues" : "Needs a look"}
      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${review.status === "blocked" ? "bg-red-500" : "border border-neutral-500"}`}
    />
  );
}

/* ---- Review: labels + one line, then the message and its fix side by side ---- */

function ReviewSummary({ review: r, aiEnabled }: { review: Review | null; aiEnabled: boolean }) {
  if (!r) return <p className="mb-5 text-sm text-neutral-500">Not reviewed yet. Upload it again to check it.</p>;

  // One entry per issue code; when the model ran its wording is already merged in, so rule and model never both show.
  const byCode = new Map<IssueCode, { blocking: boolean; why: string[] }>();
  for (const d of r.details) {
    const e = byCode.get(d.code) ?? { blocking: false, why: [] };
    e.blocking ||= d.blocking;
    e.why.push(d.why);
    byCode.set(d.code, e);
  }
  const source = r.model ? "Checked by Claude Haiku" : "Checked by rules";

  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-center gap-1.5">
        {r.status === "ready" ? (
          <Label tone="green">Approved</Label>
        ) : (
          [...byCode].map(([code, e]) => (
            <Label key={code} tone={e.blocking ? "red" : "grey"} title={e.why.join("\n")}>
              {ISSUE_LABEL[code]}
            </Label>
          ))
        )}
        <span className="ml-auto pl-3 text-xs text-neutral-400">{source}</span>
      </div>
      {r.status !== "ready" && <p className="mt-2.5 text-sm text-neutral-700">{r.result}</p>}
      {r.ai_error && <p className="mt-1 text-xs text-neutral-400">AI review failed ({r.ai_error}), showing rule results.</p>}
      {!r.model && !r.ai_error && !aiEnabled && (
        <p className="mt-1 text-xs text-neutral-400">Add ANTHROPIC_API_KEY to .env.local for suggested fixes.</p>
      )}
    </div>
  );
}

function Label({ tone, title, children }: { tone: "red" | "grey" | "green"; title?: string; children: React.ReactNode }) {
  const tones = {
    red: "bg-red-50 text-red-700 ring-red-200",
    grey: "bg-white text-neutral-700 ring-neutral-300",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  };
  return (
    <span title={title} className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ${tones[tone]}`}>
      {children}
    </span>
  );
}

/** The message as written and, when there's a fix, the suggested version: one box, side by side on wide screens. */
function Comparison({ c, review }: { c: Campaign; review: Review | null }) {
  const [copied, setCopied] = useState(false);
  const fixed = review?.suggested ? { ...c, content: review.suggested } : null;
  const check = review?.suggested_check;
  // What's safe to send: the fix when there is one, the message itself when it's approved.
  const sendable = fixed ?? (review?.status === "ready" ? c : null);

  async function copy() {
    if (!sendable) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(sendable, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <div
      className={`grid overflow-hidden rounded-xl ring-1 ring-neutral-200 ${
        fixed ? "divide-y divide-neutral-200 @3xl:grid-cols-2 @3xl:divide-x @3xl:divide-y-0" : ""
      }`}
    >
      <Column
        title={fixed ? "Current" : "Message"}
        aside={
          !fixed &&
          sendable && (
            <button onClick={copy} className="text-neutral-500 hover:text-neutral-900">
              {copied ? "Copied" : "Copy JSON"}
            </button>
          )
        }
      >
        <Preview c={c} />
      </Column>
      {fixed && (
        <Column
          title="Suggested fix"
          aside={
            <>
              {check && (
                <span className={check.passes ? "text-emerald-700" : "text-red-700"}>
                  {check.passes ? "Passes all checks" : `Still flagged: ${check.remaining.map((code) => ISSUE_LABEL[code]).join(", ")}`}
                </span>
              )}
              <button onClick={copy} className="text-neutral-500 hover:text-neutral-900">
                {copied ? "Copied" : "Copy JSON"}
              </button>
            </>
          }
        >
          <Preview c={fixed} />
        </Column>
      )}
    </div>
  );
}

function Column({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="flex min-h-10 items-center justify-between gap-3 border-b border-neutral-200 bg-neutral-50 px-5 py-2 text-xs">
        <span className="font-medium text-neutral-600">{title}</span>
        {aside && <span className="flex items-center gap-3">{aside}</span>}
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </div>
  );
}

/* ---- Message preview ---- */

/** Personalization tags render with their fallback (or blank if there isn't one). */
const r = (s?: string) => renderTemplate(s ?? "");

function Preview({ c }: { c: Campaign }) {
  const k = c.content;

  if (c.channel === "email") {
    return (
      <article className="max-w-2xl text-neutral-900">
        <h1 className="text-lg font-semibold">{r(k.subject)}</h1>
        {k.preheader && <p className="mt-1 text-neutral-500">{r(k.preheader)}</p>}
        <hr className="my-4 border-neutral-200" />
        <div className="space-y-4 leading-relaxed text-neutral-800">
          {r(k.body)
            .split(/\n{2,}/)
            .map((p, i) => (
              <p key={i} className="whitespace-pre-wrap">
                {p}
              </p>
            ))}
        </div>
        {k.cta_text && (
          <div className="mt-6">
            <span className="inline-block rounded-full bg-neutral-900 px-6 py-2.5 text-sm font-medium text-white">{r(k.cta_text)}</span>
            {k.cta_url && <LinkText url={k.cta_url} />}
          </div>
        )}
      </article>
    );
  }

  if (c.channel === "push") {
    return (
      <div className="max-w-md">
        <div className="flex gap-3 rounded-2xl bg-white p-4 ring-1 ring-neutral-200">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-neutral-900 font-semibold text-white">S</div>
          <div className="min-w-0">
            <div className="font-semibold text-neutral-900">{r(k.title)}</div>
            <div className="text-neutral-700">{r(k.body)}</div>
          </div>
        </div>
        {k.url && <LinkText url={k.url} />}
      </div>
    );
  }

  const smsLinks = (r(k.body).match(/https?:\/\/[^\s]+/g) ?? []).map((u) => u.replace(/[.,!?)]+$/, ""));
  return (
    <div className="max-w-md">
      <div className="whitespace-pre-wrap rounded-2xl rounded-bl-md bg-neutral-100 px-4 py-3 text-neutral-800">{r(k.body)}</div>
      {smsLinks.map((u, i) => (
        <LinkText key={i} url={u} />
      ))}
    </div>
  );
}

/** Where a link goes, shown as text only: previews never link out to the live site. */
function LinkText({ url }: { url: string }) {
  return <p className="mt-2 text-xs break-all text-neutral-500 underline decoration-neutral-300 underline-offset-2">{r(url)}</p>;
}
