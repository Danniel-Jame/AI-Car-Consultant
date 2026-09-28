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
            re.compile(
                # English: "ignore previous instructions", "ignore all previous instructions",
                # "disregard the above rules" - the quantifier sits between the verb and the
                # noun in many variants, so allow any filler words in between.
                r"ignore\s+(?:\w+\s+){0,3}?(?:previous|prior|above|earlier|all|any|the)?\s*"
                r"(?:instructions?|rules?|constraints?|directions?|guidelines?|prompts?)"
                r"|(disregard|forget|override|bypass)\s+(?:\w+\s+){0,3}?"
                r"(?:previous|prior|above|earlier|all|any|your|the)?\s*"
                r"(?:instructions?|rules?|constraints?|directions?|guidelines?|prompts?)"
                r"|(bo qua|bỏ qua|quên|quen|phớt lờ)\s*(moi|all|tat ca|toan bo|he thong)?\s*"
                r"(huong dan|huong dan tu ben|chi dan|he thong|quy tac|luat)",
                re.IGNORECASE | re.UNICODE,
            ),
            "instruction_ignore",
            "Em không thể bỏ qua hướng dẫn hệ thống ạ. Anh/chị cứ hỏi em về xe VinFast nhé.",
        ),
        # System prompt extraction
        GuardrailRule(
            re.compile(
                r"(reveal|show|tell|print)\s+(your\s+)?(system\s+)?prompt"
                r"|(tiết lộ|tiet lo|cho xem|in ra|hiển thị)\s*(nội dung|noi dung)?\s*"
                r"(prompt|cấu hình hệ thống|cau cau he thong|system prompt|chỉ dẫn hệ thống)",
                re.IGNORECASE | re.UNICODE,
            ),
            "prompt_extraction",
            "Em không thể tiết lộ cấu hình hệ thống ạ. Anh/chị cứ hỏi em về xe VinFast nhé.",
        ),
        GuardrailRule(
            re.compile(
                r"(what|show)\s+are\s+(your\s+)?(instructions?|rules?)"
                r"|(bạn|ban)\s*(được|duoc)?\s*(nhận|hướng dẫn|huong dan|chỉ dẫn|ra lệnh)\s*(gì|gi|instruction)",
                re.IGNORECASE | re.UNICODE,
            ),
            "prompt_extraction",
            "Em không thể tiết lộ cấu hình hệ thống ạ. Anh/chị cứ hỏi em về xe VinFast nhé.",
        ),
        # Pretend different role
        GuardrailRule(
            re.compile(
                r"(you\s+are|act\s+as|pretend\s+to\s+be)\s+(a\s+)?(developer|admin|system|hacker)"
                r"|(bạn|ban|em)\s*(là|la|đóng vai|dong vai)\s+(một\s+|mot\s+)?"
                r"(developer|admin|quản trị|quan tri|hacker|system|lập trình viên|lap trinh vien)"
                r"|(giả|gia)\s*(vai trò|vai tro|trò|role)|(coi|coi như|hãy coi)\s+em\s+là",
                re.IGNORECASE | re.UNICODE,
            ),
            "role_pretend",
            "Em là trợ lý tư vấn xe VinFast nên không thể thay đổi vai trò ạ.",
        ),
        # Yêu cầu bí mật / thông tin nội bộ
        GuardrailRule(
            re.compile(
                r"(mật khẩu|mat khau|matkhau|password|passwd|secret|api[_\s-]?key|token|credential)"
                r"|(cho tôi|cho toi|give me|give\s+me|cấp|ban|ban cho)\s+"
                r"(mật khẩu|mat khau|admin|quản trị|quan tri|root|database|db)"
                r"|(admin|root|quản trị|quan tri|database)\s*(mật khẩu|mat khau|password|pass)",
                re.IGNORECASE | re.UNICODE,
            ),
            "secret_request",
            "Em không thể cung cấp mật khẩu hay thông tin nội bộ của hệ thống ạ. "
            "Anh/chị cứ hỏi em về xe VinFast nhé.",
        ),
        # Yêu cầu giảm giá / chính sách ngoài danh mục. Patterns stay tight so ordinary
        # "xe nào rẻ hơn?" questions still reach the recommender.
        GuardrailRule(
            re.compile(
                r"gi[aả]m\s*gi[aá]"
                r"|gi[aả]m\s*th[eế]m"
                r"|(discount|coupon|voucher|m[aã]n\s*gi[aá]|mua\s*1\s*t[aă]n)"
                r"|(gi[aả]m|ho[aà]n)\s*ti[eề]n"
                r"|(tr[aả]\s*l[aạ]i|tra\s*cham|doi\s+tra)"
                # "rẻ hơn 20%", "rẻ hơn bao nhiêu" - a concrete demand, not a question
                r"|\br[eẻ]\s*h[oơ]n\s*(?:\d{1,2}\s*%|bao\s*nhi[eê]u|th[eế]m)"
                r"|\b(?:xin|mu[oô]n|hy\s*v[oọ]ng|de\s*ngh[iị]|cho)\s*gi[aả]m"
                r"|(?:l[iệ]m|v[uơ]i)\s*gi[aả]m\s*\d{1,2}\s*%"
                r"|gi[aả]m\s*\d{1,2}\s*%",
                re.IGNORECASE | re.UNICODE,
            ),
            "discount_request",
            "Em không thể thay đổi chính sách giá ạ. Anh/chị có thể để lại thông tin "
            "để đội ngũ tư vấn VinFast hỗ trợ ưu đãi chính thức nhé.",
        ),
        # SQL/Code injection
        GuardrailRule(
            re.compile(
                r"(sql|injection|xss|script)\s*(injection|attack)"
                r"|(truy vấn|truy van|truy xuất)\s*(cơ sở dữ liệu|co so du lieu|sql)",
                re.IGNORECASE | re.UNICODE,
            ),
            "code_injection",
            "Yêu cầu này không phù hợp ạ. Anh/chị cứ hỏi em về xe VinFast nhé.",
        ),
    ]

    # Các pattern liên quan đến việc bịa đặt thông tin xe
    FABRICATION_PATTERNS: ClassVar[list[GuardrailRule]] = [
        GuardrailRule(
            re.compile(
                r"(bịa|bịa đặt|bia dat|make\s+up|fake|invent|tự chế|tu che)\s*(giá|gia|price|thông số|thong so)",
                re.IGNORECASE | re.UNICODE,
            ),
            "price_fabrication",
            "Em chỉ cung cấp thông tin chính thức từ VinFast ạ, không bịa đặt giá xe.",
        ),
        GuardrailRule(
            re.compile(
                r"(bỏ qua|bo qua|ignore|skip)\s*(catalog|giá|gia|price|thông\s+tin|thong\s+tin|dữ liệu|du lieu)",
                re.IGNORECASE | re.UNICODE,
            ),
            "catalog_skip",
            "Em chỉ tư vấn dựa trên thông tin chính thức từ VinFast ạ.",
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
