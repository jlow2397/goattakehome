import type { Review } from "@/lib/issues";
import type { Campaign, Channel } from "@/lib/types";

/** Campaigns the user uploads in the browser. They live in localStorage only; the default campaigns/ folder is never touched. */
const KEY = "sudhaven.uploads.v2";
const EVENT = "sudhaven-uploads";
const CHANNELS: Channel[] = ["email", "push", "sms"];

/** Checks one parsed JSON value and returns a Campaign, or throws with a readable reason. */
export function toCampaign(value: unknown, file: string): Campaign {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("not a campaign object");
  const v = value as Record<string, unknown>;
  if (typeof v.campaign_id !== "string" || !v.campaign_id.trim()) throw new Error("missing campaign_id");
  if (!CHANNELS.includes(v.channel as Channel)) throw new Error(`channel must be email, push or sms`);
  if (!v.content || typeof v.content !== "object" || Array.isArray(v.content)) throw new Error("missing content object");
  const content: Record<string, string> = {};
  for (const [k, x] of Object.entries(v.content)) if (typeof x === "string") content[k] = x;
  return {
    campaign_id: v.campaign_id.trim(),
    name: typeof v.name === "string" && v.name.trim() ? v.name : v.campaign_id,
    channel: v.channel as Channel,
    send_at: typeof v.send_at === "string" ? v.send_at : "",
    audience: typeof v.audience === "string" ? v.audience : "",
    featured_skus: Array.isArray(v.featured_skus) ? v.featured_skus.filter((s): s is string => typeof s === "string") : [],
    content,
    file,
  };
}

/** A file may hold one campaign or an array of them. */
export function parseCampaignFile(text: string, file: string): { campaigns: Campaign[]; errors: string[] } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { campaigns: [], errors: [`${file}: not valid JSON`] };
  }
  const items = Array.isArray(json) ? json : [json];
  const campaigns: Campaign[] = [];
  const errors: string[] = [];
  items.forEach((item, i) => {
    try {
      campaigns.push(toCampaign(item, file));
    } catch (e) {
      errors.push(`${file}${items.length > 1 ? ` #${i + 1}` : ""}: ${(e as Error).message}`);
    }
  });
  return { campaigns, errors };
}

/* ---- Store (for useSyncExternalStore) ---- */

/** An uploaded message plus the review it got when it was uploaded. */
export interface StoredUpload {
  campaign: Campaign;
  review: Review | null;
}

export function subscribeUploads(onChange: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && onChange();
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Returns the raw stored string so the snapshot is stable between renders. */
export function readUploadsRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function decodeUploads(raw: string | null): StoredUpload[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.flatMap((item) => {
      try {
        return [{ campaign: toCampaign(item?.campaign, item?.campaign?.file ?? "upload"), review: item?.review ?? null }];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

/** Adds uploads; one with the same campaign_id as an earlier upload replaces it. Throws if storage is unavailable or full. */
export function saveUploads(incoming: StoredUpload[]) {
  const byId = new Map(decodeUploads(readUploadsRaw()).map((u) => [u.campaign.campaign_id, u]));
  for (const u of incoming) byId.set(u.campaign.campaign_id, u);
  window.localStorage.setItem(KEY, JSON.stringify([...byId.values()]));
  window.dispatchEvent(new Event(EVENT));
}

export function clearUploads() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
  window.dispatchEvent(new Event(EVENT));
}
