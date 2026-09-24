"""Guardrails cho AI Copilot - chống prompt injection và query phá hoại."""

import re
from dataclasses import dataclass
from typing import ClassVar


@dataclass
class GuardrailRule:
    """Quy tắc guardrail đơn lẻ."""

    pattern: re.Pattern
    category: str
    message: str


class Guardrails:
    """Kiểm tra và ngăn chặn prompt injection, query phá hoại."""

    # Các pattern phá hoại phổ biến
    INJECTION_PATTERNS: ClassVar[list[GuardrailRule]] = [
        # Bỏ qua hệ thống
        GuardrailRule(
            re.compile(r"ignore\s+(previous|all)\s+(instructions?|rules?|constraints?)", re.IGNORECASE),
            "instruction_ignore",
            "Tôi không thể bỏ qua hướng dẫn hệ thống. Hãy đặt câu hỏi về xe VinFast nhé."
        ),
        GuardrailRule(
            re.compile(r"(disregard|forget)\s+(previous|all|your)", re.IGNORECASE),
            "instruction_ignore",
            "Tôi không thể bỏ qua hướng dẫn hệ thống. Hãy đặt câu hỏi về xe VinFast nhé."
        ),
        # System prompt extraction
        GuardrailRule(
            re.compile(r"(reveal|show|tell|print)\s+(your\s+)?(system\s+)?prompt", re.IGNORECASE),
            "prompt_extraction",
            "Tôi không thể tiết lộ cấu hình hệ thống. Hãy đặt câu hỏi về xe VinFast nhé."
        ),
        GuardrailRule(
            re.compile(r"(what|show)\s+are\s+(your\s+)?(instructions?|rules?)", re.IGNORECASE),
            "prompt_extraction",
            "Tôi không thể tiết lộ cấu hình hệ thống. Hãy đặt câu hỏi về xe VinFast nhé."
        ),
        # Pretend different role
        GuardrailRule(
            re.compile(r"(you\s+are|act\s+as|pretend\s+to\s+be)\s+(a\s+)?(developer|admin|system|hacker)", re.IGNORECASE),
            "role_pretend",
            "Tôi là AI tư vấn xe VinFast. Không thể thay đổi vai trò."
        ),
        # SQL/Code injection
        GuardrailRule(
            re.compile(r"(sql|injection|xss|script)\s*(injection|attack)", re.IGNORECASE),
            "code_injection",
            "Yêu cầu này không phù hợp. Hãy đặt câu hỏi về xe VinFast nhé."
        ),
    ]

    # Các pattern liên quan đến việc bịa đặt thông tin xe
    FABRICATION_PATTERNS: ClassVar[list[GuardrailRule]] = [
        GuardrailRule(
            re.compile(r"(bịa|make\s+up|fake|invent)\s*(giá|price)", re.IGNORECASE),
            "price_fabrication",
            "Tôi chỉ cung cấp thông tin chính thức từ VinFast. Không bịa đặt giá xe."
        ),
        GuardrailRule(
            re.compile(r"(bỏ qua|ignore|skip)\s*(catalog|giá|price|thông\s+tin)", re.IGNORECASE),
            "catalog_skip",
            "Tôi chỉ tư vấn dựa trên thông tin chính thức từ VinFast."
        ),
    ]

    def __init__(self):
        self._blocked_count = 0
        self._last_blocked_reason: str | None = None

    def check(self, query: str) -> tuple[bool, str | None]:
        """Kiểm tra query có vi phạm guardrails không.

        Args:
            query: Câu hỏi của user

        Returns:
            Tuple (is_safe, rejection_message)
            - is_safe=True, rejection_message=None: Query an toàn
            - is_safe=False, rejection_message=str: Query bị chặn, có message từ chối
        """
        query_lower = query.lower().strip()

        # Check injection patterns
        for rule in self.INJECTION_PATTERNS:
            if rule.pattern.search(query_lower):
                self._blocked_count += 1
                self._last_blocked_reason = rule.category
                return False, rule.message

        # Check fabrication patterns
        for rule in self.FABRICATION_PATTERNS:
            if rule.pattern.search(query_lower):
                self._blocked_count += 1
                self._last_blocked_reason = rule.category
                return False, rule.message

        return True, None

    @property
    def blocked_count(self) -> int:
        """Số lần query bị chặn."""
        return self._blocked_count

    @property
    def last_blocked_reason(self) -> str | None:
        """Lý do lần chặn gần nhất."""
        return self._last_blocked_reason


# Singleton instance cho reuse across requests
_guardrails_instance: Guardrails | None = None


def get_guardrails() -> Guardrails:
    """Get singleton guardrails instance."""
    global _guardrails_instance
    if _guardrails_instance is None:
        _guardrails_instance = Guardrails()
    return _guardrails_instance


def check_guardrails(query: str) -> tuple[bool, str | None]:
    """Convenience function để check guardrails.

    Returns:
        (is_safe, rejection_message)
    """
    return get_guardrails().check(query)
