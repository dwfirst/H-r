"""SQLite storage for behavioral fingerprints (WAL mode)."""
import sqlite3, time, json, pathlib

DB_PATH = pathlib.Path(__file__).resolve().parent.parent / "hor.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS sites (
    domain TEXT PRIMARY KEY,
    first_seen REAL,
    last_seen REAL,
    n_events INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS vectors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    domain TEXT,
    ts REAL,
    v_scan REAL, v_storage REAL, v_net REAL, v_ai REAL,
    raw TEXT
);
CREATE INDEX IF NOT EXISTS idx_vec_domain_ts ON vectors(domain, ts);
CREATE TABLE IF NOT EXISTS feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    domain TEXT, ts REAL, action TEXT
);
"""


class Memory:
    def __init__(self, path=DB_PATH):
        self.path = str(path)
        self.conn = sqlite3.connect(self.path, check_same_thread=False)
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("PRAGMA synchronous=NORMAL")
        self.conn.executescript(SCHEMA)
        self.conn.commit()

    def upsert_site(self, domain):
        now = time.time()
        self.conn.execute(
            "INSERT INTO sites(domain, first_seen, last_seen, n_events) VALUES(?,?,?,0) "
            "ON CONFLICT(domain) DO UPDATE SET last_seen=excluded.last_seen",
            (domain, now, now),
        )
        self.conn.commit()

    def add_vector(self, domain, v_scan, v_storage, v_net, v_ai, raw=None):
        now = time.time()
        self.conn.execute(
            "INSERT INTO vectors(domain, ts, v_scan, v_storage, v_net, v_ai, raw) "
            "VALUES(?,?,?,?,?,?,?)",
            (domain, now, v_scan, v_storage, v_net, v_ai,
             json.dumps(raw) if raw else None),
        )
        self.conn.execute(
            "UPDATE sites SET n_events=n_events+1, last_seen=? WHERE domain=?",
            (now, domain),
        )
        self.conn.commit()

    def recent_vectors(self, domain, limit=50):
        cur = self.conn.execute(
            "SELECT ts, v_scan, v_storage, v_net, v_ai FROM vectors "
            "WHERE domain=? ORDER BY ts DESC LIMIT ?", (domain, limit),
        )
        return cur.fetchall()[::-1]

    def global_mean(self, limit=500):
        cur = self.conn.execute(
            "SELECT AVG(v_scan), AVG(v_storage), AVG(v_net), AVG(v_ai) FROM ("
            "SELECT v_scan, v_storage, v_net, v_ai FROM vectors ORDER BY ts DESC LIMIT ?)",
            (limit,),
        )
        return cur.fetchone()

    def global_mean_excluding(self, domain, limit=500):
        cur = self.conn.execute(
            "SELECT AVG(v_scan), AVG(v_storage), AVG(v_net), AVG(v_ai) FROM ("
            "SELECT v_scan, v_storage, v_net, v_ai FROM vectors "
            "WHERE domain<>? ORDER BY ts DESC LIMIT ?)", (domain, limit))
        return cur.fetchone()

    def add_feedback(self, domain, action):
        self.conn.execute(
            "INSERT INTO feedback(domain, ts, action) VALUES(?,?,?)",
            (domain, time.time(), action),
        )
        self.conn.commit()

    def feedback_bias(self, domain):
        cur = self.conn.execute(
            "SELECT COALESCE(SUM(CASE action WHEN 'block' THEN 1 ELSE 0 END),0),"
            "       COALESCE(SUM(CASE action WHEN 'allow' THEN 1 ELSE 0 END),0) "
            "FROM feedback WHERE domain=?", (domain,))
        blocks, allows = cur.fetchone()
        # net>0 -> stricter (mult<1), net<0 -> tolerant (mult>1)
        net = blocks - allows
        mult = 2.0 ** (-net / 3.0)
        return max(0.3, min(3.0, mult))

    def close(self):
        self.conn.close()
