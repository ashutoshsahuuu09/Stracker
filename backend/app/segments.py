from collections import defaultdict

from fastapi import HTTPException

from .models import AIQuiz, QuizAttempt, Video, VideoSegment, WatchedRange


def reconcile_lessons(previous: list[dict], videos: list[Video]) -> None:
    """Allow edits and complete partitions of existing lessons, preserving saved work."""
    old_by_id = {video["id"]: video for video in previous}
    splits: dict[str, list[Video]] = defaultdict(list)
    for video in videos:
        old = old_by_id.get(video.id)
        if old and "segment" not in video.model_fields_set and old.get("segment"):
            video.segment = VideoSegment.model_validate(old["segment"])
        segment = video.segment.model_dump() if video.segment else None
        if old and old["youtube_id"] == video.youtube_id and old["duration_seconds"] == video.duration_seconds and old.get("segment") == segment:
            preserve_lesson(video, old)
        elif video.segment and video.segment.source_lesson_id in old_by_id:
            source_id = video.segment.source_lesson_id
            if old and video.id != source_id:
                raise HTTPException(422, "A split cannot replace another existing lesson.")
            splits[source_id].append(video)
        else:
            raise HTTPException(422, "Reorder, group, remove, or split existing lessons. Import new videos as a new course.")

    for source_id, parts in splits.items():
        source = old_by_id[source_id]
        original = source.get("segment") or {}
        start = original.get("start_seconds", 0)
        end = original.get("end_seconds", source["duration_seconds"])
        duration = original.get("source_duration_seconds", source["duration_seconds"])
        parts.sort(key=lambda video: video.segment.start_seconds)
        if not 2 <= len(parts) <= 100 or parts[0].id != source_id:
            raise HTTPException(422, "A split needs 2–100 parts and must retain the original lesson ID on the first part.")
        cursor = start
        for index, part in enumerate(parts):
            segment = part.segment
            if part.youtube_id != source["youtube_id"] or segment.source_duration_seconds != duration or segment.start_seconds != cursor or segment.end_seconds > end:
                raise HTTPException(422, "Split lessons must cover the original lesson without gaps, overlaps, or a different video.")
            offset = segment.start_seconds - start
            ranges = []
            for interval in source.get("watched_ranges", []):
                left = max(interval["start"], offset)
                right = min(interval["end"], offset + part.duration_seconds)
                if right > left:
                    ranges.append({"start": left - offset, "end": right - offset})
            inherited = {
                **source,
                "actual_seconds": source.get("actual_seconds", 0) * part.duration_seconds / source["duration_seconds"],
                "watched_ranges": ranges,
                "notes": source.get("notes", "") if index == 0 else "",
                "challenges": source.get("challenges", "") if index == 0 else "",
                "quiz_attempt": source.get("quiz_attempt") if index == 0 else None,
                "generated_quiz": source.get("generated_quiz") if index == 0 else None,
            }
            preserve_lesson(part, inherited)
            cursor = segment.end_seconds
        if cursor != end:
            raise HTTPException(422, "Split lessons must include the full original lesson.")


def preserve_lesson(video: Video, old: dict) -> None:
    if "generated_quiz" not in video.model_fields_set and old.get("generated_quiz") is not None:
        video.generated_quiz = AIQuiz.model_validate(old["generated_quiz"])
    if "quiz_attempt" not in video.model_fields_set and old.get("quiz_attempt") is not None:
        video.quiz_attempt = QuizAttempt.model_validate(old["quiz_attempt"])
    for field in ("progress", "actual_seconds", "watched_ranges", "notes", "challenges"):
        value = old.get(field, getattr(video, field))
        if field == "watched_ranges":
            value = [WatchedRange.model_validate(interval) for interval in value]
        setattr(video, field, value)
    if video.manual_completed is None:
        video.manual_completed = old.get("manual_completed")
    if video.manual_completed is not None:
        video.progress = 100 if video.manual_completed else 0
