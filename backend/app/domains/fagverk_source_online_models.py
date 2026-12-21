from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class SourceReview(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expectedHead: str = Field(pattern=r"^[a-f0-9]{64}$")
    journal: str = Field(pattern=r"^[a-f0-9]{64}$")
    product: str = Field(pattern=r"^mu-[atq][1-4]$")
    expectedPrevious: str = Field(pattern=r"^[a-f0-9]{64}$")
    action: Literal["needs-revision", "defer", "reject", "recommend-for-further-review"]
    reason: str = Field(min_length=1, max_length=2000)

    @field_validator("reason")
    @classmethod
    def nonblank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Reason is required")
        return value.strip()
