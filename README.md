# FORMORA

FORMORA is an English-language form builder and response manager.

## Current features
- Create forms with short answer, paragraph, multiple choice, checkboxes, dropdown and date questions.
- Edit and duplicate questions, mark questions as required.
- Publish a shareable form link and preview a form.
- Collect responses in the browser.
- Copy a response report as formatted text.
- Export responses as CSV that opens in Microsoft Excel.
- Responsive layout for phones and desktop.

## Repository structure
- index.html — app interface
- styles.css — responsive styling
- app.js — form builder and response manager
- worker/index.js — Cloudflare Worker API foundation
- worker/schema.sql — Cloudflare D1 tables
- wrangler.toml — Worker configuration template

## Deploy frontend on Cloudflare Pages
1. Open Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
2. Select this repository.
3. Choose None for framework preset.
4. Leave build command empty; set build output directory to the repository root (/).
5. Save and deploy.

## Prepare D1
1. Create a Cloudflare D1 database named formora-db.
2. Open its Console and run the SQL in worker/schema.sql.

## Deploy the API
1. Create a Cloudflare Worker named formora-api.
2. Paste worker/index.js into the Worker editor and deploy.
3. Open Worker Settings → Bindings and add a D1 binding with variable name DB, selecting formora-db.
4. Test https://YOUR-WORKER.workers.dev/api/health.

## Important first-version limitation
The current browser interface saves forms and responses in localStorage on the device/browser where they are created. The Worker and D1 API are a foundation and are not yet wired into the interface for cross-device synchronization. Add owner authentication and access controls before using confidential data or treating this as a production multi-user service.
