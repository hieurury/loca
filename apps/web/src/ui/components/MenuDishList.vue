<script setup lang="ts">
import { ref } from "vue";
import { Plus, Minus, UtensilsCrossed } from "lucide-vue-next";
import { dishImage, type MenuDish } from "../../utils/menu-display";
withDefaults(
  defineProps<{
    dishes: MenuDish[];
    selectable?: boolean;
    quantities?: Record<number, number>;
    disabled?: boolean;
  }>(),
  { quantities: () => ({}) },
);
const emit = defineEmits<{
  (e: "quantity", index: number, quantity: number): void;
}>();
const failed = ref<Record<string, boolean>>({});
</script>
<template>
  <div class="dish-list">
    <article
      v-for="(dish, i) in dishes"
      :key="i"
      class="dish"
      :class="{ chosen: selectable && quantities[i] }"
    >
      <img
        v-if="dishImage(dish.imageUrl) && !failed[dish.imageUrl!]"
        :src="dishImage(dish.imageUrl)"
        :alt="dish.name"
        @error="failed[dish.imageUrl!] = true"
      />
      <div
        v-else
        class="dish-placeholder"
        role="img"
        :aria-label="'Chưa có ảnh ' + dish.name"
      >
        <UtensilsCrossed :size="24" aria-hidden="true" />
      </div>
      <div class="dish-copy">
        <h4>
          {{ dish.name
          }}<span v-if="dish.quantity" class="requested-quantity"
            >× {{ dish.quantity }}</span
          >
        </h4>
        <p v-if="dish.description">{{ dish.description }}</p>
        <span v-if="dish.price != null && !dish.quantity" class="price"
          >{{ dish.price.toLocaleString("vi-VN") }}đ</span
        ><span v-else-if="!dish.quantity" class="price muted">Liên hệ giá</span>
      </div>
      <div v-if="selectable" class="quantity">
        <button
          v-if="quantities[i]"
          type="button"
          :aria-label="'Giảm ' + dish.name"
          :disabled="disabled"
          @click="emit('quantity', i, Math.max(0, (quantities[i] || 0) - 1))"
        >
          <Minus :size="16" /></button
        ><output v-if="quantities[i]" :aria-label="'Số lượng ' + dish.name">{{
          quantities[i]
        }}</output
        ><button
          type="button"
          :aria-label="'Thêm ' + dish.name"
          :disabled="disabled || (quantities[i] || 0) >= 100000"
          @click="emit('quantity', i, (quantities[i] || 0) + 1)"
        >
          <Plus :size="16" />
        </button>
      </div>
    </article>
  </div>
</template>
<style scoped>
.dish {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 0;
  border-bottom: 1px solid var(--border-subtle);
}
.dish img,
.dish-placeholder {
  width: 72px;
  height: 72px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
}
.dish-placeholder {
  display: grid;
  place-items: center;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}
.dish-copy {
  flex: 1;
  min-width: 0;
}
.dish h4 {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.dish p {
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
  margin-top: 4px;
  overflow-wrap: anywhere;
}
.price {
  display: block;
  font-size: 14px;
  font-weight: 600;
  margin-top: 6px;
  font-variant-numeric: tabular-nums;
}
.muted {
  color: var(--text-muted);
  font-weight: 400;
}
.quantity {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  align-self: flex-end;
}
.quantity button {
  display: grid;
  place-items: center;
  min-width: 36px;
  min-height: 44px;
  border-radius: 8px;
  background: var(--bg-surface-subtle);
  color: var(--color-primary-ink);
  cursor: pointer;
}
.quantity output {
  min-width: 20px;
  text-align: center;
  font-size: 14px;
  font-weight: 600;
}
.quantity button:disabled {
  opacity: 0.5;
  cursor: default;
}
.quantity button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.requested-quantity {
  display: inline-block;
  margin-left: 8px;
  font-size: 17px;
  color: var(--color-primary-ink);
  font-weight: 700;
}
.chosen .dish-placeholder {
  color: var(--color-primary-ink);
}
@media (max-width: 420px) {
  .dish {
    gap: 10px;
  }
  .dish img,
  .dish-placeholder {
    width: 60px;
    height: 60px;
  }
  .quantity {
    gap: 0;
  }
  .quantity button {
    min-width: 32px;
  }
  .quantity output {
    min-width: 18px;
  }
}
</style>
