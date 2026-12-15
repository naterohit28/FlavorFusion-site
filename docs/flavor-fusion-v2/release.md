# Flavor Fusion V2

The V2 branch builds on `f4d39b1d3d93c8707b5b28adbda67d16c8bc025e`. The GitHub pull request is the release candidate. Its Vercel Preview uses synthetic data and separate private Blob storage. The website still uses static HTML, CSS, vanilla JavaScript and Vercel Functions.

## Using the owner dashboard

Open `/review-admin/` on the environment you intend to use. Sign in with the credential for that environment. Preview uses a separate passphrase. Production can use Google Identity Services with a verified, allowlisted owner account, or the existing secret with hardened session authentication.

- **Reviews.** Select the queue or publication state. Use the event reference and any voluntary contact to check the reviewer against the booking or attendee evidence. Record the type of verification and a short private note, then approve with consent. A review submitted without publication permission stays private. Review text stays as the customer wrote it. Add any public response separately. Use the withdrawal or unpublish action to remove a review from view. Reject spam or fraud with a reason.
- **QR codes.** Keep sharing the permanent `/review` URL and the existing PNG and SVG. For an event, enter the date, category and optional private reference. Download a PNG or SVG, open the print card, or share the link. Disable the link if necessary. The event link identifies the event in the form and has no customer details.
- **Gallery.** Upload a photo you have permission to publish, or add a verified official video link. Record the category, source, caption and descriptive alt text. Add a transcript or captioned link for important speech. Photos start hidden. Publish them individually and set display order from the dashboard. Keep original files in the business's private media archive.
- **Enquiries.** Open a saved callback request, mark it new, contacted or closed, and export CSV if needed. The WhatsApp builder opens a composed message for the visitor to send. A click is a separate action from a saved callback or a booking.
- **Settings.** Update approved phone numbers, public email, official Instagram and the venue note. Keep website and search listings aligned if confirmed business details change.

## Owner inputs for release approval

1. One original hero photo and permission to publish it. Supply approved gallery, regional menu and event video originals next, with captions and transcripts as applicable.
2. Current approved package sheets for the main and house party offerings. V2 carries the existing six regional menus and published package structure forward.
3. Any heritage, founder or team material you want shown, and each named venue relationship you want described publicly.
4. Approved business email, exact public address, official social links, and any lead time, tasting or service policy to add to the FAQ.
5. Confirm who handles verification, what evidence they use, who handles privacy requests and how long to retain records. For Google sign-in, configure a Web OAuth client with the exact Preview and production origins as appropriate, plus the designated account in `FF_GOOGLE_OWNER_EMAIL`. The browser receives only the public client ID. Test the real provider before relying on it. Preview can be reviewed with its separate passphrase.
6. Confirm the commercial Vercel plan and release window. Decide whether to enable Web Analytics after the privacy review. Google Search Console ownership and sitemap submission require owner access.

The Preview omits the three hard-coded testimonials, the legacy gallery and reels, and the unconfirmed portraits, venue associations, statistics, establishment date and scarcity copy. Historical media remains in Git history. The title and text-led hero are intended for review with the original photo still outstanding.

### Menu and culinary review

The public website presents representative dishes and package highlights. Use the [unchanged menu catalogue from the initial V2 commit](https://github.com/naterohit28/FlavorFusion-site/blob/9a3422e3a54c1f8cb890e505492028fa24e6e85f/index.html#L1415) when reconciling the detailed menu cards for consultations. Confirm current rate cards, any exact dietary or service arrangements and additional named high-tea or dessert items with the owner.

| Tradition | Preparations featured in Preview | Confirmation needed before expanding the list |
| --- | --- | --- |
| Udupi Signature | Kosambari, Tambuli, Ghasi, Huli, Saaru, Payasa | Majjige Huli as a separately named dish |
| Onam Sadhya | Avial, Olan, Kalan, Thoran, Erissery, Sambar, Ada Pradhaman | Whether to describe Kerala weddings as an occasion for this specific offering |
| Tamil Special | Paruppu, Aviyal, Vatha Kuzhambu, Mor Kuzhambu, Kadamba Sambar, Rasam, Pal Payasam | Kootu and Poriyal as named offerings |
| Hubli–Dharwad | Kosambari, Mudde Palya, Huli, Saaru, Holige | Jolada Rotti, Ennegayi, Shenga Chutney, Kalu Palya and Dharwad Peda; confirm regional spellings |
| GSB Tradition | Dalitoy, Upkari, Ghasi, Fruit Sasam, Khotto, Fodi | Valval, Pathrode and Madgane; confirm any family-specific cooking or serving practice described as a business offering |
| Maharashtrian Pangat | Varan Bhaat, Masale Bhaat, Usal, Bhakri, Mattha, Solkadhi | Puran Poli and Shrikhand for this menu; confirm which sweets and alternative drinks customers can request |

Supply an owner-approved original photograph for each regional tradition. The Preview uses text-led panels while those images are pending. General culinary context was checked against regional references. The commercial catalogue remains the source for what Flavor Fusion offers.

- Udupi and Hubli–Dharwad food traditions. [Karnataka Tourism cuisine guide](https://karnatakatourism.org/wp-content/uploads/2020/05/Karnataka-Cuisine.pdf#page=52), [North Karnataka food trail](https://karnatakatourism.org/en/experiences/north-karnataka-food-trail/)
- Onam meal composition, preparation and service. [Government of Kerala Onam publication](https://document.kerala.gov.in/Porteddata/extensionpdf/documents/10180/c7b9001c-8b3f-4434-b870-8ae897267ad2.pdf#page=18)
- Tamil flavours and banana-leaf meals. [Tamil Nadu visitor brochure](https://www.cgijoburg.gov.in/pdf/VTN_Visitor%20Brochure_6Pages.pdf#page=6)
- Konkani GSB preparations and ceremonial dining. [Karnataka Tourism cuisine guide](https://karnatakatourism.org/wp-content/uploads/2020/05/Karnataka-Cuisine.pdf#page=61), [GSB ceremonial lunch](https://www.konkanifoodrecipes.com/recipes/vade-tandul-duvche-ceremony-lunch-from-a-gsb-konkani-home), [Khotto preparation](https://www.konkanifoodrecipes.com/recipes/idlis-steamed-in-jackfruit-leaves-khotto-hittu-khotte-kadubu)
- Maharashtrian pangat and regional preparations. [Maharashtrian wedding food and serving customs](https://vivahswapn.com/articles/marathi-wedding-food-guide)

## Back up and restore

1. Use **Download private backup** in the owner dashboard and save the schema-versioned export encrypted and outside Git. The backup contains submitted review text, consent, event links, gallery metadata, settings and callback records. Restrict access to the owner and designated operator.
2. For a storage-level backup, pause moderation and form writes during the backup window, then capture the raw private `reviews/production.json` and `v2/production/{site,leads}.json` objects, plus both generated variants under `v2/production/media/`. Download through authenticated private Blob access. Record each object's path and digest alongside the archive. Keep originals separately and leave old session tokens out of the backup.
3. Validate recovery first with a synthetic export and a fresh, private recovery store. Reconstitute the logical review and lead records as `{reviews, limits:{}}` and `{leads, limits:{}}` when using the dashboard export. Copy the site object directly. For Preview, write to `reviews/preview-v2.json` and `v2/preview-v2/`, keeping media IDs unchanged. Check counts, timestamps, publication permissions, verification status, active event links and photo variants. Preview can never use a production backup.
4. A live data restore requires separate approval. Save a fresh copy of the current objects, pause writes, compare the chosen snapshot to newer records, and preserve submissions and withdrawals made after the backup. Restore with the matching paths and Blob ETags. Check counts and a redacted field sample before reopening writes. Invalidate owner sessions if credentials or data were involved. An application rollback alone leaves stored records in place.

## Deployment and rollback

1. Review the exact approved commit in the protected Vercel Preview. Check the homepage, all service pages and menus, `/review`, a QR scan from a physical card, owner moderation and callback capture on a phone. Use synthetic submissions in Preview only.
2. Verify a commercial hosting plan, confirm backup completion and record the active production deployment ID. Confirm the production function still has access to the existing private Blob and the existing review object. Preserve `/review`, canonical URLs and the current production secrets. Preview-specific settings stay in Preview.
3. After the owner authorises production, merge the single V2 pull request and watch the Git-triggered production deployment. Verify the domain, public sections, review and enquiry forms and the owner sign-in method. Handle verification and publication of any old pending review explicitly through the dashboard.
4. If the deployment needs to be reverted, use Vercel's rollback to the previously recorded production deployment, then open a Git revert to bring the deployment branch back in line. The prior code understands the legacy review fields. Keep a V2 snapshot before reopening the prior moderator, whose remove action permanently deletes records. Reconcile leads and V2 moderation changes separately.

## Costs and measurement

The existing Vercel project reports the Hobby plan. No paid service was enabled for the Preview. Hobby is for non-commercial use. Budget for a commercial plan before V2 production. Standard Pro starts at US$20 a month, with applicable taxes and usage charges. Blob, functions, transfer and optional analytics depend on traffic. See [Vercel plans](https://vercel.com/pricing) and [Blob usage and pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing).

Analytics is disabled by default and in Preview. If approved, enable Web Analytics for the project and set `FF_ENABLE_ANALYTICS=1` in production. Verify a page view and each configured event in the dashboard. Queries, fragments, form fields and private owner pages are excluded from collection. Track service-page visits, menu views, click-to-contact actions, and successful form submissions. Use Search Console for search indexing and visits.
