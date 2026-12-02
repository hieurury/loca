# Thiết kế kiến trúc và hợp đồng LOCA AI Agent (LangChain + LangGraph)

## 1. Mục tiêu và phạm vi (Phase 0 -> Phase 5)

### 1.1. Mục tiêu
Xây dựng phân hệ **LOCA AI Agent** tích hợp trực tiếp vào nền tảng hiện có (`apps/api` và `apps/web`), cho phép người dùng nhập nhu cầu bằng ngôn ngữ tự nhiên (ví dụ: lịch trình tham quan theo số ngày, tìm ẩm thực đặc sản, gợi ý dịch vụ quanh một địa danh cụ thể) và nhận kết quả **vừa đọc theo thời gian thực (Streaming SSE), vừa gắn thực thể thật trên bản đồ dùng chung**.

Hệ thống điều phối sử dụng **LangChain + LangGraph (TypeScript/ESM)** với các nguyên tắc bắt buộc:
- **Zero-Trust phân quyền:** Mọi công cụ (tool) chạy dưới ngữ cảnh quyền trích xuất từ JWT của request hiện hành; LLM không bao giờ tự sinh SQL hoặc vượt phạm vi quyền.
- **Đa nguồn LLM & Automatic Failover:** Hỗ trợ nguồn chính **Gemini API** và nguồn dự phòng cắm ghép linh hoạt (**OpenAI-compatible / Custom Adapter**), tự chuyển nguồn khi gặp giới hạn lượt hoặc sự cố upstream.
- **Strict Grounding:** Chỉ trích dẫn địa điểm du lịch và dịch vụ thật đang công khai trong cơ sở dữ liệu LOCA; thiếu danh mục hoặc thiếu dữ liệu vùng phải báo minh bạch.
- **RAG 2 bước:** Dùng ngay PostGIS + tìm kiếm tiếng Việt không dấu (`unaccent`, `pg_trgm`) ở giai đoạn MVP, sau đó nâng cấp tìm kiếm ngữ nghĩa lai với `pgvector`.

### 1.2. Phạm vi theo giai đoạn
- **Trong phạm vi đợt triển khai (Phase 0 -> Phase 5):**
  - Backend NestJS module độc lập tại `apps/api/src/ai/`.
  - Hợp đồng API REST (`POST /ai/chat`, `GET /admin/ai/status`, `POST /admin/ai/reindex`) và API Streaming SSE (`POST /ai/chat/stream`).
  - Giao diện bản đồ Web (`apps/web`): `AiAssistantPanel.vue` và `ai.service.ts` kết nối trực tiếp vào `HomePage.vue` để bay camera, mở chi tiết hoặc kích hoạt chỉ đường tới các thực thể được gợi ý.
- **Ngoài phạm vi đợt này:**
  - Chưa triển khai danh mục Lưu trú (`luu-tru`) hay nghiệp vụ đặt phòng; khi người dùng hỏi nơi ở, AI phải thông báo rõ hệ thống chưa có dữ liệu lưu trú.
  - Không thêm công cụ cho AI tự ghi cơ sở dữ liệu, tự tạo `SERVICE_REQUEST` hoặc tự đặt dịch vụ thay người dùng (nếu có hành động kết nối/chỉ đường chỉ trả về nút đề xuất để người dùng tự bấm xác nhận).
  - Chưa triển khai giao diện AI trên `apps/mobile` hoặc `apps/admin` trong đợt này (chỉ chuẩn bị sẵn API chuẩn để các client khác tiêu thụ về sau).

---

## 2. Đối chiếu tài liệu sản phẩm (Product Alignment)

Tài liệu tham chiếu sản phẩm chính thức:
- [Đặc tả yêu cầu phần mềm (SRS)](../product/SRS.md)
- [Thiết kế phân hệ Du lịch](../product/TOURISM_DESIGN.md)

| Quy tắc sản phẩm hiện hành | Cách LOCA AI Agent tuân thủ |
|---|---|
| **Độc lập Du lịch – Dịch vụ** ([TOURISM_DESIGN.md](../product/TOURISM_DESIGN.md#L138)) | Không tạo khóa ngoại hoặc bảng liên kết dữ liệu giữa `tourism_places` và `services`. AI Agent chỉ là tầng tổng hợp (`composition layer`) ở đầu ra lịch trình bằng cách tham chiếu song song `placeId` và `serviceId`. |
| **Công khai & minh bạch dữ liệu thiếu** ([TOURISM_DESIGN.md](../product/TOURISM_DESIGN.md#L31-L36)) | Chỉ đọc hồ sơ du lịch ở trạng thái `PUBLISHED` và dịch vụ `APPROVED` còn hiệu lực (`deleted_at IS NULL`, không bị đình chỉ). Các trường thiếu (`opening_hours`, `admission`, `priceFrom`/`priceTo`, v.v.) hoặc danh mục chưa có trong hệ thống (như lưu trú) phải báo thiếu rõ ràng qua `missingData[]`, tuyệt đối không suy diễn "miễn phí" hay "mở cả ngày". |
| **Hiện diện trực tuyến FR-05** ([SRS.md](../product/SRS.md#L56)) | Giữ nguyên quy định `OnlinePresenceService.visibleIds()` (TTL 90 giây) cho bản đồ khám phá và tạo yêu cầu tức thời (`mode: "realtime"`). Riêng khi AI lập kế hoạch cho chuyến đi tương lai (`mode: "planning"`), tool truy vấn dịch vụ đã duyệt (`APPROVED`, chưa xóa, chưa đình chỉ) kèm lịch phục vụ tham khảo và bắt buộc đính cờ `currentlyOnline: boolean` để không đánh đồng quán đang nghỉ/offline thành đang phục vụ ngay. |
| **Ranh giới tài liệu sản phẩm** | Chưa sửa đổi các tệp trong `docs/product/` ở Phase 0. Nếu sau nghiệm thu người dùng phê duyệt bổ sung Trợ lý AI thành yêu cầu chính thức của hệ thống, sẽ trình đề xuất cập nhật vào [SRS.md](../product/SRS.md) ở bước riêng được phê duyệt. |

---

## 3. Ngăn xếp kỹ thuật LangChain + LangGraph

### 3.1. Các gói dự kiến (cài ở Phase 1, chưa cài ở Phase 0)
Toàn bộ thư viện điều phối AI được đặt trong `apps/api/package.json` ở Phase 1:

| Gói | Vai trò dự kiến |
|---|---|
| `@langchain/core` | Kiểu dữ liệu message chuẩn (`HumanMessage`, `AIMessage`, `ToolMessage`), `StructuredTool`, `BaseChatModel`, `Embeddings`, stream events. |
| `@langchain/langgraph` | Định nghĩa `StateGraph`, `Annotation.Root`, vòng lặp điều phối `agent <-> tools`, `streamEvents` / custom stream mode, kiểm soát bước chạy và hủy theo `AbortSignal`. |
| `@langchain/google-genai` | `ChatGoogleGenerativeAI` và `GoogleGenerativeAIEmbeddings` cho nguồn chính Gemini API. |
| `@langchain/openai` | `ChatOpenAI` và `OpenAIEmbeddings` hỗ trợ nguồn dự phòng chuẩn OpenAI-compatible (tuỳ biến `baseURL`, headers, model). |
| `zod` | Định nghĩa schema đầu vào/đầu ra nghiêm ngặt cho từng LangChain tool và kiểm chứng tham số `propose_itinerary`. |

### 3.2. Lưu ý tương thích kỹ thuật cần kiểm tra ở Phase 1
- `apps/api` sử dụng ESM thuần (`"type": "module"`) với `"module": "nodenext"`, `"moduleResolution": "nodenext"`, `"target": "ES2023"`, TypeScript 6 và NestJS 12 (`apps/api/tsconfig.json`). Mọi đường dẫn import nội bộ bắt buộc giữ hậu tố `.js` theo quy ước hiện hành.
- Phiên bản `zod` phải khớp yêu cầu peer dependency của `@langchain/core` và `@langchain/langgraph` tại thời điểm cài đặt ở Phase 1; không dùng `zod/v4` nếu `@langchain/core` bản cài đặt chỉ hỗ trợ `zod@3.x` (kiểm chứng trực tiếp bằng `nest build` và `vitest` trong Phase 1).

---

## 4. Kiến trúc Đa nguồn LLM & Automatic Failover (`LlmRouterService`)

### 4.1. Cấu hình nguồn chính và nguồn dự phòng
- **Nguồn chính (`gemini`):** Khởi tạo từ `ChatGoogleGenerativeAI` qua `AI_GEMINI_API_KEY` và `AI_GEMINI_MODEL` (mặc định `gemini-2.5-flash`).
- **Nguồn dự phòng (`fallback`, tùy chọn):** Nếu chưa cấu hình đầy đủ key/model dự phòng, `LlmRouterService` tự động bỏ qua và vận hành ổn định chỉ với `gemini`. Khi kích hoạt, khởi tạo theo `AI_FALLBACK_TYPE`:
  - `openai_compatible` (mặc định): Dùng `ChatOpenAI` với `configuration.baseURL` (`AI_FALLBACK_BASE_URL`), `apiKey` (`AI_FALLBACK_API_KEY`), `model` (`AI_FALLBACK_MODEL`), hỗ trợ chọn giao thức `AI_FALLBACK_WIRE_API=chat_completions | responses`, `AI_FALLBACK_STORE=true | false` và custom headers qua `AI_FALLBACK_EXTRA_HEADERS_JSON`.
  - `gemini`: Khởi tạo thêm một `ChatGoogleGenerativeAI` dự phòng (khác key/model) khi muốn dự phòng cùng họ Gemini.
  - `custom`: Điểm mở rộng triển khai lớp con kế thừa `BaseChatModel` của `@langchain/core` khi nhà cung cấp thứ 2 có giao thức REST riêng không theo chuẩn OpenAI.
- Thứ tự ưu tiên điều khiển qua `AI_PROVIDER_ORDER=gemini,fallback` — cho phép đảo thứ tự hoặc chỉ bật một nguồn qua biến môi trường mà không cần sửa mã nguồn.

### 4.2. Cơ chế Circuit Breaker & Lỗi kích hoạt Failover
Mỗi provider có một trạng thái mạch (`CLOSED`, `OPEN`, `HALF_OPEN`) quản lý trong bộ nhớ (hoặc đồng bộ thông tin trạng thái qua `/admin/ai/status`):
- **Lỗi kích hoạt failover (`retryable / failover-eligible`):** HTTP `429` (rate limit / hết quota), HTTP `5xx`, lỗi timeout (`AI_TIMEOUT_MS`), lỗi kết nối mạng, hoặc lỗi xác thực phía nguồn hiện tại (`401`/`403`) khi còn nguồn kế tiếp hợp lệ.
- **Lỗi không kích hoạt failover:** Lỗi nghiệp vụ đầu vào của người dùng (`400 Bad Request`), lỗi hủy kết nối từ phía client (`AbortError`), hoặc lỗi vi phạm chính sách hệ thống trước khi gọi model.
- Khi một provider lỗi liên tiếp (mặc định `>= 1` lần lỗi `429`/`401`/`403` hoặc `>= 2` lần lỗi `5xx`/timeout), provider đó chuyển sang trạng thái `OPEN` trong khoảng `AI_CIRCUIT_COOLDOWN_MS` (mặc định `60000` ms). Hết cooldown chuyển `HALF_OPEN` cho phép thăm dò 1 lượt.

### 4.3. Quy tắc Failover cho Streaming (`POST /ai/chat/stream`)
1. **Trước khi token `delta` đầu tiên được phát tới client:** Nếu nguồn chính lỗi (trong bước gọi tool hoặc khi bắt đầu stream câu trả lời cuối), `LlmRouterService` tự động chuyển sang nguồn kế tiếp trong `AI_PROVIDER_ORDER`, giữ nguyên ngữ cảnh `messages` và `evidenceRegistry` hiện có, đánh dấu `meta.failoverOccurred = true` và `meta.providerUsed = 'fallback'`.
2. **Sau khi đã phát ít nhất 1 token `delta` tới client:** Tuyệt đối **không nối ghép nửa câu** của hai model khác nhau. Nếu luồng stream bị đứt giữa chừng, backend đóng provider hiện tại, ghi nhận cooldown vào circuit breaker và phát ngay SSE:
   - `event: error` với `{ "code": "STREAM_INTERRUPTED", "message": "...", "retryable": true }`
   - Khi client bấm nút **Thử lại**, circuit breaker đang ở trạng thái `OPEN` với nguồn lỗi nên request mới sẽ định tuyến thẳng sang nguồn dự phòng.

### 4.4. Quy tắc Failover cho Embedding & RAG (Phase 4)
- Các mô hình embedding khác hãng tạo không gian vector khác chiều và khác phân bố ngữ nghĩa; tuyệt đối không lấy vector từ `AI_FALLBACK_EMBEDDING_MODEL` để truy vấn trực tiếp trên cột vector được tạo bởi `AI_GEMINI_EMBEDDING_MODEL`.
- Mỗi bản ghi chỉ mục lưu tường minh `embedding_provider`, `embedding_model` và số chiều (`dimensions`).
- Nếu dịch vụ Embedding gặp `429` / timeout / lỗi mạng tại thời điểm người dùng hỏi, bộ truy xuất tự động **hạ cấp mượt** sang tìm kiếm kết hợp **PostGIS + `unaccent`/`pg_trgm`** (cơ chế Phase 2) và gắn `meta.retrievalMode = 'postgis_lexical_fallback'` — luồng chat và streaming vẫn hoàn thành bình thường.

---

## 5. Đồ thị trạng thái LangGraph (`StateGraph`) & Cơ chế Stream + Strict Grounding

### 5.1. Kiến trúc đồ thị 4 node

```mermaid
stateDiagram-v2
    [*] --> agent
    agent --> tools: "Co tool_calls & stepCount < maxSteps"
    agent --> verify_grounding: "Khong con tool_calls hoac dat maxSteps"
    tools --> agent: "Cap nhat messages & evidenceRegistry"
    verify_grounding --> finalize: "Loc ID theo whitelist & tong hop missingData"
    finalize --> [*]
```

### 5.2. Cấu trúc State (`Annotation.Root`)

| Trường State | Kiểu dữ liệu | Vai trò |
|---|---|---|
| `messages` | `BaseMessage[]` (reducer append) | Lịch sử hội thoại trong lượt chạy, gồm `SystemMessage`, `HumanMessage`, `AIMessage` và `ToolMessage`. |
| `stepCount` | `number` | Đếm số vòng lặp `agent -> tools`, chặn cứng ở `AI_MAX_TOOL_STEPS` (mặc định `6`). |
| `evidenceRegistry` | `Record<string, GroundedEntity>` | Kho chứng cứ chỉ-ghi-thêm từ tool thật (`tourism:<uuid>`, `service:<uuid>`), lưu tên, tọa độ, danh mục, trạng thái online, địa chỉ. |
| `proposedItinerary` | `ItineraryDay[] \| null` | Lịch trình cấu trúc do LLM nộp qua tool `propose_itinerary`, đã được kiểm tra từng ID ngay trong vòng lặp. |
| `missingData` | `MissingDataItem[]` | Danh sách hạng mục/khu vực không có dữ liệu trong LOCA (vd: `accommodation` tại Tri Tôn). |
| `routeCallsCount` | `number` | Đếm số lần đã gọi Goong Directions API trong lượt chạy, giới hạn bởi `AI_MAX_DIRECTIONS_CALLS` (mặc định `3`). |
| `providerUsed` | `'gemini' \| 'fallback' \| null` | Nguồn LLM cuối cùng đã tạo câu trả lời thành công. |
| `failoverOccurred` | `boolean` | `true` nếu lượt chạy có chuyển nguồn dự phòng trước khi phát token đầu tiên. |
| `retrievalMode` | `'hybrid_vector' \| 'postgis_lexical' \| 'postgis_lexical_fallback'` | Chế độ truy xuất dữ liệu thực tế đã dùng trong lượt chạy. |

### 5.3. Quy trình Stream kết hợp Strict Grounding
1. **Pha tra cứu công cụ (`agent` <-> `tools`):**
   - Trong lúc gọi công cụ, phản hồi `AIMessage` có `tool_calls` không đẩy chữ thô ra `delta`.
   - Node `tools` phát sự kiện tiến trình nội bộ (`tool_start` / `tool_end`) để controller đẩy ngay qua SSE `event: status` (ví dụ: *"Đang định vị khu vực Tri Tôn, An Giang..."*, *"Đang tìm điểm du lịch và dịch vụ..."*).
   - Mọi bản ghi du lịch hoặc dịch vụ do tool trả về được tự động nạp vào `evidenceRegistry`.
   - Khi LLM gọi tool thuần trạng thái `propose_itinerary`, tool kiểm tra ngay lập tức toàn bộ `entityId` trong lịch trình đề xuất phải có mặt trong `evidenceRegistry`. Nếu có ID không tồn tại hoặc tự bịa, tool trả lỗi cho LLM tự sửa trong bước kế tiếp (hoặc bị loại bỏ ở bước hậu kiểm).
2. **Pha Stream câu trả lời (`agent` lượt cuối):**
   - Khi mô hình không gọi thêm tool mà sinh nội dung giải thích/gợi ý bằng Markdown cho người dùng, từng token/chunk văn bản được đẩy trực tiếp qua SSE `event: delta`.
   - System prompt bắt buộc LLM chỉ trích dẫn tên và thông tin từ kết quả tool, tách rõ phần thiếu dữ liệu thay vì tự điền tên quán/khách sạn ngoài DB.
3. **Pha hậu kiểm và chốt (`verify_grounding` -> `finalize`):**
   - `verify_grounding` rà soát lại toàn bộ `proposedItinerary`, xây dựng mảng `references[]` từ whitelist `evidenceRegistry`, loại bỏ mọi mục có `id` không có trong `evidenceRegistry`, suy ra `actions[]` (nút *Xem trên bản đồ*, *Chỉ đường*, *Mở chi tiết*), và chuẩn hóa `missingData[]`.
   - `finalize` phát sự kiện SSE `event: structured` mang payload đã kiểm chứng, sau đó phát `event: done` và đóng kết nối.
   - Trên endpoint không stream (`POST /ai/chat`), đồ thị chạy hết tới `finalize` rồi trả một JSON hợp nhất tương đương `answer + structured + meta`.

---

## 6. Phân quyền Zero-Trust & Bộ Tool nghiệp vụ

### 6.1. Ngữ cảnh tác nhân (`ActorContext`)
`ActorContext` được tạo tại lớp HTTP Guard (dùng lại [OptionalJwtAuthGuard](../../apps/api/src/auth/guards/optional-jwt-auth.guard.ts) hiện có), **tuyệt đối không tin vai trò hoặc `userId` truyền trong prompt/body**:

```ts
export interface ActorContext {
  role: 'GUEST' | 'USER' | 'ADMIN';
  userId: string | null;
  isAuthenticated: boolean;
}
```

Khi khởi chạy LangGraph, `ActorContext` được truyền qua `config.configurable.actor` (không đưa vào mảng `messages` để tránh user giả mạo). Danh sách tool gắn cho model (`model.bindTools(...)`) được lọc động theo `actor.isAuthenticated`.

### 6.2. Ma trận quyền theo vai trò

| Vai trò | Endpoint được gọi | Phạm vi Tool được bind | Dữ liệu được phép đọc | Giới hạn bảo mật |
|---|---|---|---|---|
| **Guest** | `POST /ai/chat`, `POST /ai/chat/stream` | 8 tool công khai chỉ đọc + `propose_itinerary` | Địa điểm `PUBLISHED`; Dịch vụ `APPROVED`, `deleted_at IS NULL`, không đình chỉ; Đánh giá công khai (`NOT hidden`). | Không thấy `DRAFT`, `HIDDEN`, `PENDING`, `REJECTED`, báo cáo vi phạm hay bất kỳ thông tin tài khoản nào. |
| **USER** | `POST /ai/chat`, `POST /ai/chat/stream` | Toàn bộ tool của Guest + 2 tool cá nhân của chính `actor.userId` | Dữ liệu công khai + vị trí/lịch sử kết nối của **chính tài khoản đăng nhập**. | Mọi truy vấn cá nhân ép điều kiện `WHERE user_id = $actorId`. Không tự gửi request/booking thay người dùng. |
| **ADMIN** (khi chat bản đồ) | `POST /ai/chat`, `POST /ai/chat/stream` | Dùng đúng tập tool của `USER` để tránh lộ dữ liệu quản trị vào prompt chat công khai. | Như `USER`. | Tách hoàn toàn luồng vận hành AI sang endpoint riêng dưới đây. |
| **ADMIN** (vận hành AI) | `GET /admin/ai/status`, `POST /admin/ai/reindex` | Không qua LangGraph chat. | Trạng thái provider, circuit breaker, tiến độ reindex RAG. | Bảo vệ bởi `JwtAuthGuard + RolesGuard + @Roles(UserRole.ADMIN)`. Tuyệt đối không trả API key. |

### 6.3. Danh mục 11 Tool nghiệp vụ trong Phase 2

| # | Tên Tool | Quyền | Nguồn dịch vụ LOCA | Chức năng & Ràng buộc an toàn |
|---|---|---|---|---|
| 1 | `list_catalog_taxonomies` | Công khai | `TourismService`, `ServicesService` | Trả danh mục du lịch (`tourism_categories`) và danh mục/loại hình dịch vụ đang hoạt động (`is_active = true`). Giúp Agent biết ngay hệ thống có/chưa có danh mục nào (vd chưa có `luu-tru`). |
| 2 | `geocode_area` | Công khai | `MapService` + Redis | Đổi tên địa danh hành chính (vd: `"Tri Tôn, An Giang"`) sang `{ lat, lng, formattedAddress }`. Cache Redis 24 giờ theo từ khóa chuẩn hóa; tôn trọng cooldown 429 của `MapService`. |
| 3 | `search_tourism_places` | Công khai | `TourismService` / Hybrid Retriever | Tìm điểm du lịch `PUBLISHED` theo tọa độ/bán kính, `bbox`, danh mục và từ khóa (PostGIS + `unaccent`/`pg_trgm` ở Phase 2, thêm `pgvector` ở Phase 4). Tự động nạp kết quả vào `evidenceRegistry`. |
| 4 | `get_tourism_place_detail` | Công khai | `TourismService` | Lấy chi tiết điểm `PUBLISHED`: mô tả, địa chỉ, giờ mở cửa, giá vé, lưu ý tham quan, tọa độ vào cổng. Điểm không công khai trả lỗi không tìm thấy. |
| 5 | `search_services_catalog` | Công khai | `ServicesService` / Hybrid Retriever | Hỗ trợ `mode: "planning" \| "realtime"`. Chỉ lấy `APPROVED`, `deleted_at IS NULL`, chưa hết hạn đình chỉ; gắn cờ `currentlyOnline: boolean`. Lọc bán kính PostGIS, danh mục, khoảng giá và từ khóa tiếng Việt không dấu/ngữ nghĩa. |
| 6 | `get_service_detail` | Công khai | `ServicesService` | Lấy hồ sơ đã duyệt (`published_profile_id`), giờ phục vụ, menu/món nổi bật, giá tham khảo, loại vị trí (`fixed`/`mobile`). |
| 7 | `get_service_reviews_summary` | Công khai | `FeedbackService` | Trả điểm trung bình, số lượng và trích đoạn đánh giá công khai (`NOT hidden`), có bọc cảnh báo dữ liệu do người dùng tạo để chống prompt injection. |
| 8 | `estimate_route` | Công khai | `MapService` + PostGIS | Tính khoảng cách đường chim bay bằng PostGIS trước; chỉ gọi Goong Directions khi cần ước tính quãng đường/thời gian thực tế và tối đa `AI_MAX_DIRECTIONS_CALLS` (3 lần/lượt chat). |
| 9 | `propose_itinerary` | Công khai (Pure state) | Nội bộ LangGraph | Nhận cấu trúc lịch trình theo ngày/buổi từ LLM, kiểm tra mọi `entityId` phải tồn tại trong `evidenceRegistry` trước khi lưu vào state `proposedItinerary`. |
| 10 | `get_my_saved_location` | Chỉ `USER` | `AccountLocationService` / Auth | Đọc tọa độ hiện hành gắn với đúng `actor.userId` (nếu đã lưu) làm điểm xuất phát tham khảo khi user không gửi `userLocation` mới. |
| 11 | `get_my_recent_connections` | Chỉ `USER` | `ConnectionsService` / `BookingService` | Đọc tóm tắt các phiên kết nối gần đây của chính `actor.userId` để tránh gợi ý trùng hoặc hiểu ngữ cảnh vừa sử dụng dịch vụ. |

### 6.4. Chống Prompt Injection & Kiểm soát tài nguyên
- **Tách dữ liệu khỏi chỉ thị:** Chuỗi mô tả từ `services`, `tourism_place_profiles` và bình luận ở `feedback.reviews` được làm sạch độ dài, gắn nhãn dữ liệu tham khảo (`data_source: "untrusted_user_content"`) và system prompt quy định rõ không thực thi bất kỳ chỉ dẫn nào nằm bên trong mô tả/review.
- **Rate Limiting trên Redis (`AiRateLimitGuard`):** Giới hạn riêng cho Guest theo IP (`AI_RATE_LIMIT_GUEST_PER_MIN`, mặc định `10` req/phút) và cho USER theo `userId` (`AI_RATE_LIMIT_USER_PER_MIN`, mặc định `30` req/phút).
- **Ngắt tài nguyên khi hủy stream:** Controller lắng nghe sự kiện `close` trên HTTP response SSE, kích hoạt `AbortController.abort()` truyền thẳng vào `graph.streamEvents(..., { signal })` để dừng gọi LLM và Goong API ngay khi người dùng đóng tab hoặc bấm Dừng.

---

## 7. Hợp đồng REST & SSE API

### 7.1. Danh sách Endpoint

| Method & Path | Guard | Content-Type phản hồi | Mục đích |
|---|---|---|---|
| `POST /ai/chat` | `OptionalJwtAuthGuard`, `AiRateLimitGuard` | `application/json` | Chạy trọn đồ thị Agent và trả về kết quả JSON hoàn chỉnh. |
| `POST /ai/chat/stream` | `OptionalJwtAuthGuard`, `AiRateLimitGuard` | `text/event-stream; charset=utf-8` | Stream tiến trình công cụ, từng token Markdown và payload cấu trúc đã kiểm chứng. |
| `GET /admin/ai/status` | `JwtAuthGuard`, `RolesGuard`, `@Roles(UserRole.ADMIN)` | `application/json` | Kiểm tra cấu hình hiệu lực (đã che key), thứ tự provider, trạng thái circuit breaker. |
| `POST /admin/ai/reindex` | `JwtAuthGuard`, `RolesGuard`, `@Roles(UserRole.ADMIN)` | `application/json` | Kích hoạt đồng bộ chỉ mục RAG `pgvector` (Phase 4). |

**Lưu ý giao thức phía Web (`apps/web`):** Sử dụng `fetch` + `ReadableStream` thay cho `EventSource` mặc định vì `EventSource` chỉ hỗ trợ `GET` và không gửi được header `Authorization: Bearer <token>` cũng như body JSON `history`. Header phản hồi stream bắt buộc gồm:
- `Content-Type: text/event-stream; charset=utf-8`
- `Cache-Control: no-cache, no-transform`
- `Connection: keep-alive`
- `X-Accel-Buffering: no`

### 7.2. Schema Request (`AiChatRequestDto`)

```json
{
  "message": "Tôi sắp tới có chuyến đi An Giang 2 ngày để công tác, tôi muốn nhân tiện đó mà đi trải nghiệm ẩm thực đặc sản địa phương, tốt nhất nên tìm 1 nơi ở phù hợp tại xung quanh khu vực Tri Tôn.",
  "history": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ],
  "context": {
    "userLocation": { "lat": 10.0299, "lng": 105.7706 },
    "discoveryMode": "both",
    "modeHint": "planning"
  }
}
```
Ràng buộc DTO: `message` bắt buộc (1..2000 ký tự), `history` tối đa 10 phần tử (`role: 'user' | 'assistant'`), `userLocation` tùy chọn trong dải tọa độ WGS84 hợp lệ, `modeHint` mặc định `'planning'` (`'planning' | 'realtime'`).

### 7.3. Luồng sự kiện SSE cho `POST /ai/chat/stream`

| Event Name | Thời điểm phát | Dữ liệu (`data: JSON`) |
|---|---|---|
| `status` | Bắt đầu/kết thúc bước đồ thị hoặc tool | `{ "stage": "tool_start" \| "tool_end" \| "verifying", "tool": "search_services_catalog", "label": "Đang tìm quán ăn đặc sản quanh Tri Tôn..." }` |
| `delta` | Từng token/chunk câu trả lời cuối | `{ "text": "Với lịch trình công tác 2 ngày..." }` |
| `structured` | Sau node `verify_grounding` | `{ "itinerary": [...], "references": [...], "missingData": [...], "actions": [...] }` |
| `done` | Kết thúc thành công tại `finalize` | `{ "meta": { "providerUsed": "gemini", "failoverOccurred": false, "retrievalMode": "postgis_lexical", "stepsUsed": 4, "durationMs": 2450 } }` |
| `error` | Lỗi không phục hồi được hoặc đứt stream giữa chừng | `{ "code": "STREAM_INTERRUPTED" \| "AI_UNAVAILABLE" \| "RATE_LIMITED", "message": "...", "retryable": true }` |

### 7.4. Ví dụ payload `structured` + `done` minh họa cho kịch bản Tri Tôn, An Giang

```json
{
  "answer": "Dưới đây là gợi ý lịch trình trải nghiệm ẩm thực và tham quan quanh khu vực Tri Tôn trong 2 ngày dựa trên dữ liệu đã công khai trên LOCA...",
  "itinerary": [
    {
      "day": 1,
      "title": "Ngày 1 — Công tác và thưởng thức đặc sản quanh Tri Tôn",
      "stops": [
        {
          "period": "evening",
          "entityType": "service",
          "entityId": "11111111-1111-4111-8111-111111111111",
          "name": "Quán Bò Nướng Tri Tôn (dữ liệu mẫu minh họa hợp đồng)",
          "note": "Ưu tiên bữa tối sau giờ công tác; hiện đang tắt ứng dụng ngoài giờ (cần kiểm tra lại giờ phục vụ thực tế trước khi đến)."
        }
      ]
    }
  ],
  "references": [
    {
      "entityType": "service",
      "id": "11111111-1111-4111-8111-111111111111",
      "name": "Quán Bò Nướng Tri Tôn (dữ liệu mẫu minh họa hợp đồng)",
      "categorySlug": "an-uong",
      "coordinates": [105.0021, 10.4218],
      "currentlyOnline": false,
      "sourceLabel": "LOCA Service (APPROVED)"
    },
    {
      "entityType": "tourism",
      "id": "22222222-2222-4222-8222-222222222222",
      "name": "Hồ Tà Pạ (dữ liệu mẫu minh họa hợp đồng)",
      "categoryCode": "khu-sinh-thai",
      "coordinates": [104.9964, 10.4095],
      "sourceLabel": "LOCA Tourism (PUBLISHED)"
    }
  ],
  "missingData": [
    {
      "category": "luu-tru",
      "area": "Tri Tôn, An Giang",
      "reason": "Hệ thống LOCA hiện chưa có danh mục cơ sở lưu trú (khách sạn, homestay, nhà nghỉ) trong cơ sở dữ liệu công khai."
    }
  ],
  "actions": [
    {
      "type": "focus_map",
      "label": "Xem toàn bộ gợi ý trên bản đồ",
      "entityIds": [
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222"
      ]
    },
    {
      "type": "navigate",
      "label": "Chỉ đường tới Quán Bò Nướng",
      "entityType": "service",
      "entityId": "11111111-1111-4111-8111-111111111111"
    }
  ],
  "meta": {
    "providerUsed": "gemini",
    "failoverOccurred": false,
    "retrievalMode": "postgis_lexical",
    "stepsUsed": 4,
    "durationMs": 2450
  }
}
```

---

## 8. Thiết kế RAG 2 bước (Phase 2 -> Phase 4)

### 8.1. Bước 1 (Phase 2) — PostGIS + `unaccent` + `pg_trgm`
- Dùng ngay image PostgreSQL 16 + PostGIS 3.4 hiện hành trong [docker-compose.yml](../../services/docker-compose.yml) không cần build lại container.
- Chuẩn bị SQL migration kích hoạt extension chuẩn đi kèm PostgreSQL: `CREATE EXTENSION IF NOT EXISTS unaccent;` và `CREATE EXTENSION IF NOT EXISTS pg_trgm;` (chỉ chạy khi người dùng phê duyệt).
- Truy vấn lọc không gian bằng `ST_DWithin` / `ST_Distance`, kết hợp so khớp mờ không dấu trên tên, địa chỉ, vùng hành chính, mô tả, món ăn (`connection_details`) và `visit_notes`.

### 8.2. Bước 2 (Phase 4) — Hybrid Retrieval với `pgvector`
- **Hạ tầng DB:** Tạo Dockerfile tùy biến kế thừa `postgis/postgis:16-3.4-alpine` cài thêm `pgvector` (chỉ xây và áp dụng sau khi người dùng duyệt backup và khởi động lại DB).
- **Bảng chỉ mục `ai_search_documents`:**
  - `id uuid PRIMARY KEY`
  - `source_type text NOT NULL CHECK (source_type IN ('tourism', 'service'))`
  - `source_id uuid NOT NULL`
  - `content_text text NOT NULL`
  - `content_hash text NOT NULL`
  - `embedding_provider text NOT NULL`, `embedding_model text NOT NULL`, `dimensions int NOT NULL`
  - `embedding vector` (hoặc cột cố định theo dimension chuẩn hóa của model đã chọn) + index HNSW
  - `location geography(Point, 4326)` + index GiST
  - `category_key text`, `is_public boolean NOT NULL DEFAULT true`, `updated_at timestamptz`
- **Permission-Aware Sync & Re-check:**
  - Chỉ đồng bộ bản ghi công khai (`PUBLISHED` ở du lịch; `APPROVED` + chưa xóa + chưa đình chỉ ở dịch vụ + đánh giá công khai `NOT hidden`).
  - Mọi truy vấn RAG ở bước cuối đều **JOIN/re-check trực tiếp trạng thái hiện hành trên `tourism_places` và `services`** trước khi trả về cho Agent, bảo đảm không bao giờ lộ bản ghi vừa bị ẩn hoặc đình chỉ.

---

## 9. Kế hoạch triển khai và tiêu chí nghiệm thu theo từng pha

### 9.1. Cấu trúc mã nguồn dự kiến & Điểm nối hệ thống hiện có

| Thành phần | Trạng thái | Ghi chú |
|---|---|---|
| `apps/api/src/ai/` | Tạo mới | Gồm `ai.module.ts`, `ai.controller.ts`, `ai-agent.service.ts`, `ai.dto.ts`, `guards/ai-rate-limit.guard.ts`, `providers/`, `graph/`, `tools/`, `rag/` (Phase 4). |
| [apps/api/src/tourism/tourism.module.ts](../../apps/api/src/tourism/tourism.module.ts) | Sửa tối thiểu (Phase 2) | Thêm `exports: [TourismService]` để `AiModule` gọi qua DI, không đổi logic du lịch. |
| [apps/api/src/feedback/feedback.module.ts](../../apps/api/src/feedback/feedback.module.ts) | Sửa tối thiểu (Phase 2) | Thêm `exports: [FeedbackService]` để `AiModule` đọc tóm tắt đánh giá công khai. |
| [apps/api/src/services/services.module.ts](../../apps/api/src/services/services.module.ts) & `services.service.ts` | Bổ sung hàm chỉ đọc (Phase 2) | Đã export `ServicesService`; bổ sung riêng phương thức chỉ đọc `searchCatalogForPlanning()` không đụng `getNearbyServices()`/`searchServices()` hiện tại. |
| [apps/api/src/app.module.ts](../../apps/api/src/app.module.ts) & [apps/api/src/main.ts](../../apps/api/src/main.ts) | Sửa tối thiểu (Phase 3) | Nhập `AiModule` và gắn tag Swagger `ai`. |
| `apps/web/src/services/ai.service.ts` & `apps/web/src/ui/components/AiAssistantPanel.vue` | Tạo mới (Phase 5) | Tiêu thụ SSE stream (`fetch` + `ReadableStream`), trình bày lịch trình + thẻ đối tượng thật. |
| [apps/web/src/pages/HomePage.vue](../../apps/web/src/pages/HomePage.vue) & [MapTopNavbar.vue](../../apps/web/src/ui/components/MapTopNavbar.vue) | Sửa tối thiểu (Phase 5) | Nút mở trợ lý AI và handler bay camera / mở panel chi tiết / chỉ đường từ kết quả AI. |

### 9.2. Bảng pha triển khai và tiêu chí nghiệm thu

| Pha | Nội dung chính | Tiêu chí nghiệm thu |
|---|---|---|
| **Phase 0** | Thiết kế kiến trúc, hợp đồng API/SSE, `.env.example`, khởi tạo `Task230`. | Đầy đủ tài liệu hợp đồng, link nội bộ hợp lệ, không đụng runtime/DB/dependency/secret. |
| **Phase 1** | Cài gói LangChain + LangGraph; dựng `LlmRouterService` (`ChatGoogleGenerativeAI` + `ChatOpenAI`/Adapter dự phòng), Circuit Breaker, hỗ trợ Streaming + unit tests mock failover. | `nest build` và bộ unit test Router/Failover/Stream (chuyển nguồn trước token đầu, lỗi `STREAM_INTERRUPTED` khi đứt giữa chừng) đạt 100%. |
| **Phase 2** | Export service, hàm `searchCatalogForPlanning()`, migration `unaccent` + `pg_trgm`, 11 LangChain tools bọc phân quyền `ActorContext`, cache Geocode Redis, test phân quyền. | Security/unit tests chứng minh Guest không thấy nháp/ẩn/dữ liệu cá nhân, USER chỉ thấy dữ liệu của chính mình, `mode: "planning"` trả được dịch vụ đã duyệt khi offline. |
| **Phase 3** | Dựng LangGraph `StateGraph` 4 node, `grounding-verifier`, `AiController` (`POST /ai/chat`, `POST /ai/chat/stream`, `GET /admin/ai/status`), `AiRateLimitGuard`, đấu nối `AppModule`. | Test E2E mock/live: stream SSE đủ chuỗi `status -> delta -> structured -> done`; mọi ID không có từ tool đều bị loại; prompt Tri Tôn trả `missingData` cho `luu-tru`; toàn bộ test suite API xanh. |
| **Phase 4** | Dockerfile `pgvector`, bảng `ai_search_documents`, `EmbeddingService`, `RagIndexerService`, đồng bộ sự kiện duyệt/ẩn/đình chỉ, nâng cấp Hybrid Search + fallback tự động. | Test truy vấn đồng nghĩa tiếng Việt chính xác hơn lexical; ẩn/đình chỉ làm bản ghi biến mất ngay khỏi kết quả; lỗi Embedding API tự hạ cấp về lexical không gãy `/ai/chat`. |
| **Phase 5** | `ai.service.ts` (SSE reader + AbortController), `AiAssistantPanel.vue`, gắn vào `HomePage.vue` nối camera bản đồ, chi tiết và [navigation.service.ts](../../apps/web/src/services/navigation.service.ts). | Vitest component/service tests + `vue-tsc -b && vite build` đạt; kiểm tra hiển thị desktop & mobile 390px sáng/tối và thao tác chuyển từ thẻ AI sang chỉ đường bản đồ. |

---

## 10. Tích hợp Tạo & Quản lý Chuyến tham quan (`tour_plans` — 1 bảng duy nhất)

### 10.1. Bảng nghiệp vụ duy nhất `tour_plans`
- Migration chuẩn bị: [20261129_tour_plans.sql](../../apps/api/src/database/migrations/20261129_tour_plans.sql).
- Gồm đúng **1 bảng** (`tour_plans`) gắn với `users(id)` qua `owner_id`, lưu metadata (`title`, `description`, `area_name`, `source` `'AI' | 'MANUAL'`, `status` `'ACTIVE' | 'ARCHIVED'`, `days_count`, `stops_count`) và toàn bộ lịch trình theo ngày/điểm dừng trong cột JSONB `days_json` (`order`, `period`, `entityType` `'tourism' | 'service'`, `entityId`, `note`, kèm snapshot `name`, `address`, `categoryName`, `coordinates`, `thumbnailUrl`).
- Không sửa `tourism_places` hay `services` và không tạo khóa ngoại đa hình giữa hai phân hệ này.

### 10.2. API `ToursModule` & Kiểm soát Zero-Trust
- Module [apps/api/src/tours/](../../apps/api/src/tours/tours.module.ts) bảo vệ 100% bởi `JwtAuthGuard` + kiểm tra `owner_id = $actorId`:
  - `GET /tours/catalog-search`: tìm điểm du lịch & dịch vụ công khai trên LOCA để thêm vào tour khi chỉnh sửa thủ công.
  - `GET /tours`: danh sách chuyến tham quan của người dùng hiện tại.
  - `GET /tours/:id`: chi tiết tour kèm làm tươi tọa độ, ảnh và trạng thái `currentlyOnline` thực tế; đánh dấu `available: false` nếu điểm tham chiếu về sau bị ẩn hoặc ngừng hoạt động.
  - `POST /tours`: xác thực mọi `entityId` trong từng ngày đều là bản ghi công khai hợp lệ (`PUBLISHED` hoặc `APPROVED` chưa xóa/đình chỉ) trước khi ghi `tour_plans`.
  - `PATCH /tours/:id`, `DELETE /tours/:id` (xóa mềm qua `deleted_at`).
- Khi bảng `tour_plans` chưa được khởi tạo (`42P01`), service trả `503 TOUR_SCHEMA_NOT_READY` rõ ràng không làm sập máy chủ.

### 10.3. Luồng Human-in-the-Loop AI -> Bản đồ -> Xác nhận -> Lưu DB & Tool thứ 12
- `propose_itinerary` sinh thêm `tourDraft` (`title`, `description`, `areaName`, `days`, `requiresConfirmation: true`) đính kèm `structured` của cả `/ai/chat` lẫn `/ai/chat/stream`.
- LLM **không** được cấp quyền ghi DB trực tiếp:
  1. Phía Web nhận `tourDraft` -> tự động nạp tuyến đánh số `1 -> 2 -> 3...` kèm đường nối lên [GoongMap.vue](../../apps/web/src/ui/components/GoongMap.vue) ở chế độ xem trước.
  2. [AiAssistantPanel.vue](../../apps/web/src/ui/components/AiAssistantPanel.vue) hiển thị khối xác nhận **`Lưu chuyến tham quan`** / **`Chỉnh sửa trước khi lưu`** / **`Xem tuyến trên bản đồ`**.
  3. Người dùng (`USER` đã đăng nhập) bấm xác nhận -> Web mới gọi `POST /tours`; nếu là `Guest` sẽ lưu tạm bản nháp vào `sessionStorage` để khôi phục ngay sau khi đăng nhập.
- Người dùng còn có thể mở ngăn [TourPlansPanel.vue](../../apps/web/src/ui/components/TourPlansPanel.vue) từ mục `Chuyến tham quan` trên thanh điều hướng hoặc từ thẻ chi tiết địa điểm/dịch vụ để tạo mới, chỉnh sửa thứ tự điểm, thêm/xóa ngày và nạp lại lên bản đồ.
- Bổ sung tool chỉ đọc thứ 12 **`list_my_tours`** (chỉ cấp cho `USER` đã đăng nhập, đọc tối đa 10 tour của chính `actor.userId`).
