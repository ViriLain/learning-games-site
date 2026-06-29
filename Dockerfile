# syntax=docker/dockerfile:1
FROM python:3.12-slim

# Don't write .pyc files; stream stdout/stderr unbuffered for container logs.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080

WORKDIR /app

# Install dependencies first to leverage Docker layer caching.
COPY pyproject.toml README.md ./
COPY symbol_grid ./symbol_grid
RUN pip install --no-cache-dir ".[prod]"

# Run as an unprivileged user.
RUN useradd --create-home --uid 10001 appuser
USER appuser

EXPOSE 8080

# Bind to $PORT so PaaS platforms (Render, Fly, Cloud Run) can override it.
CMD exec gunicorn --bind "0.0.0.0:${PORT}" --workers 2 symbol_grid.app:app
