# ---- Football Manager Sim: container image ----
# Multi-stage build: the React SPA is built in a Node stage, then copied into
# a small Python image that serves both the API and the built frontend via
# gunicorn.

# ---- Stage 1: build the frontend ----
FROM node:20-slim AS frontend-build

WORKDIR /frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ .
RUN npm run build

# ---- Stage 2: the Python app, serving the built frontend ----
FROM python:3.12-slim

# Don't write .pyc files; stream logs straight to the console.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=5050

WORKDIR /app

# Install dependencies first so this layer caches unless requirements change.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy the rest of the application.
COPY . .

# Bring in the frontend build from stage 1 (frontend/dist isn't committed).
COPY --from=frontend-build /frontend/dist ./frontend/dist

RUN mkdir -p /app/instance

# The app auto-seeds its SQLite database on first run.
EXPOSE 5050

# Run under gunicorn. `app:app` = the `app` object in app.py.
# LAUNCHED_FROM_PORTAL stops the code from trying to open a browser in-container.
ENV LAUNCHED_FROM_PORTAL=1
CMD ["gunicorn", "--bind", "0.0.0.0:5050", "--workers", "2", "--timeout", "120", "app:app"]
