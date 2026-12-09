#!/usr/bin/env python3
"""Zero-dependency local browser gate for Internet Wrapped 2026.

  python review_ui.py                 # http://127.0.0.1:8765, opens a browser
  python review_ui.py --port 9000 --no-open

The queue is built from web/src/data/wrapped_2026.json: verified hall posts,
current award winners, one leader per country, then the top posts by likes.
Decisions are written to data/curation.json, the same file review.py uses and
build_wrapped.py applies. This is a selection gate only: it never creates a
tweet, metric, reply, or hall receipt.
"""
from __future__ import annotations

import argparse
import json
import webbrowser
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
WRAPPED = HERE.parent / "web/src/data/wrapped_2026.json"
CURATION = HERE / "data/curation.json"

AWARD_LABELS = {
    "most_viral": "Most Viral",
    "most_controversial": "Most Controversial",
    "biggest_meltdown": "Biggest Meltdown",
    "funniest": "Funniest",
    "most_embarrassing": "Most Embarrassing",
    "biggest_ratio": "Biggest Ratio",
}
AWARD_ORDER = list(AWARD_LABELS)
DEFAULTS: dict[str, Any] = {
    "archive_exclude": {},
    "archive_include": {},
    "hall_reject": {},
    "award_veto": {},
    "award_pick": {},
    "banned_handles": [],
    "roasts": {},
}


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def read_curation() -> dict[str, Any]:
    out: dict[str, Any] = {k: ([] if isinstance(v, list) else {}) for k, v in DEFAULTS.items()}
    if not CURATION.exists():
        return out
    try:
        data = json.loads(CURATION.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return out
    for key, empty in DEFAULTS.items():
        value = data.get(key)
        if isinstance(value, type(empty)):
            out[key] = value
        elif key == "banned_handles" and isinstance(value, list):
            out[key] = value
    out["banned_handles"] = sorted(
        {str(h).strip().lstrip("@").lower() for h in out["banned_handles"] if str(h).strip()}
    )
    out["roasts"] = {
        str(k): str(v).strip() for k, v in out["roasts"].items() if str(v).strip()
    }
    return out


def save_curation(curation: dict[str, Any]) -> None:
    doc = {"updated_at": now(), **curation}
    CURATION.parent.mkdir(parents=True, exist_ok=True)
    tmp = CURATION.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(CURATION)


def remove_picks(curation: dict[str, Any], tid: str) -> None:
    for key, value in list(curation["award_pick"].items()):
        picked = value.get("id") if isinstance(value, dict) else value
        if str(picked) == tid:
            curation["award_pick"].pop(key)


def pinned_award(curation: dict[str, Any], tid: str) -> str | None:
    for key, value in curation["award_pick"].items():
        picked = value.get("id") if isinstance(value, dict) else value
        if str(picked) == tid:
            return key
    return None


def load_queue() -> list[dict[str, Any]]:
    if not WRAPPED.exists():
        raise SystemExit(f"{WRAPPED} is missing; run build_wrapped.py first")
    data = json.loads(WRAPPED.read_text(encoding="utf-8"))
    tweets = data["tweets"]
    curation = read_curation()
    banned = set(curation["banned_handles"])
    queue: list[dict[str, Any]] = []
    seen: set[str] = set()

    def add(t: dict[str, Any], bucket: str, award: str | None = None) -> None:
        tid = str(t["id"])
        if tid in seen:
            return
        seen.add(tid)
        reply = t.get("ratio_reply")
        multiple = None
        if reply:
            multiple = round(reply["likes"] / max(t["metrics"]["likes"], 1), 2)
        handle = str(t["author"]["handle"]).lstrip("@")
        pin = pinned_award(curation, tid)
        if handle.lower() in banned:
            status = "BANNED HANDLE"
        elif tid in curation["hall_reject"]:
            status = "HALL DROPPED"
        elif tid in curation["archive_exclude"]:
            status = "REJECTED"
        elif tid in curation["archive_include"]:
            status = "APPROVED"
        elif pin:
            status = f"PINNED · {AWARD_LABELS.get(pin, pin)}"
        else:
            status = "UNREVIEWED"
        queue.append(
            {
                "id": tid,
                "url": t.get("url") or "",
                "author": t["author"],
                "text": t.get("text") or "",
                "month": t.get("month"),
                "country_code": t.get("country_code"),
                "metrics": t["metrics"],
                "ratio_reply": reply,
                "multiple": multiple,
                "suggested_bucket": bucket,
                "suggested_award": award,
                "status": status,
                "roast": curation["roasts"].get(tid, ""),
            }
        )

    hall = [t for t in tweets if t.get("ratio_reply")]
    hall.sort(key=lambda t: t["ratio_reply"]["likes"] / max(t["metrics"]["likes"], 1), reverse=True)
    for t in hall:
        add(t, "hall")

    awards = [t for t in tweets if t.get("award_tags")]
    awards.sort(key=lambda t: AWARD_ORDER.index(t["award_tags"][0]) if t["award_tags"][0] in AWARD_ORDER else 99)
    for t in awards:
        add(t, "award", t["award_tags"][0])

    countries = sorted({t["country_code"] for t in tweets if t.get("country_code")})
    for cc in countries:
        top = max((t for t in tweets if t.get("country_code") == cc), key=lambda t: t["metrics"]["likes"])
        add(top, "country")

    for t in sorted(tweets, key=lambda t: t["metrics"]["likes"], reverse=True)[:40]:
        add(t, "archive")

    return queue


def decide(payload: dict[str, Any]) -> tuple[bool, str]:
    action = str(payload.get("action") or "")
    tid = str(payload.get("id") or "")
    if not tid:
        return False, "missing id"
    curation = read_curation()
    queue = {item["id"]: item for item in load_queue()}
    item = queue.get(tid)
    if item is None:
        return False, "tweet is not in the current queue"

    if action == "approve":
        curation["archive_exclude"].pop(tid, None)
        curation["archive_include"][tid] = {"reason": "browser approve", "at": now()}
        curation["hall_reject"].pop(tid, None)
        award = str(payload.get("award") or "").strip()
        if award:
            if award not in AWARD_LABELS:
                return False, "unknown award"
            if award == "biggest_ratio" and not item.get("ratio_reply"):
                return False, "biggest_ratio needs a verified reply"
            remove_picks(curation, tid)
            curation["award_pick"][award] = {"id": tid, "reason": "browser award pick", "at": now()}
    elif action == "reject":
        curation["archive_include"].pop(tid, None)
        curation["archive_exclude"][tid] = {"reason": "browser reject", "at": now()}
        curation["hall_reject"][tid] = {"reason": "browser reject", "at": now()}
        remove_picks(curation, tid)
    elif action == "ban":
        handle = str(payload.get("handle") or "").strip().lstrip("@").lower()
        if not handle:
            return False, "missing handle"
        if handle not in curation["banned_handles"]:
            curation["banned_handles"].append(handle)
        remove_picks(curation, tid)
    elif action == "roast":
        text = str(payload.get("roast") or "").strip()
        if text:
            curation["roasts"][tid] = text
        else:
            curation["roasts"].pop(tid, None)
    elif action == "clear":
        for bucket in ("archive_exclude", "archive_include", "hall_reject", "award_veto"):
            curation[bucket].pop(tid, None)
        curation["roasts"].pop(tid, None)
        remove_picks(curation, tid)
    else:
        return False, "unknown action"

    if action == "approve":
        text = str(payload.get("roast") or "").strip()
        if text:
            curation["roasts"][tid] = text
    save_curation(curation)
    return True, item["status"]


HTML_PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Internet Wrapped 2026 — Curation Gate</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #0A0A0A; color: #F5F5F5; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  main { max-width: 780px; margin: 0 auto; padding: 28px 16px 64px; }
  .top { display: flex; justify-content: space-between; gap: 12px; border-bottom: 1px solid #262626; padding-bottom: 12px; }
  .top strong { font-size: 13px; letter-spacing: .06em; }
  .count { color: #A3A3A3; font-size: 11px; }
  .card { margin-top: 18px; border: 1px solid #262626; border-radius: 6px; background: #121212; padding: 18px; }
  .meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; color: #A3A3A3; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; }
  .badge { border: 1px solid #333; border-radius: 3px; padding: 2px 6px; }
  .badge.warn { border-color: #7F1D1D; color: #FCA5A5; }
  .author { margin-top: 12px; font-size: 13px; }
  .handle { color: #A3A3A3; }
  .text { margin: 12px 0; font-family: system-ui, -apple-system, sans-serif; font-size: 15px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
  .reply { margin: 12px 0; border-left: 2px solid #DC2626; background: #171717; padding: 9px 11px; font-size: 12px; line-height: 1.5; }
  .reply b { color: #FCA5A5; }
  .metrics { color: #A3A3A3; font-size: 11px; line-height: 1.7; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 14px; }
  select, textarea, button { font-family: inherit; font-size: 12px; color: #F5F5F5; background: #0A0A0A; border: 1px solid #333; border-radius: 4px; padding: 8px; }
  textarea { width: 100%; min-height: 62px; margin-top: 8px; resize: vertical; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  button { cursor: pointer; }
  button:hover { border-color: #737373; }
  button.good { background: #166534; border-color: #166534; color: #DCFCE7; }
  button.bad { background: #991B1B; border-color: #991B1B; color: #FEE2E2; }
  button.ban { background: #450A0A; border-color: #7F1D1D; color: #FCA5A5; }
  a { color: #93C5FD; text-decoration: none; }
  .hint { margin-top: 10px; color: #737373; font-size: 10px; }
  .done { margin-top: 18px; border: 1px solid #262626; border-radius: 6px; padding: 18px; color: #A3A3A3; }
</style>
</head>
<body>
<main>
  <div class="top">
    <strong>INTERNET WRAPPED 2026 // CURATION GATE</strong>
    <span class="count" id="count">loading</span>
  </div>
  <div id="root"></div>
</main>
<script>
let queue = [];
let idx = 0;

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

function fmt(n) { return Number(n || 0).toLocaleString(); }

async function init() {
  const res = await fetch("/api/queue");
  queue = await res.json();
  render();
}

function render() {
  const root = document.getElementById("root");
  const count = document.getElementById("count");
  if (!queue.length || idx >= queue.length) {
    count.textContent = "done";
    root.innerHTML = '<div class="done">Queue complete. Run <code>python build_wrapped.py</code> to apply <code>data/curation.json</code>.</div>';
    return;
  }
  const t = queue[idx];
  const m = t.metrics || {};
  const reply = t.ratio_reply;
  const suggested = t.suggested_award ? "Award: " + t.suggested_award : (t.suggested_bucket === "hall" ? "Hall of Shame" : t.suggested_bucket);
  count.textContent = (idx + 1) + " / " + queue.length;
  const statusClass = ["REJECTED", "BANNED HANDLE", "HALL DROPPED"].includes(t.status) ? "badge warn" : "badge";
  root.innerHTML = `
    <div class="card">
      <div class="meta">
        <span class="${statusClass}">${esc(t.status)}</span>
        <span class="badge">${esc(suggested)}</span>
        <span class="badge">${esc(t.country_code || "GLOBAL")}</span>
        <span class="badge">${esc(t.month || "")}</span>
        ${t.url ? '<a href="' + esc(t.url) + '" target="_blank" rel="noreferrer">open on X ↗</a>' : ""}
      </div>
      <div class="author"><strong>${esc(t.author?.name || "")}</strong> <span class="handle">${esc(t.author?.handle || "")}</span></div>
      <div class="text">${esc(t.text)}</div>
      <div class="metrics">
        ♥ ${fmt(m.likes)} · ↻ ${fmt(m.reposts)} · 💬 ${fmt(m.replies)} · ❝ ${fmt(m.quotes)}
        ${t.multiple ? " · <b>ratio " + esc(t.multiple) + "×</b>" : ""}
      </div>
      ${reply ? `<div class="reply"><b>Top reply · ${esc(reply.author?.handle || "")} · ♥ ${fmt(reply.likes)}</b><br/>${esc(reply.text)}</div>` : ""}
      <div class="grid">
        <select id="award">
          <option value="">No award pick</option>
          <option value="most_viral" ${t.suggested_award === "most_viral" ? "selected" : ""}>Award: Most Viral</option>
          <option value="funniest" ${t.suggested_award === "funniest" ? "selected" : ""}>Award: Funniest</option>
          <option value="biggest_ratio" ${t.suggested_award === "biggest_ratio" ? "selected" : ""}>Award: Biggest Ratio</option>
          <option value="most_controversial" ${t.suggested_award === "most_controversial" ? "selected" : ""}>Award: Most Controversial</option>
          <option value="biggest_meltdown" ${t.suggested_award === "biggest_meltdown" ? "selected" : ""}>Award: Biggest Meltdown</option>
          <option value="most_embarrassing" ${t.suggested_award === "most_embarrassing" ? "selected" : ""}>Award: Most Embarrassing</option>
        </select>
        <button onclick="saveRoast()">Save roast only</button>
      </div>
      <textarea id="roast" placeholder="Optional editorial roast...">${esc(t.roast)}</textarea>
      <div class="actions">
        <button class="good" onclick="decide('approve')">[A] Approve</button>
        <button class="bad" onclick="decide('reject')">[R] Reject</button>
        <button class="ban" onclick="decide('ban')">[B] Ban handle</button>
        <button onclick="skip()">[S] Skip</button>
        <button onclick="decide('clear')">Clear decisions</button>
      </div>
      <div class="hint">A approve · R reject · B ban handle · S skip. Decisions only select or remove real posts.</div>
    </div>`;
}

async function post(action) {
  const t = queue[idx];
  const payload = {
    action,
    id: t.id,
    handle: t.author?.handle || "",
    award: document.getElementById("award")?.value || "",
    roast: document.getElementById("roast")?.value || ""
  };
  const res = await fetch("/api/decide", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    alert(err.error || "decision failed");
    return false;
  }
  return true;
}

async function decide(action) {
  if (await post(action)) { idx++; render(); }
}

async function saveRoast() {
  if (await post("roast")) { alert("Roast saved. Approve when ready."); }
}

function skip() { idx++; render(); }

document.addEventListener("keydown", e => {
  if (["TEXTAREA", "SELECT", "INPUT"].includes(document.activeElement.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === "a") { e.preventDefault(); decide("approve"); }
  if (k === "r") { e.preventDefault(); decide("reject"); }
  if (k === "b") { e.preventDefault(); decide("ban"); }
  if (k === "s") { e.preventDefault(); skip(); }
});

init();
</script>
</body>
</html>
"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args: Any) -> None:
        pass

    def _send(self, status: int, body: bytes, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _json(self, data: Any, status: int = 200) -> None:
        self._send(status, json.dumps(data).encode("utf-8"), "application/json")

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path == "/":
            self._send(200, HTML_PAGE.encode("utf-8"), "text/html; charset=utf-8")
        elif path == "/api/queue":
            try:
                self._json(load_queue())
            except SystemExit as e:
                self._json({"error": str(e)}, 500)
        else:
            self._json({"error": "not found"}, 404)

    def do_POST(self) -> None:
        if urlparse(self.path).path != "/api/decide":
            self._json({"error": "not found"}, 404)
            return
        length = int(self.headers.get("Content-Length") or 0)
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            ok, message = decide(payload)
        except (ValueError, TypeError) as e:
            ok, message = False, str(e)
        if ok:
            self._json({"ok": True})
        else:
            self._json({"error": message}, 400)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-open", action="store_true", help="do not open a browser")
    args = ap.parse_args()
    url = f"http://127.0.0.1:{args.port}"
    print(f"Curation gate: {url}")
    print(f"Queue: {len(load_queue())} cards · decisions -> {CURATION}")
    if not args.no_open:
        webbrowser.open(url)
    try:
        HTTPServer(("127.0.0.1", args.port), Handler).serve_forever()
    except KeyboardInterrupt:
        print("\nstopped")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
