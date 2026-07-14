from pydantic import BaseModel
from typing import Dict

class DashboardStatsResponse(BaseModel):
    total_complaints: int
    open_complaints: int
    resolved_complaints: int
    in_progress_complaints: int
    overdue_complaints: int
    complaints_by_category: Dict[str, int]
    complaints_by_priority: Dict[str, int]
