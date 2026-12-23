import os
import time
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import anime_api
from . import cartoons_data
from . import database as db

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"

app = FastAPI(
    title="AnimePortal API",
    description="Futuristic Anime Discovery, Episode Tracker & Watch Portal Backend",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    db.init_db()


# ---- Request Schemas ----

class WatchlistPayload(BaseModel):
    anime_id: int
    mal_id: Optional[int] = None
    title: Optional[str] = None
    cover_image: Optional[str] = None
    banner_image: Optional[str] = None
    accent_color: Optional[str] = None
    format: Optional[str] = None
    year: Optional[int] = None
    total_episodes: Optional[int] = None
    average_score: Optional[int] = None
    genres: Optional[list[str]] = None
    status: Optional[str] = None
    is_favorite: Optional[bool] = None
    user_rating: Optional[int] = Field(default=None, ge=1, le=10)
    notes: Optional[str] = None
    progress: Optional[int] = Field(default=None, ge=0)


class HistoryPayload(BaseModel):
    anime_id: int
    episode_number: int = Field(ge=1)
    episode_title: str = ""
    title: str
    cover_image: Optional[str] = None
    banner_image: Optional[str] = None
    accent_color: Optional[str] = None
    total_episodes: Optional[int] = None
    position_seconds: float = 0.0
    duration_seconds: float = 0.0
    completed: bool = False


class ToggleEpisodePayload(BaseModel):
    episode_number: int = Field(ge=1)
    completed: bool
    episode_title: str = ""
    title: str = ""
    cover_image: Optional[str] = None
    banner_image: Optional[str] = None
    accent_color: Optional[str] = None
    total_episodes: Optional[int] = None


class MarkUpToPayload(BaseModel):
    episode_number: int = Field(ge=1, le=2500)
    title: str = ""
    cover_image: Optional[str] = None
    banner_image: Optional[str] = None
    accent_color: Optional[str] = None
    total_episodes: Optional[int] = None


class CustomStreamPayload(BaseModel):
    episode_number: int = Field(ge=1)
    label: str = "Custom Stream"
    url: str
    stream_type: str = "auto"


# ---- Health & System Status ----

@app.get("/api/health")
async def health():
    return {
        "status": "online",
        "service": "AnimePortal API v2",
        "timestamp": time.time(),
        "apis": anime_api.get_api_health(),
        "cache": db.cache_stats(),
        "optional_keys": {
            "tmdb_configured": bool(os.getenv("TMDB_API_KEY")),
            "youtube_configured": bool(os.getenv("YOUTUBE_API_KEY")),
        },
        "vault": db.get_vault_stats(),
    }


@app.post("/api/cache/clear")
async def clear_cache():
    removed = db.cache_clear()
    return {"cleared": removed, "cache": db.cache_stats()}


# ---- Discovery & Catalog ----

@app.get("/api/home")
async def get_home():
    try:
        data = await anime_api.fetch_home_sections()
        data["continue_watching"] = db.get_continue_watching(limit=12)
        return data
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@app.get("/api/filters")
async def get_filters():
    return await anime_api.fetch_filter_options()


@app.get("/api/discover")
async def discover(
    page: int = Query(1, ge=1),
    per_page: int = Query(24, ge=1, le=50),
    search: Optional[str] = Query(None),
    genres: Optional[str] = Query(None, description="Comma-separated genres"),
    exclude_genres: Optional[str] = Query(None, description="Comma-separated genres to exclude"),
    tags: Optional[str] = Query(None, description="Comma-separated tags"),
    year: Optional[int] = Query(None),
    year_from: Optional[int] = Query(None),
    year_to: Optional[int] = Query(None),
    season: Optional[str] = Query(None),
    formats: Optional[str] = Query(None, description="Comma-separated formats"),
    status: Optional[str] = Query(None),
    min_score: Optional[int] = Query(None, ge=0, le=100),
    country: Optional[str] = Query(None),
    source: Optional[str] = Query(None),
    sort: str = Query("TRENDING_DESC"),
    include_adult: bool = Query(False),
):
    split = lambda s: [x.strip() for x in s.split(",") if x.strip()] if s else None
    try:
        return await anime_api.discover_anime(
            page=page,
            per_page=per_page,
            search=search,
            genres=split(genres),
            exclude_genres=split(exclude_genres),
            tags=split(tags),
            year=year,
            year_from=year_from,
            year_to=year_to,
            season=season,
            formats=split(formats),
            status=status,
            min_score=min_score,
            country=country,
            source=source,
            sort=sort,
            include_adult=include_adult,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@app.get("/api/schedule")
async def schedule(days: int = Query(7, ge=1, le=14)):
    try:
        return await anime_api.fetch_schedule(days=days)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@app.get("/api/anime/{anime_id}")
async def get_anime(anime_id: int):
    try:
        detail = await anime_api.fetch_anime_detail(anime_id)
        detail["vault_entry"] = db.get_watchlist_item(anime_id)
        watched_map = db.get_anime_watched_episodes(anime_id)
        detail["watched_count"] = sum(1 for v in watched_map.values() if v.get("completed"))
        detail["last_watched_episode"] = (
            max(watched_map.values(), key=lambda v: v.get("watched_at", 0))["episode_number"]
            if watched_map
            else None
        )
        return detail
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@app.get("/api/anime/{anime_id}/episodes")
async def get_episodes(anime_id: int):
    try:
        anime = await anime_api.fetch_anime_detail(anime_id)
        episodes = await anime_api.fetch_episodes_for_anime(anime)
        return {
            "anime_id": anime_id,
            "title": anime["title"],
            "total_episodes": anime.get("episodes"),
            "next_airing_episode": anime.get("next_airing_episode"),
            "trailer": anime.get("trailer"),
            "external_links": anime.get("external_links") or [],
            "count": len(episodes),
            "episodes": episodes,
        }
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


# ---- Watchlist / Vault ----

@app.get("/api/vault")
async def get_vault(
    status: Optional[str] = Query(None),
    favorites: bool = Query(False),
):
    return {
        "items": db.get_watchlist(status=status, favorites_only=favorites),
        "continue_watching": db.get_continue_watching(limit=24),
        "stats": db.get_vault_stats(),
    }


@app.post("/api/vault")
async def save_vault_item(payload: WatchlistPayload):
    data = payload.model_dump(exclude_unset=True)
    saved = db.upsert_watchlist(data)
    return saved


@app.delete("/api/vault/{anime_id}")
async def remove_vault_item(anime_id: int):
    removed = db.delete_watchlist_item(anime_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Item not in vault")
    return {"deleted": True, "anime_id": anime_id}


# ---- Watch History & Progress ----

@app.get("/api/history")
async def get_history(limit: int = Query(24, ge=1, le=100)):
    return {"items": db.get_continue_watching(limit=limit)}


@app.post("/api/history")
async def save_history(payload: HistoryPayload):
    return db.record_history(payload.model_dump())


@app.delete("/api/history/{anime_id}")
async def delete_history(anime_id: int):
    removed = db.clear_history_item(anime_id)
    return {"deleted": removed, "anime_id": anime_id}


@app.post("/api/anime/{anime_id}/episodes/toggle")
async def toggle_episode(anime_id: int, payload: ToggleEpisodePayload):
    return db.toggle_episode_watched(
        anime_id=anime_id,
        episode_number=payload.episode_number,
        completed=payload.completed,
        meta=payload.model_dump(),
    )


@app.post("/api/anime/{anime_id}/episodes/mark-up-to")
async def mark_up_to(anime_id: int, payload: MarkUpToPayload):
    count = db.mark_episodes_up_to(
        anime_id=anime_id,
        episode_number=payload.episode_number,
        meta=payload.model_dump(),
    )
    return {"marked": count, "up_to": payload.episode_number}


# ---- Custom Stream Sources (user-attached legal MP4/HLS/YouTube URLs) ----

@app.get("/api/anime/{anime_id}/streams")
async def list_custom_streams(anime_id: int, episode_number: Optional[int] = Query(None)):
    return {"items": db.get_custom_streams(anime_id, episode_number)}


@app.post("/api/anime/{anime_id}/streams")
async def create_custom_stream(anime_id: int, payload: CustomStreamPayload):
    url = payload.url.strip()
    if not (url.startswith("http://") or url.startswith("https://")):
        raise HTTPException(status_code=400, detail="Stream URL must start with http:// or https://")
    saved = db.add_custom_stream(
        anime_id=anime_id,
        episode_number=payload.episode_number,
        label=payload.label,
        url=url,
        stream_type=payload.stream_type,
    )
    return saved


@app.delete("/api/streams/{stream_id}")
async def remove_custom_stream(stream_id: int):
    removed = db.delete_custom_stream(stream_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Stream source not found")
    return {"deleted": True, "id": stream_id}


# ---- Random Anime Picker ----

@app.get("/api/random")
async def random_anime():
    import random
    page = random.randint(1, 25)
    try:
        res = await anime_api.discover_anime(page=page, per_page=20, sort="POPULARITY_DESC", min_score=72)
        items = res.get("items") or []
        if not items:
            raise HTTPException(status_code=404, detail="No anime found")
        return random.choice(items)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


# ---- Official Free Cartoons (In-Portal Verified YouTube Streams) ----

@app.get("/api/cartoons")
async def get_cartoons(
    search: Optional[str] = Query(None),
    genre: Optional[str] = Query(None),
    sort: str = Query("rating"),
):
    return cartoons_data.list_cartoons(search=search, genre=genre, sort=sort)


@app.get("/api/cartoons/{slug}")
async def get_cartoon(slug: str):
    item = cartoons_data.get_cartoon_detail(slug)
    if not item:
        raise HTTPException(status_code=404, detail="Cartoon series not found")
    return item


@app.post("/api/cartoons/{slug}/episodes/toggle")
async def toggle_cartoon_ep(slug: str, payload: ToggleEpisodePayload):
    res = cartoons_data.toggle_cartoon_episode(slug, payload.episode_number, payload.completed)
    if not res:
        raise HTTPException(status_code=404, detail="Cartoon or episode not found")
    return res


# ---- Static Assets & SPA Fallback ----

if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
async def serve_index():
    index_file = STATIC_DIR / "index.html"
    if not index_file.exists():
        return JSONResponse({"message": "AnimePortal API running. Build static/index.html."}, status_code=200)
    return FileResponse(str(index_file))


@app.get("/{full_path:path}")
async def spa_fallback(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found")
    candidate = STATIC_DIR / full_path
    if candidate.is_file():
        return FileResponse(str(candidate))
    index_file = STATIC_DIR / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file))
    raise HTTPException(status_code=404, detail="Not found")
