from datetime import date, datetime, timezone
from typing import Annotated, Literal
from uuid import uuid4

from pydantic import AwareDatetime, BaseModel, ConfigDict, EmailStr, Field, StrictBool, StrictInt, StringConstraints, model_validator


def new_id() -> str:
    return str(uuid4())


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


Identifier = Annotated[str, Field(min_length=1, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")]
Title = Annotated[str, Field(min_length=1, max_length=200)]


class Model(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class Registration(Model):
    name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)

    # Password whitespace is intentional; do not silently change credentials.
    model_config = ConfigDict(str_strip_whitespace=False)


class Login(Model):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    model_config = ConfigDict(str_strip_whitespace=False)


class UserPublic(Model):
    id: str
    name: str
    email: EmailStr


class WatchedRange(Model):
    start: float = Field(ge=0)
    end: float = Field(gt=0)

    @model_validator(mode="after")
    def ordered(self):
        if self.end <= self.start:
            raise ValueError("A watched range must have positive length.")
        return self


class QuizAttempt(Model):
    quiz_id: str = Field(min_length=1, max_length=80)
    answers: list[Annotated[StrictInt, Field(ge=0, le=7)] | Annotated[str, Field(max_length=2000)] | None] = Field(min_length=5, max_length=10)
    submitted: bool = False

    @model_validator(mode="after")
    def completed_answers(self):
        if len(self.answers) == 9:
            raise ValueError("Use 10 answers for AI quizzes or 5–8 for a saved legacy quiz.")
        if self.submitted and any(answer is None or isinstance(answer, str) and not answer.strip() for answer in self.answers):
            raise ValueError("Answer every quiz question before submitting.")
        return self


class AIQuizQuestion(Model):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    prompt: str = Field(min_length=1, max_length=1500)
    options: list[Annotated[str, Field(min_length=1, max_length=600)]] = Field(min_length=4, max_length=4)
    correct: StrictInt = Field(ge=0, le=3)
    explanation: str = Field(min_length=1, max_length=2000)

    @model_validator(mode="after")
    def distinct_options(self):
        if len({option.strip().casefold() for option in self.options}) != 4:
            raise ValueError("Quiz choices must be distinct.")
        return self


class AIQuizContent(Model):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    topic: str = Field(min_length=1, max_length=200)
    questions: list[AIQuizQuestion] = Field(min_length=10, max_length=10)

    @model_validator(mode="after")
    def distinct_questions(self):
        if len({question.prompt.casefold() for question in self.questions}) != 10:
            raise ValueError("Generate 10 distinct questions.")
        return self


class AIQuiz(AIQuizContent):
    id: str = Field(pattern=r"^ai-[a-zA-Z0-9_-]+$", max_length=80)
    kind: Literal["choice"] = "choice"
    source: Literal["openai"] = "openai"
    lesson_title: Title
    course_title: Title
    topic_notes: str = Field(default="", max_length=12000)
    model: str = Field(min_length=1, max_length=100)
    generated_at: AwareDatetime


class GenerateQuizRequest(Model):
    course_title: Title
    lesson_title: Title
    topic_notes: str = Field(default="", max_length=12000)


class VideoSegment(Model):
    source_lesson_id: Identifier
    start_seconds: int = Field(ge=0, le=31_536_000)
    end_seconds: int = Field(gt=0, le=31_536_000)
    source_duration_seconds: int = Field(gt=0, le=31_536_000)

    @model_validator(mode="after")
    def valid_bounds(self):
        if not self.start_seconds < self.end_seconds <= self.source_duration_seconds:
            raise ValueError("Lesson segments must fit inside the original video.")
        return self


class Video(Model):
    id: Identifier = Field(default_factory=new_id)
    youtube_id: str = Field(pattern=r"^[A-Za-z0-9_-]{11}$")
    title: Title
    thumbnail: str = Field(max_length=2048)
    channel: str = Field(default="", max_length=200)
    duration_seconds: int = Field(gt=0, le=31_536_000)
    segment: VideoSegment | None = None
    order: int = Field(ge=0)
    module_id: Identifier | None = None
    progress: float = Field(default=0, ge=0, le=100)
    manual_completed: StrictBool | None = None
    actual_seconds: float = Field(default=0, ge=0)
    watched_ranges: list[WatchedRange] = Field(default_factory=list, max_length=10000)
    notes: Annotated[str, StringConstraints(strip_whitespace=False)] = Field(default="", max_length=20000)
    challenges: Annotated[str, StringConstraints(strip_whitespace=False)] = Field(default="", max_length=10000)
    quiz_attempt: QuizAttempt | None = None
    generated_quiz: AIQuiz | None = None

    @model_validator(mode="after")
    def validate_ranges(self):
        if self.quiz_attempt and (self.generated_quiz or self.quiz_attempt.quiz_id.startswith("ai-")):
            if not self.generated_quiz or self.quiz_attempt.quiz_id != self.generated_quiz.id or len(self.quiz_attempt.answers) != 10:
                raise ValueError("Answers must match the generated quiz.")
            if any(answer is not None and (type(answer) is not int or not 0 <= answer <= 3) for answer in self.quiz_attempt.answers):
                raise ValueError("Choose one of the four options for each AI question.")
        if self.segment and self.duration_seconds != self.segment.end_seconds - self.segment.start_seconds:
            raise ValueError("Lesson duration must match its segment's time range.")
        if any(r.end > self.duration_seconds for r in self.watched_ranges):
            raise ValueError("Watched ranges must fit inside the video.")
        if self.thumbnail and not self.thumbnail.startswith(("https://i.ytimg.com/", "https://img.youtube.com/")):
            raise ValueError("Thumbnail must be from YouTube.")
        return self


class Module(Model):
    id: Identifier = Field(default_factory=new_id)
    title: str = Field(min_length=1, max_length=120)


class StudySheetLesson(Model):
    id: Identifier
    notes: str = Field(max_length=20000)
    challenges: str = Field(max_length=10000)
    manual_completed: StrictBool | None = None

    model_config = ConfigDict(str_strip_whitespace=False)


class StudySheetUpdate(Model):
    revision: int = Field(ge=1)
    lessons: list[StudySheetLesson] = Field(min_length=1, max_length=5000)

    @model_validator(mode="after")
    def unique_lessons(self):
        if len({lesson.id for lesson in self.lessons}) != len(self.lessons):
            raise ValueError("Each lesson may appear only once.")
        return self


class StudyGoal(Model):
    target_at: AwareDatetime
    daily_minutes: int = Field(ge=15, le=1440, multiple_of=15)
    time_zone: str = Field(default="UTC", min_length=1, max_length=80)


class CourseInput(Model):
    title: Title
    description: str = Field(default="", max_length=1000)
    videos: list[Video] = Field(min_length=1, max_length=5000)
    modules: list[Module] = Field(default_factory=list, max_length=250)
    source_urls: list[Annotated[str, Field(max_length=2048)]] = Field(default_factory=list, max_length=200)
    revision: int = Field(default=1, ge=1)
    palette: Literal["mint", "lavender", "peach"] = "mint"
    is_demo: Literal[False] = False
    study_goal: StudyGoal | None = None

    @model_validator(mode="after")
    def validate_references(self):
        module_ids = {m.id for m in self.modules}
        if len(module_ids) != len(self.modules):
            raise ValueError("Module IDs must be unique.")
        if len({v.id for v in self.videos}) != len(self.videos):
            raise ValueError("Lesson IDs must be unique.")
        if any(v.module_id and v.module_id not in module_ids for v in self.videos):
            raise ValueError("Every lesson's module must belong to this course.")
        for index, video in enumerate(self.videos):
            video.order = index
        return self


class Course(CourseInput):
    id: str = Field(default_factory=new_id)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class ImportRequest(Model):
    urls: list[Annotated[str, Field(min_length=1, max_length=2048)]] = Field(min_length=1, max_length=200)


class ImportWarning(Model):
    video_id: str | None = None
    title: str
    reason: str


class ImportResult(Model):
    title: str
    videos: list[Video]
    warnings: list[ImportWarning]
    source_urls: list[str]


# Foundation contracts for subsequent phases. No planner/tracking/reward behavior
# is enabled until its phase is implemented and approved.
class StudyPreferences(Model):
    completion_mode: Literal["manual", "automatic"] = "manual"
    playback_speed: float = Field(default=1, ge=1, le=2)
    rest_days: list[Annotated[int, Field(ge=0, le=6)]] = Field(default_factory=list, max_length=7)
    practice_minutes: int = Field(default=0, ge=0, le=1440)
    target_date: date | None = None
    hours_per_day: float | None = Field(default=None, gt=0, le=24)


class PlannedSegment(Model):
    id: str = Field(default_factory=new_id)
    video_id: Identifier
    day: date
    start_seconds: float = Field(ge=0)
    end_seconds: float = Field(gt=0)
    completed: bool = False

    @model_validator(mode="after")
    def positive_segment(self):
        if self.end_seconds <= self.start_seconds:
            raise ValueError("Segment end must follow its start.")
        return self


class RewardState(Model):
    points: int = Field(default=0, ge=0)
    badge: Literal["pending", "gold", "silver"] = "pending"
    original_deadline: date | None = None
    extended_deadline: date | None = None
    completed_at: datetime | None = None
