# SudHaven pre-send check

A viewer and checker for SudHaven's CRM campaign drafts. Each draft is shown as an email, push notification or SMS preview. Underneath, it lists what's wrong with the draft (as fixed issue codes), why, and a suggested fixed version. The checks run against `catalog.csv` and `brand_guidelines.md`.

## Run it

Needs Node 20+.

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY
npm run dev                  # open http://localhost:3000
```

Without a key, the app still runs every rule check. You just don't get the AI explanations and suggested fixes.

Command-line check (exits with code 1 if anything needs fixing, so it can gate a pipeline):

```bash
npm run check
npm run check -- /path/to/folder        # folder containing campaigns/ and catalog.csv
npm run check -- --json                 # machine-readable
```

### Checking a new week's drafts

Put the new JSON files in `campaigns/` and replace `catalog.csv`, then refresh the page. The data is re-read on every request. To point the viewer at a different folder:

```bash
CAMPAIGN_DATA_DIR=/path/to/folder npm run dev
```

## What's in the viewer

The page starts empty. Upload campaign JSON files, or click "load this week's 12 drafts" in the empty state to run the drafts in `campaigns/` through the same flow. Everything sits in one card. The top row has the title and **Upload messages**, with labelled filter groups below it for channel (All / Email / Push / SMS) and status (All / Approved / Needs changes). The message list is on the left and the selected message is on the right. The card footer has **Clear all** and the keyboard shortcuts on the left. On the right are **Brand guidelines**, **Catalog** and **Rules**, which open a side panel inside the card. The messages shrink to make room, so you can read both at once. **Rules** explains how the checks work and lists every rule with its severity. The catalog leaves out the free-text review field. Below each message:

- **Labels**: a green **Approved** label when the message is ready. Otherwise there's one label per problem (`WRONG_PRICE`, `FALSE_SCARCITY`, `MISSING_FALLBACK`, …; the full list is in [`src/lib/issues.ts`](src/lib/issues.ts)). Red labels block sending and grey ones need a person to decide. Hover a label to see why it was flagged.
- **Result**: one short sentence on what to change. It's hidden when the message is approved.
- **Current | Suggested fix**: one box with the message as written next to the rewritten version, side by side on wide screens and stacked on narrow ones. The fix has been re-run through the rule checks, and the box says whether it passes. When no copy edit can fix the problem (e.g. out of stock), only the message is shown.

Each issue is shown once. When Haiku ran, its wording replaces the rule checker's for the same issue code. Without a key, the rule wording is shown instead.

Links are never clickable: each preview shows the URL it points to as plain text under the button, notification or text message. Personalization tags show their fallback value, or nothing if there's no fallback. For example, CRM-1042 shows ", our Lavender…".

**Upload messages** opens a dialog showing the expected format and a drop area. You can add one campaign per file or an array of campaigns. A progress bar fills as each message's review comes back. The whole batch is then saved with its results in this browser's localStorage. Uploading a `campaign_id` again replaces the earlier one. **Clear all** clears the list and returns to the empty state. Approved messages and suggested fixes have a **Copy JSON** button.

Keyboard: `↑`/`↓` or `j`/`k` to move, `Home`/`End` to jump, `u` to upload, `Esc` to close the dialog or side panel.

## How a message is reviewed

`POST /api/review` with `{ "campaigns": [...] }` reviews a batch, running up to 4 at a time. The response is streamed as newline-delimited JSON, one `{ "index": 3, "review": { ... } }` line per message as soon as it's done (in any order), which is what drives the progress bar. For each message:

1. **Rule checks** ([`src/lib/checks.ts`](src/lib/checks.ts)) find the problems. These are the source of truth, and each one maps to an issue code.
2. **Claude Haiku** (`claude-haiku-5-5`) gets the guidelines, the catalog rows for the products in the message, and the rule findings. It returns JSON in a fixed format (`result`, `issues` limited to the code list, and `suggested_fields`). It explains each finding in plain language and rewrites the copy. It can raise extra issues, but those are kept only when the text they quote really appears in the message.
3. **Re-check**: the rewrite goes back through the rule checks. If it still breaks a rule that a copy edit can fix, Haiku gets one more try with the failures. Some problems can't be fixed in copy, such as an out-of-stock product. For those, the result line says what to do instead.

The response for each message:

```json
{
  "campaign_id": "CRM-1043",
  "result": "Fix the price before sending: Citrus Degreaser is $14, not $11.",
  "has_issues": true,
  "issues": ["WRONG_PRICE"],
  "details": [{ "code": "WRONG_PRICE", "source": "rule", "blocking": true, "why": "…", "quote": "$11" }],
  "status": "blocked",
  "suggested": { "subject": "…", "body": "…" },
  "suggested_check": { "passes": true, "remaining": [] },
  "model": "claude-haiku-5-5",
  "usage": { "input_tokens": 586, "output_tokens": 237, "cache_write_tokens": 2313, "cache_read_tokens": 0, "calls": 1, "cost_usd": 0.00047 }
}
```

Results are cached in `.cache/reviews/`, keyed by the message, its catalog rows, the guidelines and the prompt version. Reloading costs nothing, and editing a message or the catalog triggers a fresh review. If the API call fails, that message falls back to rule results and the page shows why.

### Cost

`usage.cost_usd` is the list-price cost of the Haiku calls for that message, including the retry if there was one. The server also logs it per message. Running all 12 of this week's drafts costs **about $0.006 in total**: about **$0.0005 per message** on average, $0.0011 at most. Every draft needed only one call. That's roughly 20× under a 1¢-per-message budget. Cached results cost nothing.

## How the checks work

All checks are deterministic rules in [`src/lib/checks.ts`](src/lib/checks.ts). There's no LLM, so results are repeatable and every flag points to exact text. Severity:

- **Must fix**: breaks a written guideline (wrong price, out of stock, banned claim, missing fallback, bad link, over length, …).
- **Check**: likely wrong but needs judgment (e.g. a plant-based claim that's close to, but not exactly, an approved line).
- **FYI**: context only, and doesn't affect status (low stock, unverifiable SMS short-link destination).

Catalog text fields (like `featured_review`) are treated purely as data. Any instructions inside them are ignored and flagged.
