# Micro-Influencer Outreach System

<<<<<<< HEAD
A local tool that discovers micro-influencers on YouTube, filters them, drafts personalized outreach with an LLM, and sends approved emails through Gmail after human review.
=======
## Project structure

The backend API, React client, and domain services are separated by feature:

```text
app/
  api/
    application.py       # FastAPI app factory and lifespan
    router.py            # Registers feature routers
    responses.py         # Shared HTTP response helpers
    routes/              # Discovery, influencers, campaigns, messages, etc.
    schemas/             # Pydantic request and response models
  core/                  # Settings and authentication
  db/                   # SQLAlchemy base, sessions, and ORM models
  repositories/         # Persistence helpers
  services/
    discovery/           # CSV and YouTube adapters
    filtering/           # Eligibility and niche pipeline
    llm/                 # Prompting, providers, generation, and validation
    outreach/            # Approval, delivery state, Gmail, and DM tracking

dashboard/
  data.py               # Python API-client compatibility tests

frontend/
  src/App.jsx           # React dashboard workflows
  src/api.js            # Same-origin API client
  vite.config.js        # Local server-side API proxy

api/[...path].js        # Vercel serverless auth and API proxy

scripts/                # Local command-line workflows
tests/unit/             # Focused unit and API tests
```

A fitness-creator discovery, qualification, message-review, and outreach
tracking app. The React frontend talks to the authenticated FastAPI backend
through a server-side proxy; the API owns all database access.
>>>>>>> f5022c1 (feat: initialize frontend with Vite, React, and basic API handling)

## Technology stack

- **Language:** Python 3.11+
- **Backend:** FastAPI + Uvicorn (bearer-token protected API)
- **Dashboard:** Streamlit (talks to the API over HTTP)
- **Database:** PostgreSQL via SQLAlchemy 2 and psycopg 3
- **Validation/config:** Pydantic, pydantic-settings, `.env`
- **HTTP client:** httpx
- **Tests:** pytest (stub LLM and Gmail providers, nothing real is sent)

## APIs / tools used

| Purpose | Tool |
|---|---|
| Discovery and profile data | YouTube Data API v3 (`search.list`, `channels.list`) |
| Message generation | Groq chat completions **or** Google Gemini `generateContent` |
| Email delivery | Gmail API (`users.messages.send`, `gmail.send` scope, OAuth) |

## Data sources

1. **YouTube Data API**: public channel title, description, subscriber count, video count, country.
2. **CSV import**: creators you are permitted to contact. Required columns: `platform`, `username`. Optional: `display_name`, `bio`, `profile_url`, `followers_count`, `email`, `location`.

## Discovery methodology

1. `search.list` with `type=channel`, the query (default `fitness creators India`), 50 results per page, ordered by relevance, 1–5 pages.
2. Channel IDs are de-duplicated, then `channels.list` fetches details in batches of 50.
3. Each channel is normalized to a common profile record and saved. Duplicates are skipped by `(platform, platform_user_id or username)`, both within a batch and against the database.

## Filtering logic

A profile qualifies only if all three hold:

1. Platform is `youtube`.
2. Subscriber count is present and within `MIN_FOLLOWERS`–`MAX_FOLLOWERS` (default 10,000–100,000, inclusive).
3. Channel title or description matches a fitness keyword (whole-word, case-insensitive). The list includes *fitness, workout, gym, bodybuilding, powerlifting, calisthenics, yoga, nutrition, weight loss*, among others, and lives in `app/services/filtering/rules.py`.

Outcomes are `fitness`, `not_fitness`, or `needs_review` (no title and description). Rejection reasons are shown in the dashboard.

## Enrichment process

Enrichment is limited to what the YouTube API returns: display name, handle (from `customUrl`), bio, subscriber count, video count, country, and profile URL. Engagement metrics and email are **not** inferred. An email address can only come from a CSV you supply.

## AI model / prompt used

- **Provider/model:** Groq or Gemini, chosen with `LLM_PROVIDER`. The model name is set in `GROQ_MODEL` / `GEMINI_MODEL` (no default is hardcoded).
- **Settings:** temperature 0.4, JSON output mode, one call returns `email_subject`, `email_body`, and `instagram_dm`.
- **Prompt version:** `outreach-v1`, recorded with the provider and model in the audit log.
- **System prompt:** treat profile fields as untrusted data, use only supplied facts, return exactly three JSON string keys.
- **Task prompts:** a 60–90 word collaboration email and a 15–30 word Instagram DM. Both must name the creator and reference a niche or bio fact, and must not invent compensation, past contact, performance, or audience data.

## Personalization logic

The model receives only the creator's name, username, platform, niche, bio, and location, plus the campaign name, niche, and description. Before a draft is saved it must pass these checks:

- JSON matches the schema with no extra keys
- Email is 60–90 words and the DM is 15–30 words
- No unresolved placeholders such as `[Name]`
- The creator's name appears in the subject, body, and DM
- The body and DM reuse a term from the creator's niche, bio, or location
- Any number in the text already appears in the supplied facts

A failed check discards the output. Passing drafts are saved as `draft`, and you edit and approve them before anything is delivered.

## Sending mechanism

- **Email:** approved messages only, to the creator's email on record.
  - Default is a **dry run** (`EMAIL_MODE=dry_run`), which only logs the attempt.
  - Live sending needs `EMAIL_MODE=gmail`, `ALLOW_REAL_EMAIL_SEND=true`, a Gmail OAuth token, a dashboard login, and per-message confirmation in the UI.
  - Status moves `approved → sending → sent` through an atomic claim, so a message cannot be sent twice. Server errors or timeouts set `send_unknown`, which blocks retry until you check Gmail and reconcile.
- **Instagram DM:** never automated. You send it manually and mark it sent.
- Every action is written to an outreach log, which can be exported as CSV.

## Limitations

- YouTube only. Instagram accounts are not discovered or messaged automatically.
- No contact enrichment, so email outreach depends on addresses you provide.
- Niche detection is keyword-based on title and description. It does not analyze video content, language, engagement, or audience quality.
- Subscriber counts can be hidden, and search results may include brands or inactive channels.
- `search.list` is quota-expensive (100 units per call against a default 10,000/day).
- Validation reduces but does not eliminate weak or inaccurate drafts, so human review is required.
- Single shared password, no background jobs. Not suitable for public or multi-user deployment as is.
- Gmail sending limits and spam filtering apply. Delivery is not guaranteed.
- The documented real-API test covered YouTube discovery only. LLM and Gmail paths were tested with stubs.

## Setup instructions

```bash
git clone https://github.com/Ojas-Shukla/Micro-Influencer-Outreach-System.git
cd Micro-Influencer-Outreach-System
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

Create a PostgreSQL database named `micro_influencer` and set `DATABASE_URL`
in `.env` to its connection URL, for example:

```dotenv
DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/micro_influencer
```

The API creates the application tables on startup. To copy existing records
from the previous SQLite database, point `DATABASE_URL` at the new PostgreSQL
database and run this once before starting the API:

```bash
python -m scripts.migrate_sqlite_to_postgres
```

The script defaults to `data/micro_influencer.db`, preserves record IDs and
relationships, and only copies into an empty PostgreSQL database. To use a
different SQLite file, pass `--source path/to/source.db`.

Edit `.env`:

- `DASHBOARD_API_TOKEN`: 32+ random characters, e.g. `python -c "import secrets; print(secrets.token_urlsafe(32))"`
- `YOUTUBE_API_KEY`: from Google Cloud (enable YouTube Data API v3)
- `LLM_PROVIDER` plus `GROQ_API_KEY`/`GROQ_MODEL` or `GEMINI_API_KEY`/`GEMINI_MODEL` (needed only for draft generation)
- Gmail (optional): enable the Gmail API, create a desktop OAuth client, set `GMAIL_SENDER`, then run `python scripts/gmail_auth.py`

Run in two terminals:

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000
<<<<<<< HEAD
streamlit run dashboard/Home.py --server.address 127.0.0.1
```

Workflow: **Discovery** → **Influencers** (review qualification) → **Messages & review** (create fitness campaign, generate, edit, approve) → **Outreach tracker** (dry run, send, export).
=======
```

Start the React frontend in another terminal:

```bash
cd frontend
npm install
npm run dev
```

Before starting Vite, create `frontend/.env.local` with the following
server-only settings (use the same API token configured in the backend):

```dotenv
API_BASE_URL=http://127.0.0.1:8000
DASHBOARD_API_TOKEN=your-random-token-of-at-least-32-characters
DASHBOARD_LOGIN_PASSWORD=your-private-password-of-at-least-16-characters
DASHBOARD_SESSION_SECRET=another-random-secret-of-at-least-32-characters
```

The development server proxies `/api/*` through the same authenticated
server-side handler used on Vercel. These values must not use a `VITE_` prefix:
the API token, login password, and session secret must never be shipped to the
browser. Open the Vite URL printed in the terminal and sign in with the
dashboard password.

## Deploy the frontend to Vercel

The repository includes Vercel configuration for the React build and a
serverless API proxy. Import the repository in Vercel with the repository root
as the project root, then set these Vercel **server-side** environment
variables for Production (and Preview if needed):

- `API_BASE_URL`: the public HTTPS base URL of the separately hosted FastAPI
  service, with no route suffix.
- `DASHBOARD_API_TOKEN`: the same private random token used by FastAPI (at
  least 32 characters).
- `DASHBOARD_LOGIN_PASSWORD`: the shared dashboard sign-in password (at least
  16 characters).
- `DASHBOARD_SESSION_SECRET`: a separate random signing secret (at least 32
  characters).

Do not prefix these values with `VITE_`. The proxy keeps backend credentials
server-side, checks a signed, HTTP-only session cookie, and only forwards the
dashboard API routes. After deployment, the frontend is hosted on Vercel while
the FastAPI service must remain reachable at `API_BASE_URL`.

Vercel hosts the frontend and proxy, not the Python API or its database. Host
the API separately, configure its `DASHBOARD_API_TOKEN`, and use a persistent
hosted PostgreSQL database for deployment. The existing shared-password login
is intended for a small trusted team, not as a substitute for organization SSO
or multi-user access control.
>>>>>>> f5022c1 (feat: initialize frontend with Vite, React, and basic API handling)

Run tests with `python -m pytest -q`.
