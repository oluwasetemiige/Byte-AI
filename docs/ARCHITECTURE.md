# BYTE AI Architecture — Phase 1

## Trust boundaries
- Browser: Supabase publishable/anon key only; user session held by Supabase JS.
- FastAPI: validates bearer token by calling Supabase Auth `/auth/v1/user`.
- Database: PostgREST requests carry the user's JWT, so RLS policies remain enforced.
- No service-role key is used by this Phase 1 implementation.

## Request flow
1. Browser authenticates with Supabase Auth.
2. Browser obtains the current access token from the Supabase session.
3. Browser sends the token to FastAPI in `Authorization: Bearer`.
4. FastAPI validates it with Supabase Auth.
5. FastAPI performs user-scoped PostgREST operations using that same JWT.
6. PostgreSQL RLS ensures rows belong to `auth.uid()`.

## Phase 1 data model
- `profiles`: one row per auth user.
- `user_preferences`: one row per auth user.
- `folders`: user-owned organizational folders.

## Future intelligence design
The BYTE Intelligence Engine will be a backend orchestration module with typed agent interfaces. Agents will initially run in-process and call a provider-independent AI service. Long-running jobs will move to a queue when document/audio workloads are introduced.
