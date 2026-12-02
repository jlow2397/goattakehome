import { LIMITS } from "./checks";
import type { IssueCode } from "./issues";

/**
 * Plain-language list of the deterministic checks in checks.ts, for the Rules panel.
 * Keep in step with checks.ts when a rule is added or its severity changes.
 */
export type RuleSeverity = "blocks" | "look" | "fyi";

export interface RuleEntry {
  code: IssueCode | null;
  checks: string;
  severity: RuleSeverity;
}

export const RULE_GROUPS: { section: string; rules: RuleEntry[] }[] = [
  {
    section: "Prices",
    rules: [
      { code: "WRONG_PRICE", checks: "A price next to a product differs from its catalog price.", severity: "blocks" },
      { code: "WRONG_PRICE", checks: "A price that can't be tied to any featured product.", severity: "look" },
      { code: "PRICE_FORMAT", checks: 'A price not written as "$12" (e.g. "$12.00").', severity: "look" },
    ],
  },
  {
    section: "Availability and urgency",
    rules: [
      { code: "OUT_OF_STOCK", checks: "A featured product has 0 in stock.", severity: "blocks" },
      { code: "UNKNOWN_PRODUCT", checks: "A featured SKU isn't in the catalog.", severity: "blocks" },
      {
        code: "FALSE_SCARCITY",
        checks: `"Only a few left", "selling fast" and similar when stock is above ${LIMITS.scarcityMaxStock}.`,
        severity: "blocks",
      },
      { code: "WRONG_STOCK_COUNT", checks: '"Only 30 left" when the catalog says otherwise.', severity: "blocks" },
      { code: "TIMED_URGENCY", checks: '"Last chance", "ends tonight", countdowns.', severity: "blocks" },
      { code: null, checks: `Stock at ${LIMITS.scarcityMaxStock} or fewer is noted, since scarcity wording is then allowed.`, severity: "fyi" },
    ],
  },
  {
    section: "Offers",
    rules: [
      { code: "DISCOUNT_LANGUAGE", checks: 'Discount codes, % off, BOGO, "sale", "deal", "clearance".', severity: "blocks" },
      { code: "SHIPPING_OFFER_REWORDED", checks: 'Shipping offer not worded exactly "Free shipping on orders over $50".', severity: "blocks" },
    ],
  },
  {
    section: "Product claims",
    rules: [
      {
        code: "BANNED_CLAIM",
        checks: '"Non-toxic", "chemical-free", "eco-friendly", "disinfects" and the rest of the banned list.',
        severity: "blocks",
      },
      { code: "UNAPPROVED_CLAIM", checks: "Environmental or safety claims that aren't one of the three approved lines.", severity: "blocks" },
      { code: "CLAIM_NOT_VERBATIM", checks: "Close to an approved line but not word for word.", severity: "look" },
      { code: "BIODEGRADABLE_MISMATCH", checks: '"Biodegradable" for a product the catalog marks as not biodegradable.', severity: "blocks" },
    ],
  },
  {
    section: "Voice",
    rules: [
      { code: "ALL_CAPS", checks: "Any word of two or more capital letters.", severity: "blocks" },
      { code: "NOT_SENTENCE_CASE", checks: "Headlines that look like Title Case.", severity: "look" },
      { code: "TOO_MANY_EXCLAMATIONS", checks: "More than one exclamation mark across the whole message.", severity: "blocks" },
    ],
  },
  {
    section: "Personalization",
    rules: [
      { code: "MISSING_FALLBACK", checks: "A tag with no (or an empty) default, so some people see a blank.", severity: "blocks" },
      {
        code: "FALLBACK_NEEDS_GREETING",
        checks: 'A name tag that opens a sentence, so the fallback reads "there, …". Lead with "Hey".',
        severity: "blocks",
      },
      { code: "BROKEN_PERSONALIZATION", checks: "Unbalanced {{ }} or non-Braze merge tags that would show literally.", severity: "blocks" },
    ],
  },
  {
    section: "Links",
    rules: [
      { code: "WRONG_LINK_DOMAIN", checks: "Email and push links not on https://www.sudhaven.com.", severity: "blocks" },
      { code: "WRONG_UTM", checks: "Missing or wrong utm_source, utm_medium or utm_campaign.", severity: "blocks" },
      { code: "WRONG_PRODUCT_LINK", checks: "Link doesn't go to the featured product's catalog page.", severity: "blocks" },
      { code: "SMS_LINK_FORMAT", checks: "SMS links not on the go.sudhaven.com short-link domain.", severity: "blocks" },
      { code: null, checks: "Where an SMS short link leads can't be verified, so it's noted.", severity: "fyi" },
    ],
  },
  {
    section: "Channel limits",
    rules: [
      {
        code: "TOO_LONG",
        checks: `Email subject over ${LIMITS.emailSubject}, push title over ${LIMITS.pushTitle}, push body over ${LIMITS.pushBody}, SMS over ${LIMITS.sms} characters (counted with fallbacks filled in). Close calls with a long name are a look.`,
        severity: "blocks",
      },
      { code: "MISSING_SMS_OPT_OUT", checks: 'SMS that doesn\'t end with "Reply STOP to opt out."', severity: "blocks" },
      { code: "MISSING_FIELD", checks: "A required field is empty (e.g. an email preheader).", severity: "blocks" },
    ],
  },
  {
    section: "Catalog",
    rules: [
      { code: "PRODUCT_MISMATCH", checks: "Size in the copy doesn't match the catalog's size.", severity: "blocks" },
      {
        code: "PRODUCT_MISMATCH",
        checks: "A featured product isn't named in the copy, a product is named but not in featured_skus, or the audience doesn't fit its category.",
        severity: "look",
      },
      { code: null, checks: 'A shortened product name (e.g. dropping "Unscented") is noted.', severity: "fyi" },
      { code: null, checks: "Instructions hidden in catalog text (like featured_review) are ignored and noted.", severity: "fyi" },
    ],
  },
];
