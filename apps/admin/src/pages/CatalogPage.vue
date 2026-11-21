<script setup lang="ts">
import { computed, onMounted, ref, watch, nextTick } from "vue";
import { Plus, RefreshCw, ArrowLeft } from "lucide-vue-next";
import { adminApi } from "../services/api";
import ConfirmDialog from "../ui/components/ConfirmDialog.vue";
type Kind = "categories" | "service-types" | "config-modules";
interface Entry {
  id: string;
  name: string;
  slug?: string;
  code?: string;
  description?: string;
  isActive: boolean;
  sortOrder: number;
  categoryId?: string;
  category?: Entry;
  serviceTypes?: Entry[];
  assignable?: boolean;
  serviceTypeModules?: {
    configModuleId: string;
    isEnabled: boolean;
    configModule?: Entry;
  }[];
}
const kind = ref<Kind>("categories"),
  categories = ref<Entry[]>([]),
  types = ref<Entry[]>([]),
  modules = ref<Entry[]>([]),
  search = ref(""),
  showInactive = ref(false),
  loading = ref(false),
  busy = ref(false),
  error = ref(""),
  notice = ref(""),
  editing = ref(false),
  removeTarget = ref<Entry | null>(null);
const permission = ref<{
    typeId: string;
    moduleId: string;
    name: string;
    isEnabled: boolean;
    expectedEnabled: boolean | null;
  } | null>(null),
  permissionReason = ref(""),
  permissionDialog = ref<HTMLElement | null>(null);
let permissionOpener: HTMLElement | null = null;
watch(permission, async (value) => {
  if (value) {
    permissionOpener = document.activeElement as HTMLElement;
    await nextTick();
    permissionDialog.value?.querySelector("textarea")?.focus();
  } else permissionOpener?.focus();
});
function trapPermission(event: KeyboardEvent) {
  const elements = Array.from(
    permissionDialog.value?.querySelectorAll<HTMLElement>(
      "textarea,button:not(:disabled)",
    ) || [],
  );
  const first = elements[0],
    last = elements.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}
const editingType = computed(() =>
  types.value.find((t) => t.id === form.value.id),
);
const selectedModuleId = ref("");
const unassignedModules = computed(() =>
  modules.value.filter(module => module.assignable && module.isActive &&
    !editingType.value?.serviceTypeModules?.some(grant => grant.configModuleId === module.id)),
);
const canAssignModule = computed(() => editingType.value?.isActive &&
  categories.value.some(category => category.id === editingType.value?.categoryId && category.isActive),
);
function assignModule() {
  const module = unassignedModules.value.find(entry => entry.id === selectedModuleId.value);
  if (!module || !canAssignModule.value) return;
  permission.value = {
    typeId: form.value.id,
    moduleId: module.id,
    name: module.name,
    isEnabled: true,
    expectedEnabled: null,
  };
  permissionReason.value = "";
  error.value = "";
}
function configureModule(
  grant: NonNullable<Entry["serviceTypeModules"]>[number],
) {
  permission.value = {
    typeId: form.value.id,
    moduleId: grant.configModuleId,
    name: grant.configModule?.name || "Chức năng",
    isEnabled: !grant.isEnabled,
    expectedEnabled: grant.isEnabled,
  };
  permissionReason.value = "";
  error.value = "";
}
async function savePermission() {
  if (!permission.value || busy.value) return;
  busy.value = true;
  error.value = "";
  notice.value = "";
  try {
    const p = permission.value;
    await adminApi.patch(`/service-types/${p.typeId}/modules/${p.moduleId}`, {
      isEnabled: p.isEnabled,
      expectedEnabled: p.expectedEnabled,
      reason: permissionReason.value.trim(),
    });
    permission.value = null;
    await load();
    selectedModuleId.value = "";
    notice.value = p.expectedEnabled === null ? "Đã gán chức năng." : "Đã cập nhật quyền chức năng.";
  } catch (e) {
    const failure = message(e);
    permission.value = null;
    await load();
    error.value = failure;
  } finally {
    busy.value = false;
  }
}
const form = ref({
  id: "",
  name: "",
  slug: "",
  description: "",
  isActive: true,
  sortOrder: 99,
  categoryId: "",
});
const labels: Record<Kind, string> = {
  categories: "Danh mục",
  "service-types": "Loại hình",
  "config-modules": "Chức năng",
};
const categoryFilter=ref(''),typeFilter=ref(''),moduleFilter=ref('')
const eligibleTypes=computed(()=>types.value.filter(t=>!categoryFilter.value||t.categoryId===categoryFilter.value))
watch(categoryFilter,()=>{typeFilter.value=''})
function resetFilters(){search.value='';categoryFilter.value='';typeFilter.value='';moduleFilter.value='';showInactive.value=false}
const rows = computed(() =>
  ({
    categories: categories.value,
    "service-types": types.value,
    "config-modules": modules.value,
  })[kind.value].filter((r) => {
    if(kind.value==='service-types'){
      if(categoryFilter.value && r.categoryId!==categoryFilter.value)return false
      if(moduleFilter.value && !r.serviceTypeModules?.some(g=>g.configModuleId===moduleFilter.value))return false
    }
    if(kind.value==='config-modules' && (categoryFilter.value||typeFilter.value)){
      if(!eligibleTypes.value.some(t=>(!typeFilter.value||t.id===typeFilter.value)&&t.serviceTypeModules?.some(g=>g.configModuleId===r.id)))return false
    }
    if (!showInactive.value) {
      if (!r.isActive) return false;
      if (kind.value === "service-types") {
        const parent = categories.value.find((c) => c.id === r.categoryId);
        if (!parent?.isActive) return false;
      }
    }
    return (r.name + " " + (r.slug || r.code || ""))
      .toLowerCase()
      .includes(search.value.trim().toLowerCase());
  }),
);
function message(e: unknown) {
  return e instanceof Error ? e.message : "Không thể tải danh mục.";
}
async function load() {
  loading.value = true;
  error.value = "";
  try {
    const result = await Promise.all([
      adminApi.get<Entry[]>("/categories"),
      adminApi.get<Entry[]>("/service-types"),
      adminApi.get<Entry[]>("/config-modules"),
    ]);
    [categories.value, types.value, modules.value] = result;
  } catch (e) {
    error.value = message(e);
  } finally {
    loading.value = false;
  }
}
function change(next: Kind) {
  kind.value = next;
  editing.value = false;
  resetFilters();
  error.value = "";
  notice.value = "";
}
function edit(row?: Entry) {
  selectedModuleId.value = "";
  form.value = {
    id: row?.id || "",
    name: row?.name || "",
    slug: row?.slug || "",
    description: row?.description || "",
    isActive: row?.isActive ?? true,
    sortOrder: row?.sortOrder ?? 99,
    categoryId: row?.categoryId || categories.value[0]?.id || "",
  };
  editing.value = true;
  error.value = "";
  notice.value = "";
}
async function save() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  notice.value = "";
  const { id, name, description, isActive, sortOrder, slug, categoryId } =
    form.value;
  const body = {
    name: name.trim(),
    description: description.trim(),
    isActive,
    sortOrder,
    slug: slug.trim(),
    ...(kind.value === "service-types" ? { categoryId } : {}),
  };
  try {
    if (id) await adminApi.patch("/" + kind.value + "/" + id, body);
    else await adminApi.post("/" + kind.value, body);
    editing.value = false;
    await load();
    notice.value = "Đã lưu " + labels[kind.value].toLowerCase() + ".";
  } catch (e) {
    error.value = message(e);
  } finally {
    busy.value = false;
  }
}
async function remove() {
  if (!removeTarget.value || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await adminApi.delete_("/" + kind.value + "/" + removeTarget.value.id);
    removeTarget.value = null;
    await load();
    notice.value = "Đã xóa mục chưa được sử dụng.";
  } catch (e) {
    error.value = message(e);
    removeTarget.value = null;
  } finally {
    busy.value = false;
  }
}
function moduleNames(row: Entry) {
  return (
    row.serviceTypeModules
      ?.filter((m) => m.isEnabled)
      .map(
        (m) =>
          m.configModule?.name ||
          modules.value.find((a) => a.id === m.configModuleId)?.name ||
          "—",
      )
      .join(", ") || "Chưa cấp chức năng"
  );
}
onMounted(load);
</script>
<template>
  <div class="admin-page">
    <header class="admin-heading">
      <div>
        <h1>Danh mục & chức năng</h1>
        <p>Phân loại dịch vụ và khả năng được phép sử dụng.</p>
      </div>
      <button class="admin-button" :disabled="loading || busy" @click="load">
        <RefreshCw :size="16" />Làm mới
      </button>
    </header>
    <nav class="admin-tabs" aria-label="Cấu hình danh mục">
      <button
        v-for="(label, key) in labels"
        :key="key"
        :aria-current="kind === key ? 'page' : undefined"
        @click="change(key)"
      >
        {{ label }}
      </button>
    </nav>
    <p v-if="error" class="admin-notice admin-error" role="alert">
      {{ error }}
    </p>
    <p v-if="notice" class="admin-notice" role="status">{{ notice }}</p>
    <template v-if="editing"
      ><button class="admin-button" :disabled="busy" @click="editing = false">
        <ArrowLeft :size="16" />Danh sách
      </button>
      <section class="catalog-editor">
        <div>
          <h2>
            {{ form.id ? "Chỉnh sửa" : "Thêm" }}
            {{ labels[kind].toLowerCase() }}
          </h2>
          <p class="admin-muted">
            Mã đã được sử dụng có thể bị khóa để giữ nguyên lịch sử phân loại.
          </p>
        </div>
        <form class="admin-form admin-panel" @submit.prevent="save">
          <label class="wide"
            >Tên hiển thị<input
              v-model="form.name"
              class="admin-input"
              required
              maxlength="255" /></label
          ><label
            >Mã<input
              v-model="form.slug"
              class="admin-input"
              required
              maxlength="100" /></label
          ><label
            >Thứ tự<input
              v-model.number="form.sortOrder"
              class="admin-input"
              type="number"
              step="1"
              required /></label
          ><label v-if="kind === 'service-types'" class="wide"
            >Danh mục<select
              v-model="form.categoryId"
              class="admin-input"
              required
            >
              <option v-for="c in categories" :key="c.id" :value="c.id">
                {{ c.name }}{{ c.isActive ? "" : " · Ngừng hoạt động" }}
              </option>
            </select></label
          ><label class="wide"
            >Mô tả<textarea
              v-model="form.description"
              class="admin-input"
              rows="3"
              maxlength="2000"
            /></label
          ><label class="check wide"
            ><input v-model="form.isActive" type="checkbox" />Cho phép sử
            dụng</label
          >
          <div class="wide">
            <button
              class="admin-button primary"
              :disabled="busy || !form.name.trim()"
            >
              {{ busy ? "Đang lưu…" : "Lưu thay đổi" }}
            </button>
          </div>
        </form>
      </section>
      <section
        v-if="kind === 'service-types' && form.id"
        class="catalog-permissions"
      >
        <h2>Quyền chức năng của loại hình</h2>
        <p class="admin-muted">
          Gán chức năng có sẵn cho loại hình. Sức chứa đặt xe được xem xét cùng hồ sơ dịch vụ.
        </p>
        <form v-if="canAssignModule && unassignedModules.length" class="catalog-assign" @submit.prevent="assignModule">
          <label>Chức năng có thể gán
            <select v-model="selectedModuleId" class="admin-input" :disabled="busy" required>
              <option value="" disabled>Chọn chức năng</option>
              <option v-for="module in unassignedModules" :key="module.id" :value="module.id">{{ module.name }}</option>
            </select>
          </label>
          <button type="submit" class="admin-button primary" :disabled="busy || !selectedModuleId">
            <Plus :size="16"/>Gán chức năng
          </button>
        </form>
        <p v-else-if="!canAssignModule" class="admin-muted">Bật loại hình và danh mục để gán chức năng.</p>
        <p v-if="!editingType?.serviceTypeModules?.length" class="admin-empty">
          Chưa có liên kết chức năng được cấp cho loại hình này.
        </p>
        <div
          v-for="grant in editingType?.serviceTypeModules"
          :key="grant.configModuleId"
          class="catalog-permission-row"
        >
          <div>
            <strong>{{
              grant.configModule?.name ||
              modules.find((m) => m.id === grant.configModuleId)?.name ||
              "Chức năng"
            }}</strong
            ><small
              >{{ grant.isEnabled ? "Được cấp quyền" : "Đã tắt quyền"
              }}{{
                grant.configModule?.isActive === false
                  ? " · Chức năng ngừng hoạt động"
                  : ""
              }}</small
            >
          </div>
          <button
            class="admin-button"
            :disabled="
              busy ||
              (!grant.isEnabled &&
                (!editingType?.isActive ||
                  grant.configModule?.isActive === false ||
                  categories.find((c) => c.id === editingType?.categoryId)
                    ?.isActive === false))
            "
            @click="configureModule(grant)"
          >
            {{ grant.isEnabled ? "Tắt quyền" : "Bật quyền" }}
          </button>
        </div>
      </section></template
    >
    <template v-else
      ><div class="admin-filterbar" role="search" aria-label="Bộ lọc danh mục">
        <label class="admin-filter admin-filter--search">Tìm tên hoặc mã<input v-model="search" class="admin-input" type="search" placeholder="Tên, mã hoặc slug"/></label>
        <label v-if="kind!=='categories'" class="admin-filter">Danh mục dịch vụ<select v-model="categoryFilter" class="admin-input" aria-label="Lọc theo danh mục dịch vụ"><option value="">Tất cả danh mục</option><option v-for="c in categories" :key="c.id" :value="c.id">{{c.name}}{{c.isActive?'':' · Ngừng dùng'}}</option></select></label>
        <label v-if="kind==='service-types'" class="admin-filter">Chức năng liên kết<select v-model="moduleFilter" class="admin-input" aria-label="Lọc theo chức năng liên kết"><option value="">Tất cả chức năng</option><option v-for="m in modules" :key="m.id" :value="m.id">{{m.name}}</option></select></label>
        <label v-if="kind==='config-modules'" class="admin-filter">Loại hình liên kết<select v-model="typeFilter" class="admin-input" aria-label="Lọc theo loại hình liên kết"><option value="">Tất cả loại hình</option><option v-for="t in eligibleTypes" :key="t.id" :value="t.id">{{t.name}}</option></select></label>
        <div class="admin-filter-options"><label class="admin-filter-check"><input v-model="showInactive" type="checkbox"/>Hiện mục đã ngừng sử dụng</label>
        <button type="button" class="admin-button" @click="resetFilters">Đặt lại bộ lọc</button></div>
      </div>
      <div class="admin-list-summary"><span class="admin-muted">{{ rows.length }} {{ labels[kind].toLowerCase() }} phù hợp</span><button v-if="kind !== 'config-modules'" class="admin-button primary" :disabled="busy || loading" @click="edit()"><Plus :size="16"/>Thêm {{ labels[kind].toLowerCase() }}</button></div>
      <p v-if="loading" role="status" class="admin-empty">Đang tải danh mục…</p>
      <p v-else-if="!rows.length" class="admin-empty">
        Chưa có {{ labels[kind].toLowerCase() }} phù hợp.
      </p>
      <div v-else class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>{{ labels[kind] }}</th>
              <th>
                {{
                  kind === "service-types"
                    ? "Danh mục / chức năng được cấp"
                    : kind === "categories"
                      ? "Loại hình"
                      : "Mô tả"
                }}
              </th>
              <th>Trạng thái</th>
              <th v-if="kind !== 'config-modules'">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.id">
              <td>
                <strong>{{ r.name }}</strong
                ><small
                  >{{ r.slug || r.code }} · Thứ tự {{ r.sortOrder }}</small
                >
              </td>
              <td>
                <template v-if="kind === 'service-types'"
                  >{{
                    r.category?.name ||
                    categories.find((c) => c.id === r.categoryId)?.name ||
                    "—"
                  }}<small>{{ moduleNames(r) }}</small></template
                ><template v-else-if="kind === 'categories'">{{
                  r.serviceTypes?.map((t) => t.name).join(", ") ||
                  "Chưa có loại hình"
                }}</template
                ><template v-else>{{ r.description || "—" }}</template>
              </td>
              <td>{{ r.isActive ? "Cho phép" : "Ngừng sử dụng" }}</td>
              <td v-if="kind !== 'config-modules'" class="actions">
                <button class="admin-button" :disabled="busy" @click="edit(r)">
                  Sửa
                </button>
                <button
                  class="admin-button danger"
                  :disabled="busy"
                  @click="removeTarget = r"
                >
                  Xóa
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="kind === 'service-types'" class="admin-muted catalog-footnote">
        Mở Sửa loại hình để gán, bật hoặc tắt quyền chức năng.
      </p>
      <p v-if="kind === 'config-modules'" class="admin-muted catalog-footnote">
        Chức năng do hệ thống định nghĩa. Để cấp quyền, mở tab Loại hình và chọn loại hình cần cấu hình.
      </p></template
    >
    <div
      v-if="permission"
      class="catalog-modal-backdrop"
      @click.self="!busy && (permission = null)"
    >
      <section
        ref="permissionDialog"
        class="catalog-modal"
        @keydown.esc="!busy && (permission = null)"
        @keydown.tab="trapPermission"
        role="dialog"
        aria-modal="true"
        aria-labelledby="permission-title"
      >
        <h2 id="permission-title">
          {{ permission.expectedEnabled === null ? "Gán chức năng" : permission.isEnabled ? "Bật quyền" : "Tắt quyền" }} {{ permission.name }}
        </h2>
        <p class="admin-muted">
          Áp dụng cho dịch vụ thuộc loại hình này khi dùng chức năng đã chọn.
          Không đổi lịch sử; yêu cầu công khai theo danh mục có quy tắc tiếp
          nhận riêng.
        </p>
        <form @submit.prevent="savePermission">
          <label
            >Lý do quyết định<textarea
              v-model="permissionReason"
              class="admin-input"
              required
              maxlength="1000"
              rows="3"
            />
          </label>
          <div class="admin-toolbar">
            <button
              type="button"
              class="admin-button"
              :disabled="busy"
              @click="permission = null"
            >
              Hủy</button
            ><button
              class="admin-button primary"
              :disabled="busy || !permissionReason.trim()"
            >
              {{ busy ? "Đang lưu…" : "Xác nhận thay đổi" }}
            </button>
          </div>
        </form>
      </section>
    </div>
    <ConfirmDialog
      :open="!!removeTarget"
      title="Xóa phân loại"
      :message="`Xóa ${removeTarget?.name || ''}? Hệ thống chỉ cho phép xóa khi không còn dữ liệu liên quan.`"
      confirm-label="Xóa"
      variant="danger"
      :loading="busy"
      @confirm="remove"
      @cancel="removeTarget = null"
    />
  </div>
</template>
<style scoped>
.catalog-permissions {
  max-width: 800px;
  margin: 24px 0;
}
.catalog-permissions h2,
.catalog-modal h2 {
  font-size: 18px;
  font-weight: 600;
}
.catalog-assign { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; margin: 16px 0; }
.catalog-assign label { display: grid; gap: 6px; flex: 1 1 240px; max-width: 440px; }
.catalog-permission-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: center;
  padding: 16px 0;
  border-bottom: 1px solid var(--border-subtle);
}
.catalog-permission-row small {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 6px;
}
.catalog-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 80;
  background: #0006;
  display: grid;
  place-items: center;
  padding: 20px;
}
.catalog-modal {
  background: var(--bg-surface);
  border-radius: 12px;
  padding: 24px;
  width: min(520px, 100%);
}
.catalog-modal label {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 20px 0;
}
.catalog-modal .admin-toolbar {
  justify-content: flex-end;
  margin: 0;
}
.catalog-editor {
  display: grid;
  grid-template-columns: minmax(200px, 1fr) minmax(300px, 2fr);
  gap: 32px;
  margin-top: 24px;
}
.catalog-editor h2 {
  font-size: 18px;
  font-weight: 600;
}
.catalog-footnote {
  font-size: 12px;
  margin-top: 20px;
}
.catalog-footnote a {
  text-decoration: underline;
}
.admin-toolbar .primary {
  margin-left: auto;
}
@media (max-width: 800px) {
  .catalog-editor {
    grid-template-columns: 1fr;
    gap: 20px;
  }
  .admin-toolbar .primary {
    margin-left: 0;
  }
}
</style>
