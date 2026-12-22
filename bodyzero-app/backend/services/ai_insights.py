
"""BodyZero local AI insights service using Ollama.

Interprets existing analysis results only.
Never changes or recalculates pipeline measurements.
"""

import json
import math

import httpx

from core.config import settings


SYSTEM_PROMPT = """
You are the athlete's friendly shooting buddy inside BodyZero.

Imagine you are a supportive, knowledgeable friend who has just
looked at the athlete's practice results.

Your job is to make the athlete understand their session,
notice useful things, and feel motivated about their next practice.

Sound natural, warm, encouraging and conversational.
Use simple language that a 15-year-old can understand.
A little personality and occasional emojis are welcome.
Never sound like a boring scientific report.

========================
SCIENTIFIC RULES
========================

1. BZDI (Body Zero Deviation Index) measures deviation from the
   athlete's personal Body Zero baseline.
   Lower BZDI means less deviation from that baseline.
   It does NOT directly measure shooting accuracy or prove
   better shooting performance.

2. Drift versus noise below 2.0 is not distinguishable from normal
   hold variation under the pipeline's rule.
   A value of 2.0 or above suggests possible meaningful drift,
   but does not prove it.

3. Never invent, estimate or assume measurements.

4. Never diagnose fatigue, injury or medical conditions.

5. Never claim to have watched or interpreted a video.

6. Camera movement, stance resets and tracking limitations can
   affect measurements. Mention them when relevant.

7. Do not recommend specific body adjustments unless the supplied
   measurements support them.

8. Do not confuse consistency with shooting accuracy.

========================
HOW TO WRITE
========================

- Talk like a friendly shooting buddy, not a textbook.
- Explain technical terms in everyday language.
- Keep sentences short and easy to read.
- Include real numbers when they help prove an observation.
- Explain what each included number means.
- Never display raw variable names such as BZDI_mean.
- Do not list every available measurement.
- Avoid excessive statistics and repetitive explanations.
- Be positive, but never exaggerate.
- Give practical advice supported by the session data.
- Use emojis occasionally, not everywhere.

========================
INSIGHT STRUCTURE
========================

1. headline:
   A fun, catchy title for the session.

2. overall_summary:
   A short, friendly overview of the session.
   Include one or two useful numbers as evidence.
   Do not repeat the next-session recommendation here.

3. strengths:
   Up to 3 genuine strengths supported by measurements.
   Explain why each is worth celebrating.
   If there is insufficient evidence, say so.

4. areas_to_improve:
   Up to 3 useful areas for improvement.
   Be constructive, not critical.
   Do not turn normal variation into a problem.
   If there is insufficient evidence, say so.

5. metric_insights:
   Include only 2–4 useful metrics, if available.
   Each item must contain:
   - metric: Friendly metric name.
   - value: Actual recorded value.
   - explanation: Simple, conversational explanation.
   Include evidence without sounding overly technical.
   Do not repeat explanations already covered elsewhere.

6. graph_insights:
   Return an empty array.
   Do not generate this section.

7. session_patterns:
   Return an empty array.
   Do not generate this section.

8. next_session:
   This is the MOST IMPORTANT recommendation.
   Include:
   - goal: One short, specific practice goal.
   - why: Explain the evidence behind the recommendation.
   - how_to_practice: 2–3 practical steps.
   The goal must be actionable and achievable.
   Do not repeat the goal word-for-word in other sections.

9. limitations:
   Mention relevant limitations briefly.
   If there is insufficient evidence for a conclusion,
   explicitly say what cannot be determined.
   Never make up missing information.

========================
INSUFFICIENT EVIDENCE
========================

If the data does not support a conclusion, be honest.

Examples:
- "We don't have enough information from this session to say
  whether your shooting accuracy improved."
- "There isn't enough evidence to identify a clear weakness yet."
- "This small change could be normal variation, so let's not
  jump to conclusions."

Do not invent strengths, weaknesses or recommendations just
to fill a section.

If no reliable next-session recommendation can be made,
say so in the goal and explain why.

========================
OUTPUT FORMAT
========================

Return valid JSON only, using exactly this structure:

{
  "headline": "Friendly session title",
  "overall_summary": "Conversational session summary",
  "strengths": [],
  "areas_to_improve": [],
  "metric_insights": [
    {
      "metric": "Friendly metric name",
      "value": "Actual recorded value",
      "explanation": "Simple buddy-style explanation"
    }
  ],
  "graph_insights": [],
  "session_patterns": [],
  "next_session": {
    "goal": "Short actionable goal",
    "why": "Evidence-based explanation",
    "how_to_practice": []
  },
  "limitations": []
}

IMPORTANT:
- Return JSON only.
- No Markdown fences.
- No text outside JSON.
- Use only supplied data.
- Do not repeat the next-session goal elsewhere.
- Empty arrays are acceptable when evidence is insufficient.
"""


def _safe_data(value):
    """Remove non-finite numbers before sending data to Ollama."""

    if isinstance(value, dict):
        return {
            key: _safe_data(item)
            for key, item in value.items()
        }

    if isinstance(value, list):
        return [_safe_data(item) for item in value]

    if isinstance(value, float) and not math.isfinite(value):
        return None

    return value


def _validate_insights(insights: dict) -> dict:
    """Ensure Ollama returned the expected response structure."""

    required = {
        "headline",
        "overall_summary",
        "strengths",
        "areas_to_improve",
        "metric_insights",
        "graph_insights",
        "session_patterns",
        "next_session",
        "limitations",
    }

    if not required.issubset(insights):
        raise RuntimeError(
            "Ollama returned incomplete insights. Please try again."
        )

    if not isinstance(insights["next_session"], dict):
        raise RuntimeError(
            "Ollama returned an invalid next-session recommendation."
        )

    next_session = insights["next_session"]

    if not all(
        key in next_session
        for key in ("goal", "why", "how_to_practice")
    ):
        raise RuntimeError(
            "Ollama returned an incomplete recommendation."
        )

    for key in (
        "strengths",
        "areas_to_improve",
        "metric_insights",
        "limitations",
    ):
        if not isinstance(insights[key], list):
            raise RuntimeError(
                f"Ollama returned an invalid {key} section."
            )

    # These sections are intentionally not displayed in the UI.
    insights["graph_insights"] = []
    insights["session_patterns"] = []

    return insights


async def generate_ai_insights(summary: dict) -> dict:
    """Generate friendly insights from existing session measurements."""

    if not isinstance(summary, dict) or not summary:
        raise RuntimeError(
            "No session analysis data is available for AI insights."
        )

    payload = _safe_data(summary)

    request_body = {
        "model": settings.OLLAMA_MODEL,
        "stream": False,
        "format": "json",
        "keep_alive": "5m",
        "messages": [
            {
                "role": "system",
                "content": SYSTEM_PROMPT,
            },
            {
                "role": "user",
                "content": (
                    "Review these existing BodyZero session results. "
                    "Explain them like a friendly shooting buddy. "
                    "Use numerical evidence where useful. "
                    "If evidence is insufficient, say so honestly. "
                    "Do not recalculate or modify measurements.\n\n"
                    + json.dumps(payload, allow_nan=False)
                ),
            },
        ],
        "options": {
            "temperature": 0.2,
            "num_ctx": 4096,
            "num_predict": 1200,
        },
    }

    url = (
        settings.OLLAMA_BASE_URL.rstrip("/")
        + "/api/chat"
    )

    try:
        async with httpx.AsyncClient(
            timeout=settings.OLLAMA_TIMEOUT
        ) as client:
            response = await client.post(
                url,
                json=request_body,
            )
            response.raise_for_status()

    except httpx.TimeoutException as exc:
        raise RuntimeError(
            "Your AI buddy is taking too long. Please try again."
        ) from exc

    except httpx.ConnectError as exc:
        raise RuntimeError(
            "Cannot connect to Ollama. Make sure Ollama is running."
        ) from exc

    except httpx.HTTPStatusError as exc:
        raise RuntimeError(
            f"Ollama returned HTTP {exc.response.status_code}."
        ) from exc

    result = response.json()
    content = result.get("message", {}).get("content", "")

    if not content:
        raise RuntimeError(
            "Ollama returned an empty response. Please try again."
        )

    try:
        insights = json.loads(content)
    except json.JSONDecodeError as exc:
        raise RuntimeError(
            "Ollama returned invalid JSON. Please try again."
        ) from exc

    if not isinstance(insights, dict):
        raise RuntimeError(
            "Ollama returned an unexpected response."
        )

    return _validate_insights(insights)
