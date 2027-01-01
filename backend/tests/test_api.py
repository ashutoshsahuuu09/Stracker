import mongomock
import pytest
from datetime import timedelta
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import COOKIE_NAME, create_app
from app.models import AIQuiz, utcnow


@pytest.fixture
def client():
    database = mongomock.MongoClient(tz_aware=True).studytrack_test
    app = create_app(Settings(jwt_secret="test-only-" + "x" * 48, _env_file=None), database=database)
    with TestClient(app) as session:
        yield session


def register(client, email="learner@example.com"):
    response = client.post("/api/auth/register", json={"name": "Learner", "email": email, "password": "a-strong-test-password"})
    assert response.status_code == 201
    return response


def course_payload():
    return {"title": "Learn something", "videos": [
        {"id": "lesson-1", "youtube_id": "abcdefghijk", "title": "Lesson one", "thumbnail": "",
         "duration_seconds": 600, "order": 4, "module_id": "module-1"},
        {"id": "lesson-2", "youtube_id": "lmnopqrstuv", "title": "Lesson two", "thumbnail": "",
         "duration_seconds": 300, "order": 5, "module_id": "module-1"},
    ], "modules": [{"id": "module-1", "title": "Foundations"}]}


def ai_quiz():
    return AIQuiz(id="ai-test", topic="Normalization", course_title="DBMS", lesson_title="Normalization",
                  topic_notes="1NF, 2NF, 3NF", model="test-model", generated_at=utcnow(), questions=[
                      {"prompt": f"Question {index + 1}", "options": ["A", "B", "C", "D"], "correct": 0, "explanation": "A is correct."}
                      for index in range(10)
                  ])


def test_ai_quiz_requires_auth_valid_context_and_limits_requests(client, monkeypatch):
    payload = {"course_title": "DBMS", "lesson_title": "Normalization", "topic_notes": "1NF, 2NF, 3NF"}
    assert client.post("/api/quizzes/generate", json=payload).status_code == 401
    register(client)
    calls = []
    def generate(body):
        calls.append(body)
        return ai_quiz()
    monkeypatch.setattr(client.app.state.ai_quiz, "generate", generate)
    assert client.post("/api/quizzes/generate", json={**payload, "topic_notes": "x" * 12001}).status_code == 422
    for _ in range(20):
        response = client.post("/api/quizzes/generate", json=payload)
        assert response.status_code == 200
        assert len(response.json()["questions"]) == 10
    assert calls[0].model_dump() == payload
    assert client.post("/api/quizzes/generate", json=payload).status_code == 429
    assert len(calls) == 20


def test_ai_questions_and_ten_answers_persist_with_the_lesson(client):
    register(client)
    payload = course_payload()
    payload["videos"][0]["generated_quiz"] = ai_quiz().model_dump(mode="json")
    payload["videos"][0]["quiz_attempt"] = {"quiz_id": "ai-test", "answers": [0] * 10, "submitted": True}
    response = client.post("/api/courses", json=payload)
    assert response.status_code == 201, response.text
    course = response.json()
    course["videos"].reverse()
    response = client.put(f"/api/courses/{course['id']}", json=course)
    assert response.status_code == 200
    saved = client.get(f"/api/courses/{course['id']}").json()
    assert saved["videos"][1]["generated_quiz"]["questions"] == payload["videos"][0]["generated_quiz"]["questions"]
    assert saved["videos"][1]["quiz_attempt"]["answers"] == [0] * 10
    saved["videos"][1]["quiz_attempt"]["answers"] = [0] * 6
    assert client.put(f"/api/courses/{course['id']}", json=saved).status_code == 422
    saved["videos"][1]["quiz_attempt"]["answers"] = [4] * 10
    assert client.put(f"/api/courses/{course['id']}", json=saved).status_code == 422
    saved["videos"][1]["quiz_attempt"]["answers"] = [0] * 10
    saved["videos"][1]["quiz_attempt"]["quiz_id"] = "ai-other"
    assert client.put(f"/api/courses/{course['id']}", json=saved).status_code == 422


def test_course_delete_requires_owner_and_current_revision(client):
    register(client)
    course = client.post("/api/courses", json=course_payload()).json()
    other = client.post("/api/courses", json=course_payload()).json()
    url = f"/api/courses/{course['id']}"
    assert client.delete(url).status_code == 422
    assert client.delete(f"{url}?revision=0").status_code == 422
    assert client.delete(f"{url}?revision=2").status_code == 409
    assert client.get(url).status_code == 200
    client.post("/api/auth/logout")
    assert client.delete(f"{url}?revision=1").status_code == 401
    register(client, "other@example.com")
    assert client.delete(f"{url}?revision=1").status_code == 404
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "learner@example.com", "password": "a-strong-test-password"})
    assert client.get(url).status_code == 200
    result = client.delete(f"{url}?revision=1")
    assert result.status_code == 204
    assert result.content == b""
    assert client.get(url).status_code == 404
    assert client.delete(f"{url}?revision=1").status_code == 404
    assert [item["id"] for item in client.get("/api/courses").json()] == [other["id"]]
    assert client.put(url, json=course).status_code == 404


def split_payload(course):
    from copy import deepcopy
    body = deepcopy(course)
    original = body["videos"][0]
    body["videos"] = [
        {**original, "id": original["id"] if index == 0 else f"part-{index}", "title": f"Part {index + 1}",
         "duration_seconds": end - start, "quiz_attempt": original.get("quiz_attempt") if index == 0 else None,
         "watched_ranges": [], "segment": {"source_lesson_id": original["id"], "start_seconds": start,
          "end_seconds": end, "source_duration_seconds": original["duration_seconds"]}}
        for index, (start, end) in enumerate([(0, 3600), (3600, 18000), (18000, 21601)])
    ] + body["videos"][1:]
    return body


def test_split_long_video_round_trips_and_preserves_saved_work(client):
    register(client)
    payload = course_payload()
    payload["videos"][0]["duration_seconds"] = 21601
    payload["videos"][0]["manual_completed"] = True
    course = client.post("/api/courses", json=payload).json()
    client.app.state.db.courses.update_one({"id": course["id"]}, {"$set": {
        "videos.0.notes": "Keep notes", "videos.0.challenges": "Keep questions",
        "videos.0.actual_seconds": 500, "videos.0.watched_ranges": [{"start": 3500, "end": 3700}],
    }})
    response = client.put(f"/api/courses/{course['id']}", json=split_payload(course))
    assert response.status_code == 200, response.text
    saved = response.json()
    parts = saved["videos"][:3]
    assert sum(part["duration_seconds"] for part in parts) == 21601
    assert sum(part["actual_seconds"] for part in parts) == pytest.approx(500)
    assert all(part["progress"] == 100 for part in parts)
    assert [part["notes"] for part in parts] == ["Keep notes", "", ""]
    assert parts[0]["challenges"] == "Keep questions"
    assert parts[0]["watched_ranges"] == [{"start": 3500.0, "end": 3600.0}]
    assert parts[1]["watched_ranges"] == [{"start": 0.0, "end": 100.0}]
    assert client.get(f"/api/courses/{course['id']}").json()["videos"] == saved["videos"]
    # Completion and study sheet updates operate on individual parts.
    parts[1]["manual_completed"] = False
    response = client.put(f"/api/courses/{course['id']}", json=saved)
    assert response.status_code == 200
    saved = response.json()
    assert saved["videos"][0]["progress"] == 100
    assert saved["videos"][1]["progress"] == 0
    response = client.put(f"/api/courses/{course['id']}/study-sheet", json={"revision": saved["revision"], "lessons": [
        {"id": "part-1", "notes": "Second part notes", "challenges": "", "manual_completed": False},
    ]})
    assert response.status_code == 200
    assert response.json()["videos"][1]["segment"]["start_seconds"] == 3600
    assert response.json()["videos"][1]["notes"] == "Second part notes"
    assert client.put(f"/api/courses/{course['id']}", json=split_payload(course)).status_code == 409


def test_saved_parts_can_be_split_again_and_legacy_edits_keep_timestamps(client):
    from copy import deepcopy
    register(client)
    payload = course_payload()
    payload["videos"][0]["duration_seconds"] = 21601
    # Splitting an imported course before its first save is supported too.
    course = client.post("/api/courses", json=split_payload(payload)).json()
    parent = course["videos"][1]
    children = []
    for index, (start, end) in enumerate([(3600, 9000), (9000, 18000)]):
        children.append({**deepcopy(parent), "id": parent["id"] if index == 0 else "nested-part",
                         "duration_seconds": end - start,
                         "segment": {"source_lesson_id": parent["id"], "start_seconds": start,
                                     "end_seconds": end, "source_duration_seconds": 21601}})
    course["videos"][1:2] = children
    result = client.put(f"/api/courses/{course['id']}", json=course)
    assert result.status_code == 200, result.text
    saved = result.json()
    assert sum(video["duration_seconds"] for video in saved["videos"]) == 21901
    assert saved["videos"][2]["segment"]["start_seconds"] == 9000
    del saved["videos"][2]["segment"]
    result = client.put(f"/api/courses/{course['id']}", json=saved)
    assert result.status_code == 200, result.text
    assert result.json()["videos"][2]["segment"]["start_seconds"] == 9000


@pytest.mark.parametrize("fault", ["gap", "overlap", "missing_end", "different_video", "duration", "source", "keep_original", "outside"])
def test_invalid_video_splits_are_rejected(client, fault):
    register(client)
    payload = course_payload()
    payload["videos"][0]["duration_seconds"] = 21601
    course = client.post("/api/courses", json=payload).json()
    body = split_payload(course)
    part = body["videos"][1]
    if fault in ("gap", "overlap"):
        delta = 1 if fault == "gap" else -1
        part["segment"]["start_seconds"] += delta
        part["duration_seconds"] -= delta
    elif fault == "missing_end":
        body["videos"].pop(2)
    elif fault == "different_video":
        part["youtube_id"] = "lmnopqrstuv"
    elif fault == "duration":
        part["duration_seconds"] += 1
    elif fault == "source":
        part["segment"]["source_lesson_id"] = "missing"
    elif fault == "keep_original":
        body["videos"][0]["id"] = "new-first"
        body["videos"].append(course["videos"][0])
    elif fault == "outside":
        body["videos"][2]["segment"]["end_seconds"] += 1
        body["videos"][2]["duration_seconds"] += 1
    response = client.put(f"/api/courses/{course['id']}", json=body)
    assert response.status_code == 422, response.text
    assert client.get(f"/api/courses/{course['id']}").json()["revision"] == 1


def test_quiz_answers_round_trip_and_legacy_edits(client):
    register(client)
    payload = course_payload()
    attempt = {"quiz_id": "topic-v1-git", "answers": [0, 2, 1, 0, 2, 1], "submitted": True}
    payload["videos"][0]["quiz_attempt"] = attempt
    created = client.post("/api/courses", json=payload)
    assert created.status_code == 201
    course = created.json()
    assert course["videos"][0]["quiz_attempt"] == attempt
    course["videos"].reverse()
    saved = client.put(f"/api/courses/{course['id']}", json=course)
    assert saved.status_code == 200
    course = saved.json()
    assert course["videos"][1]["quiz_attempt"] == attempt
    del course["videos"][1]["quiz_attempt"]
    saved = client.put(f"/api/courses/{course['id']}", json=course)
    assert saved.status_code == 200
    assert saved.json()["videos"][1]["quiz_attempt"] == attempt
    course = saved.json()
    course["videos"][1]["quiz_attempt"] = {"quiz_id": "recall-v1", "answers": ["My explanation"] * 6, "submitted": True}
    saved = client.put(f"/api/courses/{course['id']}", json=course)
    assert saved.status_code == 200
    assert client.get(f"/api/courses/{course['id']}").json()["videos"][1]["quiz_attempt"]["answers"] == ["My explanation"] * 6
    course = saved.json()
    course["videos"][1]["quiz_attempt"] = None
    assert client.put(f"/api/courses/{course['id']}", json=course).json()["videos"][1]["quiz_attempt"] is None


@pytest.mark.parametrize("answers,submitted", [([0] * 4, False), ([0] * 9, False), ([9] * 6, False), ([None] * 6, True), ([" "] * 6, True), (["x" * 2001] * 6, False)])
def test_invalid_quiz_answers_are_rejected(client, answers, submitted):
    register(client)
    payload = course_payload()
    payload["videos"][0]["quiz_attempt"] = {"quiz_id": "topic-v1-git", "answers": answers, "submitted": submitted}
    assert client.post("/api/courses", json=payload).status_code == 422


def test_auth_cookie_and_logout_revocation(client):
    assert client.get("/api/courses").status_code == 401
    response = register(client)
    assert "password" not in response.text
    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie
    token = client.cookies.get(COOKIE_NAME)
    assert client.get("/api/auth/me").status_code == 200
    assert client.post("/api/auth/logout").status_code == 204
    client.cookies.set(COOKIE_NAME, token, path="/api")
    assert client.get("/api/auth/me").status_code == 401


def test_login_and_duplicate_registration(client):
    register(client)
    client.post("/api/auth/logout")
    assert client.post("/api/auth/login", json={"email": "learner@example.com", "password": "wrong"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "LEARNER@example.com", "password": "a-strong-test-password"}).status_code == 200
    assert client.post("/api/auth/register", json={"name": "Another", "email": "learner@example.com", "password": "another-long-password"}).status_code == 409


def test_course_isolation_and_conflicting_edits(client):
    register(client)
    created = client.post("/api/courses", json=course_payload())
    assert created.status_code == 201
    course = created.json()
    assert [v["order"] for v in course["videos"]] == [0, 1]
    course["videos"].reverse()
    saved = client.put(f"/api/courses/{course['id']}", json=course)
    assert saved.status_code == 200
    assert saved.json()["revision"] == 2
    assert saved.json()["videos"][0]["id"] == "lesson-2"
    assert client.put(f"/api/courses/{course['id']}", json=course).status_code == 409
    client.post("/api/auth/logout")
    register(client, "another@example.com")
    assert client.get("/api/courses").json() == []
    assert client.get(f"/api/courses/{course['id']}").status_code == 404
    assert client.put(f"/api/courses/{course['id']}", json=course).status_code == 404


def test_module_references_and_read_only_progress(client):
    register(client)
    invalid = course_payload()
    invalid["videos"][0]["module_id"] = "missing-module"
    assert client.post("/api/courses", json=invalid).status_code == 422
    payload = course_payload()
    payload["videos"][0]["progress"] = 100
    result = client.post("/api/courses", json=payload)
    assert result.status_code == 201
    course = result.json()
    assert course["videos"][0]["progress"] == 0
    # Simulate progress written by the future tracking service.
    client.app.state.db.courses.update_one({"id": course["id"]}, {"$set": {"videos.0.progress": 45, "videos.0.actual_seconds": 270}})
    course["title"] = "A new title"
    result = client.put(f"/api/courses/{course['id']}", json=course)
    assert result.status_code == 200
    assert result.json()["videos"][0]["progress"] == 45
    assert result.json()["videos"][0]["actual_seconds"] == 270


def test_manual_completion_persists_without_fabricating_watch_time(client):
    register(client)
    payload = course_payload()
    payload["videos"][0]["manual_completed"] = True
    response = client.post("/api/courses", json=payload)
    assert response.status_code == 201
    course = response.json()
    video = course["videos"][0]
    assert video["progress"] == 100
    assert video["actual_seconds"] == 0
    assert video["watched_ranges"] == []
    client.app.state.db.courses.update_one({"id": course["id"]}, {"$set": {
        "videos.0.actual_seconds": 30, "videos.0.watched_ranges": [{"start": 0, "end": 30}], "videos.0.notes": "Keep my notes",
    }})
    # Older clients may omit the new field, so organizer saves preserve it.
    del video["manual_completed"]
    video["progress"] = 0
    response = client.put(f"/api/courses/{course['id']}", json=course)
    assert response.status_code == 200
    course = response.json()
    assert course["videos"][0]["progress"] == 100
    assert course["videos"][0]["manual_completed"] is True
    course["videos"][0]["manual_completed"] = False
    response = client.put(f"/api/courses/{course['id']}", json=course)
    assert response.status_code == 200
    saved = client.get(f"/api/courses/{course['id']}").json()
    assert saved["videos"][0]["progress"] == 0
    assert saved["videos"][0]["manual_completed"] is False
    assert saved["videos"][0]["actual_seconds"] == 30
    assert saved["videos"][0]["watched_ranges"] == [{"start": 0, "end": 30}]
    assert saved["videos"][0]["notes"] == "Keep my notes"
    assert client.put(f"/api/courses/{course['id']}", json=course).status_code == 409


@pytest.mark.parametrize("value", ["yes", 1, "false"])
def test_manual_completion_requires_a_boolean(client, value):
    register(client)
    payload = course_payload()
    payload["videos"][0]["manual_completed"] = value
    assert client.post("/api/courses", json=payload).status_code == 422


def test_untrusted_origins_are_rejected(client):
    response = client.post("/api/auth/login", headers={"Origin": "https://unrelated.example"}, json={"email": "a@example.com", "password": "anything"})
    assert response.status_code == 403


def test_study_sheet_saves_notes_and_completion_preserving_other_lesson_data(client):
    register(client)
    course = client.post("/api/courses", json=course_payload()).json()
    client.app.state.db.courses.update_one({"id": course["id"]}, {"$set": {
        "videos.0.actual_seconds": 30, "videos.0.watched_ranges": [{"start": 0, "end": 30}],
        "videos.0.quiz_attempt": {"quiz_id": "topic-v1-git", "answers": [0, 2, 1, 0, 2, 1], "submitted": True},
    }})
    body = {"revision": course["revision"], "lessons": [{"id": "lesson-1", "notes": "  indented code\nnext line  ", "challenges": "Practice again", "manual_completed": True}]}
    response = client.put(f"/api/courses/{course['id']}/study-sheet", json=body)
    assert response.status_code == 200
    saved = response.json()
    assert saved["revision"] == course["revision"] + 1
    assert saved["videos"][0]["notes"] == body["lessons"][0]["notes"]
    assert saved["videos"][0]["challenges"] == "Practice again"
    assert saved["videos"][0]["progress"] == 100
    assert saved["videos"][0]["actual_seconds"] == 30
    assert saved["videos"][0]["watched_ranges"] == [{"start": 0, "end": 30}]
    assert saved["videos"][0]["quiz_attempt"]["submitted"] is True
    assert saved["videos"][1]["notes"] == ""
    assert client.get(f"/api/courses/{course['id']}").json()["videos"][0]["notes"] == body["lessons"][0]["notes"]
    assert client.put(f"/api/courses/{course['id']}/study-sheet", json=body).status_code == 409
    body["revision"] = saved["revision"]
    body["lessons"][0]["notes"] = ""
    body["lessons"][0]["manual_completed"] = False
    response = client.put(f"/api/courses/{course['id']}/study-sheet", json=body)
    assert response.status_code == 200
    assert response.json()["videos"][0]["progress"] == 0
    assert response.json()["videos"][0]["notes"] == ""


def test_study_sheet_checks_ownership_ids_duplicates_and_limits(client):
    register(client)
    course = client.post("/api/courses", json=course_payload()).json()
    url = f"/api/courses/{course['id']}/study-sheet"
    body = {"revision": course["revision"], "lessons": [{"id": "not-in-course", "notes": "Note", "challenges": ""}]}
    assert client.put(url, json=body).status_code == 422
    body["lessons"][0]["id"] = "lesson-1"
    body["lessons"].append(body["lessons"][0].copy())
    assert client.put(url, json=body).status_code == 422
    body["lessons"].pop()
    body["lessons"][0]["notes"] = "x" * 20001
    assert client.put(url, json=body).status_code == 422
    body["lessons"][0]["notes"] = "A note"
    client.post("/api/auth/logout")
    assert client.put(url, json=body).status_code == 401
    register(client, "different@example.com")
    assert client.put(url, json=body).status_code == 404


def test_live_import_requires_server_key(client):
    register(client)
    response = client.post("/api/imports/youtube", json={"urls": ["https://youtu.be/abcdefghijk"]})
    assert response.status_code == 503
    assert "backend/.env" in response.json()["detail"]


def test_manual_goal_is_persisted_editable_and_optional(client):
    register(client)
    payload = course_payload()
    payload["study_goal"] = {"target_at": (utcnow() + timedelta(days=7)).isoformat(),
                             "daily_minutes": 90, "time_zone": "Asia/Kolkata"}
    response = client.post("/api/courses", json=payload)
    assert response.status_code == 201
    course = response.json()
    path = f"/api/courses/{course['id']}"
    assert client.get(path).json()["study_goal"]["daily_minutes"] == 90
    course["study_goal"]["daily_minutes"] = 120
    response = client.put(path, json=course)
    assert response.status_code == 200
    assert response.json()["study_goal"]["daily_minutes"] == 120
    course = response.json()
    del course["study_goal"]
    response = client.put(path, json=course)
    assert response.status_code == 200
    assert response.json()["study_goal"]["daily_minutes"] == 120
    course = response.json()
    course["study_goal"] = None
    assert client.put(path, json=course).json()["study_goal"] is None


@pytest.mark.parametrize("minutes", [0, -1, 10, 1441])
def test_invalid_daily_budget_is_rejected(client, minutes):
    register(client)
    payload = course_payload()
    payload["study_goal"] = {"target_at": (utcnow() + timedelta(days=1)).isoformat(), "daily_minutes": minutes}
    assert client.post("/api/courses", json=payload).status_code == 422


def test_manual_goal_requires_timezone_and_future_deadline_on_creation(client):
    register(client)
    payload = course_payload()
    payload["study_goal"] = {"target_at": "2035-01-01T18:30:00", "daily_minutes": 60}
    assert client.post("/api/courses", json=payload).status_code == 422
    payload["study_goal"]["target_at"] = (utcnow() - timedelta(days=1)).isoformat()
    assert client.post("/api/courses", json=payload).status_code == 422


def test_overdue_goal_does_not_prevent_unrelated_course_edits(client):
    register(client)
    course = client.post("/api/courses", json=course_payload()).json()
    past_target = utcnow() - timedelta(days=1)
    client.app.state.db.courses.update_one({"id": course["id"]}, {"$set": {
        "study_goal": {"target_at": past_target, "daily_minutes": 60, "time_zone": "UTC"}}})
    path = f"/api/courses/{course['id']}"
    course = client.get(path).json()
    course["title"] = "Still organizing"
    result = client.put(path, json=course)
    assert result.status_code == 200
    assert result.json()["study_goal"] == course["study_goal"]
