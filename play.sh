#!/bin/bash
# Football Manager Sim 25/26

cd "$(dirname "$0")"

echo "Starting Football Manager Sim..."
echo "(The game runs at http://127.0.0.1:5050)"
echo ""

# Activate virtual environment if it exists
if [ -d "venv" ]; then
    source venv/bin/activate
fi

python3 app.py
