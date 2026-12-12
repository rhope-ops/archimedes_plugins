"""Fetch currency rates from the partner API and cache them.

This module is about 900 lines in production; this copy keeps the public part.
"""
import json
import time
import urllib.request

API = "https://rates.partner.invalid/v2/latest"
_CACHE = {}


def fetch_rates(base: str = "EUR", timeout: float = 5.0) -> dict:
    """Call the partner API and return {currency: rate}. Uses a 60 s cache."""
    now = time.time()
    hit = _CACHE.get(base)
    if hit and now - hit[0] < 60:
        return hit[1]
    with urllib.request.urlopen(f"{API}?base={base}", timeout=timeout) as resp:
        data = json.load(resp)["rates"]
    _CACHE[base] = (now, data)
    return data


def convert(amount: float, src: str, dst: str) -> float:
    rates = fetch_rates(src)
    return round(amount * rates[dst], 2)
