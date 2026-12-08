# Micro-Influencer Outreach System

## Project structure
=======
A web app for discovering and qualifying YouTube creators, preparing personalized outreach drafts, and tracking human-reviewed outreach.

## Features

- Discover creators with YouTube Data API or import them from CSV.
- Filter and review influencer profiles.
- Draft personalized email and Instagram messages with Groq or Gemini.
- Manage campaigns, approvals, and outreach history.
- Send email through Gmail only after approval; dry-run mode is the default.

## Stack

- **Backend:** FastAPI, SQLAlchemy, PostgreSQL
- **Frontend:** React and Vite
- **Tests:** pytest and Node.js test runner

## Requirements

- Python 3.11+
- Node.js and npm
- PostgreSQL

## Run locally

Install the Python dependencies and create your environment file:

```bash
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

Create a PostgreSQL database and set `DATABASE_URL` in `.env`, for example:

```dotenv
DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/micro_influencer
```

Set `DASHBOARD_API_TOKEN` to a random value of at least 32 characters. Add
`YOUTUBE_API_KEY` and an LLM provider key when using discovery or message
generation. Gmail setup is optional; email sending is disabled by default.

### Instagram profile import with Apify

Add an Apify API token to the backend `.env` as `APIFY_API_TOKEN`. By default,
Instagram profiles and public business contacts use
`instagram-data-api~instagram-profile-scraper`. Override it with
`APIFY_INSTAGRAM_ACTOR_ID` if you use a compatible actor.

The Discovery page's **Instagram via Apify** tab accepts up to 100 public
Instagram usernames or profile URLs per run. On the Influencers page, **Find
Instagram emails** enriches up to 100 Instagram records without an email per
click. Results save only the public email explicitly returned by Apify; missing
results remain empty and display as **Not Found**. The system
does not guess emails or infer engagement rates. Check each actor's current
pricing and usage requirements before running; Apify usage may be billed.

The Instagram actor enriches profiles already in the database; it does not
discover usernames from a niche or hashtag. Provide profile URLs/usernames
collected from a permitted source, then run email enrichment from the
Influencers page. It reads public business contact fields. See the
[Instagram actor](https://apify.com/instagram-data-api/instagram-profile-scraper)
for current inputs, outputs, availability, and pricing.

Start the backend:

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In another terminal, create `frontend/.env.local` with server-side values:

```dotenv
API_BASE_URL=http://127.0.0.1:8000
DASHBOARD_API_TOKEN=the-same-token-as-the-backend
DASHBOARD_LOGIN_PASSWORD=your-private-password
DASHBOARD_SESSION_SECRET=a-random-secret-of-at-least-32-characters
```

Do not prefix these frontend settings with `VITE_`. Then start the frontend:

```bash
cd frontend
npm install
npm run dev
```

Open the local Vite URL and sign in with `DASHBOARD_LOGIN_PASSWORD`.

## Migrate from SQLite

Set `DATABASE_URL` to an empty PostgreSQL database, then copy existing records:

```bash
python -m scripts.migrate_sqlite_to_postgres
```

The command reads `data/micro_influencer.db` by default. To use another file,
pass `--source path/to/source.db`. It preserves IDs and relationships and will
not overwrite data in populated target tables.

## Deploy

Deploy the frontend from the repository root on Vercel. Configure these
server-side environment variables in the Vercel project:

- `API_BASE_URL`: public base URL of the separately hosted FastAPI service.
- `DASHBOARD_API_TOKEN`: same token configured in the backend.
- `DASHBOARD_LOGIN_PASSWORD`: dashboard sign-in password.
- `DASHBOARD_SESSION_SECRET`: separate random signing secret.

Host the API and PostgreSQL database separately; Vercel hosts the frontend and
its authenticated API proxy.

## Tests

```bash
python -m pytest -q
npm --prefix frontend test
```
