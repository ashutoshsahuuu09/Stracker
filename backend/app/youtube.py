import re
from urllib.parse import parse_qs, urlparse

import httpx
from fastapi import HTTPException

from .models import ImportResult, ImportWarning, Video

VIDEO_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
PLAYLIST_ID = re.compile(r"^[A-Za-z0-9_-]{10,150}$")
DURATION = re.compile(r"^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$")


def duration_seconds(value: str) -> int:
    match = DURATION.fullmatch(value)
    if not match:
        return 0
    days, hours, minutes, seconds = (float(x or 0) for x in match.groups())
    return int(days * 86400 + hours * 3600 + minutes * 60 + seconds)


def parse_link(value: str) -> tuple[str, str]:
    parsed = urlparse(value)
    if parsed.scheme not in {"https", "http"} or parsed.username or parsed.password:
        raise HTTPException(422, "Use a full YouTube URL beginning with https://.")
    host = (parsed.hostname or "").lower()
    if host not in {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be"}:
        raise HTTPException(422, "Only youtube.com and youtu.be links are supported.")
    query = parse_qs(parsed.query)
    # A watch URL with a list parameter intentionally imports that playlist.
    if "list" in query:
        playlist = query["list"][0]
        if not PLAYLIST_ID.fullmatch(playlist):
            raise HTTPException(422, "That playlist ID does not look valid.")
        return "playlist", playlist
    path = parsed.path.strip("/").split("/")
    video = ""
    if host in {"youtu.be", "www.youtu.be"} and len(path) == 1:
        video = path[0]
    elif path == ["watch"]:
        video = query.get("v", [""])[0]
    elif len(path) == 2 and path[0] in {"shorts", "embed", "live"}:
        video = path[1]
    if not VIDEO_ID.fullmatch(video):
        raise HTTPException(422, "That link is missing a valid YouTube video or playlist ID.")
    return "video", video


class YouTubeService:
    def __init__(self, key: str, client: httpx.Client, max_videos: int = 2000):
        self.key = key
        self.client = client
        self.max_videos = max_videos

    def get(self, resource: str, **params) -> dict:
        try:
            response = self.client.get(
                f"https://www.googleapis.com/youtube/v3/{resource}",
                params={**params, "key": self.key},
            )
        except httpx.TimeoutException:
            raise HTTPException(504, "YouTube took too long to respond. Please try again.") from None
        except httpx.HTTPError:
            raise HTTPException(502, "Could not reach YouTube. Please try again shortly.") from None
        if response.status_code != 200:
            # Do not expose upstream URLs, API keys, or raw error payloads.
            if response.status_code == 404:
                raise HTTPException(422, "Playlist not found or not publicly accessible.")
            if response.status_code in {403, 429}:
                raise HTTPException(503, "YouTube access is unavailable. Check the server API key, API restrictions, and quota.")
            raise HTTPException(502, "YouTube could not complete the import. Check the link or try again later.")
        try:
            return response.json()
        except ValueError:
            raise HTTPException(502, "YouTube returned an unreadable response. Please try again.") from None

    def import_urls(self, urls: list[str]) -> ImportResult:
        parsed = [parse_link(url) for url in urls]
        playlists = [identifier for kind, identifier in parsed if kind == "playlist"]
        if playlists and len(parsed) != 1:
            raise HTTPException(422, "Import one playlist OR several video links. Remove list= from video links to import individual videos.")
        if not self.key:
            raise HTTPException(503, "Live imports need a YouTube Data API key in backend/.env. The demo is available without a key.")
        warnings: list[ImportWarning] = []
        ordered: list[tuple[str, str]] = []
        title = "My learning journey"
        if playlists:
            metadata = self.get("playlists", part="snippet", id=playlists[0])
            if not metadata.get("items"):
                raise HTTPException(422, "Playlist not found or not publicly accessible.")
            title = metadata["items"][0]["snippet"]["title"]
            token = None
            visited_tokens: set[str] = set()
            while True:
                params = {"part": "snippet,contentDetails", "playlistId": playlists[0], "maxResults": 50}
                if token:
                    params["pageToken"] = token
                page = self.get("playlistItems", **params)
                for item in page.get("items", []):
                    snippet = item.get("snippet", {})
                    video_id = item.get("contentDetails", {}).get("videoId") or snippet.get("resourceId", {}).get("videoId", "")
                    ordered.append((video_id, snippet.get("title", "Unavailable video")))
                if len(ordered) > self.max_videos:
                    raise HTTPException(422, f"This playlist exceeds the {self.max_videos}-video import limit. Import a smaller playlist.")
                token = page.get("nextPageToken")
                if not token:
                    break
                if token in visited_tokens:
                    raise HTTPException(502, "YouTube repeated a playlist page. Please retry the import.")
                visited_tokens.add(token)
        else:
            seen: set[str] = set()
            for _, identifier in parsed:
                if identifier in seen:
                    warnings.append(ImportWarning(video_id=identifier, title=identifier, reason="Duplicate video link skipped."))
                    continue
                seen.add(identifier)
                ordered.append((identifier, identifier))

        # videos.list returns only accessible videos and not necessarily in input
        # order. Join by YouTube ID, then walk the original playlist order.
        ids = list(dict.fromkeys(identifier for identifier, _ in ordered if VIDEO_ID.fullmatch(identifier)))
        details: dict[str, dict] = {}
        for start in range(0, len(ids), 50):
            result = self.get("videos", part="snippet,contentDetails,status", id=",".join(ids[start:start + 50]))
            details.update({item["id"]: item for item in result.get("items", [])})
        videos: list[Video] = []
        for identifier, fallback_title in ordered:
            item = details.get(identifier)
            reason = None
            if not item or item.get("status", {}).get("privacyStatus") == "private":
                reason = "Private, deleted, or otherwise unavailable on YouTube."
            elif not item.get("status", {}).get("embeddable", True):
                reason = "The owner has disabled embedded playback."
            elif item.get("snippet", {}).get("liveBroadcastContent", "none") != "none":
                reason = "Live or upcoming videos cannot be scheduled until they finish."
            elif duration_seconds(item.get("contentDetails", {}).get("duration", "")) <= 0:
                reason = "A usable video duration is not available yet."
            if reason:
                warnings.append(ImportWarning(video_id=identifier or None, title=fallback_title, reason=reason))
                continue
            snippet = item["snippet"]
            thumbnail = snippet.get("thumbnails", {}).get("medium", snippet.get("thumbnails", {}).get("default", {})).get("url", "")
            videos.append(Video(
                youtube_id=identifier, title=snippet["title"][:200], thumbnail=thumbnail,
                channel=snippet.get("channelTitle", "")[:200],
                duration_seconds=duration_seconds(item["contentDetails"]["duration"]), order=len(videos),
            ))
        if not playlists and videos:
            title = videos[0].title if len(videos) == 1 else "My learning journey"
        return ImportResult(title=title[:200], videos=videos, warnings=warnings, source_urls=urls)
