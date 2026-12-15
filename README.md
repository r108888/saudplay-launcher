# Supabase setup for Saudplay

1. Create a Supabase project at https://supabase.com/.
2. Open **SQL Editor** and run `migrations/001_initial_schema.sql`.
3. Open **Project Settings → API** and copy the Project URL and publishable/anon key.
4. Paste them into `src/supabase-config.js`.
5. In **Authentication → URL Configuration**, set the allowed redirect/site URLs for the app's auth flow as appropriate. This initial Electron auth flow uses email/password and does not rely on an OAuth redirect.
6. In **Authentication → Providers → Email**, decide whether to require email confirmation. Configure SMTP before public launch; default provider email limits are not suitable for a real public service.
7. Run `npm install`, then `npm start`.

The publishable/anon key is not a secret. The database RLS policies are the security boundary. Never paste the `service_role` key into the desktop app, GitHub repository, or this config.

## Current online module

The bundled SDK supports account registration, email/password sign-in/out, profile fetch, friend requests/list, and reading achievement records. The existing launcher UI is not yet fully wired to all of these flows. This is an integration foundation, not a finished production account/community system.

Before public launch, add:
- UI screens and robust error handling for registration, sign-in, email verification, password reset and session expiry.
- Rate limits, CAPTCHA/bot protection and abuse reporting.
- Server-only functions to approve publisher uploads, issue secure downloads and unlock achievements after validating game events.
- Storage buckets with policies or a CDN for game packages. Avoid public direct write access.
- Privacy policy, terms, support and moderation workflows.
