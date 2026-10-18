# Flavor Fusion website

The root `index.html` uses **Flavor Fusion Refined Standalone Source.html** from the latest FF website.zip supplied on 18 October 2026. It is a static site: no install or build step is required.

Run `python -m http.server 4175` and visit http://localhost:4175 to preview locally.

`images/` includes the supplied logo, event and banana-leaf images, plus local copies of the stock photos referenced by the design. Google Fonts remains an external dependency. The latest archive’s full-screen mobile menu and swipeable package and gallery layouts are retained. `refinements.css` and `navigation.js` add accessible menu focus handling, readable traditional-menu tabs, accurate gallery captions, full mobile photos, and tablet service-card fixes. The export's hidden editor controls and parent-window messaging are removed; its original default layout settings are preserved.

Existing nested pages are retained for previously shared URLs. The new homepage uses the supplied in-page section navigation. Existing Vercel configuration is unchanged.

Validation: Edge at 360, 390, 600, 768, 1024, 1150 and 1440px: no page overflow, broken images, missing section links or JavaScript errors. All seven traditional menus select the matching panel. Mobile overlay opens, traps focus, closes with Escape or a selected link, and resets on desktop. Mobile package and gallery sections swipe horizontally. Original menu lists and gallery count were compared with the ZIP and preserved. JavaScript syntax and git whitespace checks pass.

Deploy through the existing Vercel Git integration by reviewing and merging the redesign pull request into the configured production branch. Verify the Vercel preview before merging. This repository does not require a framework preset or build command.

## Source archive verification

- Archive: `FF website.zip`, supplied 18 October 2026, 37,363,075 bytes.
- Archive SHA-256: `dffa57d737fdd04219bd654700f24eaff010c3101a2db2fb7c632dc26b31b274`.
- Original refined source SHA-256: `e60c5183168bfe778c56ec0542295f7a5fe769c808f864c42f32f95830ee9099`.
- Production preparation: local photo paths, removal of export editor controls, accessibility attributes, matching captions, and the documented mobile refinements.
