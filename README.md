# Flavor Fusion website

Static HTML, inline CSS plus `refinements.css`, and vanilla `navigation.js`. The pages are static. Vercel installs the dependency for the reviews API at deployment.

Preview locally with `python -m http.server 4175`, then open http://localhost:4175. Vercel publishes the configured production branch after the pull request is merged.

## Design and content

The base design is **Flavor Fusion Refined Standalone Source.html** from the supplied FF website.zip dated 18 October 2026. The warm editorial palette, typography, mobile menu and swipe layouts remain. The subsequent menu brief replaces price-led cards with Classic, Signature and Royal tasting menus.

All current HTML pages omit currency values. Package cards show occasion fit, service format, course flow, signature highlights and menu-specific WhatsApp quote links. The seven traditional-menu panels group the supplied dishes into four courses; every source item was assigned once. Raw counts were simplified where useful. The photo, caption and alt text follow the selected regional tab and are explicitly labelled as serving inspiration.

A single culinary trust line accompanies the traditional menus. Operational terms are in a native, initially collapsed **Planning & Service Details** disclosure. Vercel serves homepage sections at paths such as `/menu` and `/approach`. Legacy page URLs redirect to the matching clean path, and the navigation script also accepts old hash links. The original static files remain in the repository and are excluded from Vercel builds. The basic Python preview supports in-page navigation. Use the Vercel preview to test opening or reloading section paths directly.

## Assets and accessibility

Original assets remain under `images/`. `images/optimized/` includes responsive WebP versions. Full-resolution WebP conversions of event-1 through event-6 preserve the PNG pixels exactly, verified as equal RGBA pixel data. Smaller responsive variants are scaled separately. Current unique full-size homepage images total approximately 3.39 MB. All displayed images have dimensions, valid local sources and purpose-appropriate alternatives; the hero is high priority and below-fold images are lazy.

The header is opaque, the footer logo has no extra box, and the floating WhatsApp shortcut is omitted on small screens and hidden near contact/footer content. Menu navigation traps focus, makes the background inert, supports Escape and offsets anchors by the measured header height. Swipe groups include previous/next buttons and keyboard support. Mismatched, duplicated and unsuitable gallery entries were removed.

## SEO

The homepage has canonical, robots, Open Graph, Twitter Card, FoodEstablishment, WebSite and FAQPage metadata. The four service pages each have a canonical URL and Service metadata. `robots.txt` references `sitemap.xml`, which lists the homepage and the four service pages. Structured business details use the confirmed public locality and service areas. Google Fonts remains an external dependency.

## Quote builder and deployment

Service page quote links select an occasion on the home page. The quote form validates an estimated guest count, area and menu preference, then prepares a message on WhatsApp for the visitor to review and send. The quote form needs no backend. A direct WhatsApp link is available if JavaScript is unavailable.

The customer review link is `https://www.flavorfusioncaterer.com/review`. The matching printable QR is `images/flavor-fusion-review-qr.svg`. Guests submit directly on the site. Open `/review-admin/` with the moderation passcode to publish reviews with permission, remove entries, or read private feedback. Published reviews appear in Testimonials without another deployment. Share the link or download the QR from the review section for printed cards.

`vercel.json` sets security headers, permanent legacy redirects and one-year immutable caching for `images/optimized/`. Give replacement optimized assets new filenames so visitors receive the updated files.

Review submissions use the Vercel Function at `/api/reviews` and private Vercel Blob storage. Connect a private store to the project, and set a secret `REVIEW_ADMIN_TOKEN` of at least 32 characters for each Vercel environment. Use separate passcodes for Preview and Production. The deployed environments use separate storage objects. The static Python preview does not run the reviews API. Use `vercel dev` locally when testing with a configured review store.

## Verification

Checked 1440×900, 1024×768, 862×698 and 390×844: no horizontal overflow, displayed prices, console/runtime errors or failed requests. All seven menu/photo/quote pairings, package quote links, course groups, signature counts and native disclosure keyboard operation passed. Axe WCAG A/AA scans report no violations at those viewports. Local asset references, image aspect ratios, dimensions, nonempty links, SEO metadata, sitemap XML and structured JSON passed static checks. JavaScript syntax and git whitespace checks pass. Desktop/mobile screenshots were visually inspected.

Earlier checks also cover 320px reflow, desktop navigation wrapping, mobile overlay focus, footer shortcut hiding, and all carousel end positions. Automated checks do not certify Google rankings, rich-result eligibility or production field Core Web Vitals. Screen-reader testing and Search Console submission remain manual/post-deployment work.

Implementation follows Modern Web Guidance’s image priority, HTML and native disclosure guidance, with [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) and [LocalBusiness documentation](https://developers.google.com/search/docs/appearance/structured-data/local-business).

## Source archive verification

- Archive: `FF website.zip`, supplied 18 October 2026, 37,363,075 bytes.
- Archive SHA-256: `dffa57d737fdd04219bd654700f24eaff010c3101a2db2fb7c632dc26b31b274`.
- Original refined source SHA-256: `e60c5183168bfe778c56ec0542295f7a5fe769c808f864c42f32f95830ee9099`.
