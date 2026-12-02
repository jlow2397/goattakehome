import { reviewCampaigns } from "@/lib/review";
import type { Campaign } from "@/lib/types";
import { toCampaign } from "@/lib/uploads";

const MAX_BATCH = 50;

/**
 * POST { campaigns: [...] } → a stream of newline-delimited JSON, one line per message as soon as its
 * review is done: { "index": 3, "review": { ... } }. Lines can arrive in any order; use `index`.
 */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const list = (body as { campaigns?: unknown })?.campaigns;
  if (!Array.isArray(list) || !list.length) return Response.json({ error: "Send { campaigns: [...] }." }, { status: 400 });
  if (list.length > MAX_BATCH) return Response.json({ error: `At most ${MAX_BATCH} messages per batch.` }, { status: 400 });

  const campaigns: Campaign[] = [];
  for (const [i, item] of list.entries()) {
    try {
      campaigns.push(toCampaign(item, (item as { file?: string })?.file ?? "upload"));
    } catch (e) {
      return Response.json({ error: `Message ${i + 1}: ${(e as Error).message}` }, { status: 400 });
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      await reviewCampaigns(campaigns, (index, review) => controller.enqueue(encoder.encode(JSON.stringify({ index, review }) + "\n")));
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
