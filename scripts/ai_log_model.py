"""Canonical model names shared by log capture and legacy submission."""


def normalize_model(value) -> str:
    """Return provider/model, a lone model/provider, or empty for unknown data."""
    if isinstance(value, str):
        return value.strip()
    if not isinstance(value, dict):
        return ""

    def first_string(keys):
        for key in keys:
            field = value.get(key)
            if isinstance(field, str) and field.strip():
                return field.strip()
        return ""

    provider = first_string(("providerID", "provider", "providerId"))
    model = first_string(("modelID", "model", "id", "modelId"))
    if provider and model:
        return f"{provider}/{model}"
    return model or provider
