from contextlib import asynccontextmanager
from datetime import timedelta
import time
from uuid import uuid4

import httpx
import jwt
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pwdlib import PasswordHash
from pymongo import MongoClient, ReturnDocument
from pymongo.errors import DuplicateKeyError, PyMongoError

from .config import Settings, get_settings
from .models import Course, CourseInput, ImportRequest, ImportResult, Login, QuizAttempt, Registration, StudySheetUpdate, UserPublic, WatchedRange, utcnow
from .youtube import YouTubeService

passwords = PasswordHash.recommended()
DUMMY_HASH = passwords.hash("not-a-real-password-for-studytrack")
COOKIE_NAME = "studytrack_session"


def create_app(settings: Settings | None = None, database=None) -> FastAPI:
    config = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        client = None
        if database is None:
            client = MongoClient(config.mongodb_uri, serverSelectionTimeoutMS=5000, tz_aware=True)
            client.admin.command("ping")
            app.state.db = client[config.mongodb_database]
        else:
            app.state.db = database
        db = app.state.db
        db.users.create_index("email", unique=True)
        db.users.create_index("id", unique=True)
        db.courses.create_index([("owner_id", 1), ("updated_at", -1)])
        db.courses.create_index("id", unique=True)
        db.sessions.create_index("expires_at", expireAfterSeconds=0)
        db.rate_limits.create_index("expires_at", expireAfterSeconds=0)
        with httpx.Client(timeout=20, follow_redirects=False) as client_http:
            app.state.youtube = YouTubeService(config.youtube_api_key, client_http, config.max_import_videos)
            try:
                yield
            finally:
                if client is not None:
                    client.close()

    app = FastAPI(title="StudyTrack API", version="0.1.0", lifespan=lifespan)
    app.add_middleware(CORSMiddleware, allow_origins=config.allowed_origins, allow_credentials=True,
                       allow_methods=["GET", "POST", "PUT", "OPTIONS"], allow_headers=["Content-Type"])

    @app.middleware("http")
    async def request_safety(request: Request, call_next):
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            origin = request.headers.get("origin")
            if (origin and origin not in config.allowed_origins) or request.headers.get("sec-fetch-site") == "cross-site":
                return JSONResponse({"detail": "This request origin is not allowed."}, status_code=403)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(PyMongoError)
    async def database_error(_request: Request, _error: PyMongoError):
        return JSONResponse({"detail": "The database is temporarily unavailable. Please try again."}, status_code=503)

    def db(request: Request):
        return request.app.state.db

    def rate_limit(database, identity: str, action: str, limit: int, seconds: int):
        bucket = int(time.time()) // seconds
        value = database.rate_limits.find_one_and_update(
            {"_id": f"{action}:{identity}:{bucket}"},
            {"$inc": {"count": 1}, "$setOnInsert": {"expires_at": utcnow() + timedelta(seconds=seconds * 2)}},
            upsert=True, return_document=ReturnDocument.AFTER,
        )
        if value["count"] > limit:
            raise HTTPException(429, "Too many requests. Please wait a few minutes and try again.")

    def current_user(request: Request, database=Depends(db)):
        token = request.cookies.get(COOKIE_NAME)
        try:
            payload = jwt.decode(token or "", config.jwt_secret, algorithms=["HS256"],
                                 audience="studytrack", issuer="studytrack-api",
                                 options={"require": ["exp", "iat", "sub", "jti"]})
        except jwt.InvalidTokenError:
            raise HTTPException(401, "Please sign in to continue.") from None
        session = database.sessions.find_one({"_id": payload["jti"], "user_id": payload["sub"], "expires_at": {"$gt": utcnow()}})
        user = database.users.find_one({"id": payload["sub"]}) if session else None
        if not user:
            raise HTTPException(401, "Your session has ended. Please sign in again.")
        return user

    def start_session(user, response: Response, database):
        now = utcnow()
        expires = now + timedelta(minutes=config.jwt_ttl_minutes)
        session_id = str(uuid4())
        database.sessions.insert_one({"_id": session_id, "user_id": user["id"], "expires_at": expires})
        token = jwt.encode({"sub": user["id"], "jti": session_id, "iat": now, "exp": expires,
                            "iss": "studytrack-api", "aud": "studytrack"}, config.jwt_secret, algorithm="HS256")
        response.set_cookie(COOKIE_NAME, token, httponly=True, secure=config.cookie_secure,
                            samesite="lax", max_age=config.jwt_ttl_minutes * 60, path="/api")

    @app.get("/api/health")
    def health(database=Depends(db)):
        database.command("ping")
        return {"status": "ok", "phase": 1, "youtube_configured": bool(config.youtube_api_key)}

    @app.post("/api/auth/register", response_model=UserPublic, status_code=201)
    def register(body: Registration, request: Request, response: Response, database=Depends(db)):
        rate_limit(database, request.client.host if request.client else "unknown", "auth", 20, 300)
        if not body.name.strip():
            raise HTTPException(422, "Please enter your name.")
        user = {"id": str(uuid4()), "name": body.name.strip(), "email": str(body.email).lower(),
                "password_hash": passwords.hash(body.password), "created_at": utcnow()}
        try:
            database.users.insert_one(user)
        except DuplicateKeyError:
            raise HTTPException(409, "An account with that email already exists. Please sign in.") from None
        start_session(user, response, database)
        return user

    @app.post("/api/auth/login", response_model=UserPublic)
    def login(body: Login, request: Request, response: Response, database=Depends(db)):
        rate_limit(database, request.client.host if request.client else "unknown", "auth", 20, 300)
        user = database.users.find_one({"email": str(body.email).lower()})
        valid = passwords.verify(body.password, user["password_hash"] if user else DUMMY_HASH)
        if not user or not valid:
            raise HTTPException(401, "The email or password is incorrect.")
        start_session(user, response, database)
        return user

    @app.get("/api/auth/me", response_model=UserPublic)
    def me(user=Depends(current_user)):
        return user

    @app.post("/api/auth/logout", status_code=204)
    def logout(request: Request, response: Response, database=Depends(db)):
        try:
            payload = jwt.decode(request.cookies.get(COOKIE_NAME, ""), config.jwt_secret,
                                 algorithms=["HS256"], audience="studytrack", issuer="studytrack-api")
            database.sessions.delete_one({"_id": payload.get("jti")})
        except jwt.InvalidTokenError:
            pass
        response.delete_cookie(COOKIE_NAME, path="/api", secure=config.cookie_secure, httponly=True, samesite="lax")

    @app.post("/api/imports/youtube", response_model=ImportResult)
    def import_youtube(body: ImportRequest, request: Request, user=Depends(current_user), database=Depends(db)):
        rate_limit(database, user["id"], "import", 10, 300)
        return request.app.state.youtube.import_urls(body.urls)

    @app.get("/api/courses", response_model=list[Course])
    def list_courses(user=Depends(current_user), database=Depends(db)):
        return list(database.courses.find({"owner_id": user["id"]}, {"_id": 0}).sort("updated_at", -1))

    @app.get("/api/courses/{course_id}", response_model=Course)
    def get_course(course_id: str, user=Depends(current_user), database=Depends(db)):
        course = database.courses.find_one({"id": course_id, "owner_id": user["id"]})
        if not course:
            raise HTTPException(404, "Course not found.")
        return course

    @app.post("/api/courses", response_model=Course, status_code=201)
    def create_course(body: CourseInput, user=Depends(current_user), database=Depends(db)):
        if body.study_goal and body.study_goal.target_at <= utcnow():
            raise HTTPException(422, "Choose a completion date and time in the future.")
        course = Course(**body.model_dump())
        course.revision = 1
        for video in course.videos:
            video.progress = 100 if video.manual_completed is True else 0
            video.actual_seconds = 0
            video.watched_ranges = []
        database.courses.insert_one({**course.model_dump(), "owner_id": user["id"]})
        return course

    @app.put("/api/courses/{course_id}", response_model=Course)
    def update_course(course_id: str, body: CourseInput, user=Depends(current_user), database=Depends(db)):
        existing = database.courses.find_one({"id": course_id, "owner_id": user["id"]})
        if not existing:
            raise HTTPException(404, "Course not found.")
        previous = {video["id"]: video for video in existing["videos"]}
        previous_goal = existing.get("study_goal") or {}
        if (body.study_goal and body.study_goal.target_at != previous_goal.get("target_at")
                and body.study_goal.target_at <= utcnow()):
            raise HTTPException(422, "Choose a completion date and time in the future.")
        for video in body.videos:
            old = previous.get(video.id)
            if not old or old["youtube_id"] != video.youtube_id or old["duration_seconds"] != video.duration_seconds:
                raise HTTPException(422, "The organizer can reorder, group, or remove existing lessons. Import new videos as a new course.")
            if "quiz_attempt" not in video.model_fields_set and old.get("quiz_attempt") is not None:
                video.quiz_attempt = QuizAttempt.model_validate(old["quiz_attempt"])
            # Preserve measured watch data and notes; manual completion only
            # changes the completion percentage, never time actually watched.
            for field in ("progress", "actual_seconds", "watched_ranges", "notes", "challenges"):
                value = old.get(field, getattr(video, field))
                if field == "watched_ranges":
                    value = [WatchedRange.model_validate(interval) for interval in value]
                setattr(video, field, value)
            if video.manual_completed is None:
                video.manual_completed = old.get("manual_completed")
            if video.manual_completed is not None:
                video.progress = 100 if video.manual_completed else 0
        updated = {**body.model_dump(), "updated_at": utcnow(), "revision": body.revision + 1}
        # An older frontend may omit this field. Explicit null clears the goal;
        # omission preserves the saved goal rather than silently deleting it.
        if "study_goal" not in body.model_fields_set:
            updated.pop("study_goal", None)
        result = database.courses.find_one_and_update(
            {"id": course_id, "owner_id": user["id"], "revision": body.revision},
            {"$set": updated}, return_document=ReturnDocument.AFTER,
        )
        if not result:
            raise HTTPException(409, "This course changed in another tab. Reload it before saving to keep the latest work.")
        return result

    @app.put("/api/courses/{course_id}/study-sheet", response_model=Course)
    def update_study_sheet(course_id: str, body: StudySheetUpdate, user=Depends(current_user), database=Depends(db)):
        existing = database.courses.find_one({"id": course_id, "owner_id": user["id"]})
        if not existing:
            raise HTTPException(404, "Course not found.")
        updates = {lesson.id: lesson for lesson in body.lessons}
        if not updates.keys() <= {video["id"] for video in existing["videos"]}:
            raise HTTPException(422, "Every study sheet lesson must belong to this course.")
        videos = existing["videos"]
        for video in videos:
            lesson = updates.get(video["id"])
            if lesson is None:
                continue
            video["notes"] = lesson.notes
            video["challenges"] = lesson.challenges
            if lesson.manual_completed is not None:
                video["manual_completed"] = lesson.manual_completed
                video["progress"] = 100 if lesson.manual_completed else 0
        result = database.courses.find_one_and_update(
            {"id": course_id, "owner_id": user["id"], "revision": body.revision},
            {"$set": {"videos": videos, "updated_at": utcnow(), "revision": body.revision + 1}},
            return_document=ReturnDocument.AFTER,
        )
        if not result:
            raise HTTPException(409, "This course changed in another tab. Reload it before saving to keep the latest work.")
        return result

    return app
