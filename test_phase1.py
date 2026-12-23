import time
import pytest
from fastapi.testclient import TestClient
from backend import db, market
from backend.app import app, limits, COOKIE

login = dict(email="person@example.org", password="correct lake sample cloud 124")
plan = dict(amount=100000, years=3, risk="Moderate", symbols=["TCS.NS","INFY.NS"], source="sample")


def client():
    return TestClient(app, base_url="http://localhost", headers={"X-Folio":"1"})


@pytest.fixture
def c(tmp_path, monkeypatch):
    limits.clear()
    monkeypatch.setenv("FOLIO_DATA", str(tmp_path))
    with client() as session:
        yield session


def signup(c, data=login):
    return c.post("/api/register",json=dict(data,confirm=data["password"]))


def test_validate(c):
    assert signup(c,dict(login,email="bad")).status_code==422
    assert signup(c,dict(login,password="weak")).status_code==422
    assert c.post("/api/register",json=dict(login,confirm="mismatch")).status_code==422
    assert signup(c).status_code==201
    assert signup(c,dict(login,email=login["email"].upper())).status_code==409
    stored=db.execute("SELECT digest FROM accounts")
    assert stored.startswith("$argon2id$") and login["password"] not in stored
    assert c.post("/api/login",json=dict(login,password="a different password")).status_code==401


def test_sessions(c):
    assert c.post("/api/history",json=plan).status_code==401
    signup(c)
    assert c.post("/api/login",json=login,headers={"Origin":"https://example.org"}).status_code==403
    r=c.post("/api/login",json=login)
    assert r.status_code==200 and "httponly" in r.headers["set-cookie"].lower()
    token=c.cookies[COOKIE]
    assert c.get("/api/me").json()["email"]==login["email"]
    assert c.post("/api/logout").status_code==200
    assert c.get("/api/me").status_code==401
    c.cookies.set(COOKIE,token)
    assert c.get("/api/me").status_code==401
    c.cookies.clear()
    c.post("/api/login",json=login)
    db.execute("UPDATE sessions SET expiry=?",int(time.time())-1)
    assert c.get("/api/me").status_code==401


def test_limits(c):
    for _ in range(10):
        assert c.post("/api/login",json=login).status_code==401
    assert c.post("/api/login",json=login).status_code==429


def test_storage(tmp_path,monkeypatch):
    limits.clear()
    monkeypatch.setenv("FOLIO_DATA", str(tmp_path))
    with client() as c:
        signup(c)
        c.post("/api/login",json=login)
        r=c.post("/api/history",json=plan)
        assert len(r.json()["TCS.NS"])>100
        for invalid in [dict(amount=-1),dict(years=0),dict(risk="bad"),dict(symbols=["TCS.NS"]*2)]:
            assert c.post("/api/history",json={**plan,**invalid}).status_code==422
    with client() as c:
        assert c.post("/api/login",json=login).json()["plan"]==plan
        other=dict(login,email="second@example.org")
        signup(c,other)
        assert c.post("/api/login",json=other).json()["plan"] is None
        monkeypatch.setattr(market,"yahoo",lambda s: [])
        assert c.post("/api/history",json=dict(plan,source="yahoo")).status_code==503
        assert c.get("/api/me").json()["plan"] is None


def test_clean():
    good=["2025-04-01",12,14,11,13,13,234]
    assert market.clean([good,good,["bad",12,14,11,float("nan"),13,12]])==[good]


def test_sqlite_file(c, tmp_path):
    import sqlite3
    from contextlib import closing

    signup(c)
    with closing(sqlite3.connect(tmp_path / "portfolio.db")) as check:
        assert check.execute("PRAGMA integrity_check").fetchone() == ("ok",)
        assert check.execute("SELECT email FROM accounts").fetchone() == (login["email"],)
        assert check.execute("PRAGMA foreign_key_check").fetchall() == []
