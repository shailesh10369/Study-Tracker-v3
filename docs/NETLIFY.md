# Study Tracker v3 deployment

The Netlify site [study-tracker-v3-mzto](https://app.netlify.com/projects/study-tracker-v3-mzto) uses the [Study Tracker v3 database](https://supabase.com/dashboard/project/oheejryewkobaftgffla) in Mumbai. The initial deployment was a manual upload of the compiled site. Local previews and the original hosted app are separate.

## Rebuild

Use `npm ci` on a clean checkout. The ignored file `.env.netlify.local` in the project root should contain the following values. Replace the key placeholder with the new project's publishable key. Never put a secret key or database password in a Vite environment variable.

```dotenv
VITE_SUPABASE_URL=https://oheejryewkobaftgffla.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME
VITE_BASE_PATH=/
```

Run `npm run build:netlify`. Publish only the output folder `dist-cloud/public` to this site. The standard `dist` directory is for the local preview. Keep .netlify and local environment files out of version control. Do not reapply the four migrations on a frontend redeploy.

## Authentication

In [URL Configuration](https://supabase.com/dashboard/project/oheejryewkobaftgffla/auth/url-configuration), the Site URL should be `https://study-tracker-v3-mzto.netlify.app`. Use the exact redirects below for the deployed login and reset-password routes.

- `https://study-tracker-v3-mzto.netlify.app/#/login`
- `https://study-tracker-v3-mzto.netlify.app/#/reset-password`

Accounts are separate from the previous site. Verify signup, confirmation and password reset using the same browser that started the flow.
