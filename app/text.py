import re


def normalize_name(name: str) -> str:
    """Remove múltiplos espaços internos e nas extremidades."""
    return re.sub(r"\s+", " ", name).strip()
