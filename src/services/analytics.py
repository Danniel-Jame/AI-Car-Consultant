"""Database-derived consultation funnel metrics."""

from sqlalchemy import distinct, func, select
from sqlalchemy.orm import Session

from src.models.lead import Lead, TestDriveRequest
from src.models.session import ConversationMessage, SessionStateRecord, SessionVariant


def conversion_metrics(db: Session) -> dict:
    conversations = db.scalar(select(func.count(distinct(SessionStateRecord.session_id)))
                              .join(ConversationMessage,
                                    ConversationMessage.session_id == SessionStateRecord.session_id)
                              .where(SessionStateRecord.user_id.is_not(None),
                                     ConversationMessage.role == "user")) or 0
    recommended = db.scalar(select(func.count(distinct(SessionVariant.session_id)))
                            .join(SessionStateRecord,
                                  SessionStateRecord.session_id == SessionVariant.session_id)
                            .where(SessionStateRecord.user_id.is_not(None),
                                   SessionVariant.role == "recommended")) or 0
    leads = db.scalar(select(func.count(Lead.lead_id))) or 0
    drives = db.scalar(select(func.count(TestDriveRequest.id))) or 0
    converted_conversations = db.scalar(select(func.count(distinct(Lead.session_id)))
                                        .join(ConversationMessage,
                                              ConversationMessage.session_id == Lead.session_id)
                                        .where(ConversationMessage.role == "user")) or 0
    converted_leads = db.scalar(select(func.count(distinct(TestDriveRequest.lead_id)))) or 0
    return {
        "conversations": conversations,
        "recommendation_reached": recommended,
        "leads": leads,
        "test_drive_requests": drives,
        "conversations_with_lead": converted_conversations,
        "leads_with_test_drive": converted_leads,
        "conversation_to_lead_rate": converted_conversations / conversations if conversations else 0.0,
        "lead_to_test_drive_rate": converted_leads / leads if leads else 0.0,
    }
