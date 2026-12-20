from datetime import date


class ValidationError(ValueError):
    pass


def clean_str(value, field_name: str, max_len: int = 500, required: bool = False, default: str = "") -> str:
    if value is None:
        if required:
            raise ValidationError(f"{field_name} is required.")
        return default
    if not isinstance(value, str):
        raise ValidationError(f"{field_name} must be text.")
    cleaned = value.strip()
    if required and not cleaned:
        raise ValidationError(f"{field_name} cannot be empty.")
    if len(cleaned) > max_len:
        raise ValidationError(f"{field_name} exceeds maximum length of {max_len} characters.")
    return cleaned


def clean_non_negative_float(value, field_name: str, default: float | None = None) -> float:
    if value is None or value == "":
        if default is not None:
            return default
        raise ValidationError(f"{field_name} is required.")
    if isinstance(value, bool):
        raise ValidationError(f"{field_name} must be a valid number.")
    try:
        num = float(value)
    except (TypeError, ValueError) as exc:
        raise ValidationError(f"{field_name} must be a valid number.") from exc
    if num < 0 or num > 1e11:
        raise ValidationError(f"{field_name} must be between 0 and 100,000,000,000.")
    return round(num, 2)


def clean_enum(value, field_name: str, allowed: set[str], default: str | None = None) -> str:
    if value is None or value == "":
        if default is not None:
            return default
        raise ValidationError(f"{field_name} is required.")
    if not isinstance(value, str) or value.strip() not in allowed:
        raise ValidationError(f"{field_name} must be one of: {', '.join(sorted(allowed))}.")
    return value.strip()


def clean_bool(value, field_name: str, default: bool = False) -> bool:
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    raise ValidationError(f"{field_name} must be a boolean.")


def clean_date(value, field_name: str, default: date | None = None) -> date:
    if value is None or value == "":
        if default is not None:
            return default
        raise ValidationError(f"{field_name} is required.")
    if isinstance(value, date):
        return value
    if not isinstance(value, str):
        raise ValidationError(f"{field_name} must be an ISO date (YYYY-MM-DD).")
    try:
        return date.fromisoformat(value.strip())
    except ValueError as exc:
        raise ValidationError(f"{field_name} must be a valid YYYY-MM-DD date.") from exc
