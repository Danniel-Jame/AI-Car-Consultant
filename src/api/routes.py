"""AI Copilot API routes - Chat endpoint với đầy đủ params."""

from fastapi import APIRouter, HTTPException

from src.agents.graph import get_agent
from src.models.schemas import ChatRequest, ChatResponse

router = APIRouter()


@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest) -> ChatResponse:
    """Chat với AI agent VinFast.

    Args:
        request: ChatRequest với:
            - message: Tin nhắn từ user
            - current_profile: Profile hiện tại (optional)
            - ui_context: Context từ UI (optional)
            - session_id: Session ID (optional)

    Returns:
        ChatResponse với response từ agent
    """
    try:
        # Build initial state
        state = {
            "query": request.message,
            "history": request.history,
            "guardrail_blocked": None,
            "response": "",
        }

        # Add current profile if provided
        if request.current_profile:
            state["current_profile"] = request.current_profile

        # Add UI context if provided
        if request.ui_context:
            state["ui_context"] = request.ui_context

        # Add session_id if provided
        if request.session_id:
            state["session_id"] = request.session_id

        # Invoke agent
        agent = get_agent()
        result = await agent.ainvoke(state)

        # Extract response
        response_text = result.get("response", "")

        # If guardrail blocked, return the rejection message
        if result.get("guardrail_blocked"):
            response_text = result.get("response", "Yêu cầu không được chấp nhận.")

        # Build response
        return ChatResponse(
            response=response_text,
            intent=result.get("intent"),
            extracted_profile=result.get("extracted_profile"),
            recommendations=result.get("recommendations"),
            conflicts=result.get("conflicts"),
            needs_clarification=result.get("needs_clarification", False),
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/status")
async def agent_status():
    """Kiểm tra trạng thái agent."""
    return {"status": "ready", "agent": "LangGraph Agent v2.0 (VinFast Copilot)"}
