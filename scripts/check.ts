/**
 * Command-line pre-send check.
 *
 *   npm run check                      # checks ./campaigns against ./catalog.csv
 *   npm run check -- path/to/data      # folder holding campaigns/ and catalog.csv
 *   npm run check -- --json            # machine-readable output
 *
 * Exits 1 if any campaign has a blocking issue.
 */
import path from "node:path";
import { runReport } from "../src/lib/data";

const args = process.argv.slice(2);
const json = args.includes("--json");
const root = path.resolve(args.find((a) => !a.startsWith("--")) ?? process.cwd());
const report = runReport(root);

if (json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const icon = { error: "✖", warning: "▲", info: "·" } as const;
  const label = { blocked: "NEEDS FIXES", review: "REVIEW", ready: "READY" } as const;
  for (const e of report.loadErrors) console.log(`✖ Could not load ${e.file}: ${e.error}`);
  for (const r of report.results) {
    const c = r.campaign;
    console.log(`\n${label[r.status].padEnd(11)} ${c.campaign_id}  ${c.channel.padEnd(5)}  ${c.name}  [${c.featured_skus.join(", ")}]`);
    for (const f of r.findings) {
      console.log(`  ${icon[f.severity]} ${f.section} — ${f.title}${f.field ? ` (${f.field})` : ""}: ${f.detail}`);
    }
  }
  const issues = report.catalogIssues.filter((i) => i.severity !== "info");
  if (issues.length) {
    console.log("\nCatalog data issues");
    for (const i of issues) console.log(`  ${icon[i.severity]} ${i.sku} ${i.field}: ${i.detail}`);
  }
  const counts = { blocked: 0, review: 0, ready: 0 };
  for (const r of report.results) counts[r.status]++;
  console.log(`\n${report.results.length} campaigns: ${counts.blocked} need fixes, ${counts.review} need a look, ${counts.ready} ready.`);
}

process.exit(report.results.some((r) => r.status === "blocked") || report.loadErrors.length ? 1 : 0);
