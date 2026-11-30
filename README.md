# Football Manager Sim 25/26

A football management simulation with a Flask + SQLAlchemy backend and a React SPA frontend. Take charge of a club across five of Europe's top leagues — pick your squad, set tactics, manage transfers and finances, and play out matches driven by a possession/xG-based match engine.

> Runs entirely on your machine. No internet connection or external services required after setup.

---

## Features

- **Five leagues** — Premier League, La Liga, Serie A, Bundesliga, and Ligue 1, with full squads seeded from real club data.
- **Squad management** — view every player with FIFA-style attributes (PAC, SHO, PAS, DRI, DEF, PHY), position color-coding, and overall ratings.
- **Tactics board** — choose a formation, mentality, and pressing intensity, and drag players onto the pitch to build your starting XI.
- **Transfer market** — search the player database by name and position, then negotiate bids against the AI.
- **Realistic match engine** — possession derived from midfield strength, per-shot xG based on attacker vs. defense/zone, in-match fatigue and morale effects, tactics-driven attack/press trade-offs, and in-match injuries.
- **Match day** — a live match view with a running clock, rolling commentary (goals, cards, saves, subs, injuries), and a post-match stat line (possession, shots, shots on target, xG, corners).
- **League table, fixtures, finances, and a board inbox** that update as the season progresses.
- **Responsive UI** — a sidebar layout on desktop that collapses to a mobile bottom tab bar on phones.

---

## Requirements

- **Python 3.10+** (3.12 recommended)
- **Node.js 20+** (for the frontend)
- macOS, Linux, or Windows

Check your versions:

```bash
python3 --version
node --version
```

If Python isn't installed, get it from [python.org/downloads](https://www.python.org/downloads/) — or on macOS via Homebrew: `brew install python3`. Node is available from [nodejs.org](https://nodejs.org/) or `brew install node`.

---

## Getting started (production-style: one server)

```bash
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt

cd frontend
npm install
npm run build                     # builds the SPA into frontend/dist
cd ..

python3 app.py
```

The game starts at **http://127.0.0.1:5050** — Flask serves both the `/api/v1` API and the built React SPA from a single process, and opens in your browser automatically.

> **Why port 5050?** macOS reserves port 5000 for AirPlay Receiver, so the app uses 5050 to avoid the conflict. Override it with the `PORT` environment variable if needed: `PORT=8000 python3 app.py`.

The first launch seeds the database (`football_manager.db`) with all leagues, squads, fixtures, and standings. To start a completely fresh save, use the **New Game** button in the app or delete `football_manager.db`.

### Getting started (development: hot-reloading frontend)

Run the API and the Vite dev server side by side — the dev server proxies `/api` to Flask, so the frontend always hits the right backend:

```bash
# terminal 1
source venv/bin/activate
python3 app.py                    # http://127.0.0.1:5050 (API)

# terminal 2
cd frontend
npm install
npm run dev                       # http://localhost:5173 (SPA, hot-reloading)
```

Develop against **http://localhost:5173**.

---

## Project structure

```
football-manager-sim/
├── app.py                 # Flask factory, DB migration helper, SPA catch-all route
├── config.py              # Configuration (database URI, secret key, CORS)
├── requirements.txt       # Python dependencies
├── Dockerfile             # Multi-stage image: Node builds the SPA, Python serves it via gunicorn
├── docker-compose.yml     # One-command containerized startup
├── data/
│   ├── seed_data.py       # Seeds leagues, clubs, players, and fixtures
│   ├── team_colors.json   # Shared club/league color + branding data
│   └── *.json             # Squad data for each league
├── engine/
│   ├── match_engine.py    # Possession/xG-driven match simulation
│   ├── standings.py       # League table + board confidence updates
│   └── transfer_valuation.py
├── models/                # SQLAlchemy models (Club, Player, Match, TacticsSetup, etc.)
├── routes/
│   ├── api.py             # Clubs/players/standings/fixtures (/api/v1)
│   ├── api_session.py     # Club selection / new game
│   ├── api_tactics.py     # Formation / mentality / pressing / XI
│   ├── api_match.py       # Match lifecycle: lineup, start, live, substitution, finish
│   ├── api_transfers.py   # Transfer search / bid
│   ├── api_inbox.py       # Board inbox
│   └── serializers.py     # Model → JSON serializers
├── frontend/               # React + TypeScript SPA (Vite, React Router, TanStack Query)
│   └── src/
│       ├── api/            # Typed fetch client for /api/v1
│       ├── pages/          # One component per screen
│       ├── components/     # Sidebar, layout, shared widgets
│       └── styles/         # Ported design tokens (global.css)
├── static/css/app.css     # Legacy design tokens (source for frontend/src/styles/global.css)
├── tests/                 # API + match engine test suite (pytest)
└── .github/workflows/     # GitHub Actions CI (backend tests, frontend build, Docker)
```

---

## Tech stack

- **Backend:** Flask, Flask-SQLAlchemy, Flask-Cors
- **Database:** SQLite (created automatically on first run)
- **Match simulation:** possession/xG engine — line strengths from position-relevant attributes, per-shot xG by zone, fatigue/morale/tactics modifiers, in-match injuries
- **Frontend:** React + TypeScript SPA (Vite, React Router, TanStack Query), no server-rendered templates
- **API:** versioned REST API (`/api/v1`) with interactive Swagger docs — the only interface between the frontend and the game's data
- **Ops:** Docker (multi-stage: Node build → Python runtime) + Docker Compose, GitHub Actions CI

---

## REST API

The React frontend is just one consumer of a versioned JSON API mounted at
`/api/v1` — every action the game supports (club selection, tactics, transfers,
match lifecycle, inbox) is a documented endpoint, not a page-specific handler.

Interactive documentation (Swagger UI) is available at **http://127.0.0.1:5050/api/docs**
once the app is running.

Selected endpoints:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/health` | Service health check |
| GET | `/api/v1/clubs` | List clubs (filter with `?league=`) |
| GET | `/api/v1/clubs/{id}` | Club details |
| GET | `/api/v1/clubs/{id}/squad` | A club's full squad |
| GET | `/api/v1/clubs/{id}/finances` | Budgets and weekly wage bill |
| GET | `/api/v1/players/search` | Search players (`?name=`, `?position=`) |
| GET | `/api/v1/standings` | League table (`?league=`) |
| GET/POST | `/api/v1/session` | Current club / select a club |
| POST | `/api/v1/session/new-game` | Wipe the save and reseed |
| GET/PUT | `/api/v1/clubs/{id}/tactics` | Formation, mentality, pressing, starting XI |
| GET | `/api/v1/fixtures` | Fixtures (`?club_id=`, `?played=`) |
| POST | `/api/v1/fixtures/{id}/simulate` | Instantly simulate a fixture and update the table |
| GET/POST | `/api/v1/fixtures/{id}/lineup` | Squad grouped by position / save a lineup |
| POST | `/api/v1/fixtures/{id}/start` | Simulate and persist a fixture's events |
| GET | `/api/v1/fixtures/{id}/live` | Fetch the persisted event feed |
| POST | `/api/v1/fixtures/{id}/finish` | Finalize score, stats, standings, board confidence |
| GET | `/api/v1/transfers/search` | Search the transfer market (with market value) |
| POST | `/api/v1/transfers/bid` | Submit a transfer bid |
| GET | `/api/v1/inbox` | Board messages for the current club |

All responses use a consistent envelope:

```json
{ "success": true, "data": { } }
```

Example:

```bash
curl http://127.0.0.1:5050/api/v1/standings?league=Premier%20League
```

---

## Running with Docker

Build and run the whole app (SPA + API) in a single container — the image's
first build stage compiles the frontend with Node, and the second stage
serves it (and the API) with gunicorn:

```bash
docker compose up --build
```

Then open http://127.0.0.1:5050. The SQLite save file is persisted in a named
volume, so your game survives container restarts.

---

## Tests

```bash
pip install pytest
pytest tests/ -v
```

The suite covers the API's read/write endpoints, the full match lifecycle
(lineup → start → live → finish), the match engine's realism model (line
strengths, xG bounds, possession clamping, injuries, tactics effects), and
error handling. It runs automatically on every push via GitHub Actions,
alongside a frontend type-check/build job and a Docker build+smoke-test job.

---

## How to play

1. **Select a club** from any of the five leagues.
2. Set your **tactics** and choose a starting XI on the tactics board.
3. Strengthen the squad in the **transfer market**.
4. From the dashboard, hit **Play next match**, pick your lineup, and kick off.
5. Make substitutions at the tactical breaks, then watch the result feed into the league table.
6. Repeat through the season and chase your board's objective.

---

## License

The source code is released under the [MIT License](LICENSE).

The licence covers the code only. The club, league, and player names in `data/`
are real-world references used for non-commercial, illustrative purposes in an
educational project; they are not the author's to license, and no affiliation
with or endorsement by any club, league, or governing body is implied. Any
trademarks remain the property of their respective owners.
