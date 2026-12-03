# BYTE AI — Phase 1 Foundation

**Learn Smarter. Understand Deeper.**

Phase 1 provides a responsive vanilla-JS frontend, Supabase authentication, a FastAPI backend with server-side token verification, profile/preferences/folder schema, and a real-data dashboard foundation.

## Requirements
- Python 3.12+
- A Supabase project
- Git
- A modern browser

## 1. Configure Supabase
1. Create a new Supabase project.
2. In SQL Editor, run `database/migrations/001_phase1_foundation.sql`.
3. In Authentication → URL Configuration, set your local site URL (for example `http://localhost:5500`) and add it to allowed redirect URLs.
4. Copy the Project URL and publishable/anon key.

Never put the Supabase service-role key in the frontend.

## 2. Configure the frontend
Edit `frontend/js/config.js` and set:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `API_BASE_URL` (default `http://127.0.0.1:8000/api/v1`)

The frontend uses the official Supabase JS v2 CDN. A network connection is required to load this SDK.

## 3. Configure and run the backend
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```
Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `backend/.env`.

Run:
```bash
uvicorn app.main:app --reload
```
Health check: `http://127.0.0.1:8000/health`

## 4. Run the frontend
From the project root:
```bash
python -m http.server 5500 --directory frontend
```
Open `http://localhost:5500`.

## 5. Phase 1 scope
Implemented:
- Signup, login, logout and password-reset email flow.
- Persistent Supabase sessions.
- Protected dashboard page.
- Backend JWT verification through Supabase Auth's `/auth/v1/user` endpoint.
- Profile read/update API.
- Learning preference storage.
- Folder creation/listing/deletion API and UI.
- Responsive dark/light theme.
- Empty states rather than invented analytics.

Not yet implemented:
- Email verification UX beyond Supabase's configured auth behavior.
- Document upload/processing, notes, flashcards, quizzes, tutor, audio/video, planner and analytics.
- Production deployment, rate limiting, monitoring and full automated browser tests.

## Security notes
- The backend validates bearer tokens against Supabase Auth; it does not trust a frontend-supplied user ID.
- The backend uses the public anon key only and makes user-scoped PostgREST requests with the user's JWT, so RLS remains active.
- Configure strict production CORS origins before deployment.
- Add rate limiting and security monitoring before public launch.
