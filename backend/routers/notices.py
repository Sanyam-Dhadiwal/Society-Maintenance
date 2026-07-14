from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query, BackgroundTasks
from sqlalchemy.orm import Session
from sqlalchemy import desc

from backend.database import get_db
from backend.models.notice import Notice
from backend.models.user import User, UserRole
from backend.schemas.notice import NoticeCreate, NoticeUpdate, NoticeResponse
from backend.utils.deps import get_current_user, get_current_admin
from backend.services.email import send_important_notice_email

router = APIRouter(prefix="/notices", tags=["Notices"])

@router.get("/", response_model=List[NoticeResponse])
def get_notices(
    is_pinned: Optional[bool] = Query(None),
    is_important: Optional[bool] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user) # Anyone logged in can view
):
    query = db.query(Notice)
    
    if is_pinned is not None:
        query = query.filter(Notice.is_pinned == is_pinned)
    if is_important is not None:
        query = query.filter(Notice.is_important == is_important)
        
    return query.order_by(desc(Notice.is_pinned), desc(Notice.created_at)).all()

@router.get("/{notice_id}", response_model=NoticeResponse)
def get_notice(
    notice_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    notice = db.query(Notice).filter(Notice.id == notice_id).first()
    if not notice:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notice not found")
    return notice

@router.post("/", response_model=NoticeResponse, status_code=status.HTTP_201_CREATED)
def create_notice(
    notice_in: NoticeCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    new_notice = Notice(
        title=notice_in.title,
        content=notice_in.content,
        is_pinned=notice_in.is_pinned,
        is_important=notice_in.is_important,
        author_id=current_admin.id
    )
    
    db.add(new_notice)
    db.commit()
    db.refresh(new_notice)
    
    if new_notice.is_important:
        residents = db.query(User.email).filter(User.role == UserRole.RESIDENT).all()
        resident_emails = [resident[0] for resident in residents]
        if resident_emails:
            background_tasks.add_task(
                send_important_notice_email,
                resident_emails,
                new_notice.title,
                new_notice.content
            )
            
    return new_notice

@router.put("/{notice_id}", response_model=NoticeResponse)
def update_notice(
    notice_id: int,
    notice_in: NoticeUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    notice = db.query(Notice).filter(Notice.id == notice_id).first()
    if not notice:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notice not found")
        
    was_important = notice.is_important
    
    update_data = notice_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(notice, field, value)
        
    db.commit()
    db.refresh(notice)
    
    if not was_important and notice.is_important:
        residents = db.query(User.email).filter(User.role == UserRole.RESIDENT).all()
        resident_emails = [resident[0] for resident in residents]
        if resident_emails:
            background_tasks.add_task(
                send_important_notice_email,
                resident_emails,
                notice.title,
                notice.content
            )
            
    return notice

@router.delete("/{notice_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_notice(
    notice_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    notice = db.query(Notice).filter(Notice.id == notice_id).first()
    if not notice:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notice not found")
        
    db.delete(notice)
    db.commit()
    return None
