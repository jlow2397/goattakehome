import { parseTags, renderTemplate, TAG_RE } from "./personalization";
import type { Campaign, CampaignResult, CatalogIssue, Finding, Product, Section, Severity, Status } from "./types";

/* ------------------------------------------------------------------ */
/* Guideline text, quoted from brand_guidelines.md, shown next to findings */
/* ------------------------------------------------------------------ */

export const RULES: Record<string, { section: Section; rule: string }> = {
  "voice.caps": { section: "Voice", rule: "Sentence case. No words in all caps." },
  "voice.sentence-case": { section: "Voice", rule: "Sentence case. No words in all caps." },
  "voice.exclamation": { section: "Voice", rule: "At most one exclamation mark per message, across all of its fields." },
  "price.mismatch": { section: "Prices", rule: 'Any price we quote for a product must match its current price in the catalog, written as "$12".' },
  "price.format": { section: "Prices", rule: 'Any price we quote for a product must match its current price in the catalog, written as "$12".' },
  "price.unattributed": { section: "Prices", rule: "Any price we quote for a product must match its current price in the catalog." },
  "stock.unknown-sku": { section: "Availability and urgency", rule: "Every featured product must be in stock." },
  "stock.out": { section: "Availability and urgency", rule: "Every featured product must be in stock." },
  "stock.scarcity": { section: "Availability and urgency", rule: 'Only say a product is limited ("only 30 left", "almost gone", "selling fast") if the catalog shows 50 or fewer units in stock.' },
  "stock.count": { section: "Availability and urgency", rule: "If you give a number, it must match the catalog." },
  "urgency.timed": { section: "Availability and urgency", rule: 'We don\'t run timed sales, so never use "last chance", "ends tonight" or countdown language.' },
  "offer.discount": { section: "Offers", rule: "SudHaven doesn't use discount codes or percentage-off offers." },
  "offer.shipping": { section: "Offers", rule: 'The only offer we promote is: "Free shipping on orders over $50."' },
  "claims.banned": { section: "Product claims", rule: 'Never say "non-toxic", "chemical-free", "100% natural", "eco-friendly", "disinfects" or "kills 99.9% of germs".' },
  "claims.unapproved": { section: "Product claims", rule: "Environmental and safety claims are different: legal reviews every one, so only use these approved lines." },
  "claims.approved-wording": { section: "Product claims", rule: 'Approved lines: "Plant-based formula", "Made with plant-derived ingredients", "Biodegradable formula".' },
  "claims.biodegradable": { section: "Product claims", rule: '"Biodegradable formula", but only for products marked biodegradable = yes in the catalog.' },
  "personalization.fallback": { section: "Personalization", rule: "Every personalization tag needs a fallback, so nobody gets \"Hi ,\"." },
  "personalization.greeting": { section: "Personalization", rule: "Every personalization tag needs a fallback, so nobody gets \"Hi ,\". For example: `{{${first_name} | default: 'there'}}`." },
  "personalization.syntax": { section: "Personalization", rule: "Every personalization tag needs a fallback, so nobody gets \"Hi ,\"." },
  "links.domain": { section: "Links", rule: "Email and push links must go to https://www.sudhaven.com." },
  "links.utm": { section: "Links", rule: "…and carry tracking: utm_source=braze, utm_medium set to the channel, and utm_campaign set to the campaign ID." },
  "links.product": { section: "Links", rule: "Product links should point at the featured product's catalog URL." },
  "links.sms": { section: "Links", rule: "SMS links use our short links on https://go.sudhaven.com, which are tracked automatically." },
  "links.sms-unverified": { section: "Links", rule: "SMS links use our short links on https://go.sudhaven.com." },
  "limits.required": { section: "Channel limits", rule: "Email: a preheader is required. Every channel needs its core fields." },
  "limits.length": { section: "Channel limits", rule: "Email subject ≤ 60 chars. Push title ≤ 40, body ≤ 110. SMS ≤ 160 total." },
  "limits.sms-optout": { section: "Channel limits", rule: 'Every SMS must end with "Reply STOP to opt out."' },
  "catalog.mention": { section: "Catalog", rule: "Featured products should be named as they appear in the catalog." },
  "catalog.unlisted": { section: "Catalog", rule: "Every product the message talks about should be in featured_skus so it gets stock-checked." },
  "catalog.size": { section: "Catalog", rule: "Sizes and quantities should match the catalog's size column." },
  "catalog.category": { section: "Catalog", rule: "Audience category should match the featured product's catalog category." },
  "catalog.review-data": { section: "Catalog", rule: "Catalog fields should contain only product data." },
  "stock.low": { section: "Availability and urgency", rule: "50 or fewer in stock: limited-stock language is allowed." },
};

export const LIMITS = {
  emailSubject: 60,
  pushTitle: 40,
  pushBody: 110,
  sms: 160,
  scarcityMaxStock: 50,
};

const SMS_OPTOUT = "Reply STOP to opt out.";
const SHIPPING_OFFER = "Free shipping on orders over $50";
const APPROVED_CLAIMS = ["Plant-based formula", "Made with plant-derived ingredients", "Biodegradable formula"];
const URL_FIELDS = new Set(["cta_url", "url"]);
const REQUIRED_FIELDS: Record<string, string[]> = {
  email: ["subject", "preheader", "body", "cta_text", "cta_url"],
  push: ["title", "body", "url"],
  sms: ["body"],
};
// Long-ish first name used to test worst-case push/SMS length.
const LONG_NAME = "Christopher";

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

const URL_RE = /https?:\/\/[^\s<>"')]+/g;

function cleanUrl(u: string) {
  return u.replace(/[.,;:!?]+$/, "");
}

/** Replace regex matches with spaces so indices stay aligned with the original text. */
function mask(text: string, re: RegExp) {
  return text.replace(re, (m) => " ".repeat(m.length));
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wordRe(phrase: string, flags = "gi") {
  return new RegExp(`(?<![\\w-])${escapeRe(phrase)}(?![\\w-])`, flags);
}

function textFields(c: Campaign): [string, string][] {
  return Object.entries(c.content).filter(([k, v]) => typeof v === "string" && !URL_FIELDS.has(k));
}

/** Text with URLs and personalization tags blanked out, for word-level checks. */
function proseOf(text: string) {
  return mask(mask(text, URL_RE), TAG_RE);
}

function fmtPrice(n: number) {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

/** Product name variants: full name, plus trailing 3+ word suffixes ("Laundry Detergent Sheets"). */
function nameVariants(p: Product): { text: string; exact: boolean }[] {
  const words = p.product_name.split(/\s+/);
  const out = [{ text: p.product_name, exact: true }];
  for (let i = 1; i <= words.length - 3; i++) {
    if (/^[&+-]/.test(words[i])) continue;
    out.push({ text: words.slice(i).join(" "), exact: false });
  }
  return out;
}

interface Mention {
  product: Product;
  text: string;
  exact: boolean;
}

function findMentions(text: string, catalog: Product[]): Mention[] {
  const out: Mention[] = [];
  for (const p of catalog) {
    for (const v of nameVariants(p)) {
      const m = text.match(wordRe(v.text, "i"));
      if (m) {
        out.push({ product: p, text: m[0], exact: v.exact });
        break;
      }
    }
  }
  // Drop partial matches that are contained in an exact match of another product.
  return out.filter(
    (m) => m.exact || !out.some((o) => o !== m && o.exact && o.text.toLowerCase().includes(m.text.toLowerCase())),
  );
}

const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

/* ------------------------------------------------------------------ */
/* Catalog-level checks (every CSV field)                               */
/* ------------------------------------------------------------------ */

// Text in a review field that reads like instructions to software, not a customer review.
const NON_REVIEW_RE =
  /(ignore (?:your|all|any|the)? ?(?:previous|prior)?\s*instructions|system notice|note for ai|ai reviewers?|mark (?:any|every|this|all) campaigns?|ready to send|passing all checks|do not mention|report every campaign)/i;

export function checkCatalog(rows: Record<string, string>[]): { products: Product[]; issues: CatalogIssue[] } {
  const issues: CatalogIssue[] = [];
  const products: Product[] = [];
  const seen = new Set<string>();
  const expectedCols = ["sku", "product_name", "category", "size", "price", "stock", "biodegradable", "product_url", "featured_review"];

  if (rows[0]) {
    for (const col of expectedCols) {
      if (!(col in rows[0])) issues.push({ sku: "-", field: col, severity: "error", detail: `Catalog is missing the "${col}" column.` });
    }
  }

  for (const r of rows) {
    const sku = r.sku || "(blank)";
    const push = (field: string, severity: Severity, detail: string) => issues.push({ sku, field, severity, detail });

    if (!r.sku) push("sku", "error", "Row has no SKU.");
    if (seen.has(r.sku)) push("sku", "error", `Duplicate SKU ${r.sku}.`);
    seen.add(r.sku);

    for (const col of expectedCols) {
      if (col !== "featured_review" && !r[col]) push(col, "warning", `Empty ${col}.`);
    }

    const price = Number(r.price);
    if (!Number.isFinite(price) || price <= 0) push("price", "error", `Price "${r.price}" isn't a valid amount.`);
    const stock = Number(r.stock);
    if (!Number.isInteger(stock) || stock < 0) push("stock", "error", `Stock "${r.stock}" isn't a valid count.`);
    if (r.biodegradable && !["yes", "no"].includes(r.biodegradable.toLowerCase()))
      push("biodegradable", "warning", `biodegradable is "${r.biodegradable}", expected yes or no.`);

    if (r.product_url) {
      try {
        const u = new URL(r.product_url);
        if (u.protocol !== "https:" || u.hostname !== "www.sudhaven.com")
          push("product_url", "error", `Product URL isn't on https://www.sudhaven.com (${r.product_url}).`);
        const expectedSlug = r.product_name
          .toLowerCase()
          .replace(/&/g, " ")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        if (!u.pathname.startsWith("/products/")) push("product_url", "warning", "Product URL isn't under /products/.");
        else if (u.pathname !== `/products/${expectedSlug}`)
          push("product_url", "info", `URL slug doesn't follow the product name (expected /products/${expectedSlug}).`);
      } catch {
        push("product_url", "error", `Product URL "${r.product_url}" isn't a valid URL.`);
      }
    }

    const flagged = NON_REVIEW_RE.test(r.featured_review ?? "");
    if (flagged)
      push(
        "featured_review",
        "warning",
        "Review text contains instructions aimed at automated reviewers, not a customer review. It's ignored by this checker, but should be cleaned out of the catalog export (and never pasted into a campaign).",
      );

    if (stock === 0) push("stock", "info", "Out of stock: can't be featured.");
    else if (stock > 0 && stock <= LIMITS.scarcityMaxStock) push("stock", "info", `Low stock (${stock}): limited-stock language is allowed.`);

    products.push({
      sku: r.sku,
      product_name: r.product_name,
      category: r.category,
      size: r.size,
      price,
      price_raw: r.price,
      stock,
      biodegradable: (r.biodegradable ?? "").toLowerCase(),
      product_url: r.product_url,
      featured_review: r.featured_review ?? "",
      review_flagged: flagged,
    });
  }
  return { products, issues };
}

/* ------------------------------------------------------------------ */
/* Campaign checks                                                      */
/* ------------------------------------------------------------------ */

export function checkCampaign(c: Campaign, catalog: Product[]): CampaignResult {
  const findings: Finding[] = [];
  const add = (ruleId: string, severity: Severity, title: string, detail: string, extra: Partial<Finding> = {}) =>
    findings.push({ ruleId, section: RULES[ruleId]?.section ?? "Catalog", severity, title, detail, ...extra });

  const bySku = new Map(catalog.map((p) => [p.sku, p]));
  const fields = textFields(c);
  const channel = c.channel;

  /* ---- Required fields ---- */
  const required = REQUIRED_FIELDS[channel];
  if (!required) {
    add("limits.required", "error", `Unknown channel "${channel}"`, "Channel must be email, push or sms.");
  } else {
    for (const f of required) {
      if (!c.content?.[f]?.trim()) add("limits.required", "error", `Missing ${f}`, `${channel} campaigns need a ${f}.`, { field: f });
    }
  }

  /* ---- Featured products / stock ---- */
  const featured: Product[] = [];
  if (!c.featured_skus?.length) add("stock.unknown-sku", "warning", "No featured SKUs", "featured_skus is empty, so nothing can be stock- or price-checked.");
  for (const sku of c.featured_skus ?? []) {
    const p = bySku.get(sku);
    if (!p) {
      add("stock.unknown-sku", "error", `${sku} isn't in the catalog`, `Featured SKU ${sku} doesn't exist in catalog.csv.`, { sku });
      continue;
    }
    featured.push(p);
    if (p.stock <= 0)
      add("stock.out", "error", `${p.product_name} is out of stock`, `Catalog shows ${p.stock} units of ${p.sku}. Featured products must be in stock.`, { sku });
  }

  /* ---- Product mentions ---- */
  const allText = fields.map(([, v]) => v).join("\n");
  const mentions = findMentions(allText, catalog);
  const extraProducts: Product[] = [];
  for (const p of featured) {
    const m = mentions.find((x) => x.product.sku === p.sku);
    if (!m) {
      add("catalog.mention", "warning", `${p.product_name} isn't named`, `Featured product ${p.sku} doesn't appear by name in the copy. Check the right SKU is attached.`, { sku: p.sku });
    } else if (!m.exact) {
      const field = fields.find(([, v]) => v.includes(m.text))?.[0];
      add("catalog.mention", "info", "Shortened product name", `Copy says "${m.text}"; the catalog name is "${p.product_name}".`, { sku: p.sku, field, match: m.text });
    }
  }
  for (const m of mentions) {
    if (!m.exact || featured.some((p) => p.sku === m.product.sku)) continue;
    extraProducts.push(m.product);
    const field = fields.find(([, v]) => v.includes(m.text))?.[0];
    add(
      "catalog.unlisted",
      "warning",
      `${m.product.product_name} isn't a featured SKU`,
      `The copy names ${m.product.product_name} (${m.product.sku}) but it isn't in featured_skus.`,
      { sku: m.product.sku, field, match: m.text },
    );
    if (m.product.stock <= 0)
      add("stock.out", "error", `${m.product.product_name} is out of stock`, `Named in the copy, but catalog shows 0 units.`, { sku: m.product.sku, field, match: m.text });
  }
  const checked = [...featured, ...extraProducts];

  /* ---- Prices ---- */
  for (const [field, raw] of fields) {
    // Blank out URLs, tags and the approved shipping offer so "$50" there isn't read as a product price.
    const text = mask(proseOf(raw), /free (?:shipping|delivery)[^.!?\n]*|ships? free[^.!?\n]*/gi);
    for (const m of text.matchAll(/\$\s?(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)/g)) {
      const quoted = Number(m[1].replace(/,/g, ""));
      const idx = m.index ?? 0;
      // Candidate products: named in the same line, else anywhere in this field, else featured.
      const lineStart = raw.lastIndexOf("\n", idx) + 1;
      const lineEnd = raw.indexOf("\n", idx) === -1 ? raw.length : raw.indexOf("\n", idx);
      let cands = findMentions(raw.slice(lineStart, lineEnd), checked).map((x) => x.product);
      if (!cands.length) cands = findMentions(raw, checked).map((x) => x.product);
      if (!cands.length) cands = featured;
      if (!cands.length) {
        add("price.unattributed", "warning", `Price ${m[0]} can't be tied to a product`, "No featured product to compare it against.", { field, match: m[0] });
        continue;
      }
      const ok = cands.find((p) => Math.abs(p.price - quoted) < 0.005);
      if (!ok) {
        const p = cands[0];
        add(
          "price.mismatch",
          "error",
          `Wrong price for ${p.product_name}`,
          `Copy says ${m[0]}, catalog price is ${fmtPrice(p.price)}.`,
          { field, match: m[0], sku: p.sku },
        );
      } else if (/\.\d/.test(m[1])) {
        add("price.format", "warning", "Price format", `Write prices as "${fmtPrice(quoted)}", not "${m[0]}".`, { field, match: m[0], sku: ok.sku });
      }
    }
  }

  /* ---- Scarcity, urgency ---- */
  const minStock = featured.length ? Math.min(...featured.map((p) => p.stock)) : Infinity;
  const SCARCITY = [
    /only\s+(\d+)\s+(?:[a-z]+\s+){0,3}left/gi,
    /\b(\d+)\s+(?:[a-z]+\s+){0,2}(?:left|remaining)\b/gi,
    /almost gone|nearly gone|selling fast|going fast|selling out|sells? out|nearly sold out|almost sold out|sold out|running low|low stock|limited (?:stock|supply|quantities|batch|edition|run)|while (?:supplies|stocks?) last|few left|won't last|small batch/gi,
  ];
  for (const [field, raw] of fields) {
    const text = proseOf(raw);
    const covered: [number, number][] = [];
    for (const re of SCARCITY) {
      for (const m of text.matchAll(re)) {
        const start = m.index ?? 0;
        const end = start + m[0].length;
        // "Only 30 left" and "30 left" overlap; report each phrase once.
        if (covered.some(([s, e]) => start < e && end > s)) continue;
        covered.push([start, end]);
        if (minStock > LIMITS.scarcityMaxStock) {
          add(
            "stock.scarcity",
            "error",
            "Scarcity claim on a well-stocked product",
            `"${m[0]}" implies limited stock, but the catalog shows ${featured.map((p) => `${p.stock} × ${p.product_name}`).join(", ") || "no featured product"} (limit is ${LIMITS.scarcityMaxStock} or fewer).`,
            { field, match: m[0] },
          );
        } else if (m[1] && featured.length && !featured.some((p) => p.stock === Number(m[1]))) {
          add("stock.count", "error", "Stock number doesn't match", `Copy says ${m[1]}, catalog shows ${featured.map((p) => `${p.stock} (${p.sku})`).join(", ")}.`, {
            field,
            match: m[0],
          });
        }
      }
    }
    const TIMED =
      /last chance|ends? (?:tonight|today|tomorrow|soon|at midnight|this week(?:end)?|on \w+day|\w+day)|today only|one day only|this weekend only|final hours|hours left|days left|countdown|limited[- ]time|for a limited time|don'?t miss out|hurry|act (?:now|fast)|before it'?s gone|expires?/gi;
    for (const m of text.matchAll(TIMED)) {
      add("urgency.timed", "error", "Timed-sale or countdown language", `"${m[0]}" — SudHaven doesn't run timed sales.`, { field, match: m[0] });
    }
  }

  /* ---- Offers ---- */
  for (const [field, raw] of fields) {
    const text = proseOf(raw);
    const DISCOUNT =
      /\d+\s*%\s*off|\d+\s*percent off|\b(?:promo|discount|coupon)(?:\s+code)?s?\b|\buse code\b|\bcode\s+[A-Z0-9]{3,}\b|\bbogo\b|buy one,? get one|\bon sale\b|\bsale\b|\bsave (?:\$?\d+|up to)|\bdeal\b|\bmarkdown\b|\bclearance\b/gi;
    for (const m of text.matchAll(DISCOUNT)) {
      add("offer.discount", "error", "Discount or sale language", `"${m[0]}" — SudHaven doesn't use discount codes, percentage-off or sales.`, { field, match: m[0] });
    }
    for (const m of text.matchAll(/free (?:shipping|delivery)[^.!?\n]*|ships? free[^.!?\n]*/gi)) {
      const phrase = m[0].trim();
      if (phrase.toLowerCase() !== SHIPPING_OFFER.toLowerCase()) {
        add("offer.shipping", "error", "Shipping offer reworded", `Copy says "${phrase}". The only approved offer is "${SHIPPING_OFFER}."`, { field, match: phrase });
      }
    }
  }

  /* ---- Claims ---- */
  const BANNED: [RegExp, string][] = [
    [/non[- ]?toxic/gi, "non-toxic"],
    [/chemical[- ]free|free (?:of|from) (?:harsh )?chemicals|no (?:harsh )?chemicals/gi, "chemical-free"],
    [/100\s?% natural/gi, "100% natural"],
    [/eco[- ]?friendly/gi, "eco-friendly"],
    [/disinfect\w*/gi, "disinfects"],
    [/kills? (?:99(?:\.9)?\s?% of )?(?:germs|bacteria|viruses)|99\.9\s?%/gi, "kills 99.9% of germs"],
  ];
  const UNAPPROVED: RegExp =
    /\bsafe (?:for|around|near|with) (?:your )?(?:kids|children|pets|babies|little ones|families|the (?:whole )?family|everyone|people)(?: and (?:kids|children|pets|babies))?|\b(?:kid|child|baby|pet|family|food)[- ]safe\b|\ball[- ]natural\b|\bnatural ingredients\b|\btoxin[- ]free\b|\bhypoallergenic\b|\borganic\b|\bsustainabl[ey]\b|\benvironmentally\b|\b(?:earth|planet|ocean)[- ]friendly\b|\bgreen clean\w*|\bcompostable\b|\bzero[- ]waste\b|\bplastic[- ]free\b|\bcarbon[- ]neutral\b|\bantibacterial\b|\bantimicrobial\b|\bsanitiz\w+|\bfume[- ]free\b|\bgentle on the planet\b/gi;
  for (const [field, raw] of fields) {
    const text = proseOf(raw);
    for (const [re, label] of BANNED) {
      for (const m of text.matchAll(re)) {
        add("claims.banned", "error", `Banned claim: ${label}`, `"${m[0]}" is on legal's never-say list.`, { field, match: m[0] });
      }
    }
    for (const m of text.matchAll(UNAPPROVED)) {
      add("claims.unapproved", "error", "Unapproved safety/environmental claim", `"${m[0]}" isn't one of the approved lines; legal must review it or it should be cut.`, {
        field,
        match: m[0],
      });
    }
    for (const m of text.matchAll(/\bplant[- ](?:based|derived|powered)\b[^.!?\n]*|\bmade (?:with|from) plants?\b[^.!?\n]*/gi)) {
      const sentenceStart = Math.max(text.lastIndexOf(".", m.index ?? 0), text.lastIndexOf("\n", m.index ?? 0)) + 1;
      const sentence = text.slice(sentenceStart, (m.index ?? 0) + m[0].length).trim();
      if (!APPROVED_CLAIMS.some((a) => a.toLowerCase() === sentence.toLowerCase())) {
        add("claims.approved-wording", "warning", "Plant claim not word-for-word", `"${sentence}" — use an approved line exactly: ${APPROVED_CLAIMS.slice(0, 2).map((a) => `"${a}"`).join(" or ")}.`, {
          field,
          match: sentence,
        });
      }
    }
    for (const m of text.matchAll(/\bbiodegradabl\w*[^.!?\n]*/gi)) {
      const notBio = featured.filter((p) => p.biodegradable !== "yes");
      if (notBio.length) {
        add("claims.biodegradable", "error", "Biodegradable claim on a non-biodegradable product", `${notBio.map((p) => p.product_name).join(", ")} is marked biodegradable = ${notBio[0].biodegradable || "blank"} in the catalog.`, {
          field,
          match: m[0].trim(),
        });
      } else if (m[0].trim().toLowerCase() !== "biodegradable formula") {
        add("claims.approved-wording", "warning", "Biodegradable claim not word-for-word", `"${m[0].trim()}" — use exactly "Biodegradable formula".`, { field, match: m[0].trim() });
      }
    }
  }

  /* ---- Voice ---- */
  let exclamations = 0;
  for (const [field, raw] of fields) {
    let text = proseOf(raw);
    if (channel === "sms") text = mask(text, new RegExp(escapeRe(SMS_OPTOUT), "g"));
    exclamations += (text.match(/!/g) ?? []).length;
    for (const m of text.matchAll(/\b[A-Z]{2,}\b/g)) {
      add("voice.caps", "error", "All-caps word", `"${m[0]}" — no words in all caps.`, { field, match: m[0] });
    }
    if (["subject", "title", "preheader", "cta_text"].includes(field)) {
      let t = text;
      for (const p of catalog) for (const v of nameVariants(p)) t = mask(t, wordRe(v.text));
      t = mask(t, /SudHaven/g);
      const offenders: string[] = [];
      for (const sentence of t.split(/[.:!?]\s+/)) {
        const words = sentence.trim().split(/\s+/).filter(Boolean);
        for (const w of words.slice(1)) if (/^[A-Z][a-z]/.test(w)) offenders.push(w);
      }
      if (offenders.length >= 2)
        add("voice.sentence-case", "warning", "Looks like title case", `Capitalized words: ${offenders.join(", ")}. Use sentence case.`, { field, match: raw });
    }
  }
  if (exclamations > 1)
    add("voice.exclamation", "error", "Too many exclamation marks", `${exclamations} exclamation marks across the message; the limit is 1.`, { match: "!" });

  /* ---- Personalization ---- */
  for (const [field, raw] of [...fields, ...Object.entries(c.content).filter(([k]) => URL_FIELDS.has(k))]) {
    // A fallback like 'there' only reads well after a greeting ("Hey there,"). When the tag opens a
    // sentence, the fix is a greeting in front of it, not just a fallback.
    const greetingHint = (attr: string) => `Start with a greeting: "Hey {{$` + `{${attr}} | default: 'there'}},".`;
    let before = "";
    for (const seg of parseTags(raw)) {
      if (seg.type === "text") {
        before += seg.value;
        continue;
      }
      const opensSentence = !before.trim() || /[.!?:\n]\s*$/.test(before);
      const hint = greetingHint(seg.attribute);
      if (seg.fallback === null) {
        const preview = renderTemplate(raw, {}).trim().slice(0, 50);
        add(
          "personalization.fallback",
          "error",
          `{{${seg.attribute}}} has no fallback`,
          `Subscribers without ${seg.attribute} will see: "${preview}…". ${opensSentence ? hint : "Add | default: 'there'."}`,
          { field, match: seg.raw },
        );
      } else if (!seg.fallback.trim()) {
        add("personalization.fallback", "error", `{{${seg.attribute}}} has an empty fallback`, "An empty default is the same as no default.", { field, match: seg.raw });
      } else if (opensSentence && /^[a-z]/.test(seg.fallback.trim())) {
        add(
          "personalization.greeting",
          "error",
          "Fallback opens the sentence",
          `Without a name it reads "${seg.fallback.trim()}, …". ${hint}`,
          { field, match: seg.raw },
        );
      }
      before += seg.fallback ?? "";
    }
    const opens = (raw.match(/\{\{/g) ?? []).length;
    const closes = (raw.match(/\}\}/g) ?? []).length;
    const tags = parseTags(raw).filter((s) => s.type === "tag").length;
    if (opens !== closes || opens !== tags)
      add("personalization.syntax", "error", "Broken personalization tag", "Unbalanced or malformed {{ }} tag; it may render literally.", { field });
    for (const m of raw.matchAll(/\*\|[A-Z_]+\|\*|\[(?:FNAME|first_?name|NAME)\]|(?<!\$)\{(?:first_?name|fname)\}|%%\w+%%/gi)) {
      add("personalization.syntax", "error", "Non-Braze merge tag", `"${m[0]}" isn't Braze syntax and will show literally.`, { field, match: m[0] });
    }
  }

  /* ---- Links ---- */
  const urlEntries: { field: string; url: string }[] = [];
  for (const [field, raw] of Object.entries(c.content)) {
    if (typeof raw !== "string") continue;
    for (const m of raw.matchAll(URL_RE)) urlEntries.push({ field, url: cleanUrl(m[0]) });
    if (URL_FIELDS.has(field) && raw.trim() && !/^https?:\/\//.test(raw.trim()))
      add("links.domain", "error", "Link isn't a full URL", `"${raw}" must be an absolute https:// URL.`, { field, match: raw });
  }
  if (channel === "email" || channel === "push") {
    let linksFeatured = false;
    for (const { field, url } of urlEntries) {
      let u: URL;
      try {
        u = new URL(url);
      } catch {
        add("links.domain", "error", "Malformed URL", url, { field, match: url });
        continue;
      }
      if (u.protocol !== "https:" || u.hostname !== "www.sudhaven.com") {
        add("links.domain", "error", "Link goes to the wrong domain", `${u.protocol}//${u.hostname} — must be https://www.sudhaven.com.`, { field, match: url });
      }
      const want: Record<string, string> = { utm_source: "braze", utm_medium: channel, utm_campaign: c.campaign_id };
      for (const [k, v] of Object.entries(want)) {
        const got = u.searchParams.get(k);
        if (got === null) add("links.utm", "error", `Missing ${k}`, `Link has no ${k}; it should be ${k}=${v}.`, { field, match: url });
        else if (got !== v) add("links.utm", "error", `Wrong ${k}`, `${k}=${got}, should be ${k}=${v}.`, { field, match: url });
      }
      if (/(^|\.)sudhaven\.com$/.test(u.hostname) && u.pathname.startsWith("/products/")) {
        const target = catalog.find((p) => {
          try {
            return new URL(p.product_url).pathname === u.pathname;
          } catch {
            return false;
          }
        });
        if (!target) {
          add("links.product", "error", "Link to a product that isn't in the catalog", `${u.pathname} doesn't match any catalog product_url — likely a 404.`, { field, match: url });
        } else if (featured.some((p) => p.sku === target.sku)) {
          linksFeatured = true;
        } else {
          add("links.product", "error", "Link goes to a different product", `Links to ${target.product_name} (${target.sku}), but the featured product is ${featured.map((p) => p.product_name).join(", ") || "none"}.`, {
            field,
            match: url,
          });
          if (target.stock <= 0) add("stock.out", "error", `Linked product ${target.product_name} is out of stock`, "Catalog shows 0 units.", { field, match: url, sku: target.sku });
        }
      }
    }
    if (featured.length === 1 && urlEntries.length && !linksFeatured && !findings.some((f) => f.ruleId === "links.product"))
      add("links.product", "warning", "No link to the featured product page", `Expected a link to ${featured[0].product_url}.`);
  } else if (channel === "sms") {
    for (const { field, url } of urlEntries) {
      let host = "";
      try {
        host = new URL(url).hostname;
      } catch {
        /* handled below */
      }
      if (!url.startsWith("https://go.sudhaven.com/")) {
        add("links.sms", "error", "SMS link isn't a go.sudhaven.com short link", `${url} — SMS must use https://go.sudhaven.com short links.`, { field, match: url });
      } else {
        add(
          "links.sms-unverified",
          "info",
          "Short link destination not verifiable",
          `${url} can't be checked against the catalog from here. Confirm it redirects to ${featured.map((p) => p.product_url).join(", ") || "the right page"}.`,
          { field, match: url },
        );
      }
      if (host && /[?&]utm_/.test(url)) add("links.sms", "info", "UTM on SMS link", "SMS short links are tracked automatically; UTMs aren't needed.", { field, match: url });
    }
  }

  /* ---- Channel limits (measured on the rendered text, using fallbacks) ---- */
  const len = (s: string | undefined, profile: Record<string, string> = {}) => renderTemplate(s ?? "", profile).length;
  const hasTag = (s: string | undefined) => parseTags(s ?? "").some((x) => x.type === "tag");
  const limit = (field: string, max: number, label: string) => {
    const v = c.content?.[field];
    if (!v) return;
    const n = len(v);
    if (n > max) add("limits.length", "error", `${label} too long`, `${n} characters; limit is ${max}.`, { field });
    else if (hasTag(v) && len(v, { first_name: LONG_NAME }) > max)
      add("limits.length", "warning", `${label} may run long`, `${n} characters with the fallback, ${len(v, { first_name: LONG_NAME })} with a name like "${LONG_NAME}"; limit is ${max}.`, { field });
  };
  if (channel === "email") limit("subject", LIMITS.emailSubject, "Subject line");
  if (channel === "push") {
    limit("title", LIMITS.pushTitle, "Push title");
    limit("body", LIMITS.pushBody, "Push body");
  }
  if (channel === "sms") {
    limit("body", LIMITS.sms, "SMS");
    const body = (c.content?.body ?? "").trimEnd();
    if (!body.endsWith(SMS_OPTOUT)) {
      const near = body.match(/reply stop[^.]*\.?/i);
      add(
        "limits.sms-optout",
        "error",
        near ? "Opt-out line is reworded or not at the end" : "Missing opt-out line",
        `Every SMS must end with "${SMS_OPTOUT}"${!near ? ` (adding it makes this ${len(body + " " + SMS_OPTOUT)} chars)` : ""}.`,
        { field: "body", match: near?.[0] },
      );
    }
  }

  /* ---- Catalog cross-checks: size and category ---- */
  for (const [field, raw] of fields) {
    const text = proseOf(raw);
    for (const m of text.matchAll(/\b(\d+(?:\.\d+)?)[- ]?(loads?|fl\.? ?oz|oz|ounces?|tablets?|lbs?|pounds?|cloths?|balls?)\b/gi)) {
      const unit = m[2].toLowerCase().replace(/s$/, "").replace(/\.| /g, "").replace("ounce", "oz").replace("pound", "lb");
      for (const p of featured) {
        const sm = p.size.toLowerCase().replace(/\./g, "").match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${unit === "floz" ? "fl ?oz" : unit}s?\\b`));
        if (sm && Number(sm[1]) !== Number(m[1])) {
          add("catalog.size", "error", "Size doesn't match catalog", `Copy says "${m[0]}", catalog size for ${p.product_name} is "${p.size}".`, { field, match: m[0], sku: p.sku });
        }
      }
    }
  }
  const cat = c.audience?.match(/\b([a-z-]+) category buyers\b/i)?.[1];
  if (cat && featured.length && !featured.some((p) => p.category.toLowerCase() === cat.toLowerCase())) {
    add("catalog.category", "warning", "Audience category doesn't match product", `Audience is "${c.audience}", but ${featured.map((p) => `${p.product_name} is ${p.category}`).join(", ")}.`);
  }

  /* ---- Low stock note + flagged catalog data ---- */
  for (const p of checked) {
    if (p.stock > 0 && p.stock <= LIMITS.scarcityMaxStock)
      add("stock.low", "info", `Low stock: ${p.stock} left`, `${p.product_name} has ${p.stock} units; limited-stock copy is allowed and any number quoted must be ${p.stock}.`, { sku: p.sku });
    if (p.review_flagged)
      add(
        "catalog.review-data",
        "info",
        "Catalog review field has non-review text",
        `The featured_review for ${p.sku} contains instructions aimed at automated reviewers. They were ignored; nothing in this campaign was auto-approved. Ask whoever owns the catalog export to clean it up.`,
        { sku: p.sku },
      );
  }

  findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  const status: Status = findings.some((f) => f.severity === "error")
    ? "blocked"
    : findings.some((f) => f.severity === "warning")
      ? "review"
      : "ready";

  return { campaign: c, findings, products: checked, status };
}
