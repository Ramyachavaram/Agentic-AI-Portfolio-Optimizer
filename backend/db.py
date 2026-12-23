"""Single-process SQLite storage for the local FastAPI application."""
import os
import sqlite3
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent
lock = threading.RLock()
conn = None


def start():
    global conn
    folder = Path(os.getenv("FOLIO_DATA", ROOT / "data")).resolve()
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = folder / "portfolio.db"
    path.touch(mode=0o600, exist_ok=True)
    with lock:
        conn = sqlite3.connect(path, timeout=10, isolation_level=None, check_same_thread=False)
        conn.executescript("""
            PRAGMA foreign_keys = ON;
            CREATE TABLE IF NOT EXISTS accounts (
                email TEXT PRIMARY KEY NOT NULL,
                digest TEXT NOT NULL,
                plan TEXT
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY NOT NULL,
                email TEXT NOT NULL REFERENCES accounts(email) ON DELETE CASCADE,
                expiry INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expiry);
        """)


def execute(sql, *args):
    """Run one parameterized statement and return its scalar value or row count."""
    with lock:
        cursor = conn.execute(sql, args)
        try:
            if cursor.description is None:
                return cursor.rowcount
            row = cursor.fetchone()
            return row[0] if row else None
        finally:
            cursor.close()


def close():
    global conn
    with lock:
        if conn is not None:
            conn.close()
            conn = None
