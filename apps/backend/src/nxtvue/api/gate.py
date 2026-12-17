"""Optional shared-secret gate for a public deployment.

Set ``APP_ACCESS_KEY`` and every ``/api`` request needs the signed ``nxtvue_gate`` cookie, which
``POST /api/v1/gate/login`` hands out for the right key. Health checks and the gate endpoints stay
open. With ``APP_ACCESS_KEY`` unset (local development) the gate is off and nothing changes.
"""

import hashlib
import hmac
import json
import os
from http.cookies import SimpleCookie

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

COOKIE = "nxtvue_gate"
OPEN_PATHS = {"/health", "/api/v1/health", "/api/v1/gate/status", "/api/v1/gate/login"}
router = APIRouter(prefix="/gate", tags=["gate"])


def _key() -> str:
    return os.environ.get("APP_ACCESS_KEY", "")


def _token() -> str:
    return hmac.new(_key().encode(), b"nxtvue-gate-v1", hashlib.sha256).hexdigest()


def _cookie_ok(value: str | None) -> bool:
    return bool(_key()) and bool(value) and hmac.compare_digest(value, _token())


class GateLogin(BaseModel):
    key: str


@router.get("/status")
async def gate_status(request: Request):
    return {"required": bool(_key()), "ok": not _key() or _cookie_ok(request.cookies.get(COOKIE))}


@router.post("/login")
async def gate_login(body: GateLogin, response: Response):
    if _key() and not hmac.compare_digest(body.key, _key()):
        raise HTTPException(status_code=401, detail="Wrong access key")
    if _key():
        response.set_cookie(
            COOKIE, _token(), httponly=True, secure=True, samesite="lax",
            max_age=60 * 60 * 24 * 30, path="/",
        )
    return {"ok": True}


class GateMiddleware:
    """Pure ASGI middleware, so SSE streams and WebSockets pass through untouched."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket") or not _key():
            return await self.app(scope, receive, send)
        path = scope["path"]
        if scope["type"] == "http" and scope["method"] == "OPTIONS":
            return await self.app(scope, receive, send)
        if path in OPEN_PATHS or not path.startswith("/api/"):
            return await self.app(scope, receive, send)
        raw = dict(scope["headers"]).get(b"cookie", b"").decode()
        cookies = SimpleCookie(raw)
        morsel = cookies.get(COOKIE)
        if _cookie_ok(morsel.value if morsel else None):
            return await self.app(scope, receive, send)
        if scope["type"] == "websocket":
            return await send({"type": "websocket.close", "code": 1008})
        body = json.dumps({"detail": "Access key required"}).encode()
        await send({"type": "http.response.start", "status": 401,
                    "headers": [(b"content-type", b"application/json"),
                                (b"content-length", str(len(body)).encode())]})
        await send({"type": "http.response.body", "body": body})
