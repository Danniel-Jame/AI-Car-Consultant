from langchain_openai import ChatOpenAI

from src.config import get_settings


def _normalize_model_name(name: str) -> str:
    cleaned = (name or "").strip().lower().replace("_", "-")
    if cleaned in ("gpt6-luna", "gpt6luna", "gpt-6-luna"):
        return "gpt-6-luna"
    return name


def get_llm() -> ChatOpenAI:
    settings = get_settings()
    kwargs = {}
    if settings.openai_base_url:
        kwargs["base_url"] = settings.openai_base_url
    model = _normalize_model_name(settings.model_name)
    m_lower = model.lower()
    temp = 1.0 if any(k in m_lower for k in ("luna", "o1", "o3")) else settings.llm_temperature
    return ChatOpenAI(
        model=model,
        api_key=settings.openai_api_key,
        temperature=temp,
        **kwargs,
    )
