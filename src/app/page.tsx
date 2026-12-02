import path from "node:path";
import { Viewer } from "@/components/Viewer";
import { dataRoot, loadCampaigns, loadGuidelines } from "@/lib/data";
import { hasApiKey, loadCatalog } from "@/lib/review";

export const dynamic = "force-dynamic";

/** The viewer starts empty; this week's drafts in campaigns/ are only offered as an optional sample upload. */
export default function Home() {
  const { campaigns } = loadCampaigns(path.join(dataRoot(), "campaigns"));
  campaigns.sort((a, b) => a.send_at.localeCompare(b.send_at));
  // featured_review is free text (and has held injected instructions), so it never reaches the browser.
  const catalog = loadCatalog().map((p) => {
    const row: Partial<typeof p> = { ...p };
    delete row.featured_review;
    return row as Omit<typeof p, "featured_review">;
  });
  return <Viewer samples={campaigns} aiEnabled={hasApiKey()} guidelines={loadGuidelines()} catalog={catalog} />;
}
