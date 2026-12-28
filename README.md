# BYTE AI

**Learn Smarter. Understand Deeper.**

BYTE AI is an AI-powered learning workspace built to help people work with their study materials, understand difficult topics, and organise the way they learn.

The project brings together a web-based learning interface, a FastAPI backend, Supabase authentication and storage, and an AI orchestration layer. The goal is to keep the application useful as it grows without tying the whole system to one AI provider.

This README is intended for developers who want to understand the project, run it locally, or contribute to it.

## What the application does

The current codebase includes:

- User registration, login, logout, and password-reset flows through Supabase Auth.
- A dashboard with profile and learning-preference data.
- A personal library for uploading and managing learning documents.
- Folder organisation for documents.
- Document text extraction and chunking for PDF, DOCX, PPTX, and TXT files.
- An AI generation API for tutoring, explanations, summaries, notes, quizzes, flashcards, coding, and other supported tasks.
- An AI provider layer for Gemini, OpenAI, and Groq, with automatic provider routing and fallback.
- Responsive frontend layouts with light and dark themes.

Some parts of the wider BYTE AI product are still being developed. Scanned-document OCR and a complete retrieval-based document question-answering workflow should not be assumed to be available just because document upload and text extraction are present.

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | Python, FastAPI, Pydantic |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| File storage | Supabase Storage |
| Database access | Supabase REST API with user-scoped JWTs |
| AI providers | Google Gemini, OpenAI, Groq |
| HTTP client | HTTPX |

The frontend is intentionally kept lightweight. It does not require a JavaScript framework or a frontend build step at the moment.

## Repository layout

```text
BYTE-AI/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes/       # API route handlers
│   │   ├── core/             # Authentication and Supabase access
│   │   ├── schemas/          # Request and response schemas
│   │   ├── services/
│   │   │   ├── ai_providers/ # Provider implementations
│   │   │   ├── ai_orchestrator.py
│   │   │   └── document_processor.py
│   │   ├── config.py
│   │   └── main.py
│   ├── requirements.txt
│   └── tests/
├── database/
│   └── migrations/           # SQL migrations
├── docs/
│   ├── API_DOCUMENTATION.md
│   ├── ARCHITECTURE.md
│   ├── PROJECT_ROADMAP.md
│   └── SECURITY.md
└── frontend/
    ├── css/
    ├── js/
    └── *.html
```

The structure may change as features are separated into smaller modules. When adding a new feature, keep route handling, business logic, and provider-specific code in their respective layers.

## Getting started

### Prerequisites

You will need:

- Python 3.12 or newer
- Git
- A Supabase project
- A modern browser
- API credentials for at least one supported AI provider if you want to use AI generation

### 1. Clone the repository

```bash
git clone https://github.com/oluwasetemiige/Byte-AI.git
cd Byte-AI
```

### 2. Set up Supabase

1. Create a Supabase project.
2. Open the SQL Editor in your Supabase dashboard.
3. Run the migration at `database/migrations/001_phase1_foundation.sql`.
4. Configure the Storage bucket used by the application. The document API currently expects a bucket named `Documents`; use private access and the appropriate user-scoped storage policies.
5. In Authentication settings, configure your local frontend URL and allowed redirect URLs.
6. Copy your project URL and publishable key (or legacy anon key).

The migration establishes the initial application data model and security policies. If you are working with a database that already has tables or policies, inspect the migration before running it again.

### 3. Configure the frontend

Open `frontend/js/config.js` and set the Supabase project values and API base URL:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `API_BASE_URL`

For local development, the API base URL is usually:

```text
http://127.0.0.1:8000/api/v1
```

Only the Supabase publishable/anon key belongs in frontend configuration. Never put a Supabase service-role key or an AI provider key in browser code.

### 4. Configure the backend

Create a virtual environment and install the dependencies:

```bash
cd backend
python -m venv .venv
```

Activate it:

**Windows**

```powershell
.venv\Scripts\Activate.ps1
```

**macOS / Linux**

```bash
source .venv/bin/activate
```

Install the requirements:

```bash
pip install -r requirements.txt
```

Create a file named `.env` inside the `backend/` directory. Add your Supabase settings and at least one AI provider key:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key

CORS_ORIGINS=http://localhost:5500,http://127.0.0.1:5500

GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=your-current-gemini-model

OPENAI_API_KEY=
OPENAI_MODEL=your-current-openai-model

GROQ_API_KEY=
GROQ_MODEL=your-current-groq-model
```

Leave the keys for providers you are not using empty. Model identifiers can change, so use a model currently available to your account and supported by that provider's API.

Do not commit `.env` or share provider keys in issues, screenshots, or chat messages. If a key is exposed, revoke it with the provider and create a replacement.

### 5. Start the backend

Run this command from the `backend/` directory:

```bash
uvicorn app.main:app --reload
```

The API should be available at:

- Health check: `http://127.0.0.1:8000/health`
- Interactive API docs: `http://127.0.0.1:8000/docs`
- API base: `http://127.0.0.1:8000/api/v1`

### 6. Start the frontend

In a separate terminal, return to the project root and serve the frontend:

```bash
python -m http.server 5500 --directory frontend
```

Then open:

```text
http://localhost:5500
```

You can also use a local development server such as the VS Code Live Server extension. Make sure its origin is included in the backend's `CORS_ORIGINS` setting and in Supabase's allowed redirect URLs.

## How the backend is organised

### API routes

Route handlers live in `backend/app/api/routes/`.

| Route | Purpose |
| --- | --- |
| `GET /health` | Check whether the API is running |
| `GET /api/v1/profile` | Read the current user's profile and preferences |
| `PATCH /api/v1/profile` | Update profile and learning preferences |
| `GET /api/v1/folders` | List the current user's folders |
| `POST /api/v1/folders` | Create a folder |
| `DELETE /api/v1/folders/{folder_id}` | Delete a folder |
| `GET /api/v1/documents` | List the current user's documents |
| `GET /api/v1/documents/{document_id}` | Get a document record |
| `POST /api/v1/documents/upload` | Upload a supported document |
| `POST /api/v1/documents/{document_id}/process` | Extract and chunk document text |
| `GET /api/v1/ai/providers` | List configured AI providers |
| `POST /api/v1/ai/generate` | Generate an AI response |

Protected routes require a Supabase access token:

```http
Authorization: Bearer <supabase_access_token>
```

For the full request and response details, see [API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) and the interactive FastAPI documentation at `/docs`.

### AI orchestration

The AI integration is separated into two parts:

- `backend/app/services/ai_providers/` contains the individual provider implementations.
- `backend/app/services/ai_orchestrator.py` contains the BYTE Intelligence Engine.

The orchestrator selects a provider based on the requested task and the configured routing order. If a provider fails, it can try the next available provider. The frontend does not need to know which provider handled a request.

Provider keys are loaded by the backend from environment variables. Adding a provider should not require putting provider-specific logic in frontend code.

### Document processing

The document processing service currently extracts text from PDF, DOCX, PPTX, and TXT files and splits the extracted content into overlapping chunks. The document API stores uploaded files in Supabase Storage and tracks document processing status in the database.

The current PDF extraction path works with text-based PDFs. Scanned pages need OCR, which is not implemented in this processor yet.

## Working on the project

A few conventions will make the codebase easier to maintain:

1. Keep secrets and provider credentials on the backend.
2. Keep API route handlers focused on HTTP concerns; put reusable logic in services.
3. Validate incoming data at the API boundary.
4. Scope database and storage operations to the authenticated user.
5. Keep provider-specific request and response handling inside the provider modules.
6. Update the API documentation when an endpoint or response shape changes.
7. Avoid marking a feature as complete until it has been tested against a configured Supabase project and the relevant provider APIs.

Before opening a pull request, run the application locally and test the part of the system you changed. Automated test coverage is still being expanded, so manual verification remains important.

## Security

BYTE AI handles user accounts, private documents, and external AI credentials. Please keep these boundaries in mind:

- Never expose Supabase service-role credentials or AI provider keys to the frontend.
- Validate Supabase access tokens on the backend. Do not trust a user ID supplied by the browser as proof of identity.
- Keep Row Level Security enabled and make sure policies restrict records to their owners.
- Keep the document Storage bucket private and enforce user-scoped access.
- Configure production CORS origins explicitly rather than allowing every origin.
- Add rate limiting, monitoring, backups, and deployment-specific security checks before making the service publicly available.

If you find a security issue, do not publish credentials or exploit details in a public issue. Contact the project maintainer privately.

## Project status

BYTE AI is under active development. The core application, authentication flow, document library foundations, document extraction pipeline, and AI provider orchestration are in the codebase. The wider learning platform is being built incrementally, and not every item on the product roadmap should be considered production-ready.

See [PROJECT_ROADMAP.md](docs/PROJECT_ROADMAP.md) for planned work and [ARCHITECTURE.md](docs/ARCHITECTURE.md) for the current architecture notes.

## Contributing

Contributions, bug reports, and thoughtful suggestions are welcome. Before making a substantial change, open an issue to discuss the approach so work does not overlap or move the project in a direction that conflicts with its architecture.

When reporting a bug, include the steps to reproduce it, the expected behaviour, the actual behaviour, and relevant logs with secrets removed.

## License

See the [LICENSE](LICENSE) file for license terms.