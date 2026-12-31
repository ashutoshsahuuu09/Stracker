import mongomock
import pytest
from datetime import timedelta
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import COOKIE_NAME, create_app
from app.models import utcnow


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


def test_untrusted_origins_are_rejected(client):
    response = client.post("/api/auth/login", headers={"Origin": "https://unrelated.example"}, json={"email": "a@example.com", "password": "anything"})
    assert response.status_code == 403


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
