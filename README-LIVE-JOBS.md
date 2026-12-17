# JobTrack — Live jobs upgrade

This is your original fullstack project with the live jobs feature added. The old dashboard, login/signup, application CRUD, Vercel rewrite and Vite proxy were preserved. The old static files in the root are unchanged; the active UI is in jobtrack-react.

## Quick start (Windows)

Extract the ZIP and double-click **START-JOBTRACK.cmd** in the extracted project folder. It looks for your original server .env in your original fullstack project next to the extracted folder or on your Desktop, copies it locally without printing secrets, installs dependencies, runs the database setup automatically, builds the frontend and launches both servers. Keep the two server windows open.

If the original .env is in a different location, copy it privately into this project's server folder and run the launcher again. Node.js 22.12+ or a compatible newer release is required. No API key is needed for the default job feed.

## 1. Important before you start

Do not replace your original folder or its .git folder. Back it up. The delivered ZIP deliberately excludes .git, node_modules, dist and .env. Your existing .env and deployment environment variables must remain unchanged. Do not commit .env or credentials.

Merge the files into your existing fullstack repository (overwrite matching source files). Both server and jobtrack-react are included.

## 2. Database (one-time, no old data removed)

**Automatic:** The server now runs this migration at startup and retries on the next authenticated jobs request if needed. The Windows launcher checks it before starting both servers. It requires existing users and applications tables and database permission to create new tables. It creates three independent tables, never drops or changes the existing users or applications tables.

Manual SQL is only a fallback if the database user lacks permission: a database administrator can run the entire `server/migration-live-jobs.sql` in the correct Neon project/branch.

Alternatively, from server with your existing .env:
```powershell
npm ci
npm run migrate:jobs
```
Run the migration on the same database used by the deployed backend too, if different.

## 3. Run locally (two VS Code terminals)

Terminal 1, from fullstack:
```powershell
cd server
npm ci
npm run dev
```

Terminal 2, from fullstack:
```powershell
cd jobtrack-react
npm ci
npm run dev
```

Open the local URL printed by Vite. Existing Vite proxy targets 127.0.0.1:3001, so use PORT=3001 locally (production hosting may set another port).

Log in, open Find Jobs, then search for a role. My Resume supports private upload/download, replace and delete (PDF/DOCX, maximum 2 MB). Saved Jobs persists independently for your account.

## 4. Actual job sources

Choose Pakistan (default), International or All markets on Find Jobs. Pakistan searches use public employer career boards without keys, including Motive, Careem, Flipdish, Vectara, BRKZ, Acumen, WPP Media, METRO, foodpanda, NielsenIQ, Accor Hotels, Avery Dennison, Sika, Buch International Hospital and Louis Dreyfus Company. Islamabad, Lahore and Karachi listings are matched even when the employer omits the word Pakistan. Developer keywords also match relevant software engineering titles. Choose All fields or one of 20 career field options. Roles can belong to multiple categories based on provider function and title; availability varies. International education feeds include KIPP Schools, Uncommon Schools and University of Auckland. These sources are a selection of employers, not the entire job market; Jooble is optional for broader coverage. Government jobs without a key are accessed via the separate official NJP link, not fabricated job cards.
- **SmartRecruiters**: public active postings, key-free. The first 100 postings per employer per queried market are requested. The cards link to the original listing. Some listings expose only summary metadata; read full requirements at the employer's site.
- **SkillzDunya** (optional): request approved bulk API access at https://skillzdunya.com/api-access and set SKILLZDUNYA_API_KEY on the backend. The publisher's anonymous quota is too small for a job search application, so anonymous requests are not used. Connects Pakistani public and private advertisements with clickable attributed source links.

- **Arbeitnow**: enabled by default, no API key, live feed latest first, primarily European listings. Search/filter the newest feed page (up to 300 provider listings; up to 100 displayed per query). Remote listings may have geographic restrictions; check their details. Link attribution is retained. Free API is for non-commercial projects; contact provider before commercial use.
- **Jooble** (optional): for more relevant local jobs, obtain a regional API key (e.g. Pakistan) from the region's Jooble API registration. Configure JOOBLE_API_KEY and JOOBLE_REGION=pk in the backend environment only, locally and on the deployed backend. Keys are country-specific; search is first provider result page, not the entire job market. Default Jooble location without an explicit location is Pakistan for the pk region.
- **Greenhouse** (optional): eight public read-only employer boards are included by default. For further integrations, configure GREENHOUSE_BOARDS as JSON. A board entry with company alone enables public listings; an employer-authorized Job Board API key enables direct applications to that board for supported forms.

Job provider responses are cached for 10 minutes. Filters use reported metadata/keywords only; not all jobs expose salary, work type, experience or posting date. A failed source displays a warning; there are no fake fallback jobs.

Official references:
- https://www.arbeitnow.com/blog/job-board-api
- https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation
- https://docs.greenhouse.io/job-board
- https://developers.smartrecruiters.com/docs/endpoints
- https://skillzdunya.com/api/v1
- https://www.njp.gov.pk/

## 5. Applying with a resume

1. Save your CV in My Resume.
2. Find a job, click Apply now, and review the listing.
3. For ordinary job listings download the CV and open the application website, complete its form and attach the CV. JobTrack cannot automatically attach a file to an unrelated website.
4. Once actually submitted, come back and check the confirmation box, then click Confirm and track application. The existing dashboard records Applied with a link in notes.
5. With an authorized Greenhouse employer key, use the direct application checkbox. Review first/last name, email, phone, and CV, approve the submission, then submit. The server checks the current employer form and sends the CV as a multipart attachment. Only simple forms are supported; additional custom questions, compliance or other fields require the official site instead. The dashboard is updated only after acceptance by the API.

No applications are automatically sent merely by searching/opening jobs. Duplicate tracking/submission attempts are blocked per provider job ID, even if the dashboard row is deleted later. If a direct attempt is pending or uncertain (timeout, provider failure, tracking write failure), check with the employer before resending; do not automatically retry. Tracking is not independent proof of external applications; those rely on user confirmation.

## 6. Deploy the upgrade

1. Confirm the production database connection uses an account permitted to create tables. The updated backend automatically runs the migration at startup.
2. Keep your existing EthioDeploy secrets and Vercel frontend setup. Add optional provider keys only to EthioDeploy backend variables.
3. Commit source changes to your existing GitHub repo and push your normal deployment branch.
4. Redeploy the backend first and confirm /api/health responds. Then redeploy the frontend.
5. Log in, check Find Jobs, upload your own test CV, save/unsave a job, then test external confirmation only after actually applying.

Original endpoint and proxy settings are left alone. Never set Express trust proxy to true indiscriminately; resolve any hosting-specific rate limiter issue with your verified proxy topology separately.

## 7. Verification performed

- React/Vite production build passed.
- Thirteen Node unit tests passed (including automatic migration and market-filter tests).
- Backend booted and protected listing, resume, saved jobs and existing applications routes returned HTTP 401 without authentication.
- Real Arbeitnow request returned 300 postings in the original verification. Updated all-fields live Pakistan query returned 132 postings across 15 employers, including 9 healthcare, 10 finance, 42 sales, 13 marketing, 9 creative and 2 agriculture roles. International education filter returned 234 postings. Category counts overlap. Government listing results were zero without an optional key; official portal link is available. Counts change as jobs are published/closed.
- The Windows launcher has not been executed on Windows, and production database migration, authenticated database integration, Jooble and authorized employer submission were not tested because credentials were not provided. No application was sent and no deployed service was changed.

Run the unit tests with `cd server` then `npm test`.
