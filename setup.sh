#!/bin/bash
# ================================================
#     FOOTBALL MANAGER SIM 25/26 - SETUP (macOS)
# ================================================

cd "$(dirname "$0")"

echo "================================================"
echo "    FOOTBALL MANAGER SIM 25/26 - SETUP"
echo "================================================"
echo ""

# Check Python
if ! command -v python3 &> /dev/null; then
    echo "ERROR: Python 3 is not installed!"
    echo ""
    echo "Install Python via Homebrew:"
    echo "  brew install python3"
    echo ""
    echo "Or download from: https://www.python.org/downloads/"
    echo ""
    exit 1
fi

echo "Python found: $(python3 --version)"
echo ""
echo "Creating virtual environment..."
python3 -m venv venv
source venv/bin/activate

echo ""
echo "Installing required packages..."
echo ""

pip install --quiet --upgrade pip
pip install --quiet -r requirements.txt

echo ""
echo "All packages installed!"
echo ""
echo "Starting game..."
echo "Keep this terminal open while playing."
echo "(The game runs at http://127.0.0.1:5050)"
echo ""
sleep 2
python3 app.py
