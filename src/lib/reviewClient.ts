import type { Review } from "./issues";
import type { Campaign } from "./types";

/**
 * Sends a batch to /api/review and reads the streamed results, calling onProgress as each message finishes.
 * Resolves with the reviews in the same order as `campaigns`.
 */
export async function requestReviews(campaigns: Campaign[], onProgress?: (done: number, total: number) => void): Promise<Review[]> {
  const res = await fetch("/api/review", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ campaigns }),
  });
  if (!res.ok || !res.body) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.error ?? `Review failed (${res.status})`);
  }

  const reviews: Review[] = new Array(campaigns.length);
  let done = 0;
  onProgress?.(0, campaigns.length);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done: finished } = await reader.read();
    if (value) buffer += value;
    const lines = buffer.split("\n");
    buffer = finished ? "" : (lines.pop() ?? "");
    for (const line of lines) {
      if (!line.trim()) continue;
      const { index, review } = JSON.parse(line) as { index: number; review: Review };
      reviews[index] = review;
      onProgress?.(++done, campaigns.length);
    }
    if (finished) break;
  }
  if (done < campaigns.length) throw new Error("The review stopped before every message was checked.");
  return reviews;
}
