from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Check = Literal["not-reviewed", "concern", "reviewer-reports-checked"]
Decision = Literal["needs-revision", "defer", "recommend-for-further-review", "reject"]


class ReviewChecks(BaseModel):
    model_config = ConfigDict(extra="forbid")

    factual: Check
    currency: Check
    originality: Check
    pedagogy: Check


class OnlineReview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    extensionDigest: str = Field(pattern=r"^[a-f0-9]{64}$")
    productId: str = Field(pattern=r"^kg-v40:[a-f0-9]{64}$")
    expectedPrevious: str = Field(pattern=r"^[a-f0-9]{64}$")
    decision: Decision
    checks: ReviewChecks
    reason: str = Field(min_length=1, max_length=2000)

    @field_validator("reason")
    @classmethod
    def nonblank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Reason is required")
        return value
