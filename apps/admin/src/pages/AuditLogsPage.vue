<script setup lang="ts">
import { onMounted, ref } from "vue";
import { RefreshCw } from "lucide-vue-next";
import { adminApi } from "@/services/api";
interface Audit {
  id: string;
  adminId: string | null;
  deletedActorRefs?: Record<string, string>;
  adminName?: string;
  action: string;
  targetType: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}
interface BookingAudit {
  action: string;
  actor_id: string | null;
  subject_id: string;
  data: Record<string, unknown>;
  created_at: string;
}
const scope = ref<"general" | "booking">("general");
const bookingRows = ref<BookingAudit[]>([]);
const bookingActions: Record<string, string> = {
  capacity_review: "Duyệt đề xuất sức chứa",
  capacity: "Đổi cấu hình sức chứa",
  policy: "Đổi chính sách đặt xe",
  service_policy: "Đổi chính sách dịch vụ",
  assessment: "Xét duyệt hủy chuyến",
  revocation: "Gỡ hạn chế đặt xe",
};
function changeScope(next: typeof scope.value) {
  if (scope.value === next || loading.value) return;
  scope.value = next;
  void load();
}
const rows = ref<Audit[]>([]),
  page = ref(1),
  total = ref(0),
  loading = ref(false),
  error = ref(""),
  action = ref(""),
  targetType = ref(""),
  updatedAt = ref("");
const labels: Record<string, string> = {
  update_service_type_module: "Đổi quyền chức năng loại hình",
  approve_service: "Duyệt dịch vụ",
  reject_service: "Từ chối dịch vụ",
  approve_service_revision: "Duyệt bản sửa dịch vụ",
  reject_service_revision: "Từ chối bản sửa dịch vụ",
  suspend_service: "Đình chỉ dịch vụ",
  unsuspend_service: "Gỡ đình chỉ",
  delete_service: "Xóa dịch vụ",
  lock_user: "Khóa tài khoản",
  unlock_user: "Mở khóa tài khoản",
  delete_user: "Xóa tài khoản",
  update_user_role: "Đổi quyền tài khoản",
  create_service_category: "Tạo danh mục",
  update_service_category: "Sửa danh mục",
  delete_service_category: "Xóa danh mục",
  create_service_type: "Tạo loại hình",
  update_service_type: "Sửa loại hình",
  delete_service_type: "Xóa loại hình",
  create_config_module: "Tạo chức năng",
  update_config_module: "Sửa chức năng",
  delete_config_module: "Xóa chức năng",
  decide_feedback_report: "Xử lý báo cáo yêu cầu",
  review_feedback_appeal: "Xét kháng cáo yêu cầu",
  decide_connection_report: "Xử lý báo cáo kết nối",
  review_connection_appeal: "Xét kháng cáo kết nối",
  hide_review: "Ẩn đánh giá",
  unhide_review: "Hiện đánh giá",
  simulation_start: "Bắt đầu giả lập",
  simulation_stop: "Dừng giả lập",
  simulation_position: "Cập nhật vị trí giả lập",
  simulation_reset_position: "Đặt lại vị trí giả lập",
  simulation_service_status: "Đổi trạng thái dịch vụ giả lập",
  simulation_services_bulk_status: "Đổi hàng loạt trạng thái giả lập",
  simulation_account_status: "Đổi trạng thái tài khoản giả lập",
  simulation_motion_start: "Bắt đầu di chuyển giả lập",
  simulation_motion_pause: "Tạm dừng di chuyển giả lập",
  simulation_motion_resume: "Tiếp tục di chuyển giả lập",
  simulation_motion_stop: "Dừng di chuyển giả lập",
  simulation_motion_speed: "Đổi tốc độ giả lập",
};
const targets: Record<string, string> = {
  services: "Dịch vụ",
  service_profiles: "Hồ sơ chỉnh sửa dịch vụ",
  users: "Người dùng",
  service_categories: "Danh mục",
  service_types: "Loại hình",
  config_modules: "Chức năng",
  feedback_reports: "Báo cáo yêu cầu",
  connection_reports: "Báo cáo kết nối",
  reviews: "Đánh giá",
  simulation: "Giả lập",
};
const date = (s: string) => new Date(s).toLocaleString("vi-VN");
async function load() {
  loading.value = true;
  error.value = "";
  try {
    if (scope.value === "booking") {
      const result = await adminApi.get<{audit: BookingAudit[]}>(
        "/connections/configuration", { adminPrefix: false },
      );
      bookingRows.value = result.audit;
      updatedAt.value = new Date().toLocaleTimeString("vi-VN");
      return;
    }
    const q = new URLSearchParams({ page: String(page.value), limit: "25" });
    if (action.value.trim()) q.set("action", action.value.trim());
    if (targetType.value) q.set("targetType", targetType.value);
    const result = await adminApi.get<{ data: Audit[]; total: number }>(
      "/audit-logs?" + q,
    );
    rows.value = result.data;
    total.value = result.total;
    updatedAt.value = new Date().toLocaleTimeString("vi-VN");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Không thể tải nhật ký.";
  } finally {
    loading.value = false;
  }
}
onMounted(load);
</script>
<template>
  <div class="admin-page">
    <header class="admin-heading">
      <div>
        <h1>Nhật ký quản trị</h1>
        <p>Các quyết định và thay đổi cấu hình được ghi nhận bởi hệ thống.</p>
      </div>
      <button class="admin-button" :disabled="loading" @click="load">
        <RefreshCw :size="16" />Làm mới
      </button>
    </header>
    <nav class="admin-tabs" aria-label="Nhật ký quản trị">
      <button type="button" :disabled="loading" :aria-current="scope==='general'?'page':undefined" @click="changeScope('general')">Hoạt động chung</button>
      <button type="button" :disabled="loading" :aria-current="scope==='booking'?'page':undefined" @click="changeScope('booking')">Chính sách & đặt xe</button>
    </nav>
    <template v-if="scope==='general'">
    <form
      class="admin-filterbar"
      @submit.prevent="
        page = 1;
        load();
      "
    >
      <label class="admin-filter"
        ><span class="audit-label">Hành động</span
        ><input
          v-model="action"
          class="admin-input"
          placeholder="Ví dụ: suspend_service" /></label
      ><label class="admin-filter"
        ><span class="audit-label">Đối tượng</span
        ><select v-model="targetType" class="admin-input">
          <option value="">Tất cả đối tượng</option>
          <option v-for="(label, key) in targets" :key="key" :value="key">
            {{ label }}
          </option>
        </select></label
      ><button class="admin-button" :disabled="loading">Lọc nhật ký</button>
    </form>
    <p v-if="error" class="admin-notice admin-error" role="alert">
      {{ error }}
    </p>
    <p class="admin-muted audit-summary">
      {{ total.toLocaleString("vi-VN") }} sự kiện<span v-if="updatedAt">
        · Cập nhật {{ updatedAt }}</span
      >
    </p>
    <p v-if="loading && !rows.length" class="admin-empty" role="status">
      Đang tải nhật ký…
    </p>
    <p v-else-if="!rows.length && !error" class="admin-empty">
      Chưa có sự kiện phù hợp.
    </p>
    <div v-if="rows.length" class="admin-table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th>Hành động / thời gian</th>
            <th>Người thực hiện</th>
            <th>Đối tượng</th>
            <th>Căn cứ / thay đổi</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id">
            <td>
              <strong>{{ labels[r.action] || r.action }}</strong
              ><small>{{ date(r.createdAt) }}</small>
            </td>
            <td>
              {{ r.adminName || "Quản trị viên"
              }}<small :title="r.adminId || r.deletedActorRefs?.admin_id">{{ r.adminId?.slice(0, 8) || 'Tài khoản đã xóa' }}</small>
            </td>
            <td>
              {{ targets[r.targetType] || r.targetType
              }}<small :title="r.targetId">{{ r.targetId || "—" }}</small>
            </td>
            <td>
              <details v-if="r.metadata && Object.keys(r.metadata).length">
                <summary>Xem chi tiết</summary>
                <pre>{{ JSON.stringify(r.metadata, null, 2) }}</pre>
              </details>
              <span v-else class="admin-muted">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <footer class="admin-pagination audit-pages">
      <span>
        {{ total ? (page - 1) * 25 + 1 : 0 }}–{{
          Math.min(page * 25, total)
        }}
        / {{ total }} sự kiện
      </span>
      <div class="admin-pagination-actions">
        <button
          class="admin-button"
          :disabled="loading || page === 1"
          @click="
            page--;
            load();
          "
        >
          Trước
        </button>
        <button
          class="admin-button"
          :disabled="loading || page * 25 >= total"
          @click="
            page++;
            load();
          "
        >
          Tiếp
        </button>
      </div>
    </footer>
    </template>
    <section v-else aria-label="Nhật ký đặt xe">
      <p v-if="error" class="admin-notice admin-error" role="alert">{{error}}</p>
      <p v-else-if="loading" class="admin-empty" role="status">Đang tải nhật ký đặt xe…</p>
      <p v-else-if="!bookingRows.length" class="admin-empty">Chưa có thay đổi quản trị về đặt xe.</p>
      <template v-else>
        <p class="admin-muted audit-summary">Tối đa 100 thay đổi gần nhất.</p>
        <article v-for="(entry, index) in bookingRows" :key="entry.created_at + entry.subject_id + index" class="booking-audit-entry">
          <strong>{{bookingActions[entry.action] || entry.action}}</strong>
          <p class="admin-muted">{{date(entry.created_at)}} · Người thực hiện {{(entry as any).actor_name || entry.actor_id?.slice(0, 8) || 'Tài khoản đã xóa'}}</p>
          <details>
            <summary>Chi tiết thay đổi</summary>
            <p class="admin-muted">Đối tượng {{entry.subject_id}}</p>
            <pre>{{JSON.stringify(entry.data, null, 2)}}</pre>
          </details>
        </article>
      </template>
    </section>
  </div>
</template>
<style scoped>
.booking-audit-entry { padding: 14px 0; border-bottom: 1px solid var(--border-subtle); }
.booking-audit-entry details { margin-top: 8px; }
.booking-audit-entry summary { cursor: pointer; }
.booking-audit-entry pre { white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 8px; font-size: 13px; }

.audit-label {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 6px;
}
.admin-toolbar {
  align-items: end;
}
.audit-summary {
  font-size: 12px;
  margin: 20px 0;
}
.audit-pages {
  margin-top: 20px;
  font-size: 12px;
}
.audit-pages a {
  margin-left: auto;
  text-decoration: underline;
}
summary {
  cursor: pointer;
  font-size: 12px;
}
pre {
  font-size: 12px;
  max-width: 420px;
  margin-top: 12px;
}
td small {
  overflow-wrap: anywhere;
}
</style>
