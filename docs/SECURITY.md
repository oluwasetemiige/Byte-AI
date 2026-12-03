# Security Notes

- Never commit `.env` files.
- Never expose Supabase service-role or AI provider keys to the browser.
- Validate Supabase access tokens server-side; do not trust user IDs from request bodies.
- Keep RLS enabled on all user-owned tables.
- Uploaded files must be treated as untrusted input in Phase 2.
- Configure exact production CORS origins.
- Add rate limiting, audit logging, dependency scanning and monitoring before public launch.
- Password complexity and email verification behavior should be configured in Supabase Auth settings.
