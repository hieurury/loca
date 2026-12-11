<script setup lang="ts">
import FeedbackMedia from "./FeedbackMedia.vue";
import { ref, useId, watch } from "vue";
import { Star, UserRound, X } from "lucide-vue-next";
import { RouterLink } from "vue-router";
import { api, ApiError } from "../../services/api";
import { feedbackDate } from "../../utils/feedback";
import { useAuthStore } from "../../store/auth";
const props = defineProps<{ serviceId: string; serviceName?: string; owner?: boolean }>();
const auth = useAuthStore();
const directEnabled = ref(false), sending = ref(false);
const dialog = ref<HTMLDialogElement | null>(null);
const titleId = useId();
const ownReview = ref<{ rating: number; comment: string; media?: string[]; hidden?: boolean } | null>(null);
const rating = ref<number>(), comment = ref(""), submitError = ref(""), notice = ref("");
const existingMedia = ref<string[]>([]), files = ref<File[]>([]);
const filePicker = ref<HTMLInputElement | null>(null);
const uploaded = new Map<File, string>();
let attempt: { payload: string; key: string } | undefined;
function openReview() {
  rating.value = ownReview.value?.rating;
  comment.value = ownReview.value?.comment ?? "";
  existingMedia.value = Array.isArray(ownReview.value?.media) ? [...ownReview.value.media] : [];
  files.value = [];
  uploaded.clear();
  submitError.value = "";
  dialog.value?.showModal();
}
function chooseFiles(event: Event) {
  const input = event.target as HTMLInputElement;
  const selected = Array.from(input.files ?? []);
  const maxNew = Math.max(0, 3 - existingMedia.value.length);
  if (selected.length > maxNew || selected.some(file => file.size > 15 * 1024 * 1024)) {
    input.value = "";
    files.value = [];
    uploaded.clear();
    submitError.value = `Tổng tối đa 3 tệp (hiện có ${existingMedia.value.length}), mỗi tệp tối đa 15 MB.`;
    return;
  }
  uploaded.clear();
  files.value = selected;
  submitError.value = "";
}
function closeReview() {
  if (!sending.value) dialog.value?.close();
}
function avatarSource(value?: string | null) {
  if (value?.startsWith("/uploads/")) {
    const base = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";
    return new URL(value, base).href;
  }
  return value && /^https?:\/\//i.test(value) ? value : undefined;
}
async function submit() {
  if (!rating.value || sending.value) return;
  const id = props.serviceId;
  submitError.value = "";
  sending.value = true;
  try {
    const uploadedRefs: string[] = [];
    for (const file of files.value) {
      let reference = uploaded.get(file);
      if (!reference) {
        const formData = new FormData();
        formData.append("file", file);
        reference = (await api.upload<{ reference: string }>("/feedback/media?purpose=review", formData)).reference;
        if (id !== props.serviceId) return;
        uploaded.set(file, reference);
      }
      uploadedRefs.push(reference);
    }
    const mergedMedia = [...existingMedia.value, ...uploadedRefs];
    const body = {
      serviceId: id,
      rating: rating.value,
      comment: comment.value.trim(),
      ...(ownReview.value || mergedMedia.length ? { media: mergedMedia } : {}),
    };
    const payload = JSON.stringify(body);
    if (attempt?.payload !== payload) attempt = { payload, key: crypto.randomUUID() };
    await api.post("/feedback/reviews", body, { headers: { "Idempotency-Key": attempt.key } });
    if (id !== props.serviceId) return;
    dialog.value?.close();
    rating.value = undefined;
    comment.value = "";
    existingMedia.value = [];
    files.value = [];
    uploaded.clear();
    attempt = undefined;
    notice.value = ownReview.value ? "Đã lưu thay đổi." : "Đánh giá đã được đăng.";
    page.value = 1;
    await load();
  } catch (e) {
    if (id === props.serviceId) submitError.value = e instanceof Error ? e.message : "Chưa gửi được đánh giá.";
  } finally {
    sending.value = false;
  }
}
type ServiceReview = {
  id: string;
  rating: number;
  createdAt: string;
  reviewerName?: string | null;
  reviewerAvatarUrl?: string | null;
  comment?: string;
  verified: boolean;
  media?: string[];
};
const reviews = ref<ServiceReview[]>([]),
  summary = ref<{ count: number; average: number | null }>({
    count: 0,
    average: null,
  }),
  loading = ref(false),
  error = ref(""),
  available = ref(true),
  page = ref(1);
let epoch = 0;
async function load() {
  const id = props.serviceId,
    current = ++epoch;
  loading.value = true;
  error.value = "";
  reviews.value = [];
  summary.value = { count: 0, average: null };
  available.value = true;
  try {
    const data = await api.get<{
      reviews: ServiceReview[];
      summary: { count: number; average: number | null };
      directReviewEnabled?: boolean;
    }>(
      `/feedback/services/${id}/reviews?page=${page.value}&limit=5`,
      { skipAuth: true },
    );
    if (current !== epoch) return;
    if (!Array.isArray(data?.reviews) || !data?.summary)
      throw new Error("Phản hồi đánh giá không hợp lệ.");
    reviews.value = data.reviews;
    summary.value = data.summary;
    directEnabled.value = data.directReviewEnabled === true;
    if (directEnabled.value && auth.isAuthenticated && !props.owner) {
      try {
        const own = await api.get<{ review: typeof ownReview.value; isOwner?: boolean }>(
          `/feedback/services/${id}/reviews/mine`,
        );
        if (current === epoch) {
          ownReview.value = own.review;
          if (own.isOwner) directEnabled.value = false;
        }
      } catch {
        // Không xóa danh sách đánh giá công khai khi tải "Đánh giá của tôi" gặp lỗi (KT52d).
      }
    }
  } catch (e) {
    if (current !== epoch) return;
    if (e instanceof ApiError && e.statusCode === 503) available.value = false;
    else
      error.value = e instanceof Error ? e.message : "Không thể tải đánh giá.";
  } finally {
    if (current === epoch) loading.value = false;
  }
}
watch(
  () => [props.serviceId, auth.user?.id, auth.isAuthenticated, props.owner],
  () => {
    directEnabled.value = false;
    ownReview.value = null;
    dialog.value?.close();
    rating.value = undefined;
    comment.value = "";
    submitError.value = "";
    notice.value = "";
    attempt = undefined;
    page.value = 1;
    void load();
  },
  { immediate: true },
);
</script>
<template>
  <section class="service-reviews" aria-label="Đánh giá dịch vụ">
    <div class="review-heading">
      <h3>Đánh giá</h3>
      <span v-if="!loading && !error && available" class="review-summary">
        <template v-if="summary.count">
          <Star class="star filled" :size="14" aria-hidden="true" />
          {{ Number(summary.average).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) }} / 5 · {{ summary.count }} đánh giá
        </template>
        <template v-else>Chưa có đánh giá</template>
      </span>
    </div>
    <p v-if="loading" role="status">Đang tải đánh giá…</p>
    <p v-else-if="!available">Đánh giá chưa được kích hoạt.</p>
    <p v-else-if="error" role="alert">
      {{ error }} <button @click="load">Thử lại</button>
    </p>
    <template v-else>
      <p v-if="notice" role="status">{{ notice }}</p>
      <template v-if="directEnabled && !owner">
        <RouterLink v-if="!auth.isAuthenticated" to="/login">Đăng nhập để đánh giá</RouterLink>
        <button v-else type="button" @click="openReview">{{ ownReview ? "Sửa đánh giá" : "Viết đánh giá" }}</button>
      </template>
      <article v-for="r in reviews" :key="r.id">
        <header class="review-author">
          <span class="review-avatar" aria-hidden="true">
            <UserRound :size="18" />
            <img v-if="avatarSource(r.reviewerAvatarUrl)" :src="avatarSource(r.reviewerAvatarUrl)" alt="" loading="lazy" referrerpolicy="no-referrer" @error="($event.currentTarget as HTMLImageElement).hidden = true" />
          </span>
          <div>
            <strong>{{ r.reviewerName?.trim() || "Người dùng LOCA" }}</strong>
            <small>{{ feedbackDate(r.createdAt) }}<template v-if="r.verified"> · Đã kết nối</template></small>
          </div>
        </header>
        <div class="review-stars" role="img" :aria-label="`${r.rating} trên 5 sao`">
          <Star v-for="n in 5" :key="n" :size="16" class="star" :class="{ filled: n <= r.rating }" aria-hidden="true" />
        </div>
        <p v-if="r.comment">{{ r.comment }}</p>
        <ul v-if="r.media?.length"><li v-for="(item, i) in r.media" :key="item">
          <FeedbackMedia :reference="item" :index="i" public />
        </li></ul>
      </article>
      <nav v-if="summary.count > 5" aria-label="Trang đánh giá">
        <button
          :disabled="page === 1 || loading"
          @click="
            page--;
            load();
          "
        >
          Trước</button
        ><span>{{ page }} / {{ Math.ceil(summary.count / 5) }}</span
        ><button
          :disabled="page * 5 >= summary.count || loading"
          @click="
            page++;
            load();
          "
        >
          Tiếp
        </button>
      </nav></template
    >
  </section>
  <Teleport to="body">
    <dialog ref="dialog" class="review-dialog" :aria-labelledby="titleId" @cancel.prevent="closeReview">
      <form @submit.prevent="submit">
        <header class="review-heading">
          <h2 :id="titleId">{{ ownReview ? "Sửa đánh giá" : "Viết đánh giá" }}</h2>
          <button type="button" aria-label="Đóng hộp thoại đánh giá" :disabled="sending" @click="closeReview"><X :size="20" /></button>
        </header>
        <p v-if="serviceName" class="review-subject">{{ serviceName }}</p>
        <p v-if="ownReview?.hidden" class="review-error" role="status">Đánh giá hiện đang bị quản trị viên ẩn khỏi hiển thị công khai.</p>
        <fieldset class="rating-field" :disabled="sending">
          <legend>Số sao</legend>
          <div class="review-stars">
            <label v-for="n in 5" :key="n" class="rating-choice">
              <input v-model="rating" type="radio" :name="titleId + '-rating'" :value="n" :aria-label="`${n} sao`" required />
              <Star :size="28" class="star" :class="{ filled: n <= (rating ?? 0) }" aria-hidden="true" />
            </label>
          </div>
        </fieldset>
        <label class="review-comment">Nhận xét (không bắt buộc)
          <textarea v-model="comment" rows="3" maxlength="2000" :disabled="sending" />
        </label>
        <div class="review-attachments">
          <div v-if="existingMedia.length" class="existing-media">
            <div v-for="(refItem, idx) in existingMedia" :key="refItem" class="existing-media-item">
              <FeedbackMedia :reference="refItem" :index="idx" public />
              <button type="button" :disabled="sending" @click="existingMedia = existingMedia.filter(item => item !== refItem)">Gỡ tệp</button>
            </div>
          </div>
          <input ref="filePicker" type="file" hidden accept="image/jpeg,image/png,image/webp,video/mp4" multiple @change="chooseFiles" />
          <button type="button" :disabled="sending || existingMedia.length >= 3" @click="filePicker?.click()">Chọn ảnh hoặc video</button>
          <small>Tối đa 3 tệp, mỗi tệp 15 MB.</small>
          <ul v-if="files.length"><li v-for="f in files" :key="f.name">{{ f.name }}</li></ul>
        </div>
        <p v-if="submitError" class="review-error" role="alert">{{ submitError }}</p>
        <footer class="review-actions">
          <button type="button" :disabled="sending" @click="closeReview">Hủy</button>
          <button class="publish-review" type="submit" :disabled="!rating || sending">{{ sending ? "Đang gửi…" : ownReview ? "Lưu thay đổi" : "Đăng đánh giá" }}</button>
        </footer>
      </form>
    </dialog>
  </Teleport>
</template>
<style scoped>
.service-reviews {
  border-top: 1px solid var(--border-subtle);
  padding-top: 20px;
  margin-top: 20px;
  font-size: 13px;
}
.review-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.review-heading h3 {
  font-size: 16px;
  font-weight: 600;
}
.review-heading span,
small {
  font-size: 12px;
  color: var(--text-muted);
}
.review-summary, .review-stars { display: flex; align-items: center; gap: 4px; }
.review-stars { margin-top: 8px; }
.star { color: var(--text-muted); }
.star.filled { color: #996000; fill: #f5b629; }
.review-author { display: flex; align-items: center; gap: 10px; }
.review-author strong { display: block; overflow-wrap: anywhere; }
.review-avatar {
  position: relative; display: grid; place-items: center; flex: 0 0 36px; height: 36px;
  border-radius: 50%; overflow: hidden; background: var(--bg-surface-subtle); color: var(--text-muted);
}
.review-avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.review-dialog {
  position: fixed; inset: 0; margin: auto; width: min(440px, calc(100vw - 32px));
  max-height: calc(100dvh - 32px); overflow: auto; padding: 24px; border: 1px solid var(--border-subtle);
  border-radius: 16px; background: var(--bg-surface); color: var(--text-main);
}
.review-dialog::backdrop { background: #112b2866; }
.review-dialog form, .review-comment { display: grid; gap: 8px; }
.review-dialog h2 { font-size: 18px; font-weight: 650; }
.review-subject { color: var(--text-muted); font-size: 14px; overflow-wrap: anywhere; }
.rating-field { margin: 6px 0 10px; }
.rating-choice { display: grid; place-items: center; position: relative; width: 44px; height: 44px; cursor: pointer; border-radius: 8px; }
.rating-choice input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: inherit; }
.rating-choice:focus-within { outline: 2px solid var(--color-primary); outline-offset: -2px; }
.review-dialog textarea {
  font: inherit;
  padding: 8px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  color: inherit;
  background: var(--bg-surface-subtle);
  resize: vertical;
}
.review-actions { display: flex; justify-content: flex-end; gap: 16px; }
.review-dialog button { min-height: 40px; margin-top: 0; padding: 0 10px; border-radius: 8px; }
.review-dialog .publish-review { background: var(--color-primary); color: white; }
.review-error { color: var(--text-main); }
nav {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  margin-top: 12px;
}
button:disabled {
  opacity: 0.5;
}
article {
  padding: 14px 0;
  border-bottom: 1px solid var(--border-subtle);
}
article p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.6;
  margin: 8px 0;
}
a,
button {
  display: inline-block;
  color: var(--color-primary-ink);
  font-size: 12px;
  margin-top: 14px;
  cursor: pointer;
}
a:focus-visible,
button:focus-visible {
  outline: 2px solid var(--color-primary-ink);
  outline-offset: 3px;
}
</style>
