"""Send sign-up and password-reset codes by email (standard-library SMTP with STARTTLS)."""

import smtplib
from email.message import EmailMessage

from fastapi import HTTPException, status

from core.config import settings

SUBJECT = {"verify": "Your BodyZero sign-up code", "reset": "Your BodyZero password reset code"}


def send_code(to: str, code: str, purpose: str) -> None:
    if not settings.SMTP_HOST:                  # local use: the code goes to the server console, as before
        print(f"\n[OTP] Email: {to} | OTP: {code} | Purpose: {purpose}\n")
        return
    msg = EmailMessage()
    msg["Subject"], msg["From"], msg["To"] = SUBJECT.get(purpose, "Your BodyZero code"), settings.SMTP_FROM or settings.SMTP_USER, to
    msg.set_content(f"Your BodyZero code is {code}.\n\nIt expires in {settings.OTP_EXPIRE_MINUTES} minutes. "
                    "If you didn't ask for it, ignore this email.")
    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as s:
            s.starttls()
            if settings.SMTP_USER:
                s.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            s.send_message(msg)
    except (OSError, smtplib.SMTPException) as e:
        print(f"[email] could not send the code to {to}: {e!r}")      # never the code itself
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "We couldn't send the email. Try again in a minute.")
