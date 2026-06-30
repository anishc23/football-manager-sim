# Football Manager Sim 25/26

A browser-based football management simulation built with Flask. Take charge of a club across five of Europe's top leagues — pick your squad, set tactics, manage transfers and finances, and play out matches with a live commentary feed and an animated 2D pitch.

> Runs entirely on your machine. No internet connection or external services required after setup.

---

## Features

- **Five leagues** — Premier League, La Liga, Serie A, Bundesliga, and Ligue 1, with full squads seeded from real club data.
- **Squad management** — view every player with FIFA-style attributes (PAC, SHO, PAS, DRI, DEF, PHY), position color-coding, and overall ratings.
- **Tactics board** — choose a formation, mentality, and pressing intensity, and drag players onto the pitch to build your starting XI.
- **Transfer market** — search the player database by name and position, then negotiate bids against the AI.
- **Match day** — an animated 2D match view with a live clock, rolling commentary, half-time and 60-minute tactical breaks, and in-match substitutions.
- **League table, fixtures, finances, and a board inbox** that update as the season progresses.
- **Responsive UI** — a sidebar layout on desktop that collapses to a mobile bottom tab bar on phones.

---

## Requirements

- **Python 3.10+** (3.12 recommended)
- macOS, Linux, or Windows

Check your Python version:

```bash
python3 --version
```

If Python isn't installed, get it from [python.org/downloads](https://www.python.org/downloads/) — or on macOS via Homebrew: `brew install python3`.

---

## Getting started

### macOS / Linux

```bash
chmod +x setup.sh play.sh
./setup.sh
```

`setup.sh` creates a virtual environment, installs the dependencies, and launches the game. On returning visits, just run `./play.sh`.

### Manual setup (any OS)

```bash
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
python3 app.py
```

The game starts at **http://127.0.0.1:5050** and opens in your browser automatically.

> **Why port 5050?** macOS reserves port 5000 for AirPlay Receiver, so the app uses 5050 to avoid the conflict. Override it with the `PORT` environment variable if needed: `PORT=8000 python3 app.py`.

The first launch seeds the database (`football_manager.db`) with all leagues, squads, fixtures, and standings. To start a completely fresh save, use the **New Game** button in the app or delete `football_manager.db`.

---

## Project structure

```
football-manager-sim/
├── app.py                 # Application entry point and Flask factory
├── config.py              # Configuration (database URI, secret key)
├── requirements.txt       # Python dependencies
├── data/
│   ├── seed_data.py       # Seeds leagues, clubs, players, and fixtures
│   └── *.json             # Squad data for each league
├── engine/
│   └── match_engine.py    # Match simulation (event generation, scoring)
├── models/                # SQLAlchemy models (Club, Player, Match, etc.)
├── routes/
│   └── main.py            # All page routes and JSON API endpoints
├── templates/             # Jinja2 HTML templates
└── static/css/app.css     # Design system and styles
```

---

## Tech stack

- **Backend:** Flask, Flask-SQLAlchemy
- **Database:** SQLite (created automatically on first run)
- **Match simulation:** custom event engine driven by squad strength
- **Frontend:** server-rendered Jinja2 templates, vanilla JavaScript, HTML canvas for the match view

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

This project was built for educational purposes. Club and player names are used for non-commercial, illustrative use only.
