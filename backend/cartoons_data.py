"""Curated catalog of official, free, oEmbed-verified YouTube cartoon series.

All video IDs in this module were verified via YouTube oEmbed from their official
rights-holder channels or Creative Commons (Blender Studio) releases, and play
directly inside AnimePortal via privacy-enhanced youtube-nocookie.com embeds.
"""

from typing import Any, Optional

from . import database as db


def _ep(num: int, title: str, yt_id: str, duration: str = "HD") -> dict[str, Any]:
    return {
        "number": num,
        "title": title,
        "youtube_id": yt_id,
        "thumbnail": f"https://i.ytimg.com/vi/{yt_id}/hqdefault.jpg",
        "duration_label": duration,
        "embed_url": f"https://www.youtube-nocookie.com/embed/{yt_id}?autoplay=1&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3",
    }


CARTOONS: list[dict[str, Any]] = [
    {
        "slug": "oggy-and-the-cockroaches",
        "storage_id": -1001,
        "title": "Oggy and the Cockroaches",
        "studio": "Xilam Animation",
        "channel": "OGGY Official",
        "year": 1998,
        "rating": 86,
        "accent_color": "#22d3ee",
        "genres": ["Comedy", "Slapstick", "Family"],
        "badge": "OFFICIAL HD",
        "description": "Oggy, a lazy blue cat, just wants to relax and watch TV — until three mischievous cockroaches, Joey, Dee Dee, and Marky, turn every ordinary day into hilarious chaos. Full official HD episode collections playing directly inside AnimePortal.",
        "cover_image": "https://i.ytimg.com/vi/5AkKlSLaAyU/hqdefault.jpg",
        "banner_image": "https://i.ytimg.com/vi/uWS9syZAsho/maxresdefault.jpg",
        "episodes": [
            _ep(1, "The Cockroaches Chill Out!", "5AkKlSLaAyU"),
            _ep(2, "Party at Oggy's!", "uWS9syZAsho"),
            _ep(3, "MytholOggy", "7LyYz0h0AbU"),
            _ep(4, "The Roaches' Trap!", "nwfBgq3mquM"),
            _ep(5, "Oggy and the Mermaid!", "1CpSMSbyzLQ"),
            _ep(6, "Welcome to the Jungle!", "EIcduAuKrCU"),
            _ep(7, "Get Out of My Fridge!", "sbDmK05StWw"),
            _ep(8, "Oggy's Field Trip!", "5uGjqdgEyrU"),
            _ep(9, "Is It Alive?", "nksAlGC_yBM"),
            _ep(10, "All Hands on Deck!", "qxWdoSvdato"),
            _ep(11, "Can They Handle the Job?", "_sig0hTB4zY"),
            _ep(12, "What Could Go Wrong?", "ytyh0b1pFuE"),
        ],
    },
    {
        "slug": "mr-bean-animated",
        "storage_id": -1002,
        "title": "Mr. Bean: The Animated Series",
        "studio": "Tiger Aspect Productions",
        "channel": "Mr Bean Official",
        "year": 2002,
        "rating": 88,
        "accent_color": "#f5c451",
        "genres": ["Comedy", "Slice of Life", "Family"],
        "badge": "SEASONS 1–4",
        "description": "Rowan Atkinson's iconic, wonderfully absurd Mr. Bean returns in animated form alongside Teddy, Mrs. Wicket, and Scrapper. Watch full official episodes from Seasons 1, 2, and 4 directly inside AnimePortal.",
        "cover_image": "https://i.ytimg.com/vi/6qD6-zSsmy8/hqdefault.jpg",
        "banner_image": "https://i.ytimg.com/vi/YjvEaquQ_9E/maxresdefault.jpg",
        "episodes": [
            _ep(1, "Scientist Bean! (Season 1)", "6qD6-zSsmy8"),
            _ep(2, "Mr Bean Is Homeless! (Season 1)", "aryCScSrDa0"),
            _ep(3, "Green Bean (Season 2 Ep 5)", "BgQGaI5-0jA"),
            _ep(4, "Mr Bean Gets Stuck Inside a Bank Vault! (Season 2)", "PQ9pkVymjUE"),
            _ep(5, "Bean and Bear Sort His Errands Out!", "vx-h5MnJ2ys"),
            _ep(6, "The Hospital Isn't As Nice As It Seems...", "IQzDaJfnCvQ"),
            _ep(7, "Mr Bean Opens His Own Hotel (Season 4)", "byQQuOV3X-Y"),
            _ep(8, "Train Trouble (Season 4 Ep 35)", "OTT2XxDbWic"),
            _ep(9, "Mr Bean's Drone Rescue Mission! (Season 4 4K)", "YjvEaquQ_9E"),
        ],
    },
    {
        "slug": "shaun-the-sheep",
        "storage_id": -1003,
        "title": "Shaun the Sheep",
        "studio": "Aardman Animations",
        "channel": "Shaun the Sheep Official",
        "year": 2007,
        "rating": 90,
        "accent_color": "#34d399",
        "genres": ["Comedy", "Adventure", "Stop-Motion"],
        "badge": "1-HR FULL EPS",
        "description": "From the Academy Award-winning creators at Aardman, clever sheep Shaun leads the flock on wildly inventive barnyard capers right under the oblivious Farmer's nose. Packed with official 1-hour HD episode compilations.",
        "cover_image": "https://i.ytimg.com/vi/C0x-tkF5wyA/hqdefault.jpg",
        "banner_image": "https://i.ytimg.com/vi/_dRws7mGAKY/maxresdefault.jpg",
        "episodes": [
            _ep(1, "Shaun The Spy [1 Hour]", "C0x-tkF5wyA", "1h"),
            _ep(2, "Run Pup Run!", "GoLuLnQsWbE"),
            _ep(3, "Don't Step on The Farmer", "Mmil5H76lJQ"),
            _ep(4, "Mission Sheep", "_dRws7mGAKY"),
            _ep(5, "Super Hero Cat Fails! [1 Hour]", "c54hu3wgCvU", "1h"),
            _ep(6, "It's Hammer Time! [1 Hour]", "eTdM0oGQKdA", "1h"),
            _ep(7, "Noise Complaint [1 Hour]", "iXGKMprSQNM", "1h"),
            _ep(8, "Ice Cream Snack", "nOLjiWg0Yd0"),
            _ep(9, "Barn Under Lockdown! [1 Hour]", "rYZ08qJtb0w", "1h"),
            _ep(10, "Working Out on the Farm [1 Hour]", "rzlhOYkYrTo", "1h"),
            _ep(11, "Bitzer The Dog Investigates", "95Z6Ttoc-vw"),
            _ep(12, "The Chicken [1 Hour]", "ZuRE2-Gz-PM", "1h"),
        ],
    },
    {
        "slug": "pink-panther",
        "storage_id": -1004,
        "title": "The Pink Panther",
        "studio": "DePatie–Freleng / MGM",
        "channel": "Official Pink Panther",
        "year": 1964,
        "rating": 89,
        "accent_color": "#f472b6",
        "genres": ["Classic", "Comedy", "Slapstick"],
        "badge": "CLASSIC COLLECTION",
        "description": "Cool, smooth, and effortlessly clever, the Pink Panther turns everyday situations into timeless silent comedy backed by Henry Mancini's legendary jazz theme. Stream official episode compilations right inside the portal.",
        "cover_image": "https://i.ytimg.com/vi/ABJO1FyayUg/hqdefault.jpg",
        "banner_image": "https://i.ytimg.com/vi/oMRbeoeVFg4/maxresdefault.jpg",
        "episodes": [
            _ep(1, "Cold Weather Pinktivities", "ABJO1FyayUg"),
            _ep(2, "Pink's Snow Day", "gtwVqFXWxuU"),
            _ep(3, "Pink Fairy Tails", "oMRbeoeVFg4"),
            _ep(4, "Pink's Catnap", "YRkT4U0s71M"),
            _ep(5, "The Pink Whisperer", "Ffs_eaN1-Co"),
            _ep(6, "Pink's Sick Day Off", "Y2lbzpU1zW4"),
            _ep(7, "Pinktastic Adventures of Pinky", "r1qYiYS1nWM"),
            _ep(8, "Pink Harvest", "eWFNDZ5-_u8"),
            _ep(9, "Breezy Pink Weather", "T2K3qP_BApY"),
            _ep(10, "Strange Encounters of the Pink Kind", "w5dT1AXD4Bg"),
            _ep(11, "Pinky's Magical and Mythical Creatures", "LtJ189waEus"),
            _ep(12, "Stone-Age Pink", "oFTVAxB-M_k"),
        ],
    },
    {
        "slug": "zig-and-sharko",
        "storage_id": -1005,
        "title": "Zig & Sharko",
        "studio": "Xilam Animation",
        "channel": "Zig & Sharko Official",
        "year": 2010,
        "rating": 83,
        "accent_color": "#38bdf8",
        "genres": ["Comedy", "Adventure", "Slapstick"],
        "badge": "SEASON 4 HD",
        "description": "On a sunny tropical island, hungry hyena Zig plots endlessly to catch Marina the mermaid — while Sharko, her super-protective shark bodyguard, sends every wild scheme flying straight back at him.",
        "cover_image": "https://i.ytimg.com/vi/XvhPdKkF5ZI/hqdefault.jpg",
        "banner_image": "https://i.ytimg.com/vi/0u6BaAMZ6d8/maxresdefault.jpg",
        "episodes": [
            _ep(1, "Where's the Mermaid? (Season 4)", "XvhPdKkF5ZI"),
            _ep(2, "Professor Bernie! (Season 4)", "0u6BaAMZ6d8"),
            _ep(3, "Super Babysitters! (Season 4)", "MtbEm4S1Pdg"),
            _ep(4, "Nobody Beats Marina!", "eojjiqZLYHs"),
            _ep(5, "Warning It Stinks!", "W4Ir-Di9dNs"),
            _ep(6, "Who Has the Best Cap? (Season 4)", "5Yp14bleQaU"),
            _ep(7, "Sharko's Karate Training! (Season 4)", "r0BIMprIV-0"),
        ],
    },
    {
        "slug": "popeye-and-friends",
        "storage_id": -1006,
        "title": "Popeye and Friends",
        "studio": "King Features / Fleischer",
        "channel": "Popeye And Friends Official",
        "year": 1960,
        "rating": 84,
        "accent_color": "#fb7185",
        "genres": ["Classic", "Action", "Comedy"],
        "badge": "RETRO ADVENTURES",
        "description": "Grab a can of spinach! Sail with Popeye, Olive Oyl, Wimpy, and Bluto across wild escapades featuring giant apes, dragons, dinosaurs, spacemen, and classic Saturday morning cartoon energy.",
        "cover_image": "https://i.ytimg.com/vi/QIdadwinavQ/hqdefault.jpg",
        "banner_image": "https://i.ytimg.com/vi/A85a9gjEyAQ/maxresdefault.jpg",
        "episodes": [
            _ep(1, "Avalanches, Giant Apes, and Spinach Power!", "QIdadwinavQ"),
            _ep(2, "Dracula, Dinosaurs, and Diamonds", "A85a9gjEyAQ"),
            _ep(3, "Castaways, Circus Act & Castle Treasures", "Ffd9f-q32s0"),
            _ep(4, "Cavemen, Spacemen, and Spinach Power!", "ZRcVchTjiMg"),
            _ep(5, "Genies, Mermaids, and Spinach Power!", "QHuA9OgmWQk"),
            _ep(6, "Wonderland, Mummies, and Spinach Power!", "ZZ-2F_ZmFoc"),
            _ep(7, "Steeplechase, Sahara & Spinach Bowl Showdowns", "VCsOTNzUZeQ"),
            _ep(8, "Pearls, Pizza, and Prehistoric Showdowns", "EbK14rzHuE0"),
            _ep(9, "Dragons, Diamonds, and Disco", "waORnTqQhC0"),
            _ep(10, "Bigfoot, Kangaroos, and Spinach Power!", "VOmLu_j7V6w"),
            _ep(11, "Treasure, Ghosts, and Spinach Power!", "xOYfio9oAl4"),
            _ep(12, "Sea Hags, Seals, and Speedy Chases", "Tcm2PfOzS5g"),
        ],
    },
    {
        "slug": "masha-and-the-bear",
        "storage_id": -1007,
        "title": "Masha and the Bear",
        "studio": "Animaccord",
        "channel": "Masha and The Bear Official",
        "year": 2009,
        "rating": 85,
        "accent_color": "#c084fc",
        "genres": ["Family", "Comedy", "Adventure"],
        "badge": "HD COLLECTIONS",
        "description": "Energetic little Masha and her patient retired-circus-performer Bear turn a cozy forest cabin into a playground of heartwarming antics, musical episodes, and winter adventures.",
        "cover_image": "https://i.ytimg.com/vi/dK6vbAGFakU/hqdefault.jpg",
        "banner_image": "https://i.ytimg.com/vi/8NBTCE5X_w8/maxresdefault.jpg",
        "episodes": [
            _ep(1, "Have You Seen My Elf on the Shelf?", "8NBTCE5X_w8"),
            _ep(2, "Danger! Thin Ice!", "dK6vbAGFakU"),
            _ep(3, "The Sound of Music Collection", "AlPXF1wspko"),
            _ep(4, "Why Santa Needs a Little Helper?", "pUclzbf2Kl4"),
            _ep(5, "1, 2, 3! Light The Christmas Tree", "3fYoxo-OOH4"),
            _ep(6, "The Sound of Music (Episode 145)", "Pyl-WkLa7Ng"),
            _ep(7, "Kids Explain: Who Is Tooth Fairy?", "Bzdr2Zw8ef0"),
            _ep(8, "The Floor is Ice! Winter Games", "XEvnL6VOzKY"),
            _ep(9, "Special Holiday Recipes from Masha", "s80Vvrx13Pg"),
            _ep(10, "Masha Reacts: Adults Pranking Kids?", "Tm42lrn2a1E"),
            _ep(11, "Baking Weather", "1i0uSPNwBIY"),
        ],
    },
    {
        "slug": "blender-open-movies",
        "storage_id": -1008,
        "title": "Blender Studio Open Anthology",
        "studio": "Blender Studio",
        "channel": "Blender Official (CC-BY)",
        "year": 2008,
        "rating": 92,
        "accent_color": "#7c5cff",
        "genres": ["Action", "Sci-Fi", "Fantasy", "Adventure"],
        "badge": "4K OPEN SOURCE",
        "description": "A breathtaking Creative Commons animated anthology from Blender Studio featuring 4K 60fps comedy, dark fantasy, cyberpunk sci-fi, and spy-thriller short films — completely free and open to watch anywhere.",
        "cover_image": "https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg",
        "banner_image": "https://i.ytimg.com/vi/UXqq0ZvbOnk/maxresdefault.jpg",
        "episodes": [
            _ep(1, "Big Buck Bunny (4K 60fps)", "aqz-KE-bpKQ", "10m"),
            _ep(2, "Sintel — Fantasy Short Film", "eRsGyueVLvQ", "15m"),
            _ep(3, "Tears of Steel — Sci-Fi VFX Film", "R6MlUcmOul8", "12m"),
            _ep(4, "Sprite Fright — Horror Comedy", "_cMxraX_5RE", "11m"),
            _ep(5, "Spring — Poetic Fantasy", "WhWc3b3KhnY", "8m"),
            _ep(6, "CHARGE — Cyberpunk Action", "UXqq0ZvbOnk", "4m"),
            _ep(7, "Agent 327: Operation Barbershop", "mN0zPOpADL4", "4m"),
            _ep(8, "Caminandes 2: Gran Dillama", "Z4C82eyhwgU", "3m"),
            _ep(9, "Caminandes 3: Llamigos", "SkVqJ1SGeL0", "3m"),
        ],
    },
]


def _summary(c: dict[str, Any]) -> dict[str, Any]:
    watched_map = db.get_anime_watched_episodes(c["storage_id"])
    watched_count = sum(1 for v in watched_map.values() if v.get("completed"))
    return {
        "slug": c["slug"],
        "storage_id": c["storage_id"],
        "title": c["title"],
        "studio": c["studio"],
        "channel": c["channel"],
        "year": c["year"],
        "rating": c["rating"],
        "accent_color": c["accent_color"],
        "genres": c["genres"],
        "badge": c["badge"],
        "description": c["description"],
        "cover_image": c["cover_image"],
        "banner_image": c["banner_image"],
        "episode_count": len(c["episodes"]),
        "watched_count": watched_count,
    }


def list_cartoons(
    search: Optional[str] = None,
    genre: Optional[str] = None,
    sort: str = "rating",
) -> dict[str, Any]:
    items = [_summary(c) for c in CARTOONS]
    all_genres = sorted({g for c in CARTOONS for g in c["genres"]})

    if search and search.strip():
        q = search.strip().lower()
        items = [
            x for x in items
            if q in x["title"].lower()
            or q in x["description"].lower()
            or q in x["studio"].lower()
            or any(q in g.lower() for g in x["genres"])
        ]
    if genre and genre != "ALL":
        items = [x for x in items if genre in x["genres"]]

    if sort == "year_desc":
        items.sort(key=lambda x: x["year"], reverse=True)
    elif sort == "year_asc":
        items.sort(key=lambda x: x["year"])
    elif sort == "episodes":
        items.sort(key=lambda x: x["episode_count"], reverse=True)
    elif sort == "title":
        items.sort(key=lambda x: x["title"])
    else:
        items.sort(key=lambda x: x["rating"], reverse=True)

    total_eps = sum(len(c["episodes"]) for c in CARTOONS)
    return {"items": items, "genres": all_genres, "total_series": len(CARTOONS), "total_episodes": total_eps}


def get_cartoon_detail(slug: str) -> Optional[dict[str, Any]]:
    c = next((x for x in CARTOONS if x["slug"] == slug), None)
    if not c:
        return None
    watched_map = db.get_anime_watched_episodes(c["storage_id"])
    eps = []
    for ep in c["episodes"]:
        w = watched_map.get(ep["number"], {})
        eps.append({**ep, "watched": bool(w.get("completed", False))})
    out = _summary(c)
    out["episodes"] = eps
    return out


def toggle_cartoon_episode(slug: str, episode_number: int, completed: bool) -> Optional[dict[str, Any]]:
    c = next((x for x in CARTOONS if x["slug"] == slug), None)
    if not c:
        return None
    ep = next((e for e in c["episodes"] if e["number"] == episode_number), None)
    if not ep:
        return None
    return db.toggle_episode_watched(
        anime_id=c["storage_id"],
        episode_number=episode_number,
        completed=completed,
        meta={
            "episode_title": ep["title"],
            "title": c["title"],
            "cover_image": c["cover_image"],
            "banner_image": c["banner_image"],
            "accent_color": c["accent_color"],
            "total_episodes": len(c["episodes"]),
        },
    )
