import httpx
import pytest
from fastapi import HTTPException

from app.youtube import YouTubeService, duration_seconds, parse_link


def video(identifier, *, duration="PT1H2M3S", **status):
    return {"id": identifier, "snippet": {"title": f"Lesson {identifier}", "channelTitle": "Teacher", "liveBroadcastContent": "none"},
            "contentDetails": {"duration": duration}, "status": {"embeddable": True, **status}}


@pytest.mark.parametrize("url,expected", [
    ("https://www.youtube.com/watch?v=abcdefghijk", ("video", "abcdefghijk")),
    ("https://youtu.be/abcdefghijk?t=42", ("video", "abcdefghijk")),
    ("https://m.youtube.com/shorts/abcdefghijk", ("video", "abcdefghijk")),
    ("https://www.youtube.com/embed/abcdefghijk", ("video", "abcdefghijk")),
    ("https://www.youtube.com/playlist?list=PL1234567890", ("playlist", "PL1234567890")),
    ("https://www.youtube.com/watch?v=abcdefghijk&list=PL1234567890", ("playlist", "PL1234567890")),
])
def test_supported_links(url, expected):
    assert parse_link(url) == expected


@pytest.mark.parametrize("url", [
    "https://youtube.com.attacker.example/watch?v=abcdefghijk", "file:///tmp/video",
    "https://youtube.com@attacker.example/watch?v=abcdefghijk", "https://youtube.com/watch?v=bad",
    "https://example.com/watch?v=abcdefghijk", "javascript:alert(1)",
])
def test_invalid_links(url):
    with pytest.raises(HTTPException) as error:
        parse_link(url)
    assert error.value.status_code == 422


@pytest.mark.parametrize("value,expected", [("PT1H2M3S", 3723), ("P1DT2H", 93600), ("PT45S", 45), ("PT0S", 0), ("bad", 0)])
def test_duration(value, expected):
    assert duration_seconds(value) == expected


def test_pagination_batching_order_and_unavailable_videos():
    ids = [f"v{i:010d}" for i in range(53)]
    calls = []

    def handler(request):
        resource = request.url.path.split("/")[-1]
        params = request.url.params
        calls.append((resource, dict(params)))
        if resource == "playlists":
            return httpx.Response(200, json={"items": [{"snippet": {"title": "A big course"}}]})
        if resource == "playlistItems":
            selection = ids[50:] if params.get("pageToken") else ids[:50]
            payload = {"items": [{"snippet": {"title": f"Lesson {v}"}, "contentDetails": {"videoId": v}} for v in selection]}
            if not params.get("pageToken"):
                payload["nextPageToken"] = "next-page"
            return httpx.Response(200, json=payload)
        selection = params["id"].split(",")
        # Reverse provider order and omit two inaccessible videos.
        return httpx.Response(200, json={"items": [video(v) for v in reversed(selection) if v not in {ids[1], ids[51]}]})

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        result = YouTubeService("server-only-key", client).import_urls(["https://youtube.com/playlist?list=PL1234567890"])
    assert result.title == "A big course"
    assert len(result.videos) == 51
    assert [v.youtube_id for v in result.videos] == [v for v in ids if v not in {ids[1], ids[51]}]
    assert [v.order for v in result.videos] == list(range(51))
    assert len(result.warnings) == 2
    assert len([c for c in calls if c[0] == "playlistItems"]) == 2
    assert all(len(c[1]["id"].split(",")) <= 50 for c in calls if c[0] == "videos")
    assert "server-only-key" not in result.model_dump_json()


def test_duplicates_and_unembeddable_videos_are_reported():
    def handler(_request):
        return httpx.Response(200, json={"items": [video("abcdefghijk"), video("lmnopqrstuv", embeddable=False)]})

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        result = YouTubeService("key", client).import_urls([
            "https://youtu.be/abcdefghijk", "https://youtu.be/abcdefghijk", "https://youtu.be/lmnopqrstuv",
        ])
    assert len(result.videos) == 1
    assert len(result.warnings) == 2
    assert "Duplicate" in result.warnings[0].reason
    assert "embedded" in result.warnings[1].reason


def test_mixed_playlist_and_video_links_fail_before_network():
    with httpx.Client() as client:
        with pytest.raises(HTTPException) as error:
            YouTubeService("key", client).import_urls(["https://youtu.be/abcdefghijk", "https://youtube.com/playlist?list=PL1234567890"])
    assert error.value.status_code == 422


def test_quota_errors_do_not_leak_keys():
    with httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(403, json={"error": "secret-server-key"}))) as client:
        with pytest.raises(HTTPException) as error:
            YouTubeService("secret-server-key", client).import_urls(["https://youtu.be/abcdefghijk"])
    assert error.value.status_code == 503
    assert "secret-server-key" not in error.value.detail


def test_all_unavailable_returns_notices_and_no_lessons():
    with httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(200, json={"items": []}))) as client:
        result = YouTubeService("key", client).import_urls(["https://youtu.be/abcdefghijk"])
    assert result.videos == []
    assert len(result.warnings) == 1


def test_missing_key_has_clear_setup_message():
    with httpx.Client() as client:
        with pytest.raises(HTTPException) as error:
            YouTubeService("", client).import_urls(["https://youtu.be/abcdefghijk"])
    assert error.value.status_code == 503
    assert "backend/.env" in error.value.detail
