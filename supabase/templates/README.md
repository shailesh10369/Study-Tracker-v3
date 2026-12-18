# Study Tracker authentication emails

These are optional Supabase templates for a Cloudflare build served at the root of its domain. The hosted project currently allows immediate signup. Supabase sends its standard password recovery email.

| Supabase template | Suggested subject | Body |
| --- | --- | --- |
| Confirm sign up | Confirm your Study Tracker email | [confirmation.html](confirmation.html) |
| Reset password | Reset your Study Tracker password | [recovery.html](recovery.html) |

[Password reset preview](../../docs/screenshots/email-recovery.png) · [Confirmation preview](../../docs/screenshots/email-confirmation.png)

Run `node scripts/test-emails.mjs` to render previews with dummy URLs. For Gmail SMTP, use `smtp.gmail.com`, port 465 with TLS, the sender Gmail address as both username and sender email, and **Study Tracker** as the display name. Enter a dedicated [Google App Password](https://support.google.com/accounts/answer/185833) directly in the Supabase SMTP password field. Never store SMTP credentials in the frontend or this repository. The sender address will be visible to recipients.

## Enabling branded emails

1. Deploy `npm run build:cloudflare` output. Check that `/api/confirm/` serves the current app on the intended HTTPS domain.
2. In Supabase Authentication, set the Site URL to that origin without a trailing slash. Allow the exact `/api/confirm/`, `/#/login` and `/#/reset-password` destinations on the same domain.
3. Set up custom SMTP or another Supabase option that enables template editing. Open Authentication → Emails. Copy the subject and HTML for each matching template. Keep the SiteURL and TokenHash placeholders intact.
4. Enable **Confirm email** under Sign In / Providers if new users should verify mailbox ownership before signing in. When disabled, users can register with an address they don't own. Don't treat a stored address as proof of identity.
5. Test with an inbox you control. Confirm that signup opens the dashboard and recovery opens the password form. Also test a used link. Never share a live email link or include one in a support screenshot.

The custom links put the one-time value in the URL fragment. The app removes it before routing, then exchanges it with Supabase. A browser that is already signed in asks before switching accounts. The standard in-app password reset uses PKCE, so open its email in the same browser that requested it.

[Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Email rate limits](https://supabase.com/docs/guides/auth/rate-limits)
