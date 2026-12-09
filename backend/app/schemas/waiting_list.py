from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

class WaitingListCreate(BaseModel):
    component_id: str
    quantity: int = Field(gt=0)
    duration_days: int = Field(ge=1, le=7)
    justificativa: str = Field(
        min_length=1,
        max_length=255 )
    obs: str | None = Field(
        default=None,
        max_length=255
    )

class WaitingListResponse(BaseModel):
    id: int
    user_id: int
    component_id: int
    component_code: str
    component_name: str
    user_name: str
    quantity: int
    created_at: datetime
    duration_days: int
    justificativa: str
    obs: str | None = None
    status: str
    notified_at: datetime | None = None
    reservation_id: int | None = None
    posicao: int | None = None
    model_config = ConfigDict(
        from_attributes=True
    )