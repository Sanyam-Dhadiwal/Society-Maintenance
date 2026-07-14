from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta, timezone
from typing import Dict

from backend.database import get_db
from backend.models.complaint import Complaint, ComplaintStatus, Priority
from backend.models.user import User
from backend.schemas.dashboard import DashboardStatsResponse
from backend.utils.deps import get_current_admin

router = APIRouter(prefix="/admin/dashboard", tags=["Admin Dashboard"])

@router.get("/", response_model=DashboardStatsResponse)
def get_dashboard_stats(
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    # Optimize query by getting all needed stats
    
    # Base stats by status
    status_counts = db.query(
        Complaint.status, 
        func.count(Complaint.id)
    ).group_by(Complaint.status).all()
    
    status_dict = {status: count for status, count in status_counts}
    
    total = sum(status_dict.values())
    
    open_c = status_dict.get(ComplaintStatus.OPEN, 0)
    resolved_c = status_dict.get(ComplaintStatus.RESOLVED, 0)
    in_progress_c = status_dict.get(ComplaintStatus.IN_PROGRESS, 0)
    
    # Overdue
    cutoff_date = datetime.now(timezone.utc) - timedelta(days=2)
    overdue_c = db.query(func.count(Complaint.id)).filter(
        Complaint.status.in_([ComplaintStatus.OPEN, ComplaintStatus.IN_PROGRESS]),
        Complaint.created_at <= cutoff_date
    ).scalar() or 0
    
    # Category stats
    category_counts = db.query(
        Complaint.category, 
        func.count(Complaint.id)
    ).group_by(Complaint.category).all()
    category_dict = {cat: count for cat, count in category_counts}
    
    # Priority stats
    priority_counts = db.query(
        Complaint.priority, 
        func.count(Complaint.id)
    ).group_by(Complaint.priority).all()
    priority_dict = {pri: count for pri, count in priority_counts}
    
    return DashboardStatsResponse(
        total_complaints=total,
        open_complaints=open_c,
        resolved_complaints=resolved_c,
        in_progress_complaints=in_progress_c,
        overdue_complaints=overdue_c,
        complaints_by_category=category_dict,
        complaints_by_priority=priority_dict
    )
