from typing import List, Optional
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status, Query, BackgroundTasks
from sqlalchemy.orm import Session
from sqlalchemy import desc

from backend.database import get_db
from backend.models.complaint import Complaint, ComplaintStatus, Priority, ComplaintHistory
from backend.models.user import User
from backend.schemas.complaint import ComplaintResponse
from backend.utils.deps import get_current_admin
from backend.services.email import send_complaint_updated_email, send_complaint_resolved_email

router = APIRouter(prefix="/admin/complaints", tags=["Admin Complaints"])

@router.get("/", response_model=List[ComplaintResponse])
def get_all_complaints(
    status_filter: Optional[ComplaintStatus] = Query(None, alias="status"),
    priority_filter: Optional[Priority] = Query(None, alias="priority"),
    date_from: Optional[datetime] = Query(None),
    date_to: Optional[datetime] = Query(None),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    query = db.query(Complaint)
    
    if status_filter:
        query = query.filter(Complaint.status == status_filter)
    if priority_filter:
        query = query.filter(Complaint.priority == priority_filter)
    if date_from:
        query = query.filter(Complaint.created_at >= date_from)
    if date_to:
        query = query.filter(Complaint.created_at <= date_to)
        
    return query.order_by(desc(Complaint.created_at)).all()

@router.put("/{complaint_id}/status", response_model=ComplaintResponse)
def update_complaint_status(
    complaint_id: int,
    new_status: ComplaintStatus,
    background_tasks: BackgroundTasks,
    notes: Optional[str] = None,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
        
    complaint.status = new_status
    
    # Add to history
    history = ComplaintHistory(
        complaint_id=complaint.id,
        status=new_status,
        notes=notes,
        changed_by_id=current_admin.id
    )
    db.add(history)
    
    # User who created the complaint should receive the email
    complaint_author = db.query(User).filter(User.id == complaint.user_id).first()
    if complaint_author:
        if new_status == ComplaintStatus.RESOLVED or new_status == ComplaintStatus.CLOSED:
            background_tasks.add_task(
                send_complaint_resolved_email,
                complaint_author.email,
                complaint.id,
                complaint.title
            )
        else:
            background_tasks.add_task(
                send_complaint_updated_email,
                complaint_author.email,
                complaint.id,
                complaint.title,
                new_status
            )
            
    db.commit()
    db.refresh(complaint)
    
    return complaint

@router.put("/{complaint_id}/priority", response_model=ComplaintResponse)
def assign_complaint_priority(
    complaint_id: int,
    priority: Priority,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
        
    complaint.priority = priority
    db.commit()
    db.refresh(complaint)
    
    return complaint

@router.put("/{complaint_id}/close", response_model=ComplaintResponse)
def close_complaint(
    complaint_id: int,
    background_tasks: BackgroundTasks,
    notes: Optional[str] = "Complaint closed by admin",
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
        
    complaint.status = ComplaintStatus.CLOSED
    
    history = ComplaintHistory(
        complaint_id=complaint.id,
        status=ComplaintStatus.CLOSED,
        notes=notes,
        changed_by_id=current_admin.id
    )
    db.add(history)
    
    complaint_author = db.query(User).filter(User.id == complaint.user_id).first()
    if complaint_author:
        background_tasks.add_task(
            send_complaint_resolved_email,
            complaint_author.email,
            complaint.id,
            complaint.title
        )
        
    db.commit()
    db.refresh(complaint)
    
    return complaint

@router.post("/mark-overdue", response_model=List[ComplaintResponse])
def mark_overdue_complaints(
    days_overdue: int = 2,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    # Find all OPEN or IN_PROGRESS complaints older than `days_overdue`
    cutoff_date = datetime.now(timezone.utc) - timedelta(days=days_overdue)
    
    overdue_complaints = db.query(Complaint).filter(
        Complaint.status.in_([ComplaintStatus.OPEN, ComplaintStatus.IN_PROGRESS]),
        Complaint.created_at <= cutoff_date,
        Complaint.priority != Priority.HIGH
    ).all()
    
    for complaint in overdue_complaints:
        complaint.priority = Priority.HIGH
        
        history = ComplaintHistory(
            complaint_id=complaint.id,
            status=complaint.status,
            notes=f"Automatically marked as HIGH priority due to being overdue (> {days_overdue} days)",
            changed_by_id=current_admin.id
        )
        db.add(history)
        
    db.commit()
    
    return overdue_complaints
