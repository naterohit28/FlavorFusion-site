# Flavor Fusion

The website uses static HTML, shared CSS, vanilla JavaScript, and Vercel Functions with private Blob storage. The four catering service pages, clean section URLs and permanent customer review link are retained.

Use Node.js 24 and run `npm ci` followed by `npm test`. The automated suite uses synthetic data in a versioned in-memory store. A static server can show the layout. Use the isolated Vercel Preview to exercise the forms and clean-path redirects together.

- Customer reviews open at `/review`. The permanent print assets are `images/flavor-fusion-review-qr.png` and `images/flavor-fusion-review-qr.svg`.
- The private owner dashboard is at `/review-admin/`.
- Preview requires its own `FF_PREVIEW_STORE_ID` with Vercel OIDC, or a separately issued `FF_PREVIEW_BLOB_TOKEN`, and its own `FF_PREVIEW_OWNER_KEY`. Production continues to use its existing private Blob and review records. Credentials belong in the respective Vercel environment.
- Google owner sign-in can be configured with `FF_GOOGLE_CLIENT_ID` and `FF_GOOGLE_OWNER_EMAIL`. Test the configured origins and account before relying on it.

See the [owner guide and release runbook](docs/flavor-fusion-v2/release.md) for moderation, QR codes, gallery, enquiries, backup, rollback and owner inputs.
