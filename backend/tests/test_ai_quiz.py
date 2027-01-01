import json

import httpx
import pytest
from fastapi import HTTPException

from app.ai_quiz import AIQuizService
from app.models import GenerateQuizRequest


def content():
    return {"topic": "Database normalization", "questions": [
        {"prompt": f"Normalization concept {index + 1}?", "options": ["First", "Second", "Third", "Fourth"],
         "correct": index % 4, "explanation": "This choice follows the relevant normalization rule."}
        for index in range(10)
    ]}


def response_body(quiz=None):
    return {"status": "completed", "output": [{"type": "message", "content": [
        {"type": "output_text", "text": json.dumps(quiz or content())},
    ]}]}


def context():
    return GenerateQuizRequest(course_title="DBMS", lesson_title="Normalization", topic_notes="1NF, 2NF, 3NF and functional dependencies")


def test_openai_request_uses_topic_context_and_strict_ten_question_schema():
    requests = []
    def handler(request):
        requests.append(request)
        return httpx.Response(200, json=response_body())
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        quiz = AIQuizService("test-secret", "test-model", client).generate(context())
    payload = json.loads(requests[0].content)
    assert str(requests[0].url) == "https://api.openai.com/v1/responses"
    assert payload["store"] is False
    assert json.loads(payload["input"][1]["content"]) == context().model_dump()
    schema = payload["text"]["format"]
    assert schema["strict"] is True
    assert schema["schema"]["properties"]["questions"]["minItems"] == 10
    assert schema["schema"]["properties"]["questions"]["maxItems"] == 10
    assert len(quiz.questions) == 10
    assert quiz.source == "openai"
    assert quiz.lesson_title == "Normalization"
    assert "test-secret" not in quiz.model_dump_json()


@pytest.mark.parametrize("fault", ["short", "long", "duplicate_questions", "duplicate_options", "bad_answer", "missing_explanation", "incomplete", "refusal", "not_json"])
def test_invalid_or_refused_outputs_never_become_saved_quizzes(fault):
    quiz = content()
    if fault == "short":
        quiz["questions"].pop()
    elif fault == "long":
        quiz["questions"].append(quiz["questions"][0])
    elif fault == "duplicate_questions":
        quiz["questions"][1] = quiz["questions"][0]
    elif fault == "duplicate_options":
        quiz["questions"][0]["options"] = ["Same"] * 4
    elif fault == "bad_answer":
        quiz["questions"][0]["correct"] = 4
    elif fault == "missing_explanation":
        del quiz["questions"][0]["explanation"]
    body = response_body(quiz)
    if fault == "incomplete":
        body["status"] = "incomplete"
    elif fault == "refusal":
        body["output"][0]["content"] = [{"type": "refusal", "refusal": "Cannot complete"}]
    elif fault == "not_json":
        body["output"][0]["content"][0]["text"] = "broken JSON"
    with httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(200, json=body))) as client:
        with pytest.raises(HTTPException) as error:
            AIQuizService("test-secret", "test-model", client).generate(context())
    assert error.value.status_code == (422 if fault == "refusal" else 502)


@pytest.mark.parametrize("status,expected", [(401, 503), (403, 503), (429, 429), (500, 502)])
def test_provider_errors_are_safe_and_actionable(status, expected):
    with httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(status, json={"error": "test-secret"}))) as client:
        with pytest.raises(HTTPException) as error:
            AIQuizService("test-secret", "test-model", client).generate(context())
    assert error.value.status_code == expected
    assert "test-secret" not in error.value.detail


def test_missing_key_and_timeout_do_not_return_a_fake_quiz():
    def handler(request):
        raise httpx.ReadTimeout("timed out", request=request)
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(HTTPException) as error:
            AIQuizService("", "test-model", client).generate(context())
        assert error.value.status_code == 503
        with pytest.raises(HTTPException) as error:
            AIQuizService("test-secret", "test-model", client).generate(context())
        assert error.value.status_code == 504
