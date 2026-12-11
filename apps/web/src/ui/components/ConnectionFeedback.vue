<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import FeedbackHistory from "./FeedbackHistory.vue";
import FeedbackMedia from "./FeedbackMedia.vue";
import { useAuthStore } from "../../store/auth";
import { Star } from "lucide-vue-next";
import { api } from "../../services/api";

type Mode = "report" | "review";
type Form = {
  serviceName: string;
  subjectId: string;
  subjectName: string;
  canReview: boolean;
  review?: { rating: number; comment: string; media?: string[]; hidden?: boolean } | null;
  canReport: boolean;
  canTrackReport: boolean;
  targets: { target: string; reasons: { code: string; label: string }[] }[];
};
const props = defineProps<{ sourceId: string; sourceKind: "REQUEST" | "CONNECTION"; customer: boolean }>();
const auth = useAuthStore();
const canTrack = ref(false);
const reported = ref(false);
let availabilityRequest = 0;
const emit = defineEmits<{ submitted: [] }>();
const history = ref<InstanceType<typeof FeedbackHistory>>();
const dialog = ref<HTMLDialogElement>();
const form = ref<Form>();
const mode = ref<Mode>("report");
const loading = ref(false), busy = ref(false), error = ref(""), notice = ref("");
const target = ref(""), reason = ref(""), statement = ref(""), rating = ref(0);
const existingMedia = ref<string[]>([]);
const files = ref<File[]>([]);
const filePicker = ref<HTMLInputElement>();
const uploaded = new Map<File, string>();
const options = computed(() => form.value?.targets.find(item => item.target === target.value)?.reasons ?? []);
let attempt: { payload: string; key: string } | undefined;
let generation = 0;

async function open(value: Mode) {
  const current = ++generation;
  mode.value = value;
  form.value = undefined;
  files.value = [];
  uploaded.clear();
  statement.value = "";
  rating.value = 0;
  reason.value = "";
  error.value = "";
  loading.value = true;
  dialog.value?.showModal();
  try {
    const data = await api.get<Form>(`/feedback/forms/${props.sourceKind}/${props.sourceId}`);
    if (current !== generation) return;
    form.value = data;
    existingMedia.value = [];
    if (value === "review" && data.review) {
      rating.value = data.review.rating;
      statement.value = data.review.comment;
      existingMedia.value = Array.isArray(data.review.media) ? [...data.review.media] : [];
    }
    canTrack.value = data.canTrackReport;
    reported.value = !data.canReport;
    target.value = data.targets[0]?.target ?? "";
  } catch (e) {
    if (current === generation) error.value = (e as Error).message;
  } finally {
    if (current === generation) loading.value = false;
  }
}

function chooseFiles(event: Event) {
  const input = event.target as HTMLInputElement;
  const selected = Array.from(input.files ?? []);
  const maxNew = Math.max(0, 3 - (mode.value === "review" ? existingMedia.value.length : 0));
  if (selected.length > maxNew || selected.some(file => file.size > 15 * 1024 * 1024)) {
    input.value = "";
    files.value = [];
    uploaded.clear();
    error.value = `Tổng tối đa 3 tệp (hiện có ${existingMedia.value.length}), mỗi tệp tối đa 15 MB.`;
    return;
  }
  uploaded.clear();
  files.value = selected;
  error.value = "";
}

async function submit() {
  if (busy.value || !form.value) return;
  if (mode.value === "review" ? !form.value.canReview || rating.value < 1
    : !form.value.canReport || !reason.value) return;
  if (mode.value === "report" && reason.value === "OTHER" && statement.value.trim().length < 10) {
    error.value = "Mô tả vấn đề cần ít nhất 10 ký tự.";
    return;
  }
  const current = generation;
  const source = { sourceKind: props.sourceKind, sourceId: props.sourceId };
  const selected = form.value;
  busy.value = true;
  error.value = "";
  try {
    const media: string[] = [];
    for (const file of files.value) {
      let reference = uploaded.get(file);
      if (!reference) {
        const data = new FormData();
        data.append("file", file);
        reference = (await api.upload<{ reference: string }>(`/feedback/media?purpose=${mode.value}`, data)).reference;
        if (current !== generation) return;
        uploaded.set(file, reference);
      }
      media.push(reference);
    }
    const review = mode.value === "review";
    const mergedReviewMedia = review ? [...existingMedia.value, ...media] : media;
    const local = source.sourceKind === "CONNECTION";
    const path = review ? "/feedback/reviews" : local ? "/service-connections/reports" : "/feedback/reports";
    const body = review
      ? {
          ...source,
          rating: rating.value,
          comment: statement.value.trim(),
          ...(form.value?.review || mergedReviewMedia.length ? { media: mergedReviewMedia } : {}),
        }
      : {
          ...(local ? { sessionId: source.sourceId, subjectId: selected.subjectId } : source),
          target: target.value, reason: reason.value, statement: statement.value.trim(), evidence: media,
        };
    const payload = JSON.stringify({ path, body });
    if (attempt?.payload !== payload) attempt = { payload, key: crypto.randomUUID() };
    await api.post(path, body, { headers: { "Idempotency-Key": attempt.key } });
    if (current !== generation) return;
    if (!review) {
      availabilityRequest++;
      canTrack.value = true;
      reported.value = true;
    }
    notice.value = review
      ? (form.value?.review ? "Đã lưu thay đổi." : "Đánh giá đã được đăng.")
      : "Đã gửi báo cáo để quản trị viên xem xét.";
    dialog.value?.close();
    emit("submitted");
  } catch (e) {
    if (current === generation) error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
watch(() => [props.sourceKind, props.sourceId, auth.user?.id], async () => {
  const current = ++availabilityRequest;
  close();
  notice.value = "";
  attempt = undefined;
  canTrack.value = false;
  reported.value = false;
  try {
    const data = await api.get<Form>(`/feedback/forms/${props.sourceKind}/${props.sourceId}`);
    if (current !== availabilityRequest) return;
    canTrack.value = data.canTrackReport;
    reported.value = !data.canReport;
  } catch { /* Opening the form displays the request error. */ }
}, { immediate: true, flush: "sync" });
onBeforeUnmount(() => { generation++; availabilityRequest++; });
function close() {
  generation++;
  dialog.value?.close();
}
</script>

<template>
  <div class="feedback-actions">
    <button v-if="customer" class="review-action" type="button" :disabled="busy" @click="open('review')">Đánh giá</button>
    <button v-if="!reported" class="report-action" type="button" :disabled="busy" @click="open('report')">Báo cáo</button>
    <button v-if="canTrack" class="report-action" type="button" @click="history?.open({ sourceKind, sourceId })">Theo dõi báo cáo</button>
    <FeedbackHistory ref="history" />
    <p v-if="notice" role="status">{{ notice }}</p>
  </div>
  <Teleport to="body">
    <dialog ref="dialog" class="feedback-dialog" aria-label="Phản hồi về kết nối" @cancel.prevent="!busy && close()">
      <form @submit.prevent="submit">
        <h2>{{ mode === "review" ? (form?.review ? "Sửa đánh giá" : "Đánh giá dịch vụ") : "Báo cáo kết nối" }}</h2>
        <p v-if="loading" role="status">Đang tải thông tin kết nối…</p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <template v-if="form">
          <p class="subject">{{ mode === "review" || target === "SERVICE" ? form.serviceName : form.subjectName }}</p>
          <p v-if="mode === 'review' && form.review?.hidden" class="error" role="status">Đánh giá hiện đang bị quản trị viên ẩn khỏi hiển thị công khai.</p>
          <p v-if="mode === 'review' && !form.canReview">Bạn không có quyền đánh giá dịch vụ này.</p>
          <p v-else-if="mode === 'report' && !form.canReport">Bạn đã gửi báo cáo cho phiên này.</p>
          <fieldset v-else :disabled="busy">
            <template v-if="mode === 'report'">
              <p class="target-label">Đối tượng · {{ target === "SERVICE" ? "Dịch vụ" : "Người dùng" }}</p>
              <label>Lý do *
                <select v-model="reason" required>
                  <option value="" disabled>Chọn lý do</option>
                  <option v-for="item in options" :key="item.code" :value="item.code">{{ item.label }}</option>
                </select>
              </label>
            </template>
            <fieldset v-else class="rating">
              <legend>Số sao *</legend>
              <label v-for="star in 5" :key="star">
                <input v-model.number="rating" type="radio" name="rating" :value="star" required :aria-label="`${star} sao`">
                <Star :size="28" :fill="star <= rating ? 'currentColor' : 'none'" aria-hidden="true" />
              </label>
            </fieldset>
            <label>{{ mode === "review" ? "Bình luận" : reason === "OTHER" ? "Mô tả vấn đề *" : "Thông tin bổ sung" }}
              <textarea v-model="statement" rows="3" :maxlength="mode === 'review' ? 2000 : 5000" :required="mode === 'report' && reason === 'OTHER'" :minlength="reason === 'OTHER' ? 10 : undefined" />
            </label>
            <div class="attachments">
              <div v-if="mode === 'review' && existingMedia.length" class="existing-media" aria-label="Tệp đã đính kèm trước đó">
                <div v-for="(refItem, idx) in existingMedia" :key="refItem" class="existing-media-item">
                  <FeedbackMedia :reference="refItem" :index="idx" public />
                  <button type="button" @click="existingMedia = existingMedia.filter(item => item !== refItem)">Gỡ tệp</button>
                </div>
              </div>
              <input :key="generation" ref="filePicker" type="file" hidden accept="image/jpeg,image/png,image/webp,video/mp4" multiple @change="chooseFiles">
              <button type="button" :disabled="mode === 'review' && existingMedia.length >= 3" @click="filePicker?.click()">Chọn ảnh hoặc video</button>
              <small>Tối đa 3 tệp, mỗi tệp 15 MB.</small>
              <ul v-if="files.length" aria-label="Tệp đã chọn"><li v-for="file in files" :key="file.name">{{ file.name }}</li></ul>
            </div>
          </fieldset>
        </template>
        <footer>
          <button type="button" autofocus :disabled="busy" @click="close">Đóng</button>
          <button v-if="form && (mode === 'review' ? form.canReview : form.canReport)" type="submit" class="primary" :disabled="busy || (mode === 'review' ? rating < 1 : !reason)">
            {{ busy ? "Đang gửi…" : mode === "review" ? (form.review ? "Lưu thay đổi" : "Đăng đánh giá") : "Gửi báo cáo" }}
          </button>
        </footer>
      </form>
    </dialog>
  </Teleport>
</template>

<style scoped>
.feedback-actions { display: grid; grid-template-columns: 1fr; gap: 8px; margin: 12px 0; }
.feedback-actions p { margin: 0; }
.feedback-actions button { width: 100%; font-weight: 650; }
.feedback-actions .review-action { background: var(--color-primary); color: white; border-color: transparent; }
.feedback-actions .report-action { background: var(--bg-surface-subtle); color: var(--text-main); }
.target-label { color: var(--text-muted); font-size: 13px; }
.feedback-dialog { color: var(--text-main); background: var(--bg-surface); border: 0; border-radius: 16px; padding: 0; margin: auto; width: min(480px, calc(100% - 24px)); max-height: calc(100dvh - 24px); box-shadow: var(--shadow-card); }
.feedback-dialog::backdrop { background: #10182099; }
form { padding: 20px; display: grid; gap: 12px; }
h2 { font-size: 20px; margin: 0; }
.subject { font-weight: 650; }
fieldset { display: grid; gap: 12px; border: 0; padding: 0; min-width: 0; margin: 0; }
label { display: grid; gap: 5px; font-weight: 600; }
small { font-weight: 400; color: var(--text-muted); }
select, textarea { border: 1px solid var(--border-subtle); border-radius: 8px; padding: 8px; color: inherit; background: var(--bg-surface-subtle); width: 100%; }
.attachments { display: grid; justify-items: start; gap: 5px; }
.attachments ul { padding-left: 18px; overflow-wrap: anywhere; }
.rating { display: flex; gap: 4px; }
.rating legend { font-weight: 600; }
.rating label { position: relative; color: var(--color-primary-ink); min-width: 44px; min-height: 44px; place-items: center; cursor: pointer; }
.rating input { opacity: 0; position: absolute; }
.rating label:focus-within { outline: 2px solid var(--color-primary-ink); border-radius: 4px; }
footer { display: flex; justify-content: flex-end; gap: 8px; }
button { padding: 8px 12px; min-height: 40px; border-radius: 8px; border: 1px solid var(--border-subtle); }
button.primary { background: var(--color-primary); color: white; border-color: transparent; }
.error { color: var(--text-main); border: 1px solid var(--border-subtle); padding: 8px; }
</style>
