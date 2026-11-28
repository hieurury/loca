<script setup lang="ts">
import ServiceRouteMap from "./ServiceRouteMap.vue";
import FieldHelp from "../FieldHelp.vue";
import PriceInput from "./PriceInput.vue";
import ScheduleLanguages from "./ScheduleLanguages.vue";
import { computed, ref } from "vue";
import { vehicles } from "./options";
const props = defineProps<{
  modelValue: Record<string, any>;
  showErrors?: boolean;
  freight?: boolean;
  locationType?: "fixed" | "mobile";
}>();
const emit = defineEmits<{
  "update:modelValue": [Record<string, any>];
  busy: [boolean];
}>();

const movementError = computed(() =>
  props.showErrors && props.locationType !== "fixed" && !props.modelValue.movementPattern
    ? "Chọn cách vận hành: Di động, Lộ trình hoặc Tuyến."
    : "",
);

const seatsInvalid = computed(() => {
  const s = props.modelValue.seats;
  return Boolean(
    props.showErrors &&
    s != null &&
    s !== "" &&
    (!Number.isInteger(s) || s < 1 || s > 60),
  );
});

const routeError = computed(() => {
  if (!props.showErrors) return "";
  const d = props.modelValue;
  if (d.movementPattern === "line" && (!d.serviceRoute?.stops?.length || d.serviceRoute.stops.some((s: any) => !s.label?.trim()))) {
    return "Đánh dấu ít nhất một điểm dừng và nhập tên điểm dừng.";
  }
  if (d.serviceAreaMode === "route" && (!d.serviceRoute?.geometry || (d.serviceRoute?.waypoints?.length ?? 0) < 2)) {
    return "Chọn ít nhất 2 điểm và chờ tính tuyến thành công trước khi tiếp tục.";
  }
  return "";
});

const tariffInvalid = computed(() => {
  if (!props.showErrors || !props.freight) return { base: false, dist: false, extra: false, message: "" };
  const d = props.modelValue;
  const anySet = ["deliveryBasePrice", "deliveryBaseDistanceKm", "deliveryExtraPricePerKm"].some((k) => d[k] != null);
  if (!anySet) return { base: false, dist: false, extra: false, message: "" };
  const base = typeof d.deliveryBasePrice !== "number" || !Number.isFinite(d.deliveryBasePrice) || d.deliveryBasePrice < 0;
  const dist = typeof d.deliveryBaseDistanceKm !== "number" || !Number.isFinite(d.deliveryBaseDistanceKm) || d.deliveryBaseDistanceKm <= 0;
  const extra = typeof d.deliveryExtraPricePerKm !== "number" || !Number.isFinite(d.deliveryExtraPricePerKm) || d.deliveryExtraPricePerKm < 0;
  return {
    base,
    dist,
    extra,
    message: base || dist || extra ? "Nhập đủ ba trường giá giao hàng; số km phải lớn hơn 0, giá không âm." : "",
  };
});

const priceError = computed(() => {
  if (!props.showErrors || props.freight) return { range: false, unit: false, message: "" };
  const d = props.modelValue;
  if ((d.priceFrom != null || d.priceTo != null) && !d.priceUnit?.trim()) {
    return { range: false, unit: true, message: "Chọn đơn vị cho giá tham khảo." };
  }
  if (d.priceFrom != null && d.priceTo != null && d.priceTo < d.priceFrom) {
    return { range: true, unit: false, message: "Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu." };
  }
  return { range: false, unit: false, message: "" };
});
const availableVehicles = computed(() =>
  vehicles.filter(
    (v) =>
      v.value === props.modelValue.vehicleType ||
      (props.freight
        ? ["motorbike", "car", "van", "truck", "other"].includes(v.value)
        : v.value !== "truck"),
  ),
);
const transitionError = ref("");
function clearMovement() {
  const d = { ...props.modelValue };
  for (const k of ["movementPattern", "movementSchemaVersion", "serviceRoute"])
    delete d[k];
  d.serviceAreaMode = "manual";
  emit("update:modelValue", d);
  transitionError.value = "";
}
function choosePattern(value: string) {
  const d = props.modelValue;
  if (value === "free" && d.serviceRoute?.waypoints?.length) {
    transitionError.value =
      "Xóa đường đã khai báo trước khi chuyển sang Di động.";
    return;
  }
  if (value === "itinerary" && d.serviceRoute?.stops?.length) {
    transitionError.value =
      "Bỏ đánh dấu các điểm dừng trước khi chuyển sang Lộ trình.";
    return;
  }
  transitionError.value = "";
  emit("update:modelValue", {
    ...d,
    movementPattern: value,
    movementSchemaVersion: 1,
    serviceAreaMode: value === "free" ? "manual" : "route",
  });
}
function set(k: string, v: unknown) {
  const d = props.modelValue;
  if (
    k === "vehicleType" &&
    d.serviceRoute?.waypoints?.length &&
    (v === "boat") !== (d.serviceRoute.vehicle === "boat")
  ) {
    transitionError.value =
      "Xóa đường hiện có trước khi đổi giữa đường bộ và đường thủy.";
    return;
  }
  transitionError.value = "";
  emit("update:modelValue", { ...d, [k]: v });
}
</script>
<template>
  <section
    class="category-config"
    :aria-label="freight ? 'Cấu hình vận chuyển' : 'Cấu hình di chuyển'"
  >
    <header>
      <h3>{{ freight ? "Cấu hình vận tải" : "Cấu hình di chuyển" }}</h3>
    </header>
    <fieldset class="config-section">
      <legend>
        Phương tiện
        <FieldHelp
          label="Phương tiện"
          text="Chọn loại phương tiện chính, bổ sung mô tả, số khách và khu vực có thể phục vụ. Các trường này không bắt buộc."
        />
      </legend>
      <div class="choice-buttons">
        <button
          v-for="vehicle in availableVehicles"
          :key="vehicle.value"
          type="button"
          :aria-pressed="modelValue.vehicleType === vehicle.value"
          @click="
            set(
              'vehicleType',
              modelValue.vehicleType === vehicle.value
                ? undefined
                : vehicle.value,
            )
          "
        >
          {{ vehicle.label }}
        </button>
      </div>
      <div class="config-grid">
        <label
          >Thông tin phương tiện<input
            :value="modelValue.vehicle || ''"
            maxlength="200"
            placeholder="Ví dụ: ô tô 4 chỗ, có điều hòa"
            @input="
              set('vehicle', ($event.target as HTMLInputElement).value)
            " /></label
        ><label v-if="!freight"
          >Số khách có thể phục vụ<input
            type="number"
            min="1"
            max="60"
            step="1"
            :aria-invalid="seatsInvalid"
            :value="modelValue.seats"
            @input="
              set(
                'seats',
                ($event.target as HTMLInputElement).value === ''
                  ? undefined
                  : Number(($event.target as HTMLInputElement).value),
              )
            "
        /><p v-if="seatsInvalid" class="config-error" role="alert">Số khách phục vụ từ 1 đến 60.</p></label>
      </div>
    </fieldset>
    <fieldset v-if="locationType !== 'fixed'" class="config-section">
      <legend>Cách vận hành</legend>
      <label
        >Hình thức di chuyển<select
          :aria-invalid="!!movementError"
          :value="modelValue.movementPattern || ''"
          @change="choosePattern(($event.target as HTMLSelectElement).value)"
        >
          <option disabled value="">Chọn cách vận hành</option>
          <option value="free">Di động</option>
          <option value="itinerary">Lộ trình</option>
          <option value="line">Tuyến</option>
        </select></label
      >
      <p v-if="movementError" class="config-error" role="alert">{{ movementError }}</p>
      <p v-if="modelValue.movementPattern === 'free'">
        Di chuyển linh hoạt trong khu vực phục vụ, không công bố đường đi cố
        định.
      </p>
      <p v-else-if="modelValue.movementPattern === 'itinerary'">
        Chọn các điểm định hướng đường đi. Khách chỉ thấy cờ Xuất phát, Kết thúc
        và đường lộ trình.
      </p>
      <p v-else-if="modelValue.movementPattern === 'line'">
        Khai báo đường đi và đánh dấu các trạm đón, trả khách hoặc dừng nghỉ.
      </p>
      <button
        v-if="modelValue.movementPattern || modelValue.serviceRoute"
        type="button"
        @click="clearMovement"
      >
        Bỏ cấu hình di chuyển và đường đã khai báo
      </button>
      <p v-if="transitionError" role="alert">{{ transitionError }}</p>
    </fieldset>
    <fieldset class="config-section">
      <legend>
        {{
          modelValue.movementPattern === "itinerary"
            ? "Lộ trình"
            : modelValue.movementPattern === "line"
              ? "Tuyến và điểm dừng"
              : "Khu vực phục vụ"
        }}
      </legend>
      <div v-if="locationType !== 'fixed' && (modelValue.movementPattern === 'itinerary' || modelValue.movementPattern === 'line' || (!modelValue.movementPattern && modelValue.serviceAreaMode === 'route'))" :class="{ 'section-invalid': !!routeError }">
        <ServiceRouteMap
          :model-value="modelValue.serviceRoute"
          :movement-pattern="modelValue.movementPattern"
          :waterway="modelValue.vehicleType === 'boat'"
          @update:model-value="set('serviceRoute', $event)"
          @busy="emit('busy', $event)"
        />
        <p v-if="routeError" class="config-error mt-2" role="alert">{{ routeError }}</p>
      </div>
      <label v-else
        >Khu vực phục vụ<textarea
          rows="2"
          maxlength="200"
          :value="modelValue.serviceArea || ''"
          placeholder="Ví dụ: Ninh Kiều, Cái Răng"
          @input="
            set('serviceArea', ($event.target as HTMLTextAreaElement).value)
          "
        />
      </label>
    </fieldset>
    <fieldset v-if="freight" class="config-section">
      <legend>Giá giao hàng</legend>
      <label
        >Giá cơ bản (đ)<FieldHelp
          label="Giá cơ bản"
          text="Mức phí áp dụng cho quãng đường lấy–giao trong số km tương ứng." /><PriceInput
          label="Giá cơ bản"
          :invalid="tariffInvalid.base"
          :model-value="modelValue.deliveryBasePrice"
          @update:model-value="set('deliveryBasePrice', $event)" /></label
      ><label
        >Số km tương ứng<FieldHelp
          label="Số km tương ứng"
          text="Quãng đường đã bao gồm trong giá cơ bản. Chỉ phần vượt ngưỡng này được tính thêm." /><input
          aria-label="Số km tương ứng"
          type="number"
          min="0.1"
          step="0.1"
          :aria-invalid="tariffInvalid.dist"
          :value="modelValue.deliveryBaseDistanceKm"
          @input="
            set(
              'deliveryBaseDistanceKm',
              ($event.target as HTMLInputElement).value === ''
                ? undefined
                : Number(($event.target as HTMLInputElement).value),
            )
          " /></label
      ><label
        >Giá vượt số km tương ứng (đ/km)<FieldHelp
          label="Giá vượt số km tương ứng"
          text="Đơn giá mỗi km vượt ngưỡng. Tổng phí tham khảo bằng giá cơ bản cộng số km vượt nhân đơn giá này." /><PriceInput
          label="Giá vượt số km tương ứng"
          :invalid="tariffInvalid.extra"
          :model-value="modelValue.deliveryExtraPricePerKm"
          @update:model-value="set('deliveryExtraPricePerKm', $event)"
      /></label>
      <p v-if="tariffInvalid.message" class="config-error" role="alert">{{ tariffInvalid.message }}</p>
    </fieldset>
    <fieldset v-else class="config-section">
      <legend>
        Giá tham khảo
        <FieldHelp
          label="Giá tham khảo"
          text="Có thể nhập một mức giá hoặc khoảng giá. Nếu nhập giá, cần chọn đơn vị tính. Khách liên hệ để xác nhận mức giá thực tế."
        />
      </legend>
      <div class="config-grid">
        <label
          >Từ (đ)<PriceInput
            :invalid="priceError.range"
            :model-value="modelValue.priceFrom"
            @update:model-value="set('priceFrom', $event)" /></label
        ><label
          >Đến (đ)<PriceInput
            :invalid="priceError.range"
            :model-value="modelValue.priceTo"
            @update:model-value="set('priceTo', $event)"
        /></label>
      </div>
      <label
        >Đơn vị tính<select
          :aria-invalid="priceError.unit"
          :value="modelValue.priceUnit || ''"
          @change="set('priceUnit', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Chọn đơn vị</option>
          <option
            v-for="unit in ['lượt', 'km', 'giờ', 'ngày']"
            :key="unit"
            :value="unit"
          >
            {{ unit }}
          </option>
          <option
            v-if="
              modelValue.priceUnit &&
              !['lượt', 'km', 'giờ', 'ngày'].includes(modelValue.priceUnit)
            "
            :value="modelValue.priceUnit"
          >
            {{ modelValue.priceUnit }}
          </option>
        </select></label
      >
      <p v-if="priceError.message" class="config-error" role="alert">{{ priceError.message }}</p>
    </fieldset>
    <ScheduleLanguages
      :show-errors="showErrors"
      :model-value="modelValue"
      @update:model-value="emit('update:modelValue', $event)"
    />
  </section>
</template>
