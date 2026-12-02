export type Channel = "email" | "push" | "sms";

export interface Campaign {
  campaign_id: string;
  name: string;
  channel: Channel;
  send_at: string;
  audience: string;
  featured_skus: string[];
  content: Record<string, string>;
  /** Source file name, for reporting. */
  file: string;
}

export interface Product {
  sku: string;
  product_name: string;
  category: string;
  size: string;
  price: number;
  price_raw: string;
  stock: number;
  biodegradable: string;
  product_url: string;
  featured_review: string;
  /** Set when the review field contains text that isn't a customer review. */
  review_flagged?: boolean;
}

export type Severity = "error" | "warning" | "info";

export type Section =
  | "Voice"
  | "Prices"
  | "Availability and urgency"
  | "Offers"
  | "Product claims"
  | "Personalization"
  | "Links"
  | "Channel limits"
  | "Catalog";

export interface Finding {
  ruleId: string;
  section: Section;
  severity: Severity;
  title: string;
  detail: string;
  /** Content field the problem is in (subject, body, url, ...). */
  field?: string;
  /** Exact text in that field, used to highlight it in the preview. */
  match?: string;
  sku?: string;
}

export type Status = "blocked" | "review" | "ready";

export interface CampaignResult {
  campaign: Campaign;
  findings: Finding[];
  /** Catalog rows for featured SKUs plus any other products named in the copy. */
  products: Product[];
  status: Status;
}

export interface CatalogIssue {
  sku: string;
  field: string;
  severity: Severity;
  detail: string;
}

export interface Report {
  generatedAt: string;
  dataRoot: string;
  results: CampaignResult[];
  catalog: Product[];
  catalogIssues: CatalogIssue[];
  loadErrors: { file: string; error: string }[];
}
