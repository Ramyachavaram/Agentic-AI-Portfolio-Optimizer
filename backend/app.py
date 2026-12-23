import hashlib
import json
import re
import secrets
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from threading import Lock, Semaphore
from typing import Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import FastAPI, Request, Response, HTTPException, Depends
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr
from starlette.middleware.trustedhost import TrustedHostMiddleware
from . import db, market

hasher = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2)
dummy = hasher.hash(secrets.token_hex(32))
hash_slots = Semaphore(2)
limits = defaultdict(deque)
limit_lock = Lock()
TTL = 8 * 3600
COOKIE = "folio_sid"


@asynccontextmanager
async def lifespan(app):
    db.start()
    try:
        yield
    finally:
        db.close()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])


@app.middleware("http")
async def protect(request: Request, next_handler):
    if request.method == "POST":
        # No CORS. A custom header also prevents cross-origin HTML form posts.
        if (request.headers.get("X-Folio") != "1" or
                request.headers.get("sec-fetch-site", "same-origin") not in ("same-origin", "none") or
                request.headers.get("origin", str(request.base_url).rstrip("/")) != str(request.base_url).rstrip("/")):
            return JSONResponse({"detail": "Request origin rejected."}, 403)
        if len(await request.body()) > 8192:
            return JSONResponse({"detail": "Input too large."}, 413)
    response = await next_handler(request)
    response.headers.update({"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        "Referrer-Policy": "no-referrer"})
    return response


@app.exception_handler(RequestValidationError)
async def bad_form(request, exc):
    field = str(exc.errors()[0]["loc"][-1])
    return JSONResponse({"detail": {"email": "Enter a valid email address.",
        "password": "Enter a password of 15–128 characters."}.get(field, "Check your inputs and try again.")}, 422)


def throttle(request, group, count):
    with limit_lock:
        events = limits[group, request.client.host]
        now = time.monotonic()
        while events and events[0] < now - 60:
            events.popleft()
        if len(events) >= count:
            raise HTTPException(429, "Too many attempts. Wait one minute and try again.")
        events.append(now)


class Login(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr = Field(max_length=254)
    password: SecretStr = Field(min_length=15, max_length=128)


class Registration(Login):
    confirm: SecretStr


class Plan(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    amount: int = Field(ge=1, le=1000000000)
    years: int = Field(ge=1, le=30)
    risk: Literal["Low", "Moderate", "High"]
    symbols: list[str] = Field(min_length=1, max_length=10)
    source: Literal["sample", "yahoo"]


def fingerprint(token):
    return hashlib.sha256(token.encode()).hexdigest()


def user(request: Request):
    uid = db.execute("SELECT email FROM sessions WHERE token=? AND expiry>?",
                     fingerprint(request.cookies.get(COOKIE, "")), int(time.time()))
    if not uid:
        raise HTTPException(401, "Sign in to continue.")
    return uid


@app.post("/api/register", status_code=201)
def register(data: Registration, request: Request):
    throttle(request, "register", 6)
    email = data.email.lower()
    pwd = data.password.get_secret_value()
    if pwd != data.confirm.get_secret_value():
        raise HTTPException(422, "Passwords must match.")
    if len(pwd.strip()) < 15 or len(set(pwd)) < 5 or email in pwd.lower() or pwd.lower() in (
            "password123456789", "123456789012345", "qwertyuiopasdfgh", "passwordpassword"):
        raise HTTPException(422, "Use a longer, less predictable phrase without your email.")
    with hash_slots:
        digest = hasher.hash(pwd)
    with db.lock:
        if db.execute("SELECT email FROM accounts WHERE email=?", email):
            raise HTTPException(409, "Unable to create account. Try signing in or use another email.")
        db.execute("INSERT INTO accounts(email,digest) VALUES(?,?)", email, digest)
    return {"ok": True}


@app.post("/api/login")
def login(data: Login, request: Request, response: Response):
    throttle(request, "login", 10)
    email = data.email.lower()
    digest = db.execute("SELECT digest FROM accounts WHERE email=?", email)
    try:
        with hash_slots:
            hasher.verify(digest or dummy, data.password.get_secret_value())
    except VerifyMismatchError:
        raise HTTPException(401, "Incorrect email or password.") from None
    if not digest:
        raise HTTPException(401, "Incorrect email or password.")
    now = int(time.time())
    token = secrets.token_urlsafe(32)
    db.execute("DELETE FROM sessions WHERE expiry<=? OR token=?", now, fingerprint(request.cookies.get(COOKIE, "")))
    db.execute("INSERT INTO sessions VALUES(?,?,?)", fingerprint(token), email, now + TTL)
    response.set_cookie(COOKIE, token, httponly=True, secure=request.url.scheme == "https",
                        samesite="strict", max_age=TTL, path="/")
    return account(email)


@app.get("/api/me")
def account(email: str = Depends(user)):
    return {"email": email, "plan": json.loads(db.execute("SELECT plan FROM accounts WHERE email=?", email) or "null")}


@app.post("/api/logout")
def logout(request: Request, response: Response):
    db.execute("DELETE FROM sessions WHERE token=?", fingerprint(request.cookies.get(COOKIE, "")))
    response.delete_cookie(COOKIE, path="/", httponly=True, samesite="strict")
    return {"ok": True}


@app.post("/api/history")
def history(plan: Plan, request: Request, email: str = Depends(user)):
    throttle(request, "history", 15)
    if len(set(plan.symbols)) != len(plan.symbols) or any(
        not re.fullmatch(r"[A-Z0-9][A-Z0-9&-]{0,19}\.NS", s) for s in plan.symbols
    ):
        raise HTTPException(422, "Use 1–10 distinct NSE symbols, such as TCS.NS.")
    result = market.collect(plan.symbols, plan.source)
    if not any(result.values()):
        raise HTTPException(503, "No prices returned. Check symbols or connectivity, or choose Sample data.")
    if user(request) != email:
        raise HTTPException(401, "Sign in again.")
    db.execute("UPDATE accounts SET plan=? WHERE email=?", plan.model_dump_json(), email)
    return result


app.mount("/", StaticFiles(directory=db.ROOT.parent / "frontend" / "dist", html=True))
