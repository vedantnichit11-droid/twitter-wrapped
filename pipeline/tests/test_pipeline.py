import json
from pathlib import Path

import pytest

from build_wrapped import is_giveaway, is_promo, is_reply_farm, is_routine_greeting, tier_awards
from config import build_buckets, month_range
from fetch_month import run_buckets
from lobstr_client import LobstrClient, LobstrError, extract_cursor, extract_items, extract_next_call
from normalize import normalize_month
from schema import Metrics, Tweet, Wrapped

FIX = json.loads((Path(__file__).parent / "fixture_raw_month.json").read_text())


def test_month_ranges_are_half_open_and_roll_over():
    assert month_range("2026-01") == ("2026-01-01", "2026-02-01")
    assert month_range("2026-12") == ("2026-12-01", "2027-01-01")
    with pytest.raises(ValueError):
        month_range("2025-12")


def test_bucket_queries(monkeypatch):
    for name in ("GLOBAL_MIN_FAVES", "COUNTRY_MIN_FAVES", "SHAME_MIN_REPLIES"):
        monkeypatch.delenv(name, raising=False)
    b = {x.name: x for x in build_buckets("2026-03")}
    assert b["global_viral"].query == "min_faves:100000 -filter:replies since:2026-03-01 until:2026-04-01"
    assert b["hall_of_shame"].query.startswith("min_replies:20000 -filter:replies")
    assert {x.country for x in b.values() if x.kind == "country"} == {
        "US", "IN", "GB", "BR", "JP", "ID", "NG", "ES", "PH", "TH", "VN", "MY", "SG", "KR"
    }
    assert b["country_PH_1"].query.startswith("min_faves:100000")
    assert b["country_IN_1"].query.startswith("min_faves:100000")


def test_ratio_formula_matches_spec_example():
    m = Metrics(likes=512000, reposts=84000, replies=19200, quotes=11400, views=42000000, ratio_score=0.06)
    assert m.ratio_score == 0.06
    assert Metrics(likes=0, reposts=0, replies=5, quotes=1).ratio_score == 6.0  # max(likes,1)
    with pytest.raises(ValueError):
        Metrics(likes=100, reposts=0, replies=50, quotes=0, ratio_score=9)


def test_normalize_dedupes_merges_and_rejects():
    staged, stats, rejects = normalize_month("2026-01", FIX)
    ids = [t.id for t in staged.tweets]
    assert ids == ["1900000000000000001", "1900000000000000005"]  # sorted by likes
    t1 = next(t for t in staged.tweets if t.id.endswith("1"))
    assert t1.source_buckets == ["global_viral", "hall_of_shame"]
    assert t1.metrics.views == 42_000_000 and t1.author.handle == "@alice_x"
    assert t1.author.avatar_url == "https://pbs.twimg.com/a.jpg"
    assert t1.author.profile_location == "Pune, India"
    assert t1.url == "https://x.com/alice_x/status/1900000000000000001"
    assert t1.country_code is None and t1.country_confidence == "low"  # never inferred in Phase 1
    assert stats["duplicates_merged"] == 1
    assert stats["rejected:retweet"] == 1
    assert stats["rejected:promoted"] == 1
    assert stats["rejected:outside_month"] == 1
    assert stats["rejected:missing_likes"] == 1
    t5 = next(t for t in staged.tweets if t.id.endswith("5"))
    assert t5.media_urls == ["https://pbs.twimg.com/media/m.png"]
    assert t5.metrics.ratio_score == round((40000 + 3000) / 9000, 4)


def test_wrapped_roundtrip():
    staged, *_ = normalize_month("2026-01", FIX)
    tweets = [Tweet.model_validate(t.model_dump(exclude={"source_buckets"})) for t in staged.tweets]
    doc = Wrapped.model_validate({"meta": {"generated_at": "2026-12-08T00:00:00Z", "total_tweets_analyzed": len(tweets), "countries_covered": 8}, "tweets": [t.model_dump(mode="json") for t in tweets]})
    assert len(doc.tweets) == 2


def _tweet(tid: str, text: str, likes: int, replies: int = 0, quotes: int = 0, reposts: int = 0) -> Tweet:
    return Tweet.model_validate({
        "id": tid,
        "url": f"https://x.com/tester/status/{tid}",
        "created_at": "2026-01-01T00:00:00Z",
        "month": "2026-01",
        "author": {"name": "Tester", "handle": "@tester"},
        "text": text,
        "metrics": {"likes": likes, "reposts": reposts, "replies": replies, "quotes": quotes},
        "country_confidence": "low",
    })


def test_promo_and_reply_farm_filters():
    assert is_promo(_tweet("1900000000000000011", "Shop now — 20% off today", 5000))
    assert is_promo(_tweet("1900000000000000019", "LIVE worldwide exclusively on Netflix. March 21 8pm KST", 274700))
    assert not is_promo(_tweet("1900000000000000011", "Good morning!", 5000))
    # A small puzzle farm with a huge reply count is out; the same words on a
    # genuinely viral post are not swept away by the ceiling.
    assert is_reply_farm(_tweet("1900000000000000012", "Can you solve this? Only 1% can.", 4000, replies=30000))
    assert is_reply_farm(_tweet("1900000000000000014", "Which foldable suits you the most?", 171, replies=72889))
    assert not is_reply_farm(_tweet("1900000000000000013", "What do you think?", 612879, replies=20475))
    # A genuine ratio is usually a statement, so a huge reply count alone is not a farm.
    assert not is_reply_farm(_tweet("1900000000000000015", "As a Black man, I'm not impressed by flying cars.", 1773, replies=24637))
    # Cash giveaways phrased as "give ... $1,000,000" or "exactly N likes" are giveaways.
    assert is_giveaway(_tweet("1900000000000000016", "If this tweet has exactly 1 like in 24 hours I'll give that person $1,000,000", 1000000, replies=240000))
    # English and Turkish puzzle/IQ reply farms (even at 58k likes) are caught.
    assert is_reply_farm(_tweet("1900000000000000017", "Looks easy, but many people get this wrong!", 15100, replies=20500))
    assert is_reply_farm(_tweet("1900000000000000018", "Bunu çözersen, IQ seviyen ortalamanın üstündedir. çözebilir misin?", 58100, replies=157500))
    # Routine congrats tweets are dropped, while jokes are kept.
    assert is_routine_greeting(_tweet("1900000000000000019", "Congrats to Coach Brown and the @NYKnicks!", 508000))
    assert is_routine_greeting(_tweet("1900000000000000020", "Congratulations, Virginia! Stand up for democracy.", 497000))
    assert not is_routine_greeting(_tweet("1900000000000000021", "if someone ran a marathon and someone else drove 26 miles i would say congrats", 924000))


def test_awards_skip_link_only_and_score_embarrassing_by_ratio():
    from build_wrapped import award_pool, award_score

    link_only = _tweet("1900000000000000031", "https://t.co/BZuJDudLej", 900000, replies=200000, quotes=50000, reposts=100000)
    fan_announce = _tweet("1900000000000000032", "BTS WORLD TOUR ANNOUNCEMENT", 535000, replies=25000, quotes=119000, reposts=200000)
    ratioed_take = _tweet("1900000000000000033", "Terrible hot take", 2000, replies=15000, quotes=8000, reposts=500)
    link_only.author.handle = "@linkonly"
    fan_announce.author.handle = "@fan"
    ratioed_take.author.handle = "@ratioed"
    tier_awards([link_only, fan_announce, ratioed_take], log=lambda *_: None)
    assert not link_only.award_tags
    pool = award_pool("most_embarrassing", [link_only, fan_announce, ratioed_take])
    assert ratioed_take in pool and fan_announce not in pool
    assert award_score("most_embarrassing", ratioed_take) > award_score("most_embarrassing", fan_announce)


def test_manual_award_pin_overrides_score_and_veto_removes():
    a = _tweet("1900000000000000021", "more likes", 1000, replies=10)
    b = _tweet("1900000000000000022", "fewer likes", 900, replies=20)
    tier_awards([a, b], {"award_pick": {"most_viral": {"id": b.id}}, "award_veto": {}}, log=lambda *_: None)
    assert b.award_tags == ["most_viral"]
    assert "most_viral" not in a.award_tags

    a2 = _tweet("1900000000000000023", "more likes", 1000, replies=10)
    b2 = _tweet("1900000000000000024", "fewer likes", 900, replies=20)
    tier_awards([a2, b2], {"award_pick": {}, "award_veto": {b2.id: {"reason": "test"}}}, log=lambda *_: None)
    assert "most_viral" in a2.award_tags


def test_markdown_wrapped_url_is_rejected():
    staged, *_ = normalize_month("2026-01", FIX)
    d = staged.tweets[0].model_dump(mode="json", exclude={"source_buckets"})
    d["url"] = f"[{d['url']}]({d['url']})"
    with pytest.raises(ValueError):
        Tweet.model_validate(d)


class FakeClient:
    """Mimics the v2 envelope: results + a whole next call in `next`."""

    def __init__(self, empty_first=False):
        self.calls = []
        self.empty_first = empty_first

    def search(self, query=None, account=None, tab="top", cursor=None, next_call=None):
        opts = (next_call or {}).get("options", {}) if next_call else {}
        self.calls.append(opts.get("cursor") if next_call else None)
        n = len(self.calls)
        if self.empty_first and n == 1:
            return {"status": "succeeded", "count": 0, "results": [],
                    "next": {"source": "x", "operation": "tweets/search",
                             "options": {"query": query, "tab": tab, "cursor": "empty1"}}}
        results = [] if (self.empty_first and n == 1) else [{"id": str(n)}]
        return {
            "status": "succeeded",
            "count": len(results),
            "results": results,
            "next": {"source": "x", "operation": "tweets/search",
                     "options": {"query": query, "tab": tab, "cursor": f"c{n}"}} if n < 3 else None,
        }


def test_checkpoint_resume_never_refetches(tmp_path):
    ckpt = tmp_path / "2026-01.json"
    buckets = [b for b in build_buckets("2026-01") if b.name == "global_viral"]
    state = {"month": "2026-01", "buckets": {}}
    c = FakeClient()
    run_buckets(c, "acct", buckets, state, ckpt, max_pages=2, max_requests=10, log=lambda *_: None)
    assert len(c.calls) == 2
    # "restart": reload from disk, same cap -> zero new requests
    state2 = json.loads(ckpt.read_text())
    c2 = FakeClient()
    run_buckets(c2, "acct", buckets, state2, ckpt, max_pages=2, max_requests=10, log=lambda *_: None)
    assert c2.calls == []
    # raising the cap continues from the saved next call
    run_buckets(c2, "acct", buckets, state2, ckpt, max_pages=5, max_requests=10, log=lambda *_: None)
    assert c2.calls and c2.calls[0] == "c2"


def test_empty_page_is_not_the_end(tmp_path):
    """v2: an empty page still carries a cursor; keep following it."""
    ckpt = tmp_path / "2026-01.json"
    buckets = [b for b in build_buckets("2026-01") if b.name == "global_viral"]
    state = {"month": "2026-01", "buckets": {}}
    c = FakeClient(empty_first=True)
    used = run_buckets(c, "acct", buckets, state, ckpt, max_pages=2, max_requests=10, log=lambda *_: None)
    assert used == 2  # an empty first page did not end the bucket
    assert state["buckets"]["global_viral"]["done"] is False
    assert state["buckets"]["global_viral"]["pages"][0]["results"] == []
    assert state["buckets"]["global_viral"]["next"]["options"]["cursor"] == "c2"


def test_extractors():
    page = {"results": [{"id": "1"}], "next": {"source": "x", "operation": "tweets/search",
                                               "options": {"query": "q", "cursor": "cur_1"}}}
    assert extract_items(page) == [{"id": "1"}]
    assert extract_cursor(page) == "cur_1"
    assert extract_next_call(page)["options"]["cursor"] == "cur_1"
    assert extract_items({"weird": 1}) == []
    assert extract_cursor({"results": [], "next": None}) is None
    # catalog-style flat next is tolerated too
    assert extract_cursor({"next": {"query": "q", "tab": "top", "cursor": "cur_2"}}) == "cur_2"


class FakeResponse:
    def __init__(self, status, body):
        self.status_code = status
        self._body = body
        self.ok = 200 <= status < 300
        self.text = json.dumps(body)
        self.headers = {}

    def json(self):
        return self._body


class FakeSession:
    def __init__(self, responses):
        self.responses = list(responses)
        self.requests = []
        self.headers = {}

    def request(self, method, url, json=None, headers=None, timeout=None):
        # requests merges session headers into each call; mimic that.
        self.requests.append({"method": method, "url": url, "json": json,
                              "headers": {**self.headers, **(headers or {})}})
        return self.responses.pop(0)


def test_search_body_is_nested_in_options_and_uses_bearer_auth():
    s = FakeSession([FakeResponse(200, {"status": "succeeded", "results": [], "next": None})])
    c = LobstrClient("KEY123", session=s)
    c.search("min_faves:1 since:2026-01-01", account="acc_1", tab="top")
    req = s.requests[0]
    assert req["url"] == "https://api.lobstr.io/v2/run"
    assert req["json"] == {"source": "x", "operation": "tweets/search",
                           "options": {"query": "min_faves:1 since:2026-01-01", "tab": "top", "account": "acc_1"}}
    assert req["headers"]["Authorization"] == "Bearer KEY123"
    assert req["headers"]["Idempotency-Key"]


def test_busy_account_waits_retry_after_then_succeeds():
    sleeps = []
    s = FakeSession([
        FakeResponse(429, {"error": {"code": "account_rate_limited", "message": "busy"}, "retry_after": 7}),
        FakeResponse(200, {"status": "succeeded", "results": [{"id": "1"}], "next": None}),
    ])
    c = LobstrClient("KEY123", session=s, sleep=sleeps.append)
    out = c.search("q", account="acc_1")
    assert out["results"] == [{"id": "1"}]
    assert sleeps == [7]


def test_hard_error_raises_with_lobstr_code():
    s = FakeSession([FakeResponse(422, {"error": {"code": "invalid_query", "message": "bad query"}})])
    c = LobstrClient("KEY123", session=s, sleep=lambda _: None)
    with pytest.raises(LobstrError) as e:
        c.search("bad (", account="acc_1")
    assert e.value.code == "invalid_query"
    assert len(s.requests) == 1  # not retried
