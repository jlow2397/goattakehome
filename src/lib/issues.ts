/**
 * The fixed set of reasons a message can be flagged. Rule findings map onto these,
 * and the model may only answer with values from this list (enforced by the output schema).
 * Shared by the server (review pipeline) and the client (labels).
 */
export const ISSUE_CODES = [
  "WRONG_PRICE",
  "PRICE_FORMAT",
  "OUT_OF_STOCK",
  "UNKNOWN_PRODUCT",
  "FALSE_SCARCITY",
  "WRONG_STOCK_COUNT",
  "TIMED_URGENCY",
  "DISCOUNT_LANGUAGE",
  "SHIPPING_OFFER_REWORDED",
  "BANNED_CLAIM",
  "UNAPPROVED_CLAIM",
  "CLAIM_NOT_VERBATIM",
  "BIODEGRADABLE_MISMATCH",
  "ALL_CAPS",
  "NOT_SENTENCE_CASE",
  "TOO_MANY_EXCLAMATIONS",
  "MISSING_FALLBACK",
  "FALLBACK_NEEDS_GREETING",
  "BROKEN_PERSONALIZATION",
  "WRONG_LINK_DOMAIN",
  "WRONG_UTM",
  "WRONG_PRODUCT_LINK",
  "SMS_LINK_FORMAT",
  "TOO_LONG",
  "MISSING_SMS_OPT_OUT",
  "MISSING_FIELD",
  "PRODUCT_MISMATCH",
  "MISLEADING_COPY",
  "OFF_BRAND_VOICE",
] as const;

export type IssueCode = (typeof ISSUE_CODES)[number];

export const ISSUE_LABEL: Record<IssueCode, string> = {
  WRONG_PRICE: "Wrong price",
  PRICE_FORMAT: "Price format",
  OUT_OF_STOCK: "Out of stock",
  UNKNOWN_PRODUCT: "Unknown product",
  FALSE_SCARCITY: "False scarcity",
  WRONG_STOCK_COUNT: "Wrong stock count",
  TIMED_URGENCY: "Timed urgency",
  DISCOUNT_LANGUAGE: "Discount language",
  SHIPPING_OFFER_REWORDED: "Shipping offer reworded",
  BANNED_CLAIM: "Banned claim",
  UNAPPROVED_CLAIM: "Unapproved claim",
  CLAIM_NOT_VERBATIM: "Claim not word-for-word",
  BIODEGRADABLE_MISMATCH: "Biodegradable mismatch",
  ALL_CAPS: "All caps",
  NOT_SENTENCE_CASE: "Not sentence case",
  TOO_MANY_EXCLAMATIONS: "Too many exclamation marks",
  MISSING_FALLBACK: "Missing name fallback",
  FALLBACK_NEEDS_GREETING: "Fallback needs a greeting",
  BROKEN_PERSONALIZATION: "Broken personalization",
  WRONG_LINK_DOMAIN: "Wrong link domain",
  WRONG_UTM: "Wrong UTM",
  WRONG_PRODUCT_LINK: "Wrong product link",
  SMS_LINK_FORMAT: "SMS link format",
  TOO_LONG: "Too long",
  MISSING_SMS_OPT_OUT: "Missing opt-out",
  MISSING_FIELD: "Missing field",
  PRODUCT_MISMATCH: "Product mismatch",
  MISLEADING_COPY: "Misleading copy",
  OFF_BRAND_VOICE: "Off-brand voice",
};

/** Checker rule id → issue code. Info-only rules (low stock, unverifiable short links, catalog notes) aren't issues. */
export const RULE_TO_CODE: Record<string, IssueCode> = {
  "price.mismatch": "WRONG_PRICE",
  "price.format": "PRICE_FORMAT",
  "price.unattributed": "WRONG_PRICE",
  "stock.out": "OUT_OF_STOCK",
  "stock.unknown-sku": "UNKNOWN_PRODUCT",
  "stock.scarcity": "FALSE_SCARCITY",
  "stock.count": "WRONG_STOCK_COUNT",
  "urgency.timed": "TIMED_URGENCY",
  "offer.discount": "DISCOUNT_LANGUAGE",
  "offer.shipping": "SHIPPING_OFFER_REWORDED",
  "claims.banned": "BANNED_CLAIM",
  "claims.unapproved": "UNAPPROVED_CLAIM",
  "claims.approved-wording": "CLAIM_NOT_VERBATIM",
  "claims.biodegradable": "BIODEGRADABLE_MISMATCH",
  "voice.caps": "ALL_CAPS",
  "voice.sentence-case": "NOT_SENTENCE_CASE",
  "voice.exclamation": "TOO_MANY_EXCLAMATIONS",
  "personalization.fallback": "MISSING_FALLBACK",
  "personalization.greeting": "FALLBACK_NEEDS_GREETING",
  "personalization.syntax": "BROKEN_PERSONALIZATION",
  "links.domain": "WRONG_LINK_DOMAIN",
  "links.utm": "WRONG_UTM",
  "links.product": "WRONG_PRODUCT_LINK",
  "links.sms": "SMS_LINK_FORMAT",
  "limits.length": "TOO_LONG",
  "limits.sms-optout": "MISSING_SMS_OPT_OUT",
  "limits.required": "MISSING_FIELD",
  "catalog.unlisted": "PRODUCT_MISMATCH",
  "catalog.mention": "PRODUCT_MISMATCH",
  "catalog.size": "PRODUCT_MISMATCH",
  "catalog.category": "PRODUCT_MISMATCH",
};

export interface IssueDetail {
  code: IssueCode;
  /** "rule" = found by the deterministic checker; "ai" = extra issue the model raised, grounded by a quote. */
  source: "rule" | "ai";
  /** true when it breaks a written guideline (blocks sending); false = needs a human look. */
  blocking: boolean;
  /** Plain-language reason. */
  why: string;
  /** Exact text from the message, when there is one. */
  quote?: string;
}

export interface Review {
  campaign_id: string;
  /** Short plain-language result. */
  result: string;
  has_issues: boolean;
  /** Distinct issue codes, the enum array. */
  issues: IssueCode[];
  details: IssueDetail[];
  status: "blocked" | "review" | "ready";
  /** Rewritten content fields (full content object), or null when there's nothing to fix or no model ran. */
  suggested: Record<string, string> | null;
  /** The suggested version re-run through the checker. */
  suggested_check: { passes: boolean; remaining: IssueCode[] } | null;
  /** Model that wrote the result/fix, or null when only the rule checker ran. */
  model: string | null;
  /** Set when the model call failed and we fell back to rules only. */
  ai_error?: string;
  /** Tokens and list-price cost of the model calls for this message (first call + any retry). */
  usage?: {
    input_tokens: number;
    output_tokens: number;
    cache_write_tokens: number;
    cache_read_tokens: number;
    calls: number;
    cost_usd: number;
  };
}
