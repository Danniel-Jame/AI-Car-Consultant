"""NBA (Next Best Action) level detection and CTA guidance for VinFast Sales Agent."""
from __future__ import annotations

import re
from typing import Final

BUYING_SIGNALS: Final = (
    "dat coc", "đặt cọc", "coc xe", "cọc xe", "giu xe", "giữ xe",
    "hop dong", "hợp đồng", "ky hop dong", "ký hợp đồng",
    "khuyen mai", "khuyến mãi", "uu dai", "ưu đãi", "giam gia", "giảm giá",
    "mau con hang", "màu còn hàng", "xe co san", "xe có sẵn", "giao som", "giao sớm",
    "trong tuan", "trong tuần", "trong thang", "trong tháng",
    "mua ngay", "mua gấp", "mua gap", "chot xe", "chốt xe",
)

CURIOUS_SIGNALS: Final = (
    "thu tuc", "thủ tục", "dang ky", "đăng ký",
    "bien so", "biển số", "lanh xe", "lãnh xe",
    "bao lau", "bao lâu", "the nao", "thế nào",
    "thoi gian giao", "thời gian giao",
    "lan banh", "lăn bánh", "vay ngan hang", "vay ngân hàng",
    "tra gop", "trả góp", "lai suat", "lãi suất",
)

COMPARE_OBJECTION_SIGNALS: Final = (
    "so sanh", "so sánh", "khong ben", "không bền", "kem ben", "kém bền",
    "het pin", "hết pin", "mat gia", "mất giá", "so xe", "sợ xe",
    "khac nhau", "khác nhau", "hon hay", "hơn hay", "nen lay", "nên lấy",
    "so pin", "sợ pin", "chai pin", "chay no", "cháy nổ",
)


def detect_nba_level(history: list[dict] | None, query: str = "") -> str:
    """Detect NBA level (1, 3, 4a, 4b) from recent history and current query.

    Levels:
    - 4b: Strong buying signals / ready to commit (cọc, hợp đồng, khuyến mãi, lấy xe sớm)
    - 4a: Curious & exploring procedural / operational details (thủ tục, lăn bánh, trả góp, thời gian)
    - 3: Weighing alternatives or addressing objections (so sánh, lăn tăn độ bền/pin)
    - 1: Early exploration / generic inquiry (default)
    """
    recent = [m for m in (history or []) if m.get("role") == "user"][-5:]
    all_text = " ".join(m.get("content", "") for m in recent).lower()
    if query:
        all_text = (all_text + " " + query).lower().strip()
    if not all_text:
        return "1"

    if any(s in all_text for s in BUYING_SIGNALS):
        return "4b"
    if any(s in all_text for s in CURIOUS_SIGNALS):
        return "4a"
    if any(s in all_text for s in COMPARE_OBJECTION_SIGNALS):
        return "3"
    return "1"


def get_nba_cta_instruction(level: str, topics: list[str] | None = None) -> str:
    """Return explicit instruction for LLM to craft a compelling Call To Action (CTA)."""
    topics = topics or []

    if level == "4b" or "closing" in topics:
        return (
            "HÀNH ĐỘNG TIẾP THEO (NBA Level 4b - Ready to Buy):\n"
            "- Khách hàng đang có tín hiệu quan tâm rất cao hoặc muốn sớm sở hữu xe.\n"
            "- Nhấn mạnh chính sách ưu đãi hoặc suất giao xe sớm trong tháng.\n"
            "- Kêu gọi hành động rõ ràng: mời khách hàng để lại Họ tên + Số điện thoại hoặc liên hệ Showroom gần nhất "
            "để chuyên viên gửi bảng tính giá lăn bánh chi tiết và giữ suất ưu đãi tốt nhất."
        )

    if level == "4a":
        return (
            "HÀNH ĐỘNG TIẾP THEO (NBA Level 4a - Curious & Detailed Planning):\n"
            "- Khách hàng đang tìm hiểu sâu về chi phí, thủ tục hoặc phương án tài chính.\n"
            "- Đưa ra lời mời trải nghiệm lái thử tại Showroom hoặc nhận bảng tính lăn bánh/trả góp chi tiết "
            "phù hợp nhất với kế hoạch tài chính của khách."
        )

    if level == "3":
        return (
            "HÀNH ĐỘNG TIẾP THEO (NBA Level 3 - Objection Handling & Comparison):\n"
            "- Sau khi giải tỏa lo lắng bằng dữ liệu xác thực, đưa ra lời mời lái thử thực tế tại Showroom VinFast gần nhất "
            "để khách hàng tự mình trải nghiệm độ đầm chắc của khung gầm, khả năng cách âm và độ bốc của động cơ điện."
        )

    return (
        "HÀNH ĐỘNG TIẾP THEO (NBA Level 1 - Discovery):\n"
        "- Đặt 1 câu hỏi gợi mở ngắn gọn, tự nhiên về mục đích di chuyển chính, số người đi cùng hoặc ngân sách dự kiến "
        "để giúp khách chọn đúng phiên bản vừa vặn nhất."
    )
