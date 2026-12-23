# AnimePortal

A futuristic anime discovery, episode tracking, and watch theater web application built with **FastAPI + SQLite** and a custom **Obsidian Cyber-Luxury** frontend.

## Quick Start

1. Double-click **`start.bat`** (Windows), or run:
   ```bash
   python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
   ```
2. Open **`http://127.0.0.1:8000`** in your browser.

## APIs & Backend (No API Key Required)

- **AniList GraphQL API** (primary) — 20,000+ anime titles with high-res covers & banners, genres, tags, years, seasons, formats, statuses, scores, studios, characters/voice actors, relations, recommendations, airing schedule, official trailers, and official streaming episode links.
- **Kitsu Edge API** (enrichment) — Episode titles, synopses, thumbnails, and air dates (used automatically for shows like *One Piece* with 1,000+ episodes).
- **Jikan v4 / MyAnimeList** (optional enrichment with automatic circuit breaker) — Automatically skipped if unreachable on your network so the UI stays fast.
- **SQLite (`data/animeportal.db`)** — Caches API responses for instant navigation and persists your **Vault** (watchlist, favorites, ratings, notes), **watch history / episode progress**, and **custom stream sources**.
- Optional keys can be added in `.env` (see `.env.example` for `TMDB_API_KEY` and `YOUTUBE_API_KEY`).

## Watch Modes

In the **Quantum Theater** episode player:
- **Official Streaming Links** — Launches licensed episodes directly on official platforms (e.g., Crunchyroll, Netflix, HIDIVE, YouTube, Muse Asia) returned by AniList.
- **Official Trailer / PV** — Plays embedded official YouTube/Dailymotion trailers directly inside the theater.
- **Attach Stream URL** — Save any legal `.mp4`, `.webm`, `.m3u8` (HLS), or YouTube URL to a specific episode (persisted in SQLite).
- **Local Video Player** — Play local video files from your device with ambient cinema lighting, lights-off mode, auto-next, and automatic progress tracking.

## Keyboard Shortcuts

- `/` — Focus quick search
- `Esc` — Close modal / search dropdown
- `Shift + H` — Home
- `Shift + D` — Discover & Filters
- `Shift + V` — My Vault
