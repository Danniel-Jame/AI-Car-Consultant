"""Shared LLM gateway — model routing per intelligence system.

Infrastructure is shared (provider, credentials, database); responsibility
is not. Each system picks a purpose-built model here instead of hardcoding
provider logic into its own feature code.

- Sales Advisor keeps using :func:`src.services.llm.get_llm` (UNTOUCHED).
- Vehicle Intelligence uses :func:`get_vehicle_intel_llm`:
  fast model for "what is this part", strong model only for complex
  comparison / trade-off reasoning.
- Behavior summarization reuses the fast model.
"""

from typing import Literal

from langchain_openai import ChatOpenAI

from src.config import get_settings
from src.services.llm import get_llm

IntelPurpose = Literal["fast", "strong", "summarizer"]


def get_vehicle_intel_llm(purpose: IntelPurpose = "fast") -> ChatOpenAI:
    """Build the Vehicle Intelligence model for a purpose.

    Model names resolve from settings with fallback to the shared default,
    so deployments without dedicated models behave exactly like today.
    """
    settings = get_settings()
    if purpose == "strong":
        model = settings.vehicle_intel_strong_model or settings.model_name
    else:
        model = settings.vehicle_intel_model or settings.model_name
    if model == settings.model_name:
        return get_llm()
    return ChatOpenAI(
        model=model,
        api_key=settings.openai_api_key,
        temperature=settings.llm_temperature,
    )
