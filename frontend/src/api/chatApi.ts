import type { CustomerProfile } from '../store/useAppStore';

// Giả lập backend endpoint /api/chat
export const mockSendChatMessage = async (
  message: string, 
  currentProfile: CustomerProfile
): Promise<{ reply: string, extractedProfile?: Partial<CustomerProfile> }> => {
  
  return new Promise((resolve) => {
    setTimeout(() => {
      let reply = "Cảm ơn bạn. Bạn có thể cho biết thêm bạn thường dùng xe cho mục đích gì không?";
      let extractedProfile: Partial<CustomerProfile> = {};

      const lowerMsg = message.toLowerCase();
      
      // Giả lập bóc tách dữ liệu đơn giản (extraction logic)
      if (lowerMsg.includes("4 người") || lowerMsg.includes("4 nguoi")) {
        extractedProfile.passengerCount = 4;
        reply = "Mình đã ghi nhận gia đình 4 người. Bạn thường đi khoảng bao nhiêu km mỗi ngày và có hay đi xa không?";
      }
      
      if (lowerMsg.includes("800 triệu") || lowerMsg.includes("800 trieu") || lowerMsg.includes("800tr")) {
        extractedProfile.budgetMaxVND = 800000000;
        reply = "Với ngân sách khoảng 800 triệu, mình đang lọc ra các dòng xe phù hợp. Bạn có quan tâm đến không gian hay quãng đường di chuyển hơn?";
      }

      if (lowerMsg.includes("cuối tuần hay đi xa") || lowerMsg.includes("đi xa")) {
        extractedProfile.usageModes = [...new Set([...currentProfile.usageModes, "family", "weekend_trip"])];
        reply = "Mình đã ghi nhận. Nếu hay đi xa, bạn có muốn ưu tiên quãng đường di chuyển (Range) lớn không?";
      }

      if (lowerMsg.includes("đi làm") || lowerMsg.includes("nội đô")) {
        extractedProfile.usageModes = [...new Set([...currentProfile.usageModes, "city"])];
        reply = "Mình đã ghi nhận xe đi phố. Bạn thường đi khoảng bao nhiêu km mỗi ngày?";
      }
      
      resolve({ reply, extractedProfile });
    }, 1200); // Giả lập độ trễ AI suy nghĩ 1.2s
  });
};
