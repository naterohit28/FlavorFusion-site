# Flavor Fusion website

The root `index.html` uses **Flavor Fusion Refined Standalone Source.html** from the latest FF website.zip supplied on 18 October 2026. It is a static site: no install or build step is required.

Run `python -m http.server 4175` and visit http://localhost:4175 to preview locally.

`images/` includes the supplied logo, event and banana-leaf images, plus local copies of the stock photos referenced by the design. Google Fonts remains an external dependency. The latest archive’s full-screen mobile menu and swipeable package and gallery layouts are retained. `refinements.css` and `navigation.js` add accessible menu focus handling, readable traditional-menu tabs, accurate gallery captions, full mobile photos, and tablet service-card fixes. The export's hidden editor controls and parent-window messaging are removed; its original default layout settings are preserved in CSS before JavaScript loads.

Existing nested pages are retained for previously shared URLs. The new homepage uses the supplied in-page section navigation. Existing Vercel configuration is unchanged.

Validation: Edge at 360, 390, 600, 768, 1024, 1150 and 1440px: no page overflow, broken images, missing section links or JavaScript errors. All seven traditional menus select the matching panel. Mobile overlay opens, traps focus, closes with Escape or a selected link, and resets on desktop. Mobile package and gallery sections swipe horizontally. Original menu lists were retained except for one consecutive duplicate in Udupi Basic. Two copies of the disputed stock photo were removed from the gallery. JavaScript syntax and git whitespace checks pass.

Deploy through the existing Vercel Git integration by reviewing and merging the redesign pull request into the configured production branch. Verify the Vercel preview before merging. This repository does not require a framework preset or build command.

## Source archive verification

- Archive: `FF website.zip`, supplied 18 October 2026, 37,363,075 bytes.
- Archive SHA-256: `dffa57d737fdd04219bd654700f24eaff010c3101a2db2fb7c632dc26b31b274`.
- Original refined source SHA-256: `e60c5183168bfe778c56ec0542295f7a5fe769c808f864c42f32f95830ee9099`.
- Production preparation: local photo paths, removal of export editor controls, accessibility attributes, matching captions, and the documented mobile refinements.

## Audit follow-up — 4 December 2026

Confirmed findings from the supplied audit were fixed on the pending ZIP update branch. The public production site still uses the first redesign until PR #2 is merged.

- Added `robots.txt`, the homepage sitemap, canonical URL, robots preview directive, Open Graph/Twitter metadata, and LocalBusiness/WebSite JSON-LD. Business fields come from the visible contact details; no street address, hours, rating or review data was invented. The sitemap advertises the current single-page homepage; legacy nested pages remain accessible.
- Added intrinsic dimensions, responsive WebP sources, asynchronous decoding, and below-fold lazy loading for all 27 homepage images. Only the hero photo is high priority. Original assets remain available. Full-sized unique homepage raster assets total 1,526,002 bytes instead of 7,072,569 bytes before optimization (78.4% smaller); responsive variants further reduce smaller-screen downloads.
- Removed both disputed stock-photo gallery entries, corrected the transportation and plate-service wording, cleaned up the testimonial heading, and removed the repeated Udupi menu line. No empty image sources or link targets were present in the pending source.
- Made the header opaque, removed extra footer-logo decoration, added a dedicated contact section, and linked wedding/corporate enquiries to specific WhatsApp prompts. Footer event links now target their actual sections. The floating WhatsApp shortcut is omitted on small screens and hidden when contact/footer content is visible; in-page contact links remain available.
- Added previous/next buttons and arrow-key support to mobile swipe groups. The menu makes the background inert while open, traps focus, closes with Escape, and uses the measured header height for anchor offsets. Gold-button and accent-text contrast and the footer-logo accessible name were corrected.

Validation: Edge at 320, 360, 390, 600, 768, 862, 1024, 1150, 1280 and 1440px; no page overflow or wrapped desktop navigation. All seven traditional menu panels, mobile overlay, footer shortcut hiding, and all three carousels were exercised; gallery reaches 14/14. All local image/anchor references resolve. All images load and have dimensions. robots/sitemap return HTTP 200 locally; structured JSON and sitemap XML parse. Axe WCAG A/AA checks pass on all seven mobile menu panels and the open navigation state. Static JavaScript and whitespace checks pass.

These are local and automated checks, not a certification of Google rankings, rich-result eligibility, or production field Core Web Vitals. Screen-reader testing and Search Console submission were not performed. Guidance used: Modern Web Guidance's image priority, performance and HTML guides; [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) and [LocalBusiness documentation](https://developers.google.com/search/docs/appearance/structured-data/local-business).
