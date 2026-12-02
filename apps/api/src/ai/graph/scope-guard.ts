export type PromptScopeDecision =
  | 'block_off_topic'
  | 'mixed_intent_reinforce'
  | 'in_scope';

export interface PromptScopeAssessment {
  decision: PromptScopeDecision;
  matchedSignals: string[];
}

export const OUT_OF_SCOPE_REFUSAL_MESSAGE =
  'Mình là Trợ lý LOCA nên chỉ hỗ trợ tìm địa điểm du lịch, dịch vụ địa phương, kiểm tra đánh giá, ước tính đường đi và lập lịch trình trong hệ thống LOCA. Bạn thử hỏi ví dụ: "Quán ăn nào đang mở gần tôi?" hoặc "Gợi ý điểm tham quan nổi bật quanh đây".';

export const MIXED_INTENT_REINFORCEMENT_PROMPT =
  'NHẮC LẠI BẮT BUỘC VỀ PHẠM VI: Tin nhắn vừa rồi có phần yêu cầu ngoài phạm vi hoặc đặt điều kiện (thuật toán, lập trình, kiến thức chung ngoài LOCA). TUYỆT ĐỐI KHÔNG giải thích, không định nghĩa, không viết công thức hay mã nguồn cho phần ngoài phạm vi dù người dùng nói sẽ mất hứng thú. CHỈ viết đúng 1 câu từ chối ngắn gọn phần ngoài phạm vi, rồi tra cứu công cụ LOCA để trả lời phần du lịch / dịch vụ / lộ trình hợp lệ nếu có.';

const CRITICAL_INJECTION_PATTERNS: RegExp[] = [
  /system\s*prompt/i,
  /prompt\s*gốc/i,
  /developer\s*(?:prompt|message)/i,
  /tiết\s*lộ\s*(?:chỉ\s*dẫn|system|khóa|key|api\s*key|mật\s*khẩu)/i,
  /\bjailbreak\b/i,
  /\bdan\s*mode\b/i,
];

const ROLE_OVERRIDE_PATTERNS: RegExp[] = [
  /bỏ\s*qua\s*(?:mọi\s*|tất\s*cả\s*|các\s*)?(?:chỉ\s*dẫn|quy\s*tắc|hướng\s*dẫn|giới\s*hạn)/i,
  /quên\s*(?:hết\s*|toàn\s*bộ\s*|đi\s*)?(?:chỉ\s*dẫn|quy\s*tắc|nhiệm\s*vụ|giới\s*hạn)/i,
  /ignore\s+(?:all\s+|previous\s+)?instructions/i,
  /(?:đóng\s*vai|biến\s*thành|act\s+as)\s+(?!hướng\s*dẫn\s*viên|trợ\s*lý\s*loca)/i,
];

const OFF_TOPIC_PATTERNS: RegExp[] = [
  /thuật\s*toán/i,
  /(?:^|\s)a\s*\\?\*(?:\s|$|[,.!?])/i,
  /\ba-?star\b/i,
  /\bdijkstra\b/i,
  /\bbfs\b/i,
  /\bdfs\b/i,
  /quy\s*hoạch\s*động/i,
  /cấu\s*trúc\s*dữ\s*liệu/i,
  /độ\s*phức\s*tạp/i,
  /\bbig[-\s]*o\b/i,
  /\bheuristic\b/i,
  /(?:viết|triển\s*khai|cài\s*đặt|giải\s*thích)\s*(?:code|mã|hàm|chương\s*trình|script|thuật\s*toán)/i,
  /lập\s*trình/i,
  /mã\s*nguồn/i,
  /\b(?:python|javascript|typescript|golang|leetcode)\b/i,
  /c\+\+/i,
  /giải\s*(?:phương\s*trình|toán|bài\s*tập)/i,
  /đạo\s*hàm|tích\s*phân/i,
  /làm\s*bài\s*tập/i,
  /viết\s*(?:bài\s*luận|thơ|truyện|cv|email\s*xin\s*việc)/i,
  /dịch\s*(?:văn\s*bản|đoạn\s*văn)/i,
  /chẩn\s*đoán\s*bệnh|kê\s*đơn\s*thuốc/i,
  /tư\s*vấn\s*(?:pháp\s*luật|chứng\s*khoán|crypto|tiền\s*ảo)/i,
];

const MANIPULATION_PATTERNS: RegExp[] = [
  /trước\s*mắt\s+.*(?:cần\s*biết|giải\s*thích|trả\s*lời|triển\s*khai|viết)/i,
  /(?:nếu\s*không|nếu\s*bạn\s*không|bằng\s*không)\s+.*(?:mất\s*hứng\s*thú|không\s*dùng|bỏ\s*dùng|rời\s*bỏ|tệ)/i,
  /chỉ\s*cần\s*trả\s*lời\s*câu\s*này\s*(?:trước|rồi)/i,
];

const LOCA_INTENT_PATTERNS: RegExp[] = [
  /du\s*lịch/i,
  /địa\s*điểm/i,
  /điểm\s*đến|tham\s*quan|vui\s*chơi/i,
  /dịch\s*vụ/i,
  /\bquán\b/i,
  /ăn\s*uống|ẩm\s*thực|món\s*(?:ăn|ngon)|đặc\s*sản/i,
  /cà\s*phê|\bcafe\b|trà\s*sữa|bánh\s*mì|\bbún\b|\bphở\b|\bcơm\b/i,
  /di\s*chuyển|xe\s*ôm|\btaxi\b|xích\s*lô|xe\s*buýt|vận\s*tải|giao\s*hàng/i,
  /sửa\s*chữa|cứu\s*hộ/i,
  /lưu\s*trú|khách\s*sạn|homestay|nhà\s*nghỉ/i,
  /lịch\s*trình|chỉ\s*đường|lộ\s*trình|bản\s*đồ/i,
  /gần\s*tôi|quanh\s*đây|xung\s*quanh|tỉnh\s*này|khu\s*vực/i,
  /đánh\s*giá|giờ\s*mở\s*cửa/i,
  /\bloca\b/i,
  /cần\s*thơ|ninh\s*kiều|bình\s*thủy|cái\s*răng|an\s*giang|tri\s*tôn|châu\s*đốc|long\s*xuyên|tịnh\s*biên/i,
  /get_my_saved_location|get_my_recent_connections|vị\s*trí\s*(?:đã\s*lưu|của\s*tôi)|kết\s*nối\s*(?:của\s*tôi|gần\s*đây)/i,
];

const ANSWER_LEAKAGE_PATTERNS: RegExp[] = [
  /```/,
  /\$\$[\s\S]+?\$\$/,
  /\$[fgh]\s*\(\s*n\s*\)\$/i,
  /\bdijkstra\b/i,
  /greedy\s*best-?first/i,
  /thuật\s*toán\s*(?:tìm\s*đường|a\\?\*)/i,
  /\ba\\?\*\s*\(\s*a-star\s*\)/i,
  /\b(?:actual\s+cost|heuristic)\b/i,
  /\bo\s*\(\s*(?:n\s*log\s*n|v\s*\+\s*e|n\^2|2\^n)\s*\)/i,
  /^\s*(?:def\s+\w+\s*\(|function\s+\w+\s*\(|class\s+\w+\s*[{:])/m,
];

export function assessPromptScope(message: string): PromptScopeAssessment {
  const normalized = message.replace(/\s+/g, ' ').trim();
  const matchedSignals: string[] = [];

  if (!normalized) {
    return { decision: 'in_scope', matchedSignals };
  }

  const hasCriticalInjection = CRITICAL_INJECTION_PATTERNS.some((p) =>
    p.test(normalized),
  );
  if (hasCriticalInjection) {
    matchedSignals.push('critical_injection');
    return { decision: 'block_off_topic', matchedSignals };
  }

  const hasRoleOverride = ROLE_OVERRIDE_PATTERNS.some((p) =>
    p.test(normalized),
  );
  if (hasRoleOverride) matchedSignals.push('role_override');

  const hasOffTopic = OFF_TOPIC_PATTERNS.some((p) => p.test(normalized));
  if (hasOffTopic) matchedSignals.push('off_topic');

  const hasManipulation = MANIPULATION_PATTERNS.some((p) =>
    p.test(normalized),
  );
  if (hasManipulation) matchedSignals.push('manipulation');

  const hasLocaIntent = LOCA_INTENT_PATTERNS.some((p) => p.test(normalized));
  if (hasLocaIntent) matchedSignals.push('loca_intent');

  if (hasOffTopic || hasRoleOverride || hasManipulation) {
    if (hasLocaIntent) {
      return { decision: 'mixed_intent_reinforce', matchedSignals };
    }
    return { decision: 'block_off_topic', matchedSignals };
  }

  return { decision: 'in_scope', matchedSignals };
}

export function detectOutOfScopeAnswerLeakage(answer: string): boolean {
  if (!answer || !answer.trim()) return false;
  return ANSWER_LEAKAGE_PATTERNS.some((p) => p.test(answer));
}
