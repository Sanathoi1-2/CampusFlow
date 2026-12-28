# CampusFlow: security and data-integrity pass

This is **not** the full upgrade in the brief. It fixes the highest-risk problems.

## Fixed
- Students could mark their own fees paid through the demo payment route. The route is now off by default and never available in production.
- Deleting a student or faculty member erased accounts and history. It now deactivates them.
- Deleting a college erased all its data. It now deactivates it.
- Concurrent or repeated payments could corrupt balances. Admins could also overwrite the paid amount.
- Faculty could read students, results and attendance outside their assigned subjects, and post assignments to any class.
- Students could download another class's assignment file.
- Faculty could rewrite old attendance, with no correction history.
- MongoDB operator injection, leaked server error messages, missing security headers, open production CORS, weak JWT secret accepted.
- Platform user list exposed every student and faculty account to the Super Admin.
- Vulnerable dependencies (Mongoose upgraded to 9; also multer, nodemailer, react-router).

## Added
Attendance uniqueness index, health check reporting database state, automated tests.

## Already present (seen in code, not all tested)
Role-based sign-in, per-college query filtering, PDF storage in MongoDB, period-wise attendance, course fee structures, room/class timetable clash checks, password reset by email code.

## Upgrading existing data
1. Back up first (`mongodump --uri="$MONGODB_URI"`). No data migration script is needed.
2. Indexes build at startup. If old duplicate attendance rows exist, the unique index will not build; remove the duplicates and restart.
3. Faculty now see only classes from their assigned Subjects, and must choose one of those classes for an assignment. Assign subjects before they sign in.
4. Data already deleted by the old version cannot be restored by this update.

## Settings
In `server/.env`: existing variables, plus `DEMO_PAYMENTS` (default false) and `ATTENDANCE_EDIT_DAYS` (default 3). In production `JWT_SECRET` must be 32+ random characters. Set `CLIENT_URL` if the frontend is hosted separately, and `VITE_API_URL` when building it. Email needs `SMTP_URL` and `MAIL_FROM`; college registration fails in production without them.

## Run locally
    npm install
    cp server/.env.example server/.env   # then edit it
    npm run dev
Tests (wipes the named database, whose name must contain "test"):

    MONGODB_TEST_URI=mongodb://127.0.0.1:27017/campusflow_test npm test

## Deploy (Render + MongoDB Atlas)
Push to GitHub, create a Render Blueprint from `render.yaml`, and set `MONGODB_URI`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `SMTP_URL`, `MAIL_FROM`. Check `/api/health`. Enable Atlas backups.

## Verified
13/13 integration tests on MongoDB 8.0; frontend build; production-mode startup and health check; `npm audit --omit=dev` reported 0 vulnerabilities.
Not done: browser or mobile testing, a real Render deploy, real email delivery. No tests yet for results, timetable clashes or password recovery.

## Still outstanding
- Departments, courses, semesters and classes are not linked records; classes are matched by name, so names must be unique within a college.
- No exam setup, grades or marksheets; no Late/Excused attendance.
- No online payment gateway, MFA, general audit log, in-app notifications, event emails, notice expiry or read status, subscriptions.
- No faculty timetable clash check; lists stop at 500 rows with no server pagination.
- Login rate limits are kept in memory, so they reset on restart.
- UI redesign not done. ID cards and QR verification were not audited.

## New account access
- First sign-in opens a "Set your password" screen, then goes straight to the dashboard.
- Classes and subjects can be assigned while adding faculty. The faculty list shows the real assignments.
- Changing a faculty email keeps their classes. Faculty dashboard counts cover only their classes.
- A class is now required when adding or editing a student.
- The Student / Faculty / Admin sign-in tab must match the account.

## Departments, profile, sessions, styles
- Assignments are limited to their class and department. Ones with neither are hidden from students.
- Students can upload a photo and edit their phone number.
- Sign-in is kept until Sign out or expiry (7 days).
- Fixed heading fonts, password form, profile and dashboard labels.

## Profile, department fees, polish
- The profile button opens a menu (it used to sign you out). Every role has a profile with photo and phone.
- One department fee structure creates dues for all its students, including new ones.
- Removed demo credentials, browser pop-ups, the dead ID card button and irrelevant filters.

## Course fees
- Fee Records has an Add Course Fee button. One fee per course; editing it updates unpaid dues.

## HOD consolidated marks
- College Admin: Marks Upload page, set the workflow and pass percentages, then assign a faculty member as HOD (department name must match student records).
- HOD: choose class, download template, fill all subjects, preview, submit.
- No migration script: new fields are optional. Back up first. Old single-subject sheets can only be rejected and re-uploaded.

## Staff accounts and bulk registration
- College Admin: Staff & Import page. Staff sign in on the Admin tab and are denied anything not ticked.
- Imports: CSV, up to 300 rows. No migration script; back up first.
