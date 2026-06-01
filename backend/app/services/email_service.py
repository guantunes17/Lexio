import asyncio
import logging

import resend

from app.config import settings

logger = logging.getLogger(__name__)

_BRAND_HEADER = """
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            max-width: 560px; margin: 0 auto; padding: 40px 24px; color: #1C1917;
            background-color: #FAFAF9;">
  <p style="font-size: 20px; font-weight: 300; letter-spacing: 0.15em;
             margin: 0 0 32px; color: #1C1917;">LEXIO</p>
"""

_BRAND_FOOTER = """
  <p style="margin-top: 40px; font-size: 12px; color: #78716C; border-top: 1px solid #E7E5E4; padding-top: 20px;">
    If you didn't request this, you can safely ignore this email.
  </p>
</div>
"""


async def send_verification_email(to_email: str, name: str, token: str) -> None:
    verify_url = f"{settings.frontend_url}/verify?token={token}"
    html = (
        _BRAND_HEADER
        + f"""
  <h2 style="font-size: 22px; font-weight: 400; margin: 0 0 12px;">Verify your email</h2>
  <p style="margin: 0 0 24px; color: #44403C;">
    Hi {name}, please verify your Lexio account by clicking the button below.
  </p>
  <a href="{verify_url}"
     style="display: inline-block; padding: 12px 28px; background-color: #1C1917;
            color: #FAFAF9; text-decoration: none; border-radius: 6px;
            font-size: 14px; font-weight: 500;">
    Verify Email
  </a>
  <p style="margin-top: 20px; font-size: 13px; color: #78716C;">
    This link expires in 24 hours.
  </p>
"""
        + _BRAND_FOOTER
    )
    await _send(to_email, "Verify your Lexio account", html)


async def send_reset_email(to_email: str, name: str, token: str) -> None:
    reset_url = f"{settings.frontend_url}/reset-password?token={token}"
    html = (
        _BRAND_HEADER
        + f"""
  <h2 style="font-size: 22px; font-weight: 400; margin: 0 0 12px;">Reset your password</h2>
  <p style="margin: 0 0 24px; color: #44403C;">
    Hi {name}, click the button below to reset your Lexio password.
  </p>
  <a href="{reset_url}"
     style="display: inline-block; padding: 12px 28px; background-color: #1C1917;
            color: #FAFAF9; text-decoration: none; border-radius: 6px;
            font-size: 14px; font-weight: 500;">
    Reset Password
  </a>
  <p style="margin-top: 20px; font-size: 13px; color: #78716C;">
    This link expires in 1 hour.
  </p>
"""
        + _BRAND_FOOTER
    )
    await _send(to_email, "Reset your Lexio password", html)


async def _send(to: str, subject: str, html: str) -> None:
    if not settings.resend_api_key:
        logger.warning("RESEND_API_KEY not set — email not sent to %s", to)
        return
    try:
        resend.api_key = settings.resend_api_key
        await asyncio.to_thread(
            resend.Emails.send,
            {
                "from": settings.resend_from_email,
                "to": [to],
                "subject": subject,
                "html": html,
            },
        )
        logger.info("Email sent | to=%s subject=%s", to, subject)
    except Exception as exc:
        logger.error("Email send failed | to=%s error=%s", to, exc)
