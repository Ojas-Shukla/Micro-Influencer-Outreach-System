# Micro-Influencer Outreach System

<<<<<<< HEAD
### **A local tool that discovers micro-influencers on YouTube, filters them, drafts personalized outreach with an LLM, and sends approved emails through Gmail after human review.**
=======
## Project structure
=======
A web app for discovering and qualifying YouTube creators, preparing personalized outreach drafts, and tracking human-reviewed outreach.
>>>>>>> 6be484a (Updated README.md)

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
