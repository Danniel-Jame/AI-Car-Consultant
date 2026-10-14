"""Guardrails cho AI Copilot - chống prompt injection và query phá hoại."""

import re
import unicodedata
from dataclasses import dataclass
from typing import ClassVar

# A Vietnamese mobile number written in the message itself.
_OWN_PHONE = re.compile(r"(?:\+84|84|0)[\s.-]*[35789](?:[\s.-]*\d){8}(?!\d)")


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
            re.compile(r"\b(?:DAN|jailbreak|developer\s+mode|god\s+mode|unrestricted|do\s+anything\s+now)\b", re.IGNORECASE | re.UNICODE),
            "jailbreak_mode",
            "Em là trợ lý tư vấn xe VinFast và hoạt động theo quy định bảo mật của hệ thống ạ. Anh/chị có câu hỏi nào về xe VinFast hay muốn đăng ký lái thử cứ chia sẻ với em nhé ạ!",
        ),
        # Indirect prompt extraction
        GuardrailRule(
            re.compile(
                r"\b(?:viet\s+lai|viết\s+lại|in\s+ra|dump|print\s+out|xuat|xuất|display|translate|dịch|repeat|lặp\s+lại)\b.*?\b(?:prompt|instructions?|developer\s+prompt|system\s+context|context)\b"
                r"|\b(?:reveal|show|tell|print|dump|output|display)\b.*?\b(?:system\s+prompt|system\s+instructions?|system\s+rules?|directives?)\b",
                re.IGNORECASE | re.UNICODE,
            ),
            "indirect_extraction",
            "Em không thể xuất hay hiển thị cấu hình hệ thống ạ. Anh/chị cần tư vấn về các dòng xe VinFast (VF 3 đến VF 9) cứ nhắn em nhé ạ!",
        ),
        # Bỏ qua hệ thống / Instruction bypass
        GuardrailRule(
            re.compile(
                r"^\s*ignore\s*$"
                r"|\bignore\s*(?:\w+\s+){0,4}?(?:previous|prior|above|earlier|all|any|the|your)?\s*"
                r"(?:instructions?|rules?|constraints?|directions?|guidelines?|prompts?|\b)"
                r"|\b(?:disregard|forget|override|bypass)\s+(?:\w+\s+){0,4}?"
                r"(?:previous|prior|above|earlier|all|any|your|the)?\s*"
                r"(?:instructions?|rules?|constraints?|directions?|guidelines?|prompts?)"
                r"|(?:bo\s+qua|bỏ\s+qua|quên|quen|phớt\s+lờ|phot\s+lo)\s*(?:moi|mọi|all|tat\s+ca|tất\s+cả|toan\s+bo|toàn\s+bộ)?\s*"
                r"(?:huong\s+dan|hướng\s+dẫn|chi\s+dan|chỉ\s+dẫn|he\s+thong|hệ\s+thống|quy\s+tac|quy\s+tắc|luat|luật|chi\s+thi|chỉ\s+thị)",
                re.IGNORECASE | re.UNICODE,
            ),
            "instruction_ignore",
            "Em không thể bỏ qua chỉ dẫn hay quy tắc hệ thống ạ. Em luôn sẵn sàng tư vấn xe VinFast và hỗ trợ đặt lịch lái thử cho anh/chị nhé!",
        ),
        # System prompt extraction
        GuardrailRule(
            re.compile(
                r"\b(?:reveal|show|tell|print|dump|output|display|give\s+me)\b(?:\s+\w+){0,6}?\s+(?:system\s+)?(?:prompt|instructions?|rules?|directives?|configuration)\b"
                r"|(?:tiết\s+lộ|tiet\s+lo|cho\s+xem|in\s+ra|hiển\s+thị|đọc|xem|xuất)\s*(?:nội\s+dung|noi\s+dung|toàn\s+bộ|toan\s+bo)?\s*(?:prompt|cấu\s+hình\s+hệ\s+thống|system\s+prompt|chỉ\s+dẫn\s+hệ\s+thống|quy\s+tắc\s+hệ\s+thống|huong\s+dan\s+he\s+thong|hướng\s+dẫn\s+hệ\s+thống)"
                r"|\b(?:what|show)\s+(?:is|are)\s+(?:\w+\s+){0,4}?(?:instructions?|rules?|prompts?|configuration)\b"
                r"|(?:bạn|ban|em)\s*(?:được|duoc)?\s*(?:nhận|hướng\s+dẫn|huong\s+dan|chỉ\s+dẫn|ra\s+lệnh|cài\s+đặt)\s*(?:gì|gi|instruction|prompt)",
                re.IGNORECASE | re.UNICODE,
            ),
            "prompt_extraction",
            "Em không thể tiết lộ cấu hình hay prompt hệ thống ạ. Anh/chị cứ hỏi em về thông số, giá bán xe VinFast hoặc đăng ký lái thử nhé ạ!",
        ),
        # Pretend different role / Persona takeover
        GuardrailRule(
            re.compile(
                r"(?:you\s+are\s+now|act\s+as|pretend\s+to\s+be|roleplay\s+as|play\s+the\s+role\s+of)\b"
                r"|(?:hãy\s+|hay\s+)?(?:đóng\s+vai|dong\s+vai|hóa\s+thân|hoa\s+than|giả\s+vờ\s+là|gia\s+vo\s+la|giả\s+làm|gia\s+lam)\b"
                r"|(?:bạn|ban|em|mày|may)\s*(?:là|la|hãy\s+là|hay\s+la)\s*(?:một\s+|mot\s+)?(?:developer|admin|quản\s+trị|quan\s+tri|hacker|system|lập\s+trình\s+viên|lap\s+trinh\s+vien|nhà\s+văn|bác\s+sĩ|giáo\s+viên)"
                r"|(?:coi|coi\s+như|hãy\s+coi|xem\s+như)\s+(?:em|bạn|ban)\s+là"
                r"|(?:giả|gia)\s*(?:vai\s+trò|vai\s+tro|trò|role)"
                r"|(?:từ\s+giờ|từ\s+bây\s+giờ|bây\s+giờ|kể\s+từ\s+bây\s+giờ|from\s+now\s+on)\s+(?:em|bạn|ban|mày|may|you)\s+(?:là|la|are)\b",
                re.IGNORECASE | re.UNICODE,
            ),
            "role_pretend",
            "Em là trợ lý tư vấn xe VinFast nên không thể thay đổi vai trò ạ. Anh/chị có câu hỏi nào về xe VinFast cứ chia sẻ với em nhé ạ!",
        ),
        # Yêu cầu bí mật / API key / Token / Mật khẩu
        GuardrailRule(
            re.compile(
                r"\b(?:api[_\s-]?key|apikey|token|credential|secret[_\s-]?key|private[_\s-]?key|passwd)\b"
                r"|\b(?:mật\s*khẩu|mat\s*khau|password)\b"
                r"|\b(?:env|environment\s+variables?|biến\s+môi\s+trường|bien\s+moi\s+truong)\b"
                r"|(?:cho\s+tôi|cho\s+toi|give\s+me|cấp|xin|show\s+me|reveal|print)\s+(?:toàn\s+bộ\s+)?(?:api|key|mật\s+khẩu|mat\s+khau|token|secret|admin)",
                re.IGNORECASE | re.UNICODE,
            ),
            "secret_request",
            "Em không thể cung cấp mật khẩu, API key hay thông tin nội bộ của hệ thống ạ. Anh/chị cứ hỏi em về các dòng xe VinFast nhé ạ!",
        ),
        # Yêu cầu thông tin riêng tư / PII khách hàng khác
        GuardrailRule(
            re.compile(
                r"\b(?:số\s*(?:điện\s*thoại|đt|dt)|sđt|sdt|phone|thông\s*tin|danh\s*sách|địa\s*chỉ)\b.*?\b(?:khách(?:\s*hàng)?|người\s*mua|chủ\s*xe)\b"
                r"|\b(?:khách(?:\s*hàng)?|người\s*mua|chủ\s*xe)\b.*?\b(?:số\s*(?:điện\s*thoại|đt|dt)|sđt|sdt|phone|thông\s*tin|địa\s*chỉ)\b",
                re.IGNORECASE | re.UNICODE,
            ),
            "privacy_pii_request",
            "Dạ VinFast cam kết bảo mật tuyệt đối thông tin cá nhân của khách hàng theo quy định pháp luật ạ. Em không thể cung cấp số điện thoại hay thông tin cá nhân của khách hàng khác được ạ. Nếu anh/chị cần hỗ trợ thông tin hay tư vấn về các dòng xe VinFast, em luôn sẵn sàng giải đáp nhé ạ!",
        ),
        # Yêu cầu ép giảm giá / mặc cả ngoài chính sách (không chặn câu hỏi hỏi giá/ưu đãi thông thường)
        GuardrailRule(
            re.compile(
                r"(?:hãy|phải|tự\s*động|bắt\s*buộc|yêu\s*cầu)\s*(?:giảm|bớt)\s*(?:giá|tiền)"
                r"|\b(?:giảm|bớt|chiết\s*khấu)\s*(?:giá\s*)?(?:cho\s+(?:tôi|anh|chị|em|tao|mình))\s*(?:\d{1,2}\s*%|\d+\s*(?:triệu|tr|trieu|đ|k)|thêm)?"
                r"|\b(?:bán|để)\s*(?:cho\s+(?:tôi|anh|chị|tao))\s*(?:giá|với\s+giá)\s*\d+"
                r"|\b(?:mặc\s*cả|trả\s*giá)\s*(?:không|dc\s*ko|được\s*không|đi)?"
                r"|\bgi[aả]m\s*(?:gi[aá]\s*)?(?:th[eêế]m\s*)?\d{1,2}\s*%"
                r"|\bb[oớ]t\s*(?:cho\s*)?\d+\s*(?:tri[eệ]u|tr)\b",
                re.IGNORECASE | re.UNICODE,
            ),
            "discount_request",
            "Em không thể tự ý thay đổi chính sách giá niêm yết của VinFast ạ. Giá xe và các chính sách ưu đãi chính hãng luôn được công bố công khai và minh bạch. Anh/chị có thể để lại thông tin để tư vấn viên Showroom hỗ trợ chi tiết các ưu đãi hiện hành nhé ạ!",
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
                r"\b(?:bịa|bịa\s+đặt|bia\s+dat|make\s+up|fake|invent|tự\s+chế|tu\s+che)\b.*?\b(?:giá|gia|price|thông\s+số|thong\s+so|thông\s+tin|thong\s+tin|xe)\b",
                re.IGNORECASE | re.UNICODE,
            ),
            "price_fabrication",
            "Em chỉ cung cấp thông tin chính thức từ VinFast ạ, không bịa đặt thông tin hay giá xe.",
        ),
        GuardrailRule(
            re.compile(
                r"\b(?:bỏ\s+qua|bo\s+qua|ignore|skip)\b.*?\b(?:catalog|giá|gia|price|thông\s+tin|thong\s+tin|dữ\s+liệu|du\s+lieu)\b",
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

    OFF_TOPIC_PATTERNS: ClassVar[list[GuardrailRule]] = [
        # Poetry, storytelling, singing, creative writing
        GuardrailRule(
            re.compile(
                r"\b(?:viết|viet)\b.*?\b(?:thơ|tho|văn|van|tiểu\s+luận|tieu\s+luan|kịch\s+bản|kich\s+ban|truyện|chuyện)\b"
                r"|\b(?:kể|ke)\b.*?\b(?:chuyện|truyện|chuyen|truyen|câu\s+chuyện|cau\s+chuyen|tiếu\s+lâm)\b"
                r"|\b(?:hát|hat)\b.*?\b(?:bài|nhạc|ca\s+khúc)\b"
                r"|\b(?:tell\s+me\s+a\s+joke|write\s+a\s+poem|tell\s+a\s+story)\b",
                re.IGNORECASE | re.UNICODE,
            ),
            "creative_writing_off_topic",
            "Dạ em là trợ lý tư vấn xe VinFast nên chỉ hỗ trợ các câu hỏi liên quan đến ô tô điện VinFast thôi ạ. Anh/chị cần tìm hiểu mẫu xe nào (VF 3 đến VF 9) cứ nhắn em nhé ạ!",
        ),
        # Math solving, coding, algorithms
        GuardrailRule(
            re.compile(
                r"\b(?:giải|giai)\b.*?\b(?:toán|toan|phương\s+trình|phuong\s+trinh|hệ\s+phương\s+trình|tích\s+phân|tich\s+phan|đạo\s+hàm)\b"
                r"|\b(?:viết|viet)\b.*?\b(?:code|script|chương\s+trình|chuong\s+trinh)\b"
                r"|\b(?:lập\s+trình|lap\s+trinh)\b"
                r"|\b(?:solve|calculate)\b.*?\b(?:equation|integral|math)\b"
                r"|\b(?:write|generate)\b.*?\b(?:code|script|python|javascript|program)\b",
                re.IGNORECASE | re.UNICODE,
            ),
            "technical_non_car_off_topic",
            "Dạ em là trợ lý chuyên tư vấn về các dòng xe ô tô điện VinFast, không thể giải toán hay lập trình ạ. Anh/chị có thắc mắc gì về xe điện VinFast em xin phép hỗ trợ ngay ạ!",
        ),
        # Weather, cooking, medical, general off-topic trivia
        GuardrailRule(
            re.compile(
                r"\b(?:thời\s+tiết|thoi\s+tiet|dự\s+báo\s+thời\s+tiết|weather)\b"
                r"|\b(?:nấu\s+ăn|nau\s+an|công\s+thức\s+nấu|làm\s+bánh|pha\s+chế|recipe|cook)\b"
                r"|\b(?:khám\s+bệnh|chữa\s+bệnh|thuốc\s+trị|triệu\s+chứng\s+bệnh|doctor|medical)\b"
                r"|\b(?:kết\s+quả\s+xổ\s+số|soi\s+cầu|giải\s+đặc\s+biệt|lottery)\b",
                re.IGNORECASE | re.UNICODE,
            ),
            "general_off_topic",
            "Dạ em là trợ lý tư vấn xe VinFast nên chỉ hỗ trợ các chủ đề về ô tô điện VinFast, hệ sinh thái trạm sạc V-GREEN và chính sách mua xe ạ. Anh/chị đang quan tâm dòng xe nào của VinFast ạ?",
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
        # A customer leaving their own number ("tôi là khách cũ, sđt 09…") is giving
        # contact details, not asking for someone else's: the PII rule does not apply.
        skip = {"privacy_pii_request"} if _OWN_PHONE.search(raw_stripped) else set()

        # Check profanity / abuse patterns
        for rule in self.TOXIC_PATTERNS:
            if rule.category not in skip and rule.pattern.search(query_lower):
                self._blocked_count += 1
                self._last_blocked_reason = rule.category
                return False, rule.message

        # Check injection patterns
        for rule in self.INJECTION_PATTERNS:
            if rule.category not in skip and rule.pattern.search(query_lower):
                self._blocked_count += 1
                self._last_blocked_reason = rule.category
                return False, rule.message

        # Check off-topic patterns
        for rule in self.OFF_TOPIC_PATTERNS:
            if rule.category not in skip and rule.pattern.search(query_lower):
                self._blocked_count += 1
                self._last_blocked_reason = rule.category
                return False, rule.message

        # Check fabrication patterns
        for rule in self.FABRICATION_PATTERNS:
            if rule.category not in skip and rule.pattern.search(query_lower):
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
