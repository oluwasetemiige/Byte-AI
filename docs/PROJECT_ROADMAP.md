# BYTE AI Project Roadmap

## Phase 1 — Foundation
- [x] Initial frontend/backend structure
- [x] Supabase profile, preferences and folder schema
- [x] RLS policies and new-user profile trigger
- [x] Supabase signup/login/logout/password-reset request
- [x] FastAPI health endpoint
- [x] Backend bearer-token validation through Supabase Auth
- [x] Profile and folder APIs
- [x] Responsive dashboard shell and theme switching
- [ ] Configure a real Supabase project and run end-to-end auth tests
- [ ] Production deployment and security review

**Status:** Foundation code scaffolded. Phase 1 is not production-verified until configured and tested against the user's Supabase project.

## Phase 2 — Document Intelligence
- [ ] Secure uploads and private storage
- [ ] File validation and processing jobs
- [ ] PDF/DOCX/TXT extraction and OCR
- [ ] Chunking and document status
- [ ] Library integration

## Phase 3 — AI Notes and Document Chat
- [ ] Provider abstraction
- [ ] Grounded summaries and notes
- [ ] Document retrieval and source references

## Phase 4 — Flashcards and Quizzes
- [ ] Flashcard generation and review scheduling
- [ ] Quiz generation, attempts and grading

## Phase 5 — BYTE AI Tutor
- [ ] General and Study modes
- [ ] Conversation history and grounded retrieval

## Phase 6 — Audio and Video
- [ ] TTS and audio generation jobs
- [ ] Permitted transcript ingestion

## Phase 7 — Planner and Analytics
- [ ] Study plans and sessions
- [ ] Evidence-based progress metrics

## Phase 8 — Production Readiness
- [ ] Security audit, load tests, monitoring, backups and deployment
