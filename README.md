# UniVerse

A responsive university event management application built with Next.js, Supabase, Tailwind CSS, and PostgreSQL.

## Local setup

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and add your Supabase project values.
4. Apply the migrations in order: `20261130000000_initial_universe_schema.sql`, `20261130010000_role_workspaces.sql`, and `20261130020000_student_event_workflows.sql`; then run `supabase/seed.sql`.
5. Start the app with `Run-UniVerse.bat`, or run `npm run dev -- --hostname 127.0.0.1`.
6. Open **http://127.0.0.1:3000** and keep the terminal window open.

## Supabase setup

Create a public `event-banners` Storage bucket. Allow JPEG, PNG, and WebP, limit uploads to 5 MB, and require storage paths to begin with the authenticated user ID.

The login, registration, and password recovery pages use Supabase Auth. For an existing Supabase project, set `NEXT_PUBLIC_SUPABASE_URL` to its project API URL (`https://<project-ref>.supabase.co`) and set `NEXT_PUBLIC_SUPABASE_ANON_KEY` to its public anon/publishable key. Never expose a service-role key in the browser or commit it to source control.

To apply the database schema without the Supabase CLI, open a newly created project's SQL Editor and run all three migration files in timestamp order, then run `supabase/seed.sql`. The student event workflow migration adds secure registration, wait-list promotion, cancellation, and public certificate verification. Set the project's Auth Site URL to the deployed app URL and allow the `/login` and `/reset-password` redirect URLs.

Public registration creates Student profiles through the authentication trigger. Promote profiles to organizer or administrator only after verification:

```sql
update profiles set role='organizer' where id='...';
update profiles set role='administrator' where id='...';
```

## Demo accounts

Create accounts through Supabase Auth or the registration page, then update each profile role as shown above. Use one student, one organizer, and one administrator account for role testing.

## Checks

```bash
npm run lint
npm run build
npx playwright test
```

## Deployment

Add the environment variables from `.env.example` to Vercel. Apply the migrations to production, seed reference data, configure the `event-banners` bucket, and deploy. Vercel calls `/api/reminders` daily using `CRON_SECRET`.
