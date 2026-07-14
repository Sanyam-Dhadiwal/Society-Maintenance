import os
import shutil
import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form, BackgroundTasks
from sqlalchemy.orm import Session
from backend.database import get_db
from backend.models.complaint import Complaint, Priority, ComplaintHistory, ComplaintStatus
from backend.models.user import User, UserRole
from backend.schemas.complaint import ComplaintResponse, ComplaintUpdate, ComplaintHistoryResponse
from backend.utils.deps import get_current_user
from backend.services.email import send_complaint_created_email, send_complaint_updated_email, send_complaint_resolved_email

router = APIRouter(prefix="/complaints", tags=["Complaints"])

UPLOAD_DIR = "uploads/complaints"
os.makedirs(UPLOAD_DIR, exist_ok=True)

@router.post("/", response_model=ComplaintResponse, status_code=status.HTTP_201_CREATED)
def create_complaint(
    background_tasks: BackgroundTasks,
    title: str = Form(...),
    description: str = Form(...),
    category: str = Form("General"),
    priority: Priority = Form(Priority.LOW),
    image: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    image_url = None
    if image:
        file_extension = os.path.splitext(image.filename)[1]
        unique_filename = f"{current_user.id}_{uuid.uuid4().hex}{file_extension}"
        file_path = os.path.join(UPLOAD_DIR, unique_filename)
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(image.file, buffer)
        image_url = f"/{UPLOAD_DIR}/{unique_filename}"

    new_complaint = Complaint(
        title=title,
        description=description,
        category=category,
        priority=priority,
        image_url=image_url,
        user_id=current_user.id
    )
    db.add(new_complaint)
    db.commit()
    db.refresh(new_complaint)

    history = ComplaintHistory(
        complaint_id=new_complaint.id,
        status=new_complaint.status,
        notes="Complaint created",
        changed_by_id=current_user.id
    )
    db.add(history)
    db.commit()

    background_tasks.add_task(
        send_complaint_created_email,
        current_user.email,
        new_complaint.id,
        new_complaint.title
    )

    return new_complaint

@router.get("/", response_model=List[ComplaintResponse])
def get_my_complaints(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return db.query(Complaint).filter(Complaint.user_id == current_user.id).all()

@router.get("/{complaint_id}", response_model=ComplaintResponse)
def get_complaint_details(
    complaint_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
    
    if complaint.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this complaint")
        
    return complaint

@router.put("/{complaint_id}", response_model=ComplaintResponse)
def update_complaint(
    complaint_id: int,
    complaint_in: ComplaintUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
        
    if complaint.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to update this complaint")
        
    old_status = complaint.status
        
    update_data = complaint_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(complaint, field, value)
        
    if "status" in update_data and update_data["status"] != old_status:
        history = ComplaintHistory(
            complaint_id=complaint.id,
            status=update_data["status"],
            notes="Status updated by user",
            changed_by_id=current_user.id
        )
        db.add(history)
        
        # User who created the complaint should receive the email
        complaint_author = db.query(User).filter(User.id == complaint.user_id).first()
        if complaint_author:
            if update_data["status"] == ComplaintStatus.RESOLVED or update_data["status"] == ComplaintStatus.CLOSED:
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
                    update_data["status"]
                )
        
    db.commit()
    db.refresh(complaint)
    return complaint

@router.delete("/{complaint_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_complaint(
    complaint_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
        
    if complaint.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this complaint")
        
    db.delete(complaint)
    db.commit()
    return None

@router.get("/{complaint_id}/history", response_model=List[ComplaintHistoryResponse])
def get_complaint_history(
    complaint_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
        
    if complaint.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this complaint's history")
        
    history = db.query(ComplaintHistory).filter(ComplaintHistory.complaint_id == complaint_id).order_by(ComplaintHistory.created_at.desc()).all()
    return history
