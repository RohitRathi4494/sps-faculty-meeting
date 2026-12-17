# SPS Faculty Meeting

An app for scheduling department faculty meetings, collecting teachers' points, recording minutes and printing a signed report.

**Stack:** Next.js 16 (App Router, server actions) · Supabase (Postgres, Auth, Storage) · Gmail SMTP through Nodemailer · Vercel Cron

## How it works

| Step | Who | What happens |
| --- | --- | --- |
| 1. Schedule | HOD | Creates a draft meeting: date, time, venue, agenda (a default template is filled in). All active department staff are invited. |
| 2. Invite | HOD | Clicks **Send invites by email**. Each teacher gets the details, the agenda and a **personal link** (no login needed). |
| 3. Points | Teachers | Add points for discussion from their link until the deadline, or until the meeting starts if there is no deadline. |
| 4. Review | HOD | **Add to agenda** or **Decline** each point. Agenda changes can be emailed with **Send update**. |
| 5. Reminder | Automatic | At 8:00 am IST the day before, a reminder is emailed (cron). |
| 6. Meeting | HOD | **Record attendance & minutes:** present / absent / on leave, discussion and decision for each item, action items (owner, due date). Open action items from earlier meetings are listed and can be marked done. |
| 7. Finalise | HOD | **Finalise minutes** locks them and emails teachers. Teachers read them on their link and click **I have read the minutes**. |
| 8. Sign | HOD | **Print report** (A4, school header, signature table) → get it signed → **upload the scan**. Status becomes *Signed copy filed*. |

If a correction is needed after finalising, use **Reopen** on the meeting page. Teachers' read confirmations reset, so they re-confirm the corrected minutes.

## Setup

### 1. Supabase

1. Create a project at supabase.com.
2. Open `supabase/schema.sql`. In the last block, change the HOD's **name and email**. Then run the file in **SQL Editor**.
3. Go to **Authentication → Users → Add user**. Use the **same email** as the HOD, set a password and tick *Auto confirm*.
4. Go to **Authentication → Sign In / Providers** and turn **off** *Allow new users to sign up*. Only users you add yourself can sign in.
5. Copy the Project URL, the anon key and the service_role key from **Project Settings → API**.

The schema creates a private storage bucket, `signed-copies`, for the scanned reports.

### 2. Gmail sender

On the school Google account that will send the emails:

1. Turn on 2-Step Verification.
2. Go to **Google Account → Security → App passwords** and create a password named "Faculty Meeting".

Use that 16-character password as `SMTP_APP_PASSWORD`. Google Workspace allows about 2,000 emails a day.

### 3. Environment variables

Copy `.env.example` to `.env.local` for local development. Add the same values in **Vercel → Project → Settings → Environment Variables**.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | From Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | From Supabase. Server only; never expose it in the browser. |
| `APP_URL` | The deployed URL, used in email links and to load the logo in emails (e.g. `https://meetings.yourdomain.in`) |
| `SMTP_USER`, `SMTP_APP_PASSWORD`, `MAIL_FROM_NAME` | The Gmail sender |
| `CRON_SECRET` | Any long random string. Vercel sends it to the reminder job automatically. |

### 4. Run / deploy

```bash
npm install
npm run dev          # http://localhost:3000
```

Push the project to GitHub and import it in Vercel. `vercel.json` schedules `/api/cron/reminders` daily at 02:30 UTC (8:00 am IST). The Hobby plan allows daily cron jobs.

To test the reminder by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR-APP/api/cron/reminders
```

## Branding (SPS Brand Guidelines, June 2026)

The app follows the Salwan Public School brand book.

- **Logo:** the official SPS logo only, as the brand rules require for staff portals. The version for blue backgrounds is in the top bar and emails; the version for light backgrounds is on the login page and the printed report. The files are in `public/brand/` and must not be edited or recoloured.
- **Colours:** only Salwan Blue `#2E4B9C`, Yellow `#FBD00A`, Cream `#FCF5E6`, Black and White. They are set in `lib/brand.ts` and at the top of `app/globals.css`. Yellow is used for fills, bands and pills, never as text on white or cream. Dividers and secondary text use Salwan Black at reduced opacity.
- **Tagline band:** "Nurturing Creativity, Curiosity and Compassion" sits at the foot of every screen, every email and every printed page. It is a flat recreation (`components/tagline-band.tsx`); replace it with the official standalone asset from the brand asset bank if needed.
- **Printed minutes:** follow the circular layout: centred school name and short address, SPS logo at the right end, a "MINUTES OF FACULTY MEETING" line, a yellow subject strip, blue-header tables and the tagline band at the foot of each page. "Save as PDF" names the file by the brand convention, e.g. `SPSGurugram_MinutesOfMeeting_ComputerScience_2026-12-19_v1.pdf`.
- **Emails:** follow the email-invite family: a blue header with the logo and school lock-up, yellow DATE & TIME and VENUE pills, a yellow button and the tagline band.
- **Fonts:**
  - Headings use **General Sans**, loaded from Fontshare.
  - Body text uses **Apfel Grotezk**. Download it from https://uncut.wtf/sans-serif/apfel-grotezk/, convert it to WOFF2 and place these files in `public/fonts/`: `ApfelGrotezk-Regular.woff2`, `ApfelGrotezk-Mittel.woff2` and `ApfelGrotezk-Fett.woff2`. Until then, body text uses Arial, the official fallback.
  - Emails always use Arial, because mail apps don't load web fonts reliably.
- **Approval:** the printed minutes format is a new collateral type. Before it is used officially, it needs Brand Custodian and School Approver sign-off.

## More departments and the Principal

The app is built for several departments. Each HOD sees and runs only their own department's meetings. A user with the role `principal` can view and print every department's meetings, but cannot edit them.

To add a department and its HOD, run this in the SQL Editor, then add the HOD under Authentication → Users with the same email:

```sql
insert into departments (name) values ('Mathematics');
insert into staff (department_id, name, email, designation, role)
select id, 'HOD Name', 'hod.maths@school.example', 'HOD, Mathematics', 'hod'
from departments where name = 'Mathematics';
```

To add the Principal, insert a `staff` row with `role = 'principal'` (any department) and create the matching auth user.

Teachers are added by each HOD on the **Staff** page.

## Security notes

- The browser never talks to the database. All reads and writes run on the server with the service-role key, and RLS is enabled with no policies, so the public anon key can access nothing.
- Each teacher's link contains a random 64-character token that is unique per teacher per meeting. A link only works while that teacher is active. To cut off access, deactivate them on the Staff page.
- Every email attempt is recorded in the `email_log` table, with the error if it failed.

## Project map

```
app/
  login/                     HOD sign-in
  (hod)/page.tsx             Dashboard (meetings list)
  (hod)/staff/               Department staff
  (hod)/meetings/new/        Schedule a meeting
  (hod)/meetings/[id]/       Details, agenda, teacher points, invitees, finalise, signed copy
  (hod)/meetings/[id]/conduct/  Attendance, minutes, action items
  (hod)/meetings/actions.ts  All HOD server actions
  print/[id]/                A4 printable minutes with signature table
  m/[token]/                 Teacher's personal page (agenda, points, minutes, acknowledgement)
  api/cron/reminders/        Day-before reminder emails
  api/signed-copy/[id]/      Opens the uploaded signed scan (signed URL, 5 min)
lib/                         Auth, Supabase clients, emails, dates, branding
supabase/schema.sql          Database schema
proxy.ts                     Keeps HOD pages behind sign-in
```
