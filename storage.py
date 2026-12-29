"""SQLite locally, optional shared Postgres on Render. One transaction per operation."""
from contextlib import contextmanager
import os
import sqlite3

DSN = os.getenv('DATABASE_URL', '')
PRIVATE_SCHEMA = bool(DSN and os.getenv('TWIGGY_PRIVATE_SCHEMA') == '1')
if DSN:
    import psycopg
    IntegrityError = psycopg.IntegrityError
else:
    IntegrityError = sqlite3.IntegrityError

class Connection:
    def __init__(self, raw):
        self.raw = raw

    def execute(self, sql, values=()):
        if DSN:
            sql = sql.replace('?', '%s')
        return self.raw.execute(sql, values)

@contextmanager
def db(write=True):
    if DSN:
        with psycopg.connect(DSN, connect_timeout=7) as raw:
            if PRIVATE_SCHEMA:
                raw.execute("SET LOCAL search_path TO twiggy_private, pg_catalog")
            yield Connection(raw)
        return
    raw = sqlite3.connect(os.getenv('DATABASE', 'genie.db'), timeout=6)
    try:
        with raw:
            raw.execute('PRAGMA foreign_keys=ON')
            raw.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
            yield Connection(raw)
    finally:
        raw.close()

def initialize():
    pk, binary = ('BIGSERIAL', 'BYTEA') if DSN else ('INTEGER', 'BLOB')
    with db() as c:
        if PRIVATE_SCHEMA:
            c.execute('CREATE SCHEMA IF NOT EXISTS twiggy_private')
            c.execute('REVOKE ALL ON SCHEMA twiggy_private FROM PUBLIC, anon, authenticated')
        c.execute(f'CREATE TABLE IF NOT EXISTS users(id {pk} PRIMARY KEY, email TEXT UNIQUE, pw {binary}, state TEXT NOT NULL)')
        c.execute('CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, uid BIGINT REFERENCES users(id) ON DELETE CASCADE, expires DOUBLE PRECISION)')
        c.execute('CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires)')
        c.execute('CREATE INDEX IF NOT EXISTS idx_sessions_uid ON sessions(uid)')
        c.execute("""CREATE TABLE IF NOT EXISTS login_stats(
            uid BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            joined DOUBLE PRECISION,
            successes BIGINT NOT NULL DEFAULT 0,
            last_login DOUBLE PRECISION
        )""")

        c.execute(f"""CREATE TABLE IF NOT EXISTS login_events(
            id {pk} PRIMARY KEY, uid BIGINT REFERENCES users(id) ON DELETE CASCADE,
            event TEXT NOT NULL, occurred DOUBLE PRECISION NOT NULL
        )""")
        c.execute("CREATE INDEX IF NOT EXISTS login_events_user ON login_events(uid)")
        c.execute("""CREATE TABLE IF NOT EXISTS meal_groups(
            id TEXT PRIMARY KEY, host BIGINT REFERENCES users(id) ON DELETE CASCADE,
            expires DOUBLE PRECISION NOT NULL, payload TEXT NOT NULL
        )""")

        c.execute("""CREATE TABLE IF NOT EXISTS oauth_identities(
            subject TEXT PRIMARY KEY, uid BIGINT UNIQUE REFERENCES users(id) ON DELETE CASCADE
        )""")
        c.execute("""CREATE TABLE IF NOT EXISTS oauth_handoffs(
            hash TEXT PRIMARY KEY, uid BIGINT REFERENCES users(id) ON DELETE CASCADE,
            expires DOUBLE PRECISION NOT NULL
        )""")
        if PRIVATE_SCHEMA:
            c.execute('REVOKE ALL ON ALL TABLES IN SCHEMA twiggy_private FROM PUBLIC, anon, authenticated')
            c.execute('REVOKE ALL ON ALL SEQUENCES IN SCHEMA twiggy_private FROM PUBLIC, anon, authenticated')
