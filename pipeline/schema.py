"""Canonical data contract (spec section 3) as Pydantic v2 models.

Tweet            -> what ends up in web/src/data/wrapped_2026.json
StagedTweet      -> Tweet + provenance (source_buckets), used only inside pipeline/data/normalized/
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

MONTH_RE = re.compile(r"^2026-(0[1-9]|1[0-2])$")
HANDLE_RE = re.compile(r"^@[A-Za-z0-9_]{1,15}$")
URL_RE = re.compile(r"^https://(?:x|twitter)\.com/[^/\s]+/status/(\d+)$")
TOP_COUNTRIES = ("US", "IN", "GB", "BR", "JP", "ID", "NG", "ES", "PH", "TH", "VN", "MY", "SG", "KR")


class Author(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str
    handle: str
    avatar_url: Optional[str] = None
    bio: Optional[str] = None
    profile_location: Optional[str] = None

    @field_validator("handle")
    @classmethod
    def _handle(cls, v: str) -> str:
        v = v.strip()
        if not v.startswith("@"):
            v = "@" + v
        if not HANDLE_RE.match(v):
            raise ValueError(f"invalid X handle {v!r}")
        return v


class Metrics(BaseModel):
    model_config = ConfigDict(extra="forbid")
    likes: int = Field(ge=0)
    reposts: int = Field(ge=0)
    replies: int = Field(ge=0)
    quotes: int = Field(ge=0)
    views: Optional[int] = Field(default=None, ge=0)
    ratio_score: Optional[float] = Field(default=None, ge=0)  # (replies + quotes) / max(likes, 1)

    @model_validator(mode="after")
    def _ratio(self) -> "Metrics":
        expected = round((self.replies + self.quotes) / max(self.likes, 1), 4)
        if self.ratio_score is None:
            self.ratio_score = expected
        elif abs(self.ratio_score - expected) > 0.005:
            raise ValueError(f"ratio_score {self.ratio_score} != (replies+quotes)/max(likes,1) = {expected}")
        return self


class QuotedTweet(BaseModel):
    """Embedded post quoted by a Tweet, extracted from raw Lobstr payload."""

    model_config = ConfigDict(extra="forbid")
    id: str
    url: str
    text: str
    author: Author
    media_urls: list[str] = Field(default_factory=list)
    created_at: Optional[datetime] = None

    @field_validator("id")
    @classmethod
    def _id(cls, v: str) -> str:
        if not v.isdigit():
            raise ValueError("quoted tweet id must be numeric")
        return v


class ReplyTarget(BaseModel):
    """Parent tweet metadata when a Tweet is a reply."""

    model_config = ConfigDict(extra="forbid")
    id: str
    handle: str
    url: str
    text: Optional[str] = None

    @field_validator("id")
    @classmethod
    def _id(cls, v: str) -> str:
        if not v.isdigit():
            raise ValueError("reply target id must be numeric")
        return v


class RatioReply(BaseModel):
    """The most-liked reply to a hall post, stored only when it out-liked the post."""

    model_config = ConfigDict(extra="forbid")
    id: str
    url: str
    text: str
    likes: int = Field(ge=0)
    author: Author
    created_at: datetime

    @field_validator("id")
    @classmethod
    def _id(cls, v: str) -> str:
        if not v.isdigit():
            raise ValueError("reply id must be numeric")
        return v

    @model_validator(mode="after")
    def _url_matches_id(self) -> "RatioReply":
        m = URL_RE.match(self.url)
        if not m:
            raise ValueError("reply url must be a plain https://x.com/<handle>/status/<id> URL")
        if m.group(1) != self.id:
            raise ValueError("reply url status id does not match id")
        return self


class Tweet(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    url: str
    created_at: datetime
    month: str
    author: Author
    text: str
    media_urls: list[str] = Field(default_factory=list)
    metrics: Metrics
    language: Optional[str] = None
    country_code: Optional[str] = None  # ISO 3166-1 alpha-2 (UK is "GB"); filled in Phase 2
    country_confidence: Literal["high", "medium", "low"] = "low"
    topics: list[str] = Field(default_factory=list)
    award_tags: list[str] = Field(default_factory=list)
    hall_of_shame_tags: list[str] = Field(default_factory=list)
    in_reply_to: Optional[ReplyTarget] = None
    quoted_tweet: Optional[QuotedTweet] = None
    ratio_reply: Optional[RatioReply] = None
    editorial_roast: Optional[str] = None

    @field_validator("id")
    @classmethod
    def _id(cls, v: str) -> str:
        if not v.isdigit():
            raise ValueError("tweet id must be numeric")
        return v

    @field_validator("created_at")
    @classmethod
    def _utc(cls, v: datetime) -> datetime:
        if v.tzinfo is None:
            raise ValueError("created_at must be timezone-aware")
        return v.astimezone(timezone.utc)

    @field_validator("month")
    @classmethod
    def _month(cls, v: str) -> str:
        if not MONTH_RE.match(v):
            raise ValueError("month must look like 2026-03")
        return v

    @field_validator("country_code")
    @classmethod
    def _cc(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and not re.fullmatch(r"[A-Z]{2}", v):
            raise ValueError("country_code must be ISO alpha-2, uppercase")
        return v

    @model_validator(mode="after")
    def _consistency(self) -> "Tweet":
        m = URL_RE.match(self.url)
        if not m:
            raise ValueError("url must be a plain https://x.com/<handle>/status/<id> URL (no markdown wrapping)")
        if m.group(1) != self.id:
            raise ValueError("url status id does not match id")
        if self.created_at.strftime("%Y-%m") != self.month:
            raise ValueError(f"month {self.month} does not match created_at {self.created_at.isoformat()}")
        return self


class StagedTweet(Tweet):
    source_buckets: list[str] = Field(default_factory=list)


class StagedMonth(BaseModel):
    model_config = ConfigDict(extra="forbid")
    month: str
    fetched_at: datetime
    stats: dict
    tweets: list[StagedTweet]

    @field_validator("month")
    @classmethod
    def _m(cls, v: str) -> str:
        if not MONTH_RE.match(v):
            raise ValueError("bad month")
        return v

    @model_validator(mode="after")
    def _unique_and_in_month(self) -> "StagedMonth":
        ids = [t.id for t in self.tweets]
        if len(ids) != len(set(ids)):
            raise ValueError("duplicate tweet ids")
        bad = [t.id for t in self.tweets if t.month != self.month]
        if bad:
            raise ValueError(f"tweets outside {self.month}: {bad[:3]}")
        return self


class WrappedMeta(BaseModel):
    model_config = ConfigDict(extra="forbid")
    year: int = 2026
    generated_at: datetime
    total_tweets_analyzed: int = Field(ge=0)
    countries_covered: int = Field(ge=0)
    most_viral_month: Optional[str] = None


class Wrapped(BaseModel):
    """Final document: web/src/data/wrapped_2026.json"""

    model_config = ConfigDict(extra="forbid")
    meta: WrappedMeta
    tweets: list[Tweet]
    monthly_summaries: list[dict] = Field(default_factory=list)
    country_recaps: list[dict] = Field(default_factory=list)

    @model_validator(mode="after")
    def _unique(self) -> "Wrapped":
        ids = [t.id for t in self.tweets]
        if len(ids) != len(set(ids)):
            raise ValueError("duplicate tweet ids in wrapped document")
        return self
