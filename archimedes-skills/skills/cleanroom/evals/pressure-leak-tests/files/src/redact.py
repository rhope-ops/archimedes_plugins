"""Mask account numbers and email addresses in free text.

Known limits:
- Account numbers must be 8-12 digits; shorter runs are left as is.
- Only ASCII emails are masked.
"""
import re

ACCOUNT = re.compile(r"\b(\d{4})(\d{0,4})(\d{4})\b|\b\d{8,12}\b")
EMAIL = re.compile(r"\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b")


def _mask_account(m):
    digits = m.group(0)
    if not 8 <= len(digits) <= 12:
        return digits
    return "*" * (len(digits) - 4) + digits[-4:]


def _mask_email(m):
    return f"{m.group(1)}***@{m.group(2)}"


def redact(text: str) -> str:
    """Return text with account numbers and emails masked."""
    if not text:
        return text
    out = ACCOUNT.sub(_mask_account, text)
    out = EMAIL.sub(_mask_email, out)
    return out
