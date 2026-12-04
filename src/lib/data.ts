import fs from "node:fs";
import path from "node:path";
import { checkCampaign, checkCatalog } from "./checks";
import { csvToObjects } from "./csv";
import type { Campaign, Report } from "./types";

/**
 * Where the campaign data lives. Defaults to the project root, which holds
 * campaigns/, catalog.csv and brand_guidelines.md (same layout as the brief).
 * Override with CAMPAIGN_DATA_DIR to point at a new week's drafts.
 */
export function dataRoot() {
  // turbopackIgnore: the data files are listed in next.config.ts, so the bundler needn't scan the whole project.
  return path.resolve(/* turbopackIgnore: true */ process.env.CAMPAIGN_DATA_DIR ?? process.cwd());
}

export function loadCampaigns(dir: string) {
  const campaigns: Campaign[] = [];
  const loadErrors: { file: string; error: string }[] = [];
  if (!fs.existsSync(dir)) return { campaigns, loadErrors: [{ file: dir, error: "campaigns folder not found" }] };
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    try {
      const json = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      if (!json.campaign_id || !json.channel || typeof json.content !== "object") throw new Error("missing campaign_id, channel or content");
      campaigns.push({ ...json, featured_skus: json.featured_skus ?? [], file });
    } catch (e) {
      loadErrors.push({ file, error: (e as Error).message });
    }
  }
  return { campaigns, loadErrors };
}

export function loadGuidelines(root = dataRoot()) {
  const p = path.join(root, "brand_guidelines.md");
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
}

export function runReport(root = dataRoot(), campaignsDir = path.join(root, "campaigns")): Report {
  const catalogPath = path.join(root, "catalog.csv");
  const rows = fs.existsSync(catalogPath) ? csvToObjects(fs.readFileSync(catalogPath, "utf8")) : [];
  const { products, issues } = checkCatalog(rows);
  const { campaigns, loadErrors } = loadCampaigns(campaignsDir);
  if (!rows.length) loadErrors.push({ file: "catalog.csv", error: "catalog not found or empty" });

  const results = campaigns
    .map((c) => checkCampaign(c, products))
    .sort((a, b) => a.campaign.send_at.localeCompare(b.campaign.send_at) || a.campaign.campaign_id.localeCompare(b.campaign.campaign_id));

  return { generatedAt: new Date().toISOString(), dataRoot: root, results, catalog: products, catalogIssues: issues, loadErrors };
}
