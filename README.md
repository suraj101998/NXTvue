# StocksAgent (NXTvue)

## Run locally

Backend (FastAPI, in a venv):

```sh
cd apps/backend
source .venv/bin/activate
PYTHONPATH=src python -m uvicorn nxtvue.api.server:app --host 127.0.0.1 --port 8000 --reload
```

Frontend (Vite):

```sh
cd apps/frontend/nxtvue-web
npm install
npm run dev
```

Open http://localhost:5173. Vite proxies `/api` to the backend on port 8000.
