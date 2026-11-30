"""Player market valuation.

A single place for the market-value formula, which used to be duplicated
inline in routes/main.py's transfer search and bid handlers.
"""


def estimate_value(player):
    """A simple realistic-value proxy driven by overall rating."""
    return (player.overall ** 3) * 100
