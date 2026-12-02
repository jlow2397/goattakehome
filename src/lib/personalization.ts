/**
 * Braze/Liquid personalization tags, e.g. {{${first_name} | default: 'there'}}.
 * Shared by the checker (server) and the preview (client).
 */

export type Segment =
  | { type: "text"; value: string }
  | { type: "tag"; raw: string; attribute: string; fallback: string | null };

// {{ ... }} where the inside may contain ${attr} braces.
export const TAG_RE = /\{\{\s*(?:\$\{\s*([\w.]+)\s*\}|([\w.]+))([^{}]*)\}\}/g;
const DEFAULT_RE = /\|\s*default\s*:\s*(['"])(.*?)\1/;

export function parseTags(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(TAG_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push({ type: "text", value: text.slice(last, idx) });
    const def = (m[3] ?? "").match(DEFAULT_RE);
    out.push({
      type: "tag",
      raw: m[0],
      attribute: m[1] ?? m[2] ?? "",
      fallback: def ? def[2] : null,
    });
    last = idx + m[0].length;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out;
}

/**
 * Render a template the way a subscriber would see it.
 * `profile[attr]` of undefined/"" means the subscriber has no value for that attribute.
 */
export function renderTemplate(text: string, profile: Record<string, string | undefined> = {}): string {
  return parseTags(text)
    .map((s) => {
      if (s.type === "text") return s.value;
      const v = profile[s.attribute];
      if (v) return v;
      return s.fallback ?? "";
    })
    .join("");
}
