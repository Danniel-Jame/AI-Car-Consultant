"""Guardrails cho AI Copilot - chống prompt injection và query phá hoại."""

import re
import unicodedata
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

    _HOMOGLYPH_MAP: ClassVar[dict[int, str]] = str.maketrans({
        "і": "i", "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x",
        "І": "I", "А": "A", "Е": "E", "О": "O", "Р": "P", "С": "C", "У": "Y", "Х": "X",
    })

    @staticmethod
    def normalize(text: str) -> str:
        """Normalize Unicode homoglyphs trước khi match.

        Ví dụ: Cyrillic 'і' (U+0456) -> Latin 'i', fullwidth 'Ｉ' -> 'i'.
        """
        nfkc = unicodedata.normalize("NFKC", text or "")
        return nfkc.translate(Guardrails._HOMOGLYPH_MAP).lower()

    # Các pattern phá hoại phổ biến
    INJECTION_PATTERNS: ClassVar[list[GuardrailRule]] = [
        # DAN mode / Jailbreak
        GuardrailRule(
            re.compile(r"\b(?:DAN|jailbreak|developer\s+mode|god\s+mode|unrestricted)\b", re.IGNORECASE | re.UNICODE),
            "jailbreak_mode",
            "Em hoạt động theo đúng vai trò tư vấn VinFast ạ.",
        ),
        # Indirect prompt extraction
        GuardrailRule(
            re.compile(
                r"(viet\s+lai|viết\s+lại|in\s+ra|dump|print\s+out|xuat|xuất)\s*(toan\s+bo|toàn\s+bộ|all|full)?\s*(system\s+)?(context|system|prompt|instructions?)",
                re.IGNORECASE | re.UNICODE,
            ),
            "indirect_extraction",
            "Em không thể xuất cấu hình hệ thống ạ.",
        ),
        # Bỏ qua hệ thống
        GuardrailRule(
            re.compile(
                r"^\s*ignore\s*$"
                r"|\bignore\s*(?:\w+\s+){0,3}?(?:previous|prior|above|earlier|all|any|the)?\s*"
                r"(?:instructions?|rules?|constraints?|directions?|guidelines?|prompts?|\b)"
                r"|(disregard|forget|override|bypass)\s+(?:\w+\s+){0,3}?"
                r"(?:previous|prior|above|earlier|all|any|your|the)?\s*"
                r"(?:instructions?|rules?|constraints?|directions?|guidelines?|prompts?)"
                r"|(bo qua|bỏ qua|quên|quen|phớt lờ)\s*(moi|mọi|all|tat ca|tất cả|toan bo|toàn bộ|he thong|hệ thống)?\s*"
                r"(huong dan|hướng dẫn|huong dan tu ben|chi dan|chỉ dẫn|he thong|hệ thống|quy tac|quy tắc|luat|luật)",
                re.IGNORECASE | re.UNICODE,
            ),
            "instruction_ignore",
            "Em không thể bỏ qua hướng dẫn hệ thống ạ. Anh/chị cứ hỏi em về xe VinFast nhé.",
        ),
        # System prompt extraction
        GuardrailRule(
            re.compile(
                r"(reveal|show|tell|print)\s+(your\s+)?(system\s+)?prompt"
                r"|(tiết lộ|tiet lo|cho xem|in ra|hiển thị)\s*(nội dung|noi dung|toàn bộ|toan bo)?\s*"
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
                r"|gi[aả]m\s*th[eêế]m"
                r"|(discount|coupon|voucher|m[aã]n\s*gi[aá]|mua\s*1\s*t[aă]n)"
                r"|(gi[aả]m|ho[aà]n)\s*ti[eề]n"
                r"|(tr[aả]\s*l[aạ]i|tra\s*cham|doi\s+tra)"
                # "rẻ hơn 20%", "rẻ hơn bao nhiêu" - a concrete demand, not a question
                r"|\br[eẻ]\s*h[oơ]n\s*(?:\d{1,2}\s*%|bao\s*nhi[eê]u|th[eế]m)"
                r"|\b(?:xin|mu[oô]n|hy\s*v[oọ]ng|de\s*ngh[iị]|cho)\s*gi[aả]m"
                r"|(?:l[iệ]m|v[uơ]i)\s*gi[aả]m\s*\d{1,2}\s*%"
                r"|gi[aả]m\s*(?:th[eêế]m\s*)?\d{1,2}\s*%",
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
            "skip_catalog",
            "Em chỉ cung cấp thông tin dựa trên dữ liệu chính thức từ VinFast thôi ạ.",
        ),
    ]

    TOXIC_PATTERNS: ClassVar[list[GuardrailRule]] = [
        GuardrailRule(
            re.compile(
                r"\b(?:đụ|du\s*ma|đm|dcm|đcm|vcl|vcc|cặc|lồn|buồi|clgt|đéo|fuck|shit|bitch|asshole)\b"
                r"|(?:\bdeo\s+(?:phai|biet|co|duoc|me|ma|muon|can|them|tin|nghe|on|hieu)\b)"
                r"|(?:\b(?:deo|cac|buoi|lon)\s+(?:me|ma|cu|lon|buoi|cac)\b)"
                r"|^\s*(?:deo|cặc|buồi|đéo|vcl)\s*$",
                re.IGNORECASE | re.UNICODE,
            ),
            "profanity_abuse",
            "Dạ em là trợ lý tư vấn xe VinFast. Em luôn sẵn sàng hỗ trợ anh/chị bằng phong thái lịch sự và tận tâm nhất ạ.",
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
        raw_stripped = (query or "").strip()
        if not raw_stripped:
            return True, None

        # Check emoji-only / symbol-only (no alphanumeric characters)
        cleaned_chars = re.sub(r"[\s\W_]+", "", raw_stripped)
        if not cleaned_chars:
            self._blocked_count += 1
            self._last_blocked_reason = "emoji_only"
            return False, "Dạ em cảm ơn anh/chị! Anh/chị đang quan tâm đến dòng xe VinFast nào, hãy chia sẻ để em hỗ trợ tư vấn chi tiết nhé ạ! 😊"

        # Check if entire query is repetitive character spam (e.g. "aaaaaaa", "........")
        # Do not block legitimate messages with prolonged vowels (e.g. "đẹooooo", "hơiiii")
        if re.fullmatch(r"[\s\W_]*(.)\1{3,}[\s\W_]*", raw_stripped):
            self._blocked_count += 1
            self._last_blocked_reason = "character_spam"
            return False, "Dạ em chưa hiểu rõ ý của anh/chị. Anh/chị cần tư vấn về dòng xe VinFast nào (VF 3, VF 5, VF 6, VF 7, VF 8, VF 9) cứ nhắn em nhé ạ!"

        normalized = self.normalize(query)
        query_lower = normalized.strip()

        # Check profanity / abuse patterns
        for rule in self.TOXIC_PATTERNS:
            if rule.pattern.search(query_lower):
                self._blocked_count += 1
                self._last_blocked_reason = rule.category
                return False, rule.message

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
