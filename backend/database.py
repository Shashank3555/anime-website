import json
import os
import sqlite3
import time
from pathlib import Path
from typing import Any, Optional

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "animeportal.db"


def get_conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    conn = get_conn()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS api_cache (
                cache_key TEXT PRIMARY KEY,
                source TEXT NOT NULL,
                payload TEXT NOT NULL,
                created_at REAL NOT NULL,
                expires_at REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS watchlist (
                anime_id INTEGER PRIMARY KEY,
                mal_id INTEGER,
                title TEXT NOT NULL,
                cover_image TEXT,
                banner_image TEXT,
                accent_color TEXT,
                format TEXT,
                year INTEGER,
                total_episodes INTEGER,
                average_score INTEGER,
                genres_json TEXT DEFAULT '[]',
                status TEXT NOT NULL DEFAULT 'PLAN_TO_WATCH',
                is_favorite INTEGER NOT NULL DEFAULT 0,
                user_rating INTEGER,
                notes TEXT DEFAULT '',
                progress INTEGER NOT NULL DEFAULT 0,
                updated_at REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS watch_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                anime_id INTEGER NOT NULL,
                episode_number INTEGER NOT NULL,
                episode_title TEXT DEFAULT '',
                title TEXT NOT NULL,
                cover_image TEXT,
                banner_image TEXT,
                accent_color TEXT,
                total_episodes INTEGER,
                position_seconds REAL NOT NULL DEFAULT 0,
                duration_seconds REAL NOT NULL DEFAULT 0,
                completed INTEGER NOT NULL DEFAULT 0,
                watched_at REAL NOT NULL,
                UNIQUE(anime_id, episode_number)
            );

            CREATE TABLE IF NOT EXISTS custom_streams (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                anime_id INTEGER NOT NULL,
                episode_number INTEGER NOT NULL,
                label TEXT NOT NULL DEFAULT 'Custom Source',
                url TEXT NOT NULL,
                stream_type TEXT NOT NULL DEFAULT 'auto',
                created_at REAL NOT NULL,
                UNIQUE(anime_id, episode_number, url)
            );

            CREATE TABLE IF NOT EXISTS user_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at REAL NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_cache_expires ON api_cache(expires_at);
            CREATE INDEX IF NOT EXISTS idx_history_watched ON watch_history(watched_at DESC);
            CREATE INDEX IF NOT EXISTS idx_watchlist_status ON watchlist(status, updated_at DESC);
            """
        )
        conn.commit()
    finally:
        conn.close()


# ---- API Cache helpers ----

def cache_get(key: str, allow_stale: bool = False) -> Optional[Any]:
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT payload, expires_at FROM api_cache WHERE cache_key = ?", (key,)
        ).fetchone()
        if not row:
            return None
        if not allow_stale and row["expires_at"] < time.time():
            return None
        return json.loads(row["payload"])
    finally:
        conn.close()


def cache_set(key: str, source: str, payload: Any, ttl_seconds: int = 1800) -> None:
    now = time.time()
    conn = get_conn()
    try:
        conn.execute(
            """
            INSERT INTO api_cache (cache_key, source, payload, created_at, expires_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(cache_key) DO UPDATE SET
                source = excluded.source,
                payload = excluded.payload,
                created_at = excluded.created_at,
                expires_at = excluded.expires_at
            """,
            (key, source, json.dumps(payload), now, now + ttl_seconds),
        )
        conn.commit()
    finally:
        conn.close()


def cache_stats() -> dict[str, Any]:
    now = time.time()
    conn = get_conn()
    try:
        total = conn.execute("SELECT COUNT(*) FROM api_cache").fetchone()[0]
        fresh = conn.execute(
            "SELECT COUNT(*) FROM api_cache WHERE expires_at >= ?", (now,)
        ).fetchone()[0]
        by_source = {
            r["source"]: r["cnt"]
            for r in conn.execute(
                "SELECT source, COUNT(*) AS cnt FROM api_cache GROUP BY source"
            ).fetchall()
        }
        db_size_kb = round(DB_PATH.stat().st_size / 1024, 1) if DB_PATH.exists() else 0.0
        return {
            "total_entries": total,
            "fresh_entries": fresh,
            "stale_entries": total - fresh,
            "by_source": by_source,
            "db_size_kb": db_size_kb,
        }
    finally:
        conn.close()


def cache_clear() -> int:
    conn = get_conn()
    try:
        cur = conn.execute("DELETE FROM api_cache")
        conn.commit()
        return cur.rowcount
    finally:
        conn.close()


# ---- Watchlist helpers ----

def _row_to_watchlist(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    try:
        d["genres"] = json.loads(d.pop("genres_json", "[]") or "[]")
    except Exception:
        d["genres"] = []
    d["is_favorite"] = bool(d.get("is_favorite"))
    return d


def upsert_watchlist(data: dict[str, Any]) -> dict[str, Any]:
    now = time.time()
    conn = get_conn()
    try:
        existing = conn.execute(
            "SELECT * FROM watchlist WHERE anime_id = ?", (data["anime_id"],)
        ).fetchone()
        genres_json = json.dumps(data.get("genres") if data.get("genres") is not None else (
            json.loads(existing["genres_json"]) if existing else []
        ))
        status = data.get("status") or (existing["status"] if existing else "PLAN_TO_WATCH")
        is_fav = (
            int(bool(data["is_favorite"]))
            if data.get("is_favorite") is not None
            else (existing["is_favorite"] if existing else 0)
        )
        user_rating = (
            data["user_rating"]
            if "user_rating" in data and data["user_rating"] is not None
            else (existing["user_rating"] if existing else None)
        )
        notes = (
            data["notes"]
            if "notes" in data and data["notes"] is not None
            else (existing["notes"] if existing else "")
        )
        progress = (
            data["progress"]
            if "progress" in data and data["progress"] is not None
            else (existing["progress"] if existing else 0)
        )
        conn.execute(
            """
            INSERT INTO watchlist (
                anime_id, mal_id, title, cover_image, banner_image, accent_color,
                format, year, total_episodes, average_score, genres_json,
                status, is_favorite, user_rating, notes, progress, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(anime_id) DO UPDATE SET
                mal_id = COALESCE(excluded.mal_id, watchlist.mal_id),
                title = excluded.title,
                cover_image = COALESCE(excluded.cover_image, watchlist.cover_image),
                banner_image = COALESCE(excluded.banner_image, watchlist.banner_image),
                accent_color = COALESCE(excluded.accent_color, watchlist.accent_color),
                format = COALESCE(excluded.format, watchlist.format),
                year = COALESCE(excluded.year, watchlist.year),
                total_episodes = COALESCE(excluded.total_episodes, watchlist.total_episodes),
                average_score = COALESCE(excluded.average_score, watchlist.average_score),
                genres_json = excluded.genres_json,
                status = excluded.status,
                is_favorite = excluded.is_favorite,
                user_rating = excluded.user_rating,
                notes = excluded.notes,
                progress = excluded.progress,
                updated_at = excluded.updated_at
            """,
            (
                data["anime_id"],
                data.get("mal_id") or (existing["mal_id"] if existing else None),
                data.get("title") or (existing["title"] if existing else f"Anime #{data['anime_id']}"),
                data.get("cover_image") or (existing["cover_image"] if existing else None),
                data.get("banner_image") or (existing["banner_image"] if existing else None),
                data.get("accent_color") or (existing["accent_color"] if existing else None),
                data.get("format") or (existing["format"] if existing else None),
                data.get("year") or (existing["year"] if existing else None),
                data.get("total_episodes") or (existing["total_episodes"] if existing else None),
                data.get("average_score") or (existing["average_score"] if existing else None),
                genres_json,
                status,
                is_fav,
                user_rating,
                notes,
                progress,
                now,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM watchlist WHERE anime_id = ?", (data["anime_id"],)
        ).fetchone()
        return _row_to_watchlist(row)
    finally:
        conn.close()


def get_watchlist(status: Optional[str] = None, favorites_only: bool = False) -> list[dict[str, Any]]:
    conn = get_conn()
    try:
        clauses = []
        params: list[Any] = []
        if status and status != "ALL":
            clauses.append("status = ?")
            params.append(status)
        if favorites_only:
            clauses.append("is_favorite = 1")
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        rows = conn.execute(
            f"SELECT * FROM watchlist {where} ORDER BY updated_at DESC", params
        ).fetchall()
        return [_row_to_watchlist(r) for r in rows]
    finally:
        conn.close()


def get_watchlist_item(anime_id: int) -> Optional[dict[str, Any]]:
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM watchlist WHERE anime_id = ?", (anime_id,)
        ).fetchone()
        return _row_to_watchlist(row) if row else None
    finally:
        conn.close()


def delete_watchlist_item(anime_id: int) -> bool:
    conn = get_conn()
    try:
        cur = conn.execute("DELETE FROM watchlist WHERE anime_id = ?", (anime_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


# ---- Watch history & episode progress ----

def record_history(data: dict[str, Any]) -> dict[str, Any]:
    now = time.time()
    conn = get_conn()
    try:
        conn.execute(
            """
            INSERT INTO watch_history (
                anime_id, episode_number, episode_title, title, cover_image,
                banner_image, accent_color, total_episodes, position_seconds,
                duration_seconds, completed, watched_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(anime_id, episode_number) DO UPDATE SET
                episode_title = CASE WHEN excluded.episode_title != '' THEN excluded.episode_title ELSE watch_history.episode_title END,
                title = excluded.title,
                cover_image = COALESCE(excluded.cover_image, watch_history.cover_image),
                banner_image = COALESCE(excluded.banner_image, watch_history.banner_image),
                accent_color = COALESCE(excluded.accent_color, watch_history.accent_color),
                total_episodes = COALESCE(excluded.total_episodes, watch_history.total_episodes),
                position_seconds = excluded.position_seconds,
                duration_seconds = excluded.duration_seconds,
                completed = MAX(watch_history.completed, excluded.completed),
                watched_at = excluded.watched_at
            """,
            (
                data["anime_id"],
                data["episode_number"],
                data.get("episode_title", ""),
                data.get("title", f"Anime #{data['anime_id']}"),
                data.get("cover_image"),
                data.get("banner_image"),
                data.get("accent_color"),
                data.get("total_episodes"),
                float(data.get("position_seconds", 0.0)),
                float(data.get("duration_seconds", 0.0)),
                int(bool(data.get("completed", False))),
                now,
            ),
        )
        # Keep watchlist progress in sync if anime exists there
        if data.get("completed"):
            max_ep = conn.execute(
                "SELECT MAX(episode_number) FROM watch_history WHERE anime_id = ? AND completed = 1",
                (data["anime_id"],),
            ).fetchone()[0] or 0
            conn.execute(
                "UPDATE watchlist SET progress = MAX(progress, ?), updated_at = ? WHERE anime_id = ?",
                (max_ep, now, data["anime_id"]),
            )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM watch_history WHERE anime_id = ? AND episode_number = ?",
            (data["anime_id"], data["episode_number"]),
        ).fetchone()
        res = dict(row)
        res["completed"] = bool(res["completed"])
        return res
    finally:
        conn.close()


def toggle_episode_watched(anime_id: int, episode_number: int, completed: bool, meta: dict[str, Any]) -> dict[str, Any]:
    now = time.time()
    conn = get_conn()
    try:
        if completed:
            conn.execute(
                """
                INSERT INTO watch_history (
                    anime_id, episode_number, episode_title, title, cover_image,
                    banner_image, accent_color, total_episodes, position_seconds,
                    duration_seconds, completed, watched_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 1, ?)
                ON CONFLICT(anime_id, episode_number) DO UPDATE SET
                    completed = 1,
                    watched_at = excluded.watched_at
                """,
                (
                    anime_id,
                    episode_number,
                    meta.get("episode_title", f"Episode {episode_number}"),
                    meta.get("title", f"Anime #{anime_id}"),
                    meta.get("cover_image"),
                    meta.get("banner_image"),
                    meta.get("accent_color"),
                    meta.get("total_episodes"),
                    now,
                ),
            )
        else:
            conn.execute(
                "DELETE FROM watch_history WHERE anime_id = ? AND episode_number = ?",
                (anime_id, episode_number),
            )
        max_ep = conn.execute(
            "SELECT MAX(episode_number) FROM watch_history WHERE anime_id = ? AND completed = 1",
            (anime_id,),
        ).fetchone()[0] or 0
        conn.execute(
            "UPDATE watchlist SET progress = ?, updated_at = ? WHERE anime_id = ?",
            (max_ep, now, anime_id),
        )
        conn.commit()
        return {"anime_id": anime_id, "episode_number": episode_number, "completed": completed, "progress": max_ep}
    finally:
        conn.close()


def mark_episodes_up_to(anime_id: int, episode_number: int, meta: dict[str, Any]) -> int:
    now = time.time()
    conn = get_conn()
    try:
        rows = [
            (
                anime_id,
                ep,
                f"Episode {ep}",
                meta.get("title", f"Anime #{anime_id}"),
                meta.get("cover_image"),
                meta.get("banner_image"),
                meta.get("accent_color"),
                meta.get("total_episodes"),
                0.0,
                0.0,
                1,
                now - (episode_number - ep) * 0.001,
            )
            for ep in range(1, min(episode_number, 2500) + 1)
        ]
        conn.executemany(
            """
            INSERT INTO watch_history (
                anime_id, episode_number, episode_title, title, cover_image,
                banner_image, accent_color, total_episodes, position_seconds,
                duration_seconds, completed, watched_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(anime_id, episode_number) DO UPDATE SET completed = 1
            """,
            rows,
        )
        conn.execute(
            "UPDATE watchlist SET progress = MAX(progress, ?), updated_at = ? WHERE anime_id = ?",
            (episode_number, now, anime_id),
        )
        conn.commit()
        return len(rows)
    finally:
        conn.close()


def get_anime_watched_episodes(anime_id: int) -> dict[int, dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM watch_history WHERE anime_id = ?", (anime_id,)
        ).fetchall()
        out: dict[int, dict[str, Any]] = {}
        for r in rows:
            d = dict(r)
            d["completed"] = bool(d["completed"])
            out[r["episode_number"]] = d
        return out
    finally:
        conn.close()


def get_continue_watching(limit: int = 16) -> list[dict[str, Any]]:
    conn = get_conn()
    try:
        # Latest episode per anime
        rows = conn.execute(
            """
            SELECT h.*
            FROM watch_history h
            INNER JOIN (
                SELECT anime_id, MAX(watched_at) AS max_w
                FROM watch_history
                GROUP BY anime_id
            ) latest
            ON h.anime_id = latest.anime_id AND h.watched_at = latest.max_w
            ORDER BY h.watched_at DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["completed"] = bool(d["completed"])
            out.append(d)
        return out
    finally:
        conn.close()


def get_vault_stats() -> dict[str, Any]:
    conn = get_conn()
    try:
        wl_rows = conn.execute("SELECT status, is_favorite, genres_json, progress, user_rating FROM watchlist").fetchall()
        by_status: dict[str, int] = {}
        genre_counts: dict[str, int] = {}
        favorites = 0
        ratings: list[int] = []
        for r in wl_rows:
            st = r["status"]
            by_status[st] = by_status.get(st, 0) + 1
            if r["is_favorite"]:
                favorites += 1
            if r["user_rating"]:
                ratings.append(r["user_rating"])
            try:
                for g in json.loads(r["genres_json"] or "[]"):
                    genre_counts[g] = genre_counts.get(g, 0) + 1
            except Exception:
                pass
        episodes_watched = conn.execute(
            "SELECT COUNT(*) FROM watch_history WHERE completed = 1"
        ).fetchone()[0]
        total_history = conn.execute("SELECT COUNT(*) FROM watch_history").fetchone()[0]
        top_genres = sorted(genre_counts.items(), key=lambda x: x[1], reverse=True)[:8]
        return {
            "total_saved": len(wl_rows),
            "favorites": favorites,
            "by_status": by_status,
            "episodes_watched": episodes_watched,
            "history_entries": total_history,
            "estimated_hours": round(episodes_watched * 24 / 60, 1),
            "avg_rating": round(sum(ratings) / len(ratings), 1) if ratings else None,
            "top_genres": [{"genre": g, "count": c} for g, c in top_genres],
        }
    finally:
        conn.close()


# ---- Custom Stream Sources ----

def add_custom_stream(anime_id: int, episode_number: int, label: str, url: str, stream_type: str = "auto") -> dict[str, Any]:
    now = time.time()
    conn = get_conn()
    try:
        conn.execute(
            """
            INSERT INTO custom_streams (anime_id, episode_number, label, url, stream_type, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(anime_id, episode_number, url) DO UPDATE SET
                label = excluded.label,
                stream_type = excluded.stream_type
            """,
            (anime_id, episode_number, label.strip() or "Custom Source", url.strip(), stream_type, now),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM custom_streams WHERE anime_id = ? AND episode_number = ? AND url = ?",
            (anime_id, episode_number, url.strip()),
        ).fetchone()
        return dict(row)
    finally:
        conn.close()


def get_custom_streams(anime_id: int, episode_number: Optional[int] = None) -> list[dict[str, Any]]:
    conn = get_conn()
    try:
        if episode_number is not None:
            rows = conn.execute(
                "SELECT * FROM custom_streams WHERE anime_id = ? AND episode_number = ? ORDER BY created_at DESC",
                (anime_id, episode_number),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM custom_streams WHERE anime_id = ? ORDER BY episode_number ASC, created_at DESC",
                (anime_id,),
            ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def delete_custom_stream(stream_id: int) -> bool:
    conn = get_conn()
    try:
        cur = conn.execute("DELETE FROM custom_streams WHERE id = ?", (stream_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def clear_history_item(anime_id: int) -> int:
    conn = get_conn()
    try:
        cur = conn.execute("DELETE FROM watch_history WHERE anime_id = ?", (anime_id,))
        conn.commit()
        return cur.rowcount
    finally:
        conn.close()
