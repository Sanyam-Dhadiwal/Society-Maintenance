from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from backend.models.complaint import ComplaintStatus, Priority

class ComplaintBase(BaseModel):
    title: str
    description: str
    category: str = "General"
    priority: Priority = Priority.LOW

class ComplaintCreate(ComplaintBase):
    pass

class ComplaintUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    status: Optional[ComplaintStatus] = None
    priority: Optional[Priority] = None

class ComplaintResponse(ComplaintBase):
    id: int
    status: ComplaintStatus
    image_url: Optional[str] = None
    user_id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

class ComplaintHistoryResponse(BaseModel):
    id: int
    complaint_id: int
    status: ComplaintStatus
    notes: Optional[str] = None
    changed_by_id: int
    created_at: datetime

    class Config:
        from_attributes = True
