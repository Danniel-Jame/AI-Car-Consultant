"""LLM factory and utilities supporting Google Gemini and OpenAI."""

from typing import Any

from langchain_core.language_models.chat_models import BaseChatModel

try:
    from langchain_google_genai import ChatGoogleGenerativeAI
except ImportError:
    ChatGoogleGenerativeAI = None
from langchain_openai import ChatOpenAI

from src.config import get_settings


def get_llm(temperature: float = 0.3) -> BaseChatModel:
    """Return appropriate LLM instance based on configuration."""
    settings = get_settings()

    # 1. If provider is explicitly OpenAI or ChatGoogleGenerativeAI is not available
    if (settings.llm_provider == "openai" or not ChatGoogleGenerativeAI) and settings.openai_api_key:
        model = settings.model_name if "gpt" in settings.model_name.lower() else "gpt-4o-mini"
        return ChatOpenAI(
            model=model,
            api_key=settings.openai_api_key,
            temperature=temperature,
        )

    # 2. If provider is Gemini or has Google API key and ChatGoogleGenerativeAI is available
    if ChatGoogleGenerativeAI and (settings.llm_provider == "gemini" or (settings.google_api_key and not settings.openai_api_key)):
        model = settings.model_name if (settings.model_name and ("gemini" in settings.model_name.lower() or "/" in settings.model_name)) else "gemini-3.7-flash"
        return ChatGoogleGenerativeAI(
            model=model,
            google_api_key=settings.google_api_key,
            temperature=temperature,
        )

    # 3. Fallback to OpenAI if key available
    if settings.openai_api_key:
        model = settings.model_name if "gpt" in settings.model_name.lower() else "gpt-4o-mini"
        return ChatOpenAI(
            model=model,
            api_key=settings.openai_api_key,
            temperature=temperature,
        )

    # 4. Default fallback
    if ChatGoogleGenerativeAI:
        return ChatGoogleGenerativeAI(
            model=settings.model_name or "gemini-3.7-flash",
            google_api_key=settings.google_api_key or "",
            temperature=temperature,
        )

    return ChatOpenAI(
        model="gpt-4o-mini",
        api_key=settings.openai_api_key or "sk-dummy",
        temperature=temperature,
    )


def extract_llm_text(content: Any) -> str:
    """Extract plain text string from LLM response content (supports str and list)."""
    if isinstance(content, str):
        return content.strip()

    if isinstance(content, list):
        text_parts = []
        for item in content:
            if isinstance(item, str):
                text_parts.append(item)
            elif isinstance(item, dict) and item.get("type") == "text":
                text_parts.append(item.get("text", ""))
        return "".join(text_parts).strip()

    return str(content).strip()
