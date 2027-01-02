"""Wire format shared with the browser's strict decoder in bodyReader.ts."""
from datetime import date, datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, BeforeValidator, Field, field_validator, model_validator


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Identity(Strict):
    sheet: str = Field(pattern=r"^[0-9a-f]{32}$")
    revision: int = Field(ge=0, le=2147483647)
    request: str = Field(pattern=r"^[0-9a-f]{32}$")


Region = Annotated[list[float], Field(min_length=4, max_length=4)]


class Located(Strict):
    region: Region

    @model_validator(mode="after")
    def on_page(self):
        x, y, w, h = self.region
        if not (0 <= x < x + w <= 1 and 0 <= y < y + h <= 1):
            raise ValueError("region")
        return self


class Candidate(Located):
    status: Literal["candidate"]
    raw: str = Field(pattern=r"^[0-9]{1,3}(\.[0-9])?$")
    unit: Literal["cm", "kg", "%"]
    source: Literal["full", "focused"]


class Issue(Strict):
    status: Literal["missing", "duplicate", "conflict", "unreadable", "unit", "invalid"]


Outcome = Candidate | Issue


class Items(Strict):
    height: Outcome
    weight: Outcome
    skeletalMuscle: Outcome
    fatMass: Outcome
    fatPercent: Outcome

    @model_validator(mode="after")
    def check_units(self):
        for key, item in self:
            if isinstance(item, Candidate):
                unit = {"height": "cm", "fatPercent": "%"}.get(key, "kg")
                if (item.unit != unit or float(item.raw) <= 0 or
                        (unit == "%" and float(item.raw) > 100) or
                        (unit != "cm" and "." not in item.raw) or
                        (unit == "cm" and len(item.raw.split(".")[0]) < 2)):
                    raise ValueError("candidate")
        return self


def unconfirmed(value):
    if value is not False:
        raise ValueError("confirmed")
    return value


Unconfirmed = Annotated[Literal[False], BeforeValidator(unconfirmed)]


class Graph(Located):
    layout: Literal["ko-270s"]
    confirmed: Unconfirmed
    stamp: str = Field(pattern=r"^20[0-9]{2}\.[0-9]{2}\.[0-9]{2}\. *([01][0-9]|2[0-3]):[0-5][0-9]$")
    items: Items

    @field_validator("stamp")
    @classmethod
    def check_date(cls, value: str):
        if date.fromisoformat(value[:10].replace(".", "-")) > datetime.now(ZoneInfo("Asia/Seoul")).date():
            raise ValueError("future date")
        return value


class Manual(Strict):
    layout: Literal["manual"]
    confirmed: Unconfirmed
    reason: Literal["layout", "unsupported", "date_missing", "date_invalid", "date_future", "date_conflict"]


class Reply(Strict):
    identity: Identity
    result: Annotated[Graph | Manual, Field(discriminator="layout")]
