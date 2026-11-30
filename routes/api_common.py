"""Shared helpers for every /api/v1 blueprint: the response envelope and the
"who's the current club" lookup (this game has no login system — the Flask
session cookie holding `club_id` is the only identity it needs).
"""
from flask import jsonify, session

from models import Club


def ok(data, status=200):
    return jsonify({"success": True, "data": data}), status


def err(message, status):
    return jsonify({"success": False, "error": {"code": status, "message": message}}), status


def get_current_club():
    club_id = session.get("club_id")
    if not club_id:
        return None
    return Club.query.get(club_id)
