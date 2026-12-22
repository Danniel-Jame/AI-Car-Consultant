"""
Script to simulate realistic customer conversations with ViVi chatbot
to populate LangSmith Tracing and Cost Dashboard.
"""
import urllib.request
import json
import time
import sys

CHAT_URL = "http://localhost:8000/api/v1/chat"

CONVERSATIONS = [
    {
        "guest_id": "guest_demo_user_01",
        "message": "Chào ViVi, mình đang tìm xe điện cho gia đình 5 người, tầm giá 650 đến 800 triệu.",
        "desc": "Tư vấn chọn xe (Recommendation)"
    },
    {
        "guest_id": "guest_demo_user_01",
        "message": "So sánh giúp mình VF 6 và VF 7 về quãng đường di chuyển và công nghệ an toàn.",
        "desc": "So sánh xe (Compare)"
    },
    {
        "guest_id": "guest_demo_user_02",
        "message": "Chi phí sạc pin và bảo dưỡng VF 5 Plus chạy dịch vụ 3000km/tháng hết bao nhiêu tiền?",
        "desc": "Tính chi phí sử dụng (TCO)"
    },
    {
        "guest_id": "guest_demo_user_02",
        "message": "Pin thuê và pin mua đứt của VinFast thì phương án nào tối ưu kinh tế hơn?",
        "desc": "Chính sách pin (Factual QA)"
    },
    {
        "guest_id": "guest_demo_user_03",
        "message": "VF 3 sạc tại nhà bằng nguồn điện dân dụng 220V mất bao lâu thì đầy?",
        "desc": "Hỏi thông số sạc pin VF 3"
    },
    {
        "guest_id": "guest_demo_user_04",
        "message": "Tôi muốn đăng ký lái thử chiếc VF 7 Plus tại Showroom Landmark 81 TP.HCM vào thứ 7 này.",
        "desc": "Yêu cầu lái thử (Test Drive)"
    },
    {
        "guest_id": "guest_demo_user_04",
        "message": "Anh tên Tuấn, số điện thoại 0918889977, nhờ showroom liên hệ xếp lịch lái thử cho anh nhé.",
        "desc": "Thu thập Lead & SĐT (Lead Capture)"
    },
    {
        "guest_id": "guest_demo_user_05",
        "message": "Hệ thống hỗ trợ lái nâng cao ADAS trên xe VinFast có những tính năng tự hành cấp độ mấy?",
        "desc": "Hỏi công nghệ xe (Factual QA)"
    },
    {
        "guest_id": "guest_demo_user_06",
        "message": "Thủ tục mua xe VinFast trả góp ngân hàng cần những giấy tờ gì và trả trước tối thiểu bao nhiêu?",
        "desc": "Tư vấn tài chính / Trả góp"
    },
    {
        "guest_id": "guest_demo_user_06",
        "message": "Cảm ơn ViVi nhiều nhé, thông tin rất đầy đủ và dễ hiểu!",
        "desc": "Kết thúc hội thoại & Feedback"
    }
]

def run():
    print(f"Bắt đầu gửi {len(CONVERSATIONS)} câu chat mẫu vào hệ thống...")
    success_count = 0
    for idx, item in enumerate(CONVERSATIONS, 1):
        print(f"[{idx}/{len(CONVERSATIONS)}] Đang gửi: {item['desc']}...")
        payload = {
            "message": item["message"],
            "guest_client_id": item["guest_id"]
        }
        req = urllib.request.Request(
            CHAT_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"}
        )
        try:
            with urllib.request.urlopen(req, timeout=45) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                intent = data.get("intent", "unknown")
                mode = data.get("response_mode", "unknown")
                print(f"   -> OK (Status: {resp.status}, Intent: {intent}, Mode: {mode})")
                success_count += 1
        except Exception as e:
            print(f"   -> Lỗi khi gửi: {e}")
        time.sleep(1.5)

    print(f"\n Hoàn tất: {success_count}/{len(CONVERSATIONS)} request thành công.")

if __name__ == "__main__":
    run()
