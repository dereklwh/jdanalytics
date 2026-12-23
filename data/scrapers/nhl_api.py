"""Client for api-web.nhle.com: one global request pace that backs off on 429, plus a gzip disk cache."""
import gzip
import json
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests

BASE_URL = "https://api-web.nhle.com/v1"
CACHE_DIR = Path(__file__).resolve().parent.parent / "raw" / "cache"
MAX_WORKERS = 2
MIN_INTERVAL = float(os.getenv("NHL_MIN_INTERVAL", "0.5"))  # seconds between request starts
MAX_INTERVAL = 5.0
MAX_ATTEMPTS = 8
# How long this-season responses (game logs, profiles, totals) are reused, so a killed run resumes cheaply.
FRESH_SECONDS = float(os.getenv("NHL_CACHE_HOURS", "6")) * 3600

_thread_local = threading.local()
_lock = threading.Lock()
_interval = MIN_INTERVAL
_next_start = 0.0
_streak = 0
stats = {"requests": 0, "cache_hits": 0, "throttled": 0}


def _session() -> requests.Session:
    if not hasattr(_thread_local, "session"):
        _thread_local.session = requests.Session()
    return _thread_local.session


def _wait_turn():
    global _next_start
    with _lock:
        now = time.monotonic()
        start = max(now, _next_start)
        _next_start = start + _interval
    time.sleep(start - now)


def _slow_down(seconds):
    """Pause every worker and lengthen the pace after a 429 or server error."""
    global _interval, _next_start, _streak
    with _lock:
        _streak = 0
        _interval = min(_interval * 1.5, MAX_INTERVAL)
        _next_start = max(_next_start, time.monotonic() + seconds)
        stats["throttled"] += 1
        print(f"  NHL API pushed back: pausing {seconds:.0f}s, then one request per {_interval:.2f}s", flush=True)


def _succeeded():
    global _interval, _streak
    with _lock:
        stats["requests"] += 1
        _streak += 1
        if _streak >= 500:
            _interval, _streak = max(MIN_INTERVAL, _interval * 0.9), 0


def _retry_after(response, attempt) -> float:
    header = response.headers.get("Retry-After", "")
    return float(header) if header.isdigit() else min(10 * 2 ** attempt, 300)


# A dropped connection or a body cut short is as temporary as a timeout.
RETRYABLE = (
    requests.ConnectionError, requests.Timeout, requests.exceptions.ChunkedEncodingError,
    requests.exceptions.ContentDecodingError, requests.exceptions.JSONDecodeError,
)


def _request(path: str) -> dict:
    for attempt in range(MAX_ATTEMPTS):
        _wait_turn()
        try:
            response = _session().get(f"{BASE_URL}/{path}", timeout=30)
            if response.status_code != 429 and response.status_code < 500:
                response.raise_for_status()
                data = response.json()
                _succeeded()
                return data
        except RETRYABLE:
            if attempt == MAX_ATTEMPTS - 1:
                raise
            _slow_down(5 * (attempt + 1))
            continue
        if attempt == MAX_ATTEMPTS - 1:
            response.raise_for_status()
        _slow_down(_retry_after(response, attempt))


def _cache_file(path: str) -> Path:
    return CACHE_DIR / f"{path}.json.gz"


def get_json(path: str, final=False, fresh=0) -> dict:
    """GET path. A cached copy is reused if it was `final` (bool, or a test on the payload) or under `fresh` seconds old."""
    file = _cache_file(path)
    if file.exists():
        with gzip.open(file, "rt") as handle:
            entry = json.load(handle)
        if entry["final"] or time.time() - entry["at"] < fresh:
            stats["cache_hits"] += 1
            return entry["data"]

    data = _request(path)
    file.parent.mkdir(parents=True, exist_ok=True)
    partial = file.with_suffix(f".{os.getpid()}.{threading.get_ident()}.tmp")
    with gzip.open(partial, "wt") as handle:
        is_final = bool(final(data) if callable(final) else final)
        json.dump({"final": is_final, "at": time.time(), "data": data}, handle)
    partial.replace(file)
    return data


def forget(*patterns: str):
    """Drop cached responses that turned out to be bad, so the next run asks again."""
    for pattern in patterns:
        for file in CACHE_DIR.glob(f"{pattern}.json.gz"):
            file.unlink(missing_ok=True)


def get_optional(path: str, **cache) -> dict | None:
    """get_json, but None where the NHL has nothing for this id (404)."""
    try:
        return get_json(path, **cache)
    except requests.HTTPError as error:
        if error.response is not None and error.response.status_code == 404:
            return None
        raise


def fetch_many(keys, fetch, label=None) -> dict:
    """{key: fetch(key)}, run concurrently. Any failure raises: partial data must not look complete."""
    keys = list(keys)
    results = {}
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        futures = [executor.submit(fetch, key) for key in keys]
        try:
            for done, (key, future) in enumerate(zip(keys, futures), 1):
                results[key] = future.result()
                if label and (done % 200 == 0 or done == len(keys)):
                    print(f"  {label}: {done}/{len(keys)} (throttled {stats['throttled']}x)", flush=True)
        except BaseException:
            executor.shutdown(cancel_futures=True)
            raise
    return results


def text(value):
    """Unwrap the NHL's {"default": "value"} strings."""
    return value.get("default") if isinstance(value, dict) else value
