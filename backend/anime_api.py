import asyncio
import hashlib
import json
import os
import re
import time
from typing import Any, Optional

import httpx

from . import database as db

ANILIST_URL = "https://graphql.anilist.co"
JIKAN_URL = "https://api.jikan.moe/v4"
KITSU_URL = "https://kitsu.io/api/edge"

CACHE_TTL = int(os.getenv("CACHE_TTL_SECONDS", "1800"))
USER_AGENT = "AnimePortal/2.0 (FastAPI; +https://github.com/animeportal)"

# Lightweight circuit breaker for optional secondary APIs
_api_health: dict[str, dict[str, Any]] = {
    "anilist": {"status": "unknown", "last_ok": None, "last_err": None, "fail_until": 0.0, "latency_ms": None},
    "jikan": {"status": "unknown", "last_ok": None, "last_err": None, "fail_until": 0.0, "latency_ms": None},
    "kitsu": {"status": "unknown", "last_ok": None, "last_err": None, "fail_until": 0.0, "latency_ms": None},
}


def get_api_health() -> dict[str, Any]:
    now = time.time()
    out = {}
    for k, v in _api_health.items():
        out[k] = {
            "status": v["status"],
            "last_ok": v["last_ok"],
            "last_err": v["last_err"],
            "latency_ms": v["latency_ms"],
            "circuit_open": v["fail_until"] > now,
        }
    return out


def _cache_key(prefix: str, payload: Any) -> str:
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=True)
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]
    return f"{prefix}:{digest}"


def _clean_html(text: Optional[str]) -> str:
    if not text:
        return ""
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"</?[^>]+>", "", text)
    text = text.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
    text = text.replace("&quot;", '"').replace("&#039;", "'").replace("&nbsp;", " ")
    return text.strip()


def _format_title(title: Optional[dict[str, Any]]) -> str:
    if not title:
        return "Untitled"
    return title.get("english") or title.get("romaji") or title.get("native") or "Untitled"


def _normalize_media(m: dict[str, Any]) -> dict[str, Any]:
    if not m:
        return {}
    cover = m.get("coverImage") or {}
    title_obj = m.get("title") or {}
    studios_nodes = ((m.get("studios") or {}).get("nodes")) or []
    next_ep = m.get("nextAiringEpisode")
    trailer = m.get("trailer")
    start_date = m.get("startDate") or {}
    year = m.get("seasonYear") or start_date.get("year")
    return {
        "id": m.get("id"),
        "mal_id": m.get("idMal"),
        "title": _format_title(title_obj),
        "title_english": title_obj.get("english"),
        "title_romaji": title_obj.get("romaji"),
        "title_native": title_obj.get("native"),
        "cover_image": cover.get("extraLarge") or cover.get("large") or cover.get("medium"),
        "cover_large": cover.get("large") or cover.get("extraLarge"),
        "banner_image": m.get("bannerImage"),
        "accent_color": cover.get("color") or "#7c5cff",
        "format": m.get("format"),
        "status": m.get("status"),
        "episodes": m.get("episodes"),
        "duration": m.get("duration"),
        "season": m.get("season"),
        "year": year,
        "average_score": m.get("averageScore"),
        "mean_score": m.get("meanScore"),
        "popularity": m.get("popularity"),
        "favourites": m.get("favourites"),
        "genres": m.get("genres") or [],
        "description": _clean_html(m.get("description")),
        "source": m.get("source"),
        "is_adult": bool(m.get("isAdult")),
        "country": m.get("countryOfOrigin"),
        "studios": [s.get("name") for s in studios_nodes if s.get("name")],
        "trailer": trailer if trailer and trailer.get("id") else None,
        "next_airing_episode": next_ep,
        "start_date": start_date,
        "end_date": m.get("endDate") or {},
        "streaming_episodes_count": len(m.get("streamingEpisodes") or []),
    }


MEDIA_CARD_FIELDS = """
id
idMal
title { romaji english native }
coverImage { extraLarge large medium color }
bannerImage
format
status
episodes
duration
season
seasonYear
startDate { year month day }
averageScore
meanScore
popularity
favourites
genres
description(asHtml: false)
source
isAdult
countryOfOrigin
studios(isMain: true) { nodes { name } }
trailer { id site thumbnail }
nextAiringEpisode { airingAt timeUntilAiring episode }
"""

MEDIA_DETAIL_FIELDS = f"""
{MEDIA_CARD_FIELDS}
endDate {{ year month day }}
synonyms
hashtag
siteUrl
tags {{ name description category rank isMediaSpoiler isGeneralSpoiler }}
streamingEpisodes {{ title thumbnail url site }}
externalLinks {{ id url site type language color icon }}
studiosFull: studios {{ edges {{ isMain node {{ id name siteUrl }} }} }}
characters(sort: [ROLE, RELEVANCE, ID], perPage: 16) {{
  edges {{
    role
    node {{
      id
      name {{ full native }}
      image {{ large medium }}
    }}
    voiceActors(sort: [RELEVANCE, ID]) {{
      id
      languageV2
      name {{ full }}
      image {{ large medium }}
    }}
  }}
}}
relations {{
  edges {{
    relationType(version: 2)
    node {{
      id
      idMal
      type
      format
      status
      episodes
      seasonYear
      averageScore
      title {{ romaji english native }}
      coverImage {{ extraLarge large color }}
    }}
  }}
}}
recommendations(sort: [RATING_DESC], perPage: 12) {{
  nodes {{
    rating
    mediaRecommendation {{
      id
      idMal
      format
      status
      episodes
      seasonYear
      averageScore
      genres
      title {{ romaji english native }}
      coverImage {{ extraLarge large color }}
    }}
  }}
}}
rankings {{ rank type format year season allTime context }}
"""


async def anilist_query(query: str, variables: Optional[dict[str, Any]] = None, ttl: int = CACHE_TTL) -> dict[str, Any]:
    key = _cache_key("anilist", {"q": query, "v": variables or {}})
    cached = db.cache_get(key)
    if cached is not None:
        return cached

    t0 = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=18.0, headers={"User-Agent": USER_AGENT, "Content-Type": "application/json", "Accept": "application/json"}) as client:
            resp = await client.post(ANILIST_URL, json={"query": query, "variables": variables or {}})
        latency = round((time.perf_counter() - t0) * 1000)
        if resp.status_code == 429:
            stale = db.cache_get(key, allow_stale=True)
            if stale is not None:
                return stale
            raise RuntimeError("AniList API rate limit reached. Please retry in a moment.")
        resp.raise_for_status()
        body = resp.json()
        if "errors" in body and not body.get("data"):
            raise RuntimeError(body["errors"][0].get("message", "AniList GraphQL error"))
        data = body.get("data") or {}
        _api_health["anilist"].update({"status": "online", "last_ok": time.time(), "last_err": None, "latency_ms": latency})
        db.cache_set(key, "anilist", data, ttl_seconds=ttl)
        return data
    except Exception as exc:
        _api_health["anilist"].update({"status": "degraded", "last_err": str(exc)})
        stale = db.cache_get(key, allow_stale=True)
        if stale is not None:
            return stale
        raise


def get_current_season() -> tuple[str, int]:
    now = time.gmtime()
    m, y = now.tm_mon, now.tm_year
    if m in (12, 1, 2):
        return ("WINTER", y + 1 if m == 12 else y)
    if m in (3, 4, 5):
        return ("SPRING", y)
    if m in (6, 7, 8):
        return ("SUMMER", y)
    return ("FALL", y)


async def fetch_home_sections() -> dict[str, Any]:
    season, year = get_current_season()
    # Calculate next season
    seasons = ["WINTER", "SPRING", "SUMMER", "FALL"]
    idx = seasons.index(season)
    next_season = seasons[(idx + 1) % 4]
    next_year = year + (1 if idx == 3 else 0)

    query = f"""
    query HomePortal($season: MediaSeason, $year: Int, $nextSeason: MediaSeason, $nextYear: Int) {{
      trending: Page(page: 1, perPage: 16) {{
        media(type: ANIME, sort: [TRENDING_DESC, POPULARITY_DESC], isAdult: false) {{
          {MEDIA_CARD_FIELDS}
        }}
      }}
      seasonal: Page(page: 1, perPage: 14) {{
        media(type: ANIME, season: $season, seasonYear: $year, sort: [POPULARITY_DESC], isAdult: false) {{
          {MEDIA_CARD_FIELDS}
        }}
      }}
      topRated: Page(page: 1, perPage: 14) {{
        media(type: ANIME, sort: [SCORE_DESC], isAdult: false) {{
          {MEDIA_CARD_FIELDS}
        }}
      }}
      popular: Page(page: 1, perPage: 14) {{
        media(type: ANIME, sort: [POPULARITY_DESC], isAdult: false) {{
          {MEDIA_CARD_FIELDS}
        }}
      }}
      upcoming: Page(page: 1, perPage: 14) {{
        media(type: ANIME, season: $nextSeason, seasonYear: $nextYear, status: NOT_YET_RELEASED, sort: [POPULARITY_DESC], isAdult: false) {{
          {MEDIA_CARD_FIELDS}
        }}
      }}
      movies: Page(page: 1, perPage: 14) {{
        media(type: ANIME, format: MOVIE, sort: [POPULARITY_DESC], isAdult: false) {{
          {MEDIA_CARD_FIELDS}
        }}
      }}
    }}
    """
    data = await anilist_query(
        query,
        {"season": season, "year": year, "nextSeason": next_season, "nextYear": next_year},
        ttl=1800,
    )
    trending = [_normalize_media(m) for m in (data.get("trending", {}).get("media") or [])]
    # Hero picks prefer entries with crisp wide banner images
    hero = [a for a in trending if a.get("banner_image")][:6]
    if len(hero) < 4:
        hero = trending[:6]

    return {
        "season": season,
        "year": year,
        "next_season": next_season,
        "next_year": next_year,
        "hero": hero,
        "trending": trending,
        "seasonal": [_normalize_media(m) for m in (data.get("seasonal", {}).get("media") or [])],
        "top_rated": [_normalize_media(m) for m in (data.get("topRated", {}).get("media") or [])],
        "popular": [_normalize_media(m) for m in (data.get("popular", {}).get("media") or [])],
        "upcoming": [_normalize_media(m) for m in (data.get("upcoming", {}).get("media") or [])],
        "movies": [_normalize_media(m) for m in (data.get("movies", {}).get("media") or [])],
    }


SORT_MAP = {
    "TRENDING_DESC": ["TRENDING_DESC", "POPULARITY_DESC"],
    "POPULARITY_DESC": ["POPULARITY_DESC"],
    "SCORE_DESC": ["SCORE_DESC", "POPULARITY_DESC"],
    "FAVOURITES_DESC": ["FAVOURITES_DESC"],
    "START_DATE_DESC": ["START_DATE_DESC"],
    "START_DATE": ["START_DATE"],
    "TITLE_ROMAJI": ["TITLE_ROMAJI"],
    "EPISODES_DESC": ["EPISODES_DESC"],
}


async def discover_anime(
    page: int = 1,
    per_page: int = 24,
    search: Optional[str] = None,
    genres: Optional[list[str]] = None,
    exclude_genres: Optional[list[str]] = None,
    tags: Optional[list[str]] = None,
    year: Optional[int] = None,
    year_from: Optional[int] = None,
    year_to: Optional[int] = None,
    season: Optional[str] = None,
    formats: Optional[list[str]] = None,
    status: Optional[str] = None,
    min_score: Optional[int] = None,
    country: Optional[str] = None,
    source: Optional[str] = None,
    sort: str = "TRENDING_DESC",
    include_adult: bool = False,
) -> dict[str, Any]:
    vars_dict: dict[str, Any] = {
        "page": max(1, page),
        "perPage": min(max(1, per_page), 50),
        "sort": SORT_MAP.get(sort, ["TRENDING_DESC", "POPULARITY_DESC"]),
    }
    var_defs = ["$page: Int", "$perPage: Int", "$sort: [MediaSort]"]
    filters = ["type: ANIME", "sort: $sort"]

    if not include_adult:
        filters.append("isAdult: false")

    if search and search.strip():
        vars_dict["search"] = search.strip()
        var_defs.append("$search: String")
        filters.append("search: $search")
        # If sorting by trending during search, let AniList rank relevance naturally
        if sort == "TRENDING_DESC":
            vars_dict["sort"] = ["SEARCH_MATCH", "POPULARITY_DESC"]

    if genres:
        vars_dict["genreIn"] = genres
        var_defs.append("$genreIn: [String]")
        filters.append("genre_in: $genreIn")

    if exclude_genres:
        vars_dict["genreNotIn"] = exclude_genres
        var_defs.append("$genreNotIn: [String]")
        filters.append("genre_not_in: $genreNotIn")

    if tags:
        vars_dict["tagIn"] = tags
        var_defs.append("$tagIn: [String]")
        filters.append("tag_in: $tagIn")

    if year:
        vars_dict["seasonYear"] = year
        var_defs.append("$seasonYear: Int")
        filters.append("seasonYear: $seasonYear")
    else:
        if year_from:
            # AniList FuzzyDateInt YYYYMMDD
            vars_dict["startDateGreater"] = int(f"{year_from}0000")
            var_defs.append("$startDateGreater: FuzzyDateInt")
            filters.append("startDate_greater: $startDateGreater")
        if year_to:
            vars_dict["startDateLesser"] = int(f"{year_to}1231")
            var_defs.append("$startDateLesser: FuzzyDateInt")
            filters.append("startDate_lesser: $startDateLesser")

    if season and season != "ALL":
        vars_dict["season"] = season.upper()
        var_defs.append("$season: MediaSeason")
        filters.append("season: $season")

    if formats:
        vars_dict["formatIn"] = [f.upper() for f in formats]
        var_defs.append("$formatIn: [MediaFormat]")
        filters.append("format_in: $formatIn")

    if status and status != "ALL":
        vars_dict["status"] = status.upper()
        var_defs.append("$status: MediaStatus")
        filters.append("status: $status")

    if min_score and min_score > 0:
        vars_dict["avgScoreGreater"] = max(1, min(99, min_score - 1))
        var_defs.append("$avgScoreGreater: Int")
        filters.append("averageScore_greater: $avgScoreGreater")

    if country and country != "ALL":
        vars_dict["country"] = country.upper()
        var_defs.append("$country: CountryCode")
        filters.append("countryOfOrigin: $country")

    if source and source != "ALL":
        vars_dict["source"] = source.upper()
        var_defs.append("$source: MediaSource")
        filters.append("source: $source")

    query = f"""
    query Discover({', '.join(var_defs)}) {{
      Page(page: $page, perPage: $perPage) {{
        pageInfo {{
          total
          perPage
          currentPage
          lastPage
          hasNextPage
        }}
        media({', '.join(filters)}) {{
          {MEDIA_CARD_FIELDS}
        }}
      }}
    }}
    """
    data = await anilist_query(query, vars_dict, ttl=900)
    page_data = data.get("Page") or {}
    return {
        "page_info": page_data.get("pageInfo") or {"currentPage": page, "hasNextPage": False, "total": 0},
        "items": [_normalize_media(m) for m in (page_data.get("media") or [])],
    }


async def fetch_filter_options() -> dict[str, Any]:
    query = """
    query FilterOptions {
      genres: GenreCollection
      tags: MediaTagCollection {
        name
        category
        isAdult
      }
    }
    """
    try:
        data = await anilist_query(query, {}, ttl=86400)
        genres = [g for g in (data.get("genres") or []) if g and g != "Hentai"]
        tags = [
            {"name": t["name"], "category": t.get("category") or "Other"}
            for t in (data.get("tags") or [])
            if not t.get("isAdult")
        ]
    except Exception:
        genres = [
            "Action", "Adventure", "Comedy", "Drama", "Ecchi", "Fantasy", "Horror",
            "Mahou Shoujo", "Mecha", "Music", "Mystery", "Psychological", "Romance",
            "Sci-Fi", "Slice of Life", "Sports", "Supernatural", "Thriller",
        ]
        tags = []

    current_year = time.gmtime().tm_year
    years = list(range(current_year + 1, 1939, -1))
    return {
        "genres": genres,
        "popular_tags": tags[:60],
        "years": years,
        "seasons": ["WINTER", "SPRING", "SUMMER", "FALL"],
        "formats": [
            {"value": "TV", "label": "TV Series"},
            {"value": "MOVIE", "label": "Movie"},
            {"value": "OVA", "label": "OVA"},
            {"value": "ONA", "label": "ONA / Web"},
            {"value": "TV_SHORT", "label": "TV Short"},
            {"value": "SPECIAL", "label": "Special"},
            {"value": "MUSIC", "label": "Music"},
        ],
        "statuses": [
            {"value": "RELEASING", "label": "Airing Now"},
            {"value": "FINISHED", "label": "Finished"},
            {"value": "NOT_YET_RELEASED", "label": "Upcoming"},
            {"value": "HIATUS", "label": "Hiatus"},
            {"value": "CANCELLED", "label": "Cancelled"},
        ],
        "sources": [
            {"value": "MANGA", "label": "Manga"},
            {"value": "LIGHT_NOVEL", "label": "Light Novel"},
            {"value": "ORIGINAL", "label": "Original"},
            {"value": "WEB_NOVEL", "label": "Web Novel"},
            {"value": "VISUAL_NOVEL", "label": "Visual Novel"},
            {"value": "VIDEO_GAME", "label": "Video Game"},
            {"value": "NOVEL", "label": "Novel"},
        ],
        "countries": [
            {"value": "JP", "label": "Japan"},
            {"value": "CN", "label": "China (Donghua)"},
            {"value": "KR", "label": "South Korea"},
            {"value": "TW", "label": "Taiwan"},
        ],
        "sorts": [
            {"value": "TRENDING_DESC", "label": "Trending"},
            {"value": "POPULARITY_DESC", "label": "Most Popular"},
            {"value": "SCORE_DESC", "label": "Highest Rated"},
            {"value": "FAVOURITES_DESC", "label": "Most Favorited"},
            {"value": "START_DATE_DESC", "label": "Newest First"},
            {"value": "START_DATE", "label": "Oldest First"},
            {"value": "EPISODES_DESC", "label": "Most Episodes"},
            {"value": "TITLE_ROMAJI", "label": "Title A–Z"},
        ],
    }


async def fetch_anime_detail(anime_id: int) -> dict[str, Any]:
    query = f"""
    query AnimeDetail($id: Int) {{
      Media(id: $id, type: ANIME) {{
        {MEDIA_DETAIL_FIELDS}
      }}
    }}
    """
    data = await anilist_query(query, {"id": anime_id}, ttl=1800)
    m = data.get("Media")
    if not m:
        raise LookupError(f"Anime {anime_id} not found")

    base = _normalize_media(m)
    characters = []
    for edge in ((m.get("characters") or {}).get("edges")) or []:
        node = edge.get("node") or {}
        vas = edge.get("voiceActors") or []
        va_jp = next((v for v in vas if (v.get("languageV2") or "").lower() == "japanese"), None)
        va_en = next((v for v in vas if (v.get("languageV2") or "").lower() == "english"), None)
        characters.append({
            "id": node.get("id"),
            "name": (node.get("name") or {}).get("full") or "Unknown",
            "native_name": (node.get("name") or {}).get("native"),
            "role": edge.get("role"),
            "image": (node.get("image") or {}).get("large") or (node.get("image") or {}).get("medium"),
            "va_jp": {
                "name": (va_jp.get("name") or {}).get("full"),
                "image": (va_jp.get("image") or {}).get("medium"),
            } if va_jp else None,
            "va_en": {
                "name": (va_en.get("name") or {}).get("full"),
                "image": (va_en.get("image") or {}).get("medium"),
            } if va_en else None,
        })

    relations = []
    for edge in ((m.get("relations") or {}).get("edges")) or []:
        node = edge.get("node") or {}
        if node.get("type") != "ANIME":
            continue
        relations.append({
            "relation_type": edge.get("relationType"),
            "id": node.get("id"),
            "mal_id": node.get("idMal"),
            "title": _format_title(node.get("title")),
            "cover_image": (node.get("coverImage") or {}).get("extraLarge") or (node.get("coverImage") or {}).get("large"),
            "accent_color": (node.get("coverImage") or {}).get("color") or "#7c5cff",
            "format": node.get("format"),
            "status": node.get("status"),
            "episodes": node.get("episodes"),
            "year": node.get("seasonYear"),
            "average_score": node.get("averageScore"),
        })

    recommendations = []
    for node_wrap in ((m.get("recommendations") or {}).get("nodes")) or []:
        rec = node_wrap.get("mediaRecommendation")
        if not rec:
            continue
        recommendations.append({
            "id": rec.get("id"),
            "mal_id": rec.get("idMal"),
            "title": _format_title(rec.get("title")),
            "cover_image": (rec.get("coverImage") or {}).get("extraLarge") or (rec.get("coverImage") or {}).get("large"),
            "accent_color": (rec.get("coverImage") or {}).get("color") or "#7c5cff",
            "format": rec.get("format"),
            "status": rec.get("status"),
            "episodes": rec.get("episodes"),
            "year": rec.get("seasonYear"),
            "average_score": rec.get("averageScore"),
            "genres": rec.get("genres") or [],
            "rating": node_wrap.get("rating"),
        })

    studios_full = []
    for edge in ((m.get("studiosFull") or {}).get("edges")) or []:
        node = edge.get("node") or {}
        studios_full.append({
            "id": node.get("id"),
            "name": node.get("name"),
            "is_main": bool(edge.get("isMain")),
            "url": node.get("siteUrl"),
        })

    base.update({
        "synonyms": m.get("synonyms") or [],
        "hashtag": m.get("hashtag"),
        "site_url": m.get("siteUrl"),
        "tags": m.get("tags") or [],
        "streaming_episodes": m.get("streamingEpisodes") or [],
        "external_links": m.get("externalLinks") or [],
        "studios_full": studios_full,
        "characters": characters,
        "relations": relations,
        "recommendations": recommendations,
        "rankings": m.get("rankings") or [],
    })
    return base


async def fetch_schedule(days: int = 7) -> dict[str, Any]:
    now = int(time.time())
    # Start from start of today UTC minus 6 hours for timezone coverage
    start = now - 6 * 3600
    end = start + days * 86400

    query = """
    query AiringSchedule($start: Int, $end: Int, $page: Int) {
      Page(page: $page, perPage: 50) {
        pageInfo { hasNextPage }
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: [TIME]) {
          id
          airingAt
          timeUntilAiring
          episode
          media {
            id
            idMal
            title { romaji english native }
            coverImage { extraLarge large color }
            bannerImage
            format
            episodes
            averageScore
            popularity
            genres
            isAdult
            studios(isMain: true) { nodes { name } }
          }
        }
      }
    }
    """
    items: list[dict[str, Any]] = []
    for page in (1, 2, 3):
        try:
            data = await anilist_query(query, {"start": start, "end": end, "page": page}, ttl=900)
        except Exception:
            break
        pg = data.get("Page") or {}
        for row in pg.get("airingSchedules") or []:
            media = row.get("media") or {}
            if media.get("isAdult"):
                continue
            studios = ((media.get("studios") or {}).get("nodes")) or []
            items.append({
                "id": row.get("id"),
                "airing_at": row.get("airingAt"),
                "time_until_airing": row.get("timeUntilAiring"),
                "episode": row.get("episode"),
                "anime": {
                    "id": media.get("id"),
                    "mal_id": media.get("idMal"),
                    "title": _format_title(media.get("title")),
                    "cover_image": (media.get("coverImage") or {}).get("extraLarge") or (media.get("coverImage") or {}).get("large"),
                    "accent_color": (media.get("coverImage") or {}).get("color") or "#7c5cff",
                    "format": media.get("format"),
                    "episodes": media.get("episodes"),
                    "average_score": media.get("averageScore"),
                    "popularity": media.get("popularity") or 0,
                    "genres": media.get("genres") or [],
                    "studios": [s.get("name") for s in studios if s.get("name")],
                },
            })
        if not (pg.get("pageInfo") or {}).get("hasNextPage"):
            break

    return {"generated_at": now, "items": items}


# ---- Episode Aggregation (AniList + optional Kitsu + optional Jikan) ----

async def _fetch_jikan_episodes(mal_id: int, max_pages: int = 3) -> list[dict[str, Any]]:
    now = time.time()
    if _api_health["jikan"]["fail_until"] > now:
        return []
    key = f"jikan_eps:{mal_id}"
    cached = db.cache_get(key)
    if cached is not None:
        return cached

    episodes: list[dict[str, Any]] = []
    t0 = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=4.5, headers={"User-Agent": USER_AGENT}) as client:
            for page in range(1, max_pages + 1):
                resp = await client.get(f"{JIKAN_URL}/anime/{mal_id}/episodes", params={"page": page})
                if resp.status_code != 200:
                    break
                body = resp.json()
                for ep in body.get("data") or []:
                    episodes.append({
                        "number": ep.get("mal_id"),
                        "title": ep.get("title") or f"Episode {ep.get('mal_id')}",
                        "aired": ep.get("aired"),
                        "score": ep.get("score"),
                        "filler": bool(ep.get("filler")),
                        "recap": bool(ep.get("recap")),
                        "url": ep.get("url"),
                        "source": "jikan",
                    })
                if not (body.get("pagination") or {}).get("has_next_page"):
                    break
        _api_health["jikan"].update({
            "status": "online",
            "last_ok": time.time(),
            "last_err": None,
            "latency_ms": round((time.perf_counter() - t0) * 1000),
            "fail_until": 0.0,
        })
        if episodes:
            db.cache_set(key, "jikan", episodes, ttl_seconds=86400)
        return episodes
    except Exception as exc:
        _api_health["jikan"].update({
            "status": "unreachable",
            "last_err": str(exc),
            "fail_until": time.time() + 180,  # back off 3 min so UI stays snappy
        })
        return []


async def _fetch_kitsu_episodes(title: str, total_hint: Optional[int] = None) -> list[dict[str, Any]]:
    now = time.time()
    if _api_health["kitsu"]["fail_until"] > now or not title:
        return []
    key = _cache_key("kitsu_eps", title.lower())
    cached = db.cache_get(key)
    if cached is not None:
        return cached

    t0 = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=5.5, headers={"Accept": "application/vnd.api+json", "User-Agent": USER_AGENT}) as client:
            sr = await client.get(
                f"{KITSU_URL}/anime",
                params={"filter[text]": title, "page[limit]": 1},
            )
            if sr.status_code != 200:
                return []
            sdata = sr.json().get("data") or []
            if not sdata:
                return []
            kitsu_id = sdata[0]["id"]
            episodes: list[dict[str, Any]] = []
            offset = 0
            limit = 20
            max_fetch = min(total_hint or 100, 120)
            while offset < max_fetch:
                er = await client.get(
                    f"{KITSU_URL}/anime/{kitsu_id}/episodes",
                    params={"page[limit]": limit, "page[offset]": offset, "sort": "number"},
                )
                if er.status_code != 200:
                    break
                edata = er.json().get("data") or []
                if not edata:
                    break
                for item in edata:
                    attr = item.get("attributes") or {}
                    num = attr.get("number")
                    if not num:
                        continue
                    thumb = (attr.get("thumbnail") or {}).get("original") or (attr.get("thumbnail") or {}).get("large")
                    episodes.append({
                        "number": num,
                        "title": attr.get("canonicalTitle") or (attr.get("titles") or {}).get("en_us") or f"Episode {num}",
                        "synopsis": attr.get("synopsis") or attr.get("description") or "",
                        "aired": attr.get("airdate"),
                        "length": attr.get("length"),
                        "thumbnail": thumb,
                        "source": "kitsu",
                    })
                if len(edata) < limit:
                    break
                offset += limit
        _api_health["kitsu"].update({
            "status": "online",
            "last_ok": time.time(),
            "last_err": None,
            "latency_ms": round((time.perf_counter() - t0) * 1000),
            "fail_until": 0.0,
        })
        if episodes:
            db.cache_set(key, "kitsu", episodes, ttl_seconds=86400)
        return episodes
    except Exception as exc:
        _api_health["kitsu"].update({
            "status": "unreachable",
            "last_err": str(exc),
            "fail_until": time.time() + 180,
        })
        return []


def _parse_ep_number(title: str, fallback: int) -> int:
    m = re.search(r"(?:episode|ep\.?)\s*(\d+)", title, re.IGNORECASE)
    if m:
        return int(m.group(1))
    m2 = re.match(r"^\s*(\d+)\s*[-:.]", title)
    if m2:
        return int(m2.group(1))
    return fallback


async def fetch_episodes_for_anime(anime: dict[str, Any]) -> list[dict[str, Any]]:
    anime_id = anime["id"]
    mal_id = anime.get("mal_id")
    title = anime.get("title_romaji") or anime.get("title") or ""
    total = anime.get("episodes")
    next_ep = anime.get("next_airing_episode")
    streaming_eps = anime.get("streaming_episodes") or []

    # Determine released/known count
    known_count = total or 0
    if not known_count and next_ep and next_ep.get("episode"):
        known_count = max(1, next_ep["episode"] - 1)
    if not known_count and streaming_eps:
        known_count = len(streaming_eps)
    if not known_count:
        known_count = 12 if anime.get("format") != "MOVIE" else 1

    # Cap generated list sensibly at 1500 so giant shows like One Piece remain instant
    display_count = min(known_count, 1500)

    # Map streamingEpisodes by parsed episode number
    stream_map: dict[int, dict[str, Any]] = {}
    for idx, se in enumerate(streaming_eps, start=1):
        ep_num = _parse_ep_number(se.get("title") or "", idx)
        # Clean title "Episode 1 - The Beginning" -> "The Beginning"
        raw_title = se.get("title") or f"Episode {ep_num}"
        cleaned_title = re.sub(r"^(?:episode|ep\.?)\s*\d+\s*[-:–—]?\s*", "", raw_title, flags=re.IGNORECASE).strip()
        raw_url = se.get("url")
        if raw_url and raw_url.startswith("http://"):
            raw_url = "https://" + raw_url[7:]
        stream_map[ep_num] = {
            "title": cleaned_title or f"Episode {ep_num}",
            "thumbnail": se.get("thumbnail"),
            "official_url": raw_url,
            "site": se.get("site"),
        }

    # Fetch Kitsu & Jikan enrichment concurrently (with short timeouts + circuit breaker)
    tasks = [_fetch_kitsu_episodes(title, total_hint=display_count)]
    if mal_id:
        tasks.append(_fetch_jikan_episodes(mal_id, max_pages=3 if display_count > 100 else 1))
    results = await asyncio.gather(*tasks, return_exceptions=True)

    kitsu_map: dict[int, dict[str, Any]] = {}
    jikan_map: dict[int, dict[str, Any]] = {}
    if results and isinstance(results[0], list):
        for ep in results[0]:
            if ep.get("number"):
                kitsu_map[int(ep["number"])] = ep
    if len(results) > 1 and isinstance(results[1], list):
        for ep in results[1]:
            if ep.get("number"):
                jikan_map[int(ep["number"])] = ep

    # Expand display_count if enrichment returned a higher episode number
    max_enriched = max(
        list(stream_map.keys()) + list(kitsu_map.keys()) + list(jikan_map.keys()) + [0]
    )
    if max_enriched > display_count:
        display_count = min(max_enriched, 1500)

    watched_map = db.get_anime_watched_episodes(anime_id)
    custom_streams = db.get_custom_streams(anime_id)
    custom_by_ep: dict[int, list[dict[str, Any]]] = {}
    for cs in custom_streams:
        custom_by_ep.setdefault(cs["episode_number"], []).append(cs)

    next_ep_num = next_ep.get("episode") if next_ep else None
    episodes: list[dict[str, Any]] = []
    for num in range(1, display_count + 1):
        se = stream_map.get(num, {})
        ke = kitsu_map.get(num, {})
        je = jikan_map.get(num, {})
        watch = watched_map.get(num, {})

        ep_title = (
            se.get("title")
            or ke.get("title")
            or je.get("title")
            or ("Full Movie" if anime.get("format") == "MOVIE" and display_count == 1 else f"Episode {num}")
        )
        aired = ke.get("aired") or je.get("aired")
        is_upcoming = bool(next_ep_num and num >= next_ep_num)

        episodes.append({
            "number": num,
            "title": ep_title,
            "synopsis": ke.get("synopsis") or "",
            "thumbnail": se.get("thumbnail") or ke.get("thumbnail") or anime.get("banner_image") or anime.get("cover_image"),
            "official_url": se.get("official_url") or je.get("url"),
            "official_site": se.get("site"),
            "aired": aired,
            "duration": ke.get("length") or anime.get("duration") or 24,
            "filler": bool(je.get("filler", False)),
            "recap": bool(je.get("recap", False)),
            "is_upcoming": is_upcoming,
            "watched": bool(watch.get("completed", False)),
            "position_seconds": float(watch.get("position_seconds", 0.0)),
            "duration_seconds": float(watch.get("duration_seconds", 0.0)),
            "custom_sources": custom_by_ep.get(num, []),
        })

    return episodes
