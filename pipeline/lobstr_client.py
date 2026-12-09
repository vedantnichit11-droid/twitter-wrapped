"""Thin Lobstr.io API v2 client.

Contract verified against https://docs.lobstr.io on 2026-12-08:
  POST https://api.lobstr.io/v2/run
    Authorization: Bearer <key>
    {"source": "x", "operation": "tweets/search",
     "options": {"query": "...", "tab": "top"|"latest", "account": "acc_...", "cursor": "..."}}
  -> {"object": "run", "status": "succeeded", "count": 20, "has_more": true,
      "next": {"source": "x", "operation": "tweets/search", "options": {...}}, 
      "cost": {"credits": 1}, "results": [ <tweet>, ... ]}

Key facts that shape this file:
  * 20 tweets per page, 1 credit per call that returns tweets.
    Empty answers, failed calls and rate-limited calls are free.
  * An empty page is NOT the end of a search: follow `next` until it is null.
    The API nulls `next` after three empty pages in a row.
  * `next` is the whole next call; send it as-is.
  * One X account can search about 50 times per 15 minutes (2s + 0-2s jitter
    per call). A busy account answers 429 `account_rate_limited` with
    `retry_after` seconds.

Credit safety: every POST carries an Idempotency-Key derived from its body, so
retrying a page that may have run reuses the first answer instead of paying
twice (docs: safe retries for 30 days).
"""
from __future__ import annotations

import hashlib
import json
import time
from typing import Any

import requests

DEFAULT_BASE = "https://api.lobstr.io/v2"
ITEM_KEYS = ("results", "tweets", "items", "posts", "data")
RETRYABLE_STATUS = (429, 500, 502, 503, 504)


class LobstrError(RuntimeError):
    """A call failed. `code` is Lobstr's own error code when it gave one."""

    def __init__(self, message: str, code: str | None = None, status: int | None = None):
        super().__init__(message)
        self.code = code
        self.status = status


class AccountError(LobstrError):
    pass


def _error_fields(resp: requests.Response) -> tuple[str | None, str | None, float | None]:
    """Lobstr v2 error envelope, tolerating the older flat shape too."""
    try:
        body = resp.json()
    except ValueError:
        return None, (resp.text[:300] or None), None
    if not isinstance(body, dict):
        return None, str(body)[:300], None
    err = body.get("error")
    retry_after = body.get("retry_after")
    if isinstance(err, dict):
        code = err.get("code") or err.get("type")
        msg = err.get("message") or err.get("detail")
        retry_after = retry_after if retry_after is not None else err.get("retry_after")
    else:
        code = body.get("code") or body.get("type")
        msg = err if isinstance(err, str) else body.get("detail") or body.get("message")
    try:
        retry_after = float(retry_after) if retry_after is not None else None
    except (TypeError, ValueError):
        retry_after = None
    return (str(code) if code else None), (str(msg) if msg else None), retry_after


def _idempotency_key(body: dict) -> str:
    raw = json.dumps(body, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return "wrapped-" + hashlib.sha256(raw).hexdigest()[:48]  # 56 printable chars


class LobstrClient:
    def __init__(self, api_key: str, base_url: str = DEFAULT_BASE, timeout: int = 90,
                 session: requests.Session | None = None, sleep=time.sleep):
        if not api_key:
            raise LobstrError("LOBSTR_API_KEY is empty. Fill it in pipeline/.env")
        self.base = base_url.rstrip("/")
        self.timeout = timeout
        self.sleep = sleep
        self.s = session or requests.Session()
        self.s.headers.update({"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"})

    # ------------------------------------------------------------------ plumbing
    def _url(self, path: str) -> str:
        return path if path.startswith("http") else f"{self.base}{path}"

    def _request(self, method: str, path: str, body: dict | None = None, attempts: int = 6) -> Any:
        url = self._url(path)
        headers = {"Idempotency-Key": _idempotency_key(body)} if body is not None else {}
        last = "no attempt made"
        for i in range(attempts):
            try:
                r = self.s.request(method, url, json=body, headers=headers or None, timeout=self.timeout)
            except requests.RequestException as e:
                last = f"{method} {path} network error: {e}"
                if i < attempts - 1:
                    self.sleep(2 ** i)
                    continue
                raise LobstrError(last) from e

            if r.ok:
                try:
                    return r.json()
                except ValueError as e:
                    raise LobstrError(f"{method} {path} returned non-JSON: {r.text[:200]}", status=r.status_code) from e

            code, msg, retry_after = _error_fields(r)
            detail = f"{code + ': ' if code else ''}{msg or r.text[:300]}"
            last = f"{method} {path} -> HTTP {r.status_code}: {detail}"

            if r.status_code == 409 and code == "idempotency_in_flight":
                self.sleep(2)
                continue
            if r.status_code in RETRYABLE_STATUS and i < attempts - 1:
                # 429 = X account busy (free); 5xx = site trouble (not charged).
                # Lobstr's window is ~15 minutes, so honor retry_after fully instead
                # of retrying early and burning attempts against the same window.
                wait = retry_after if retry_after is not None else min(2 ** i * 5, 60)
                self.sleep(min(max(wait, 2), 1200))
                continue
            raise LobstrError(last, code=code, status=r.status_code)
        raise LobstrError(f"{last} (gave up after {attempts} attempts)")

    # ------------------------------------------------------------------ accounts
    def get_accounts(self, site: str = "x") -> list[dict]:
        """Connected accounts on a site. GET /v2/accounts?site=x."""
        out: list[dict] = []
        path: str | None = f"/accounts?site={site}"
        for _ in range(10):
            if not path:
                break
            resp = self._request("GET", path)
            if isinstance(resp, list):
                out.extend(a for a in resp if isinstance(a, dict))
                break
            if not isinstance(resp, dict):
                break
            page = next((resp[k] for k in ("data", "accounts", "results", "items")
                         if isinstance(resp.get(k), list)), [])
            out.extend(a for a in page if isinstance(a, dict))
            nxt = resp.get("next")
            # `next` here is a path/URL, not a run body.
            path = nxt if isinstance(nxt, str) and nxt else None
        return out

    # ------------------------------------------------------------------ replies
    def replies(self, tweet: str, account: str | None = None, cursor: str | None = None,
                next_call: dict | None = None) -> dict:
        """One page of x/replies/list, in X's own ranked order (about 35 a page).

        `tweet` is an id or an x.com status URL. Omitting `account` lets Lobstr pick
        the connected account with a free slot, which also keeps the request body
        stable enough for idempotent replays.
        """
        if next_call:
            body = dict(next_call)
            opts = dict(body.get("options")) if isinstance(body.get("options"), dict) else {}
            body["options"] = opts
            opts.setdefault("tweet", tweet)
            if account:
                opts["account"] = account
        else:
            opts = {"tweet": tweet}
            if account:
                opts["account"] = account
            if cursor:
                opts["cursor"] = cursor
            body = {"source": "x", "operation": "replies/list", "options": opts}

        resp = self._request("POST", "/run", body)
        if not isinstance(resp, dict):
            raise LobstrError(f"POST /run returned {type(resp).__name__}, expected a run object")
        return resp

    # ------------------------------------------------------------------ search
    def search(self, query: str | None = None, account: str | None = None, tab: str = "top",
               cursor: str | None = None, next_call: dict | None = None) -> dict:
        """One page of x/tweets/search. Pass `next_call` (from a previous answer) to continue."""
        if not (query or next_call):
            raise ValueError("search() needs a query or a next_call")
        if next_call:
            body = dict(next_call)
            if body.get("source") and body.get("operation"):
                opts = dict(body.get("options")) if isinstance(body.get("options"), dict) else {}
                body["options"] = opts
            else:  # catalog-style {query, tab, cursor}
                opts = dict(body)
                body = {"source": "x", "operation": "tweets/search", "options": opts}
            if query:
                opts.setdefault("query", query)
            opts.setdefault("tab", (tab or "top").lower())
            if account:
                opts["account"] = account
        else:
            opts = {"query": query, "tab": (tab or "top").lower()}
            if account:
                opts["account"] = account
            if cursor:
                opts["cursor"] = cursor
            body = {"source": "x", "operation": "tweets/search", "options": opts}

        resp = self._request("POST", "/run", body)
        if not isinstance(resp, dict):
            raise LobstrError(f"POST /run returned {type(resp).__name__}, expected a run object")
        return resp


# ---------------------------------------------------------------------- helpers
def _dict_items(v: Any) -> list[dict]:
    return [x for x in v if isinstance(x, dict)]


def extract_items(resp: Any) -> list[dict]:
    """The tweet records of a run answer."""
    if isinstance(resp, list):
        return _dict_items(resp)
    if isinstance(resp, dict):
        for k in ITEM_KEYS:
            v = resp.get(k)
            if isinstance(v, list):
                return _dict_items(v)
    return []


def extract_next_call(resp: Any) -> dict | None:
    nxt = resp.get("next") if isinstance(resp, dict) else None
    return nxt if isinstance(nxt, dict) and nxt else None


def extract_cursor(resp: Any) -> str | None:
    """The opaque cursor inside `next` (handles both documented nestings)."""
    nxt = extract_next_call(resp)
    if not nxt:
        return None
    opts = nxt.get("options") if isinstance(nxt.get("options"), dict) else nxt
    c = opts.get("cursor") if isinstance(opts, dict) else None
    return c if isinstance(c, str) and c else None


def resolve_account_id(client: LobstrClient, preferred: str | None = None) -> str:
    """Pick the connected X account to search with, or return the configured one."""
    if preferred:
        return preferred
    accounts = client.get_accounts("x")
    usable = [a for a in accounts if str(a.get("site") or "x").lower() == "x"]
    ok = [a for a in usable if str(a.get("status") or "ok").lower() == "ok"]
    pool = ok or usable
    if not pool:
        raise AccountError(
            "No connected X account. Connect one in the Lobstr dashboard/extension, "
            "then check with GET /v2/accounts.",
            code="account_required",
        )
    if len(pool) > 1:
        listing = ", ".join(f"{a.get('id')} ({a.get('name') or a.get('username')}, {a.get('status')})" for a in pool)
        raise AccountError(
            f"{len(pool)} X accounts available: {listing}. "
            "Set LOBSTR_ACCOUNT_ID in .env to choose one.",
            code="multiple_accounts",
        )
    a = pool[0]
    status = str(a.get("status") or "ok").lower()
    if status != "ok":
        raise AccountError(
            f"X account {a.get('id')} is {status}"
            + (f" until {a.get('paused_until')}" if a.get("paused_until") else "")
            + ". Reconnect it, or use another account.",
            code=f"account_{status}",
        )
    aid = a.get("id") or a.get("account_id") or a.get("hash")
    if not aid:
        raise AccountError(f"Account has no recognizable id field: {list(a)}")
    return str(aid)
