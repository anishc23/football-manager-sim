"""Match simulation engine.

Simulates a fixture minute-by-minute using a possession/xG-driven model:
line strengths (GK/DEF/MID/ATT) built from each player's position-relevant
attributes (not a flat `overall` average), a pre-match possession split
derived from midfield strength, per-shot xG based on attacker vs. defense
quality and pitch zone, in-match fatigue (from `physical`) and morale
modifiers, and tactics effects from each club's saved `TacticsSetup`
(mentality shifts the attack/concede trade-off, pressing scales turnover
rate and fatigue decay).

`simulate_match(match)` stays a pure function of the DB state passed in —
it doesn't write anything itself. Callers (routes/api.py, routes/main.py)
are responsible for persisting the returned stats and applying any injury
events to `Player.is_injured`/`injury_return_date`.
"""
import json
import random
from datetime import date, timedelta

from models.tactics import TacticsSetup

# --------------------------------------------------------------------------- #
# Tunables
# --------------------------------------------------------------------------- #
HOME_ADVANTAGE = 2
POSSESSION_MID_WEIGHT = 0.6
POSSESSION_MIN, POSSESSION_MAX = 30, 70

BASE_SEQUENCE_RATE = 0.18  # baseline per-minute chance of an attacking sequence at 50/50 possession

MENTALITY_ATTACK_DELTA = {"Attacking": 0.15, "Balanced": 0.0, "Defensive": -0.15}
MENTALITY_CONCEDE_DELTA = {"Attacking": 0.10, "Balanced": 0.0, "Defensive": -0.10}

ZONE_BASE_XG = {"box": 0.55, "attacking_third": 0.20, "midfield": 0.06}
ZONE_X_RANGE = {  # from the attacking team's own perspective (attacking toward x=1)
    "midfield": (0.33, 0.66),
    "attacking_third": (0.66, 0.85),
    "box": (0.85, 1.0),
}

ON_TARGET_BASE = 0.55
CORNER_CHANCE_PER_MISS = 0.40  # ~1 corner per 2.5 off-target/saved shots

YELLOW_CARD_CHANCE_PER_MIN = 0.012
INJURY_CHANCE_PER_MIN = 0.0006
SCRIPTED_SUB_MINUTES = (63, 70, 77)

POSITION_LINE = {
    "GK": "GK",
    "CB": "DEF", "RB": "DEF", "LB": "DEF", "RWB": "DEF", "LWB": "DEF",
    "CDM": "MID", "CM": "MID", "CAM": "MID",
    "LW": "ATT", "RW": "ATT", "ST": "ATT", "CF": "ATT",
}

SCORER_WEIGHTS = {
    "ST": 40, "CF": 40,
    "LW": 25, "RW": 25, "CAM": 25,
    "CM": 10, "CDM": 10,
}

GOAL_DESCRIPTIONS = [
    "Brilliant finish!", "Powerful strike!", "Clinical conversion!",
    "Header from close range!", "Curled into the corner!", "Stunning volley!",
    "Slotted past the keeper!",
]
SAVE_DESCRIPTIONS = ["Superb save by the keeper!", "Keeper gets down well to stop it!", "Tipped over the bar!"]
MISS_DESCRIPTIONS = ["Wide of the target!", "Blasted over the bar!", "Just couldn't keep it down!"]


def _line(position):
    return POSITION_LINE.get(position, "MID")


def _num(value, default):
    return value if value is not None else default


def _effective_rating(player):
    """Blend position-relevant sub-attributes into one rating for this player."""
    overall = _num(player.overall, 60)
    line = _line(player.position)
    if line == "GK":
        return overall
    if line == "DEF":
        return 0.35 * overall + 0.4 * _num(player.defending, overall) + 0.25 * _num(player.physical, overall)
    if line == "MID":
        if player.position == "CDM":
            return 0.3 * overall + 0.4 * _num(player.defending, overall) + 0.3 * _num(player.passing, overall)
        if player.position == "CAM":
            return 0.3 * overall + 0.4 * _num(player.passing, overall) + 0.3 * _num(player.dribbling, overall)
        return 0.35 * overall + 0.35 * _num(player.passing, overall) + 0.3 * _num(player.dribbling, overall)
    # ATT
    return (0.3 * overall + 0.3 * _num(player.shooting, overall)
            + 0.25 * _num(player.pace, overall) + 0.15 * _num(player.dribbling, overall))


def _get_lineup(club):
    """Returns (starting_xi, bench) for a club: saved TacticsSetup lineup, or top-11-by-overall."""
    players = list(club.players) if club else []
    if not players:
        return [], []

    tactics = TacticsSetup.query.filter_by(club_id=club.id).first()
    if tactics and tactics.starting_xi_ids:
        try:
            ids = json.loads(tactics.starting_xi_ids)
        except (TypeError, ValueError):
            ids = []
        if ids:
            player_map = {p.id: p for p in players}
            starting = [player_map[i] for i in ids if i in player_map]
            if len(starting) >= 7:
                bench = [p for p in players if p.id not in ids]
                return starting, bench

    sorted_players = sorted(players, key=lambda p: (p.overall or 0), reverse=True)
    return sorted_players[:11], sorted_players[11:]


def _get_tactics(club):
    """Returns (mentality, pressing) for a club: saved TacticsSetup values, or sensible defaults."""
    tactics = TacticsSetup.query.filter_by(club_id=club.id).first() if club else None
    mentality = "Balanced"
    pressing = 60
    if tactics:
        if tactics.mentality in MENTALITY_ATTACK_DELTA:
            mentality = tactics.mentality
        try:
            pressing = max(1, min(100, int(tactics.pressing)))
        except (TypeError, ValueError):
            pressing = {"Low": 25, "Medium": 60, "High": 90}.get(tactics.pressing, 60)
    return mentality, pressing


def _line_strengths(lineup):
    """Average effective rating per line (GK/DEF/MID/ATT) for a starting XI."""
    buckets = {"GK": [], "DEF": [], "MID": [], "ATT": []}
    for p in lineup:
        buckets[_line(p.position)].append(_effective_rating(p))

    squad_avg = (sum(_effective_rating(p) for p in lineup) / len(lineup)) if lineup else 60
    return {
        line: (sum(vals) / len(vals) if vals else squad_avg)
        for line, vals in buckets.items()
    }


def _morale_factor(lineup):
    if not lineup:
        return 1.0
    avg_morale = sum(_num(p.morale, 50) for p in lineup) / len(lineup)
    return 0.9 + (avg_morale / 100) * 0.2


def _fatigue_scale(pressing):
    """How much pressing accelerates a player's own fatigue decay (higher press = more tired legs)."""
    return 0.7 + (pressing - 1) / 99 * 0.7


def _fatigue_multiplier(player, minute, pressing):
    if minute <= 60:
        return 1.0
    physical = _num(player.physical, 60)
    decay_per_min = 0.002 * (100 - physical) / 100 * _fatigue_scale(pressing)
    return max(0.7, 1.0 - (minute - 60) * decay_per_min)


def _weighted_pick(players):
    if not players:
        return None
    weights = [SCORER_WEIGHTS.get(p.position, 3) for p in players]
    total = sum(weights)
    r = random.random() * total
    cumulative = 0
    for player, weight in zip(players, weights):
        cumulative += weight
        if r <= cumulative:
            return player
    return players[-1]


def _choose_zone(attack_strength, defense_strength):
    diff = max(-30, min(30, attack_strength - defense_strength))
    box_w = 0.45 + diff * 0.006
    att_third_w = 0.35
    mid_w = 1.0 - box_w - att_third_w
    weights = {"box": max(0.1, box_w), "attacking_third": att_third_w, "midfield": max(0.05, mid_w)}
    total = sum(weights.values())
    r = random.random() * total
    cumulative = 0
    for zone, w in weights.items():
        cumulative += w
        if r <= cumulative:
            return zone
    return "box"


def _zone_coords(zone, team):
    x_lo, x_hi = ZONE_X_RANGE[zone]
    x = random.uniform(x_lo, x_hi)
    y = random.uniform(0.1, 0.9)
    if team == "away":
        x = 1.0 - x  # away team attacks toward x=0
    return round(x, 3), round(y, 3)


def _shot_xg(zone, attacker_rating, defense_rating, gk_rating):
    base = ZONE_BASE_XG[zone]
    defender_blend = defense_rating * 0.5 + gk_rating * 0.5
    xg = base * (attacker_rating / (attacker_rating + defender_blend * 0.5 + 1e-6))
    return max(0.02, min(0.85, xg))


def simulate_match(match):
    """
    Simulates all 90 minutes of a fixture and returns (events, stats).

    `stats` is a flat dict of match totals (possession/shots/xg/corners for
    both sides) meant to be assigned directly onto a Fixture row by the caller.
    """
    home_club = match.home_club
    away_club = match.away_club

    home_lineup, home_bench = _get_lineup(home_club)
    away_lineup, away_bench = _get_lineup(away_club)

    home_mentality, home_pressing = _get_tactics(home_club)
    away_mentality, away_pressing = _get_tactics(away_club)

    home_lines = _line_strengths(home_lineup)
    away_lines = _line_strengths(away_lineup)

    home_morale = _morale_factor(home_lineup)
    away_morale = _morale_factor(away_lineup)

    # Possession is derived once, pre-match, from midfield strength + home advantage.
    mid_diff = home_lines["MID"] - away_lines["MID"]
    possession_home = 50 + POSSESSION_MID_WEIGHT * mid_diff + HOME_ADVANTAGE
    possession_home = max(POSSESSION_MIN, min(POSSESSION_MAX, possession_home))
    possession_away = 100 - possession_home

    on_pitch = {
        "home": list(home_lineup),
        "away": list(away_lineup),
    }
    bench = {
        "home": list(home_bench),
        "away": list(away_bench),
    }

    mentality = {"home": home_mentality, "away": away_mentality}
    pressing = {"home": home_pressing, "away": away_pressing}
    possession = {"home": possession_home, "away": possession_away}
    morale = {"home": home_morale, "away": away_morale}
    lines = {"home": home_lines, "away": away_lines}

    events = []
    score = {"home": 0, "away": 0}
    stats = {
        "shots": {"home": 0, "away": 0},
        "shots_on_target": {"home": 0, "away": 0},
        "xg": {"home": 0.0, "away": 0.0},
        "corners": {"home": 0, "away": 0},
    }
    sequence_counter = 0
    scripted_sub_done = {"home": set(), "away": set()}

    def opponent(team):
        return "away" if team == "home" else "home"

    def attempt_sequence(team, minute):
        nonlocal sequence_counter
        opp = opponent(team)

        interception_chance = 0.15 + (pressing[opp] / 100) * 0.35
        if random.random() < interception_chance:
            return  # broken up by the opponent's press, no shot created

        attackers = [p for p in on_pitch[team] if _line(p.position) in ("ATT", "MID")] or on_pitch[team]
        attacker = _weighted_pick(attackers)
        if not attacker:
            return

        zone = _choose_zone(lines[team]["ATT"] * morale[team], lines[opp]["DEF"] * morale[opp])
        x, y = _zone_coords(zone, team)

        fatigue = _fatigue_multiplier(attacker, minute, pressing[team])
        attacker_rating = _effective_rating(attacker) * fatigue * morale[team]
        defense_rating = lines[opp]["DEF"] * morale[opp]
        gk_rating = lines[opp]["GK"] * morale[opp]

        concede_delta = MENTALITY_CONCEDE_DELTA[mentality[opp]]
        xg = _shot_xg(zone, attacker_rating, defense_rating, gk_rating) * (1 + concede_delta)
        xg = max(0.02, min(0.9, xg))

        sequence_counter += 1
        stats["shots"][team] += 1
        stats["xg"][team] += xg

        on_target = random.random() < ON_TARGET_BASE
        base_event = {
            "minute": minute,
            "team": team,
            "player": attacker.name,
            "score_home": score["home"],
            "score_away": score["away"],
            "zone": zone,
            "x": x,
            "y": y,
            "possession_sequence_id": sequence_counter,
            "on_ball_team": team,
        }

        if on_target and random.random() < xg:
            score[team] += 1
            stats["shots_on_target"][team] += 1
            events.append({
                **base_event,
                "type": "goal",
                "description": random.choice(GOAL_DESCRIPTIONS),
                "score_home": score["home"],
                "score_away": score["away"],
            })
            return

        if on_target:
            stats["shots_on_target"][team] += 1
            events.append({**base_event, "type": "chance", "description": random.choice(SAVE_DESCRIPTIONS)})
        else:
            events.append({**base_event, "type": "chance", "description": random.choice(MISS_DESCRIPTIONS)})

        if random.random() < CORNER_CHANCE_PER_MISS:
            stats["corners"][team] += 1

    def apply_substitution(team, minute, off_player=None, forced=False):
        pitch = on_pitch[team]
        available_bench = bench[team]
        if not available_bench:
            return None
        if off_player is None:
            outfield_on_pitch = [p for p in pitch if _line(p.position) != "GK"]
            if not outfield_on_pitch:
                return None
            off_player = random.choice(outfield_on_pitch)
        elif off_player not in pitch:
            return None  # already subbed off (e.g. injured twice in one match)

        same_position_bench = [b for b in available_bench if b.position == off_player.position]
        on_player = random.choice(same_position_bench) if same_position_bench else random.choice(available_bench)

        idx = pitch.index(off_player)
        pitch[idx] = on_player
        bench[team] = [b for b in bench[team] if b.id != on_player.id]

        return {
            "minute": minute,
            "type": "substitution",
            "team": team,
            "player_off": off_player.name,
            "player_on": on_player.name,
            "forced": forced,
            "score_home": score["home"],
            "score_away": score["away"],
        }

    for minute in range(1, 91):
        for team in ("home", "away"):
            sequence_rate = (BASE_SEQUENCE_RATE * (possession[team] / 50)
                              * (1 + MENTALITY_ATTACK_DELTA[mentality[team]]))
            if random.random() < max(0.01, sequence_rate):
                attempt_sequence(team, minute)

            if random.random() < YELLOW_CARD_CHANCE_PER_MIN and on_pitch[team]:
                carded = random.choice(on_pitch[team])
                events.append({
                    "minute": minute, "type": "yellow_card", "team": team,
                    "player": carded.name,
                    "score_home": score["home"], "score_away": score["away"],
                })

            if random.random() < INJURY_CHANCE_PER_MIN and on_pitch[team]:
                weights = [max(1, 100 - _num(p.physical, 60)) for p in on_pitch[team]]
                injured = random.choices(on_pitch[team], weights=weights, k=1)[0]
                severity = random.choices(["minor", "moderate", "severe"], weights=[60, 30, 10], k=1)[0]
                events.append({
                    "minute": minute, "type": "injury", "team": team,
                    "player": injured.name, "player_id": injured.id, "severity": severity,
                    "score_home": score["home"], "score_away": score["away"],
                })
                if severity in ("moderate", "severe"):
                    sub_event = apply_substitution(team, minute, off_player=injured, forced=True)
                    if sub_event:
                        events.append(sub_event)

        for team in ("home", "away"):
            if minute in SCRIPTED_SUB_MINUTES and minute not in scripted_sub_done[team]:
                scripted_sub_done[team].add(minute)
                if random.random() < 0.7:
                    sub_event = apply_substitution(team, minute)
                    if sub_event:
                        events.append(sub_event)

    match_stats = {
        "home_possession": round(possession_home),
        "away_possession": round(possession_away),
        "home_shots": stats["shots"]["home"],
        "away_shots": stats["shots"]["away"],
        "home_shots_on_target": stats["shots_on_target"]["home"],
        "away_shots_on_target": stats["shots_on_target"]["away"],
        "home_xg": round(stats["xg"]["home"], 2),
        "away_xg": round(stats["xg"]["away"], 2),
        "home_corners": stats["corners"]["home"],
        "away_corners": stats["corners"]["away"],
    }
    return events, match_stats


_INJURY_RETURN_DAYS = {"minor": 3, "moderate": 10, "severe": 30}


def apply_injuries(events):
    """Applies injury events emitted by simulate_match() to the affected players.

    simulate_match() is a pure function of its inputs and never writes to the
    DB itself — callers run this afterward, mirroring how they also apply the
    score/standings side effects only after the engine has returned.
    """
    from models.player import Player

    for event in events:
        if event.get("type") != "injury":
            continue
        player = Player.query.get(event.get("player_id"))
        if not player:
            continue
        player.is_injured = True
        days = _INJURY_RETURN_DAYS.get(event.get("severity"), 7)
        player.injury_return_date = date.today() + timedelta(days=days)
