# CampusFlow — Multi-College Campus Management

> See [CHANGES.md](CHANGES.md) for current behaviour, tests and limitations; it takes precedence over older notes below.

CampusFlow is a MERN application with a shared platform and college-scoped workspaces. The same React app and API serve multiple colleges; each college's records and accounts are isolated by the authenticated user's `college` reference.

## Roles and access

- **Super Admin**: platform-only account, not shown as a public login tab. Can create/manage colleges, approve college registrations and provision each college's first admin.
- **College Admin**: manages only their own college. Can create student and faculty records; each record creation also creates a matching login account.
- **Faculty**: can view their college's permitted academic records, publish assignments/notices and mark attendance for students in their college.
- **Student**: can view college assignments, notices and timetable, and only their own attendance and fee records.

The API derives the tenant from the verified JWT user. It does not accept a client-supplied `collegeId` for ordinary college users.

## Local setup

1. Install Node.js 20+ and MongoDB Atlas or local MongoDB.
2. From the project root run `npm install`.
3. Copy `server/.env.example` to `server/.env` and set your database URI and a long random JWT secret.
4. For a brand-new empty database, run `npm run seed` once for demo data. **The seed script clears the CampusFlow collections before inserting demo data. Do not run it on a database containing real records.** If you are updating an existing CampusFlow database, run `npm run migrate:accounts` instead; it creates missing login accounts for existing student/faculty records without deleting records and prints temporary passwords in Terminal.
5. Run `npm run dev` and open `http://localhost:5173`.

Example `server/.env`:

```env
PORT=5000
MONGODB_URI=mongodb+srv://DB_USER:DB_PASSWORD@YOUR_CLUSTER.mongodb.net/campusflow?retryWrites=true&w=majority
JWT_SECRET=replace-with-a-long-random-secret
CLIENT_URL=http://localhost:5173
```

URL-encode special characters in the database password. Do not commit `.env` files.

## Demo accounts

After seeding, use the relevant role tab on the login form:

| Role | Email | Password |
|---|---|---|
| College Admin | `admin@campusflow.app` | `Campus@123` |
| Faculty | `faculty1@example.com` | `Campus@123` |
| Student | `student1@example.com` | `Campus@123` |
| Super Admin | `superadmin@campusflow.app` | `CampusFlow@Super2026!` |

The Super Admin credentials are defined only in `server/src/superAdmin.js`; there is no Super Admin tab or public role selector. Change these credentials before deployment. For a real production deployment, move the secret to a secure deployment secret manager and add MFA.

## College onboarding

- A representative submits the public college registration form. The college is created as **Pending**; no account is activated automatically.
- Super Admin opens College Management, edits that college, changes its status to **Active**, and supplies an initial admin name and email.
- The API creates a college-scoped admin account and returns a one-time temporary password. The Super Admin must share it with the college administrator securely.
- Super Admin can also create an active college and its initial admin directly from College Management.
- College Admin signs in, then adds students and faculty from their respective screens. A one-time temporary password is displayed after each successful creation. Share it securely; the user should change it after first login.

Email delivery and self-service password reset are not configured in this MVP; credentials are displayed to the authorized admin for manual delivery.

## Features implemented in this update

- Role-specific login tabs for Student, Faculty and Admin. Super Admin is intentionally not displayed; the server recognizes its private credentials.
- Role-aware navigation and API authorization.
- Tenant-scoped reads, creates, updates and deletes for college records.
- College Admin creates student/faculty records and matching login accounts; account name/email stay synchronized on edits and are removed with the corresponding record.
- Faculty can upload PDF assignments (10 MB maximum) and mark attendance by student/roll number, class and date. Attendance is updated per student/date rather than duplicated on repeated saves.
- Students can view assignments, notices, timetable, their own attendance and their own fee records.
- Fee balance and Paid/Pending status are recalculated by the API when fee records are created or updated.

## Important deployment notes / limitations

- Assignment PDFs are stored on the backend filesystem in `server/uploads`. This is suitable for local demonstration, but ephemeral hosting may delete uploads on redeploy. Use private object storage (for example S3/Cloudinary) for production and keep downloads authenticated.
- Temporary credentials are not emailed automatically. Add a mail provider and a forced password-change flow before production use.
- Replace the hardcoded Super Admin bootstrap credentials before deploying. Never expose server source or secrets to the browser.
- Add audit logging, rate limiting, CSRF/session hardening as appropriate, MFA for privileged accounts, backups, and automated integration tests before handling real student data.
- The project has been syntax-checked after the changes. A full npm build/install could not be completed in this environment, so run `npm install` and `npm run build` locally before submission.

## Security update (this overrides older notes above)

- Set `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` (10+ characters) in `server/.env`. There is exactly one Super Admin; the credentials are no longer in the source code.
- `npm run seed` refuses to erase a non-empty database unless run as `npm run seed -- --force`.
- Demo password `Campus@123`. ABC College: `admin@campusflow.app`, `faculty1@example.com`, `student1@example.com`. Parul: `admin@`, `faculty@`, `student@parul.example.com`. XYZ: the same at `xyz.example.com`.
- Admins can reset student/faculty passwords. Inactive users and colleges cannot sign in.

## Classes, attendance and fees (replaces older attendance notes)
1. Admin: give every student a Class (e.g. CSE-5A). Set the same class on timetable entries.
2. Admin > Class Subjects: assign each subject and class to a faculty email.
3. Faculty > Attendance: choose subject, date and period, then save. Students see totals, subject percentages and each day's classes.
4. Admin > Fee Structure: add course + semester fee, press the rupee button to create dues, then record installments under Fee Records.

Attendance saved by the earlier version has no subject or period, so it is not counted.

## Added features
Demo online payment (no real money, no card details), printable receipts, scholarships and fines, assignment submission and grading, exam results, student profile and timetable clash checks.

Single-server production mode: `npm run build`, then `NODE_ENV=production npm start`, and open port 5000. Build with `VITE_API_URL=/api npm run build` for this.

## Latest update (overrides older notes)
- Forgot password and college email verification: set `SMTP_URL` and `MAIL_FROM` to send real email. Without them, codes print in the server terminal (local use only).
- Admin-issued passwords must be changed at first login.
- PDFs are stored in MongoDB.
- Frontend is split into main, auth, college, platform, shared, academic, extra and recover files.
- Deploy on Render: push to GitHub, create a Blueprint from `render.yaml`, and enter a MongoDB Atlas URI, Super Admin credentials and SMTP settings. Production mode needs SMTP for codes.

## Maintenance mode
Super Admin > Settings > Maintenance mode. While on, all API calls return 503 except the health check, the public maintenance status and Super Admin access. Super Admin signs in at `/login?super`. The end time is shown to users only; turn it off manually.

## Deployment
1. Create a hosted MongoDB database (for example MongoDB Atlas) and a web service from `render.yaml`.
2. Build command `npm install --include=dev && npm run build`, start command `npm start`.
3. Set the environment variables below in the host dashboard. Never commit them.

| Variable | Purpose |
|---|---|
| NODE_ENV | `production` |
| MONGODB_URI | Database connection string |
| JWT_SECRET | Random, 32+ characters |
| SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD | Platform owner sign-in |
| CLIENT_URL | Public site address, used in emails and CORS |
| SMTP_URL (or SMTP_USER and SMTP_PASS), MAIL_FROM | Real email for invites and password reset |
| ACADEMIC_YEAR_START_MONTH | Optional, default 6 (June). The attendance screen also assumes June. |
| ALLOW_DEMO_PAYMENTS | Leave unset. `true` lets students mark fees paid without real money. |

## Backups
Turn on automatic backups for your database. To take a manual copy and restore it:

    mongodump --uri="$MONGODB_URI" --archive=campusflow.gz --gzip
    mongorestore --uri="$MONGODB_URI" --archive=campusflow.gz --gzip

Test a restore into an empty database before launch. Also back up uploaded files if your host stores them on local disk.

## Load balancing
- One server: set `WEB_CONCURRENCY` (for example 2, one per CPU core) and start with `node server/src/cluster.js`.
- Docker with nginx: create `.env` from your settings, then `docker compose up -d --build --scale app=3`. Add HTTPS in front before going live. Restart nginx after changing the number of app containers.
- Render and similar hosts balance for you when you run more than one instance.

Sign-in lockout, rate limits, sessions, maintenance mode and uploaded PDFs are all kept in MongoDB, so any server can answer any request.
