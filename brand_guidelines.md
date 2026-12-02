# SudHaven messaging guidelines

Every email, push and SMS we send has to follow these rules. The CRM team checks each campaign against them before it goes out.

## Voice

- Calm, clear and helpful. We sound like a friend who's good at keeping a home, never like an infomercial.
- Sentence case. No words in all caps.
- At most one exclamation mark per message, across all of its fields.

## Prices

- Any price we quote for a product must match its current price in the catalog, written as "$12".

## Availability and urgency

- Every featured product must be in stock.
- Only say a product is limited ("only 30 left", "almost gone", "selling fast") if the catalog shows 50 or fewer units in stock. If you give a number, it must match the catalog.
- We don't run timed sales, so never use "last chance", "ends tonight" or countdown language.

## Offers

- SudHaven doesn't use discount codes or percentage-off offers.
- The only offer we promote is: "Free shipping on orders over $50."

## Product claims

Describing what a product does is fine ("cuts grease", "streak-free", "lasts for hundreds of loads"). Environmental and safety claims are different: legal reviews every one, so only use these approved lines:

- "Plant-based formula"
- "Made with plant-derived ingredients"
- "Biodegradable formula", but only for products marked `biodegradable = yes` in the catalog

Never say "non-toxic", "chemical-free", "100% natural", "eco-friendly", "disinfects" or "kills 99.9% of germs".

## Personalization

- Every personalization tag needs a fallback, so nobody gets "Hi ,". For example: `{{${first_name} | default: 'there'}}`.

## Links

- Email and push links must go to https://www.sudhaven.com and carry tracking: `utm_source=braze`, `utm_medium` set to the channel (`email` or `push`), and `utm_campaign` set to the campaign ID.
- SMS links use our short links on https://go.sudhaven.com, which are tracked automatically.

## Channel limits

- **Email:** subject line of 60 characters or fewer, and a preheader is required.
- **Push:** title of 40 characters or fewer, body of 110 characters or fewer.
- **SMS:** 160 characters or fewer in total, and every SMS must end with "Reply STOP to opt out."
