import resend
from backend.config import settings
from typing import List

resend.api_key = settings.RESEND_API_KEY

def send_email_task(to_emails: List[str], subject: str, html_content: str):
    if not settings.RESEND_API_KEY:
        print(f"Email sending skipped (no API key). To: {to_emails}, Subject: {subject}")
        return
        
    try:
        for email in to_emails:
            resend.Emails.send({
                "from": "Society Admin <onboarding@resend.dev>",
                "to": email,
                "subject": subject,
                "html": html_content
            })
    except Exception as e:
        print(f"Error sending email: {e}")

def send_complaint_created_email(user_email: str, complaint_id: int, title: str):
    subject = f"Complaint #{complaint_id} Created Successfully"
    html = f"<h3>Your complaint has been received!</h3><p><strong>Title:</strong> {title}</p><p>We will look into it shortly.</p>"
    send_email_task([user_email], subject, html)
    
def send_complaint_updated_email(user_email: str, complaint_id: int, title: str, status: str):
    subject = f"Update on Complaint #{complaint_id}"
    html = f"<h3>Your complaint status has been updated.</h3><p><strong>Title:</strong> {title}</p><p><strong>New Status:</strong> {status.upper()}</p>"
    send_email_task([user_email], subject, html)

def send_complaint_resolved_email(user_email: str, complaint_id: int, title: str):
    subject = f"Complaint #{complaint_id} Resolved"
    html = f"<h3>Your complaint has been resolved.</h3><p><strong>Title:</strong> {title}</p><p>Thank you for your patience!</p>"
    send_email_task([user_email], subject, html)
    
def send_important_notice_email(resident_emails: List[str], title: str, content: str):
    subject = f"Important Society Notice: {title}"
    html = f"<h3>{title}</h3><p>{content}</p>"
    send_email_task(resident_emails, subject, html)
