# NXTvue backend (FastAPI). Build context is the repo root so the trader skills ship with it.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1

# WeasyPrint (PDF reports) needs pango and fonts
RUN apt-get update && apt-get install -y --no-install-recommends \
        libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz0b libffi8 shared-mime-info fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY apps/backend/pyproject.toml apps/backend/README.md apps/backend/
COPY apps/backend/src apps/backend/src
# Editable install keeps the code under /app/apps/backend, where the skills path (/app/.agents) resolves
RUN pip install -e apps/backend

COPY .agents/skills .agents/skills
COPY trader/universe.txt trader/universe.txt
COPY apps/backend/main.py apps/backend/main.py

ENV NXTVUE_DATA_DIR=/data TRADER_DIR=/data/trader
RUN mkdir -p /data/trader && cp trader/universe.txt /data/trader/

EXPOSE 8000
CMD ["sh", "-c", "uvicorn nxtvue.api.server:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
