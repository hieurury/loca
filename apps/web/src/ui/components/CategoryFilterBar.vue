<script setup lang="ts">
/**
 * CategoryFilterBar.vue — Thanh bộ lọc danh mục dịch vụ nổi trên bản đồ
 * Thiết kế chuẩn Design System LOCA:
 * - Dạng thanh nổi Glassmorphism cong tròn (rounded-full)
 * - Nút "Tất cả" + 7 danh mục chuẩn hóa (icon Lucide & màu nhận diện riêng)
 * - Tương thích mượt mà Dual Theme (Sáng/Tối)
 */
import { LayoutGrid } from 'lucide-vue-next'
import { ORDERED_CATEGORIES } from '../../constants/categories'

interface Props {
  activeCategory?: string
  totalCount?: number
  countsByCategory?: Record<string, number>
}

const props = withDefaults(defineProps<Props>(), {
  activeCategory: 'all',
  totalCount: undefined,
  countsByCategory: () => ({}),
})

const emit = defineEmits<{
  (e: 'select-category', categorySlug: string): void
}>()

function handleSelect(slug: string) {
  emit('select-category', slug)
}
</script>

<template>
  <nav
    class="flex items-center gap-1.5 p-1.5 max-w-[calc(100vw-32px)] overflow-x-auto no-scrollbar rounded-full bg-(--bg-surface-glass) backdrop-blur-md border border-(--border-subtle) shadow-lg shadow-black/10 select-none transition-all duration-300 pointer-events-auto"
    aria-label="Bộ lọc danh mục dịch vụ"
  >
    <!-- Nút "Tất cả" -->
    <button
      type="button"
      :class="[
        'flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer',
        activeCategory === 'all'
          ? 'bg-[#0F6E56] text-white shadow-sm shadow-[#0F6E56]/30'
          : 'text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle)',
      ]"
      @click="handleSelect('all')"
    >
      <LayoutGrid class="w-3.5 h-3.5" />
      <span>Tất cả</span>
      <span
        v-if="totalCount !== undefined"
        :class="[
          'text-[10px] px-1.5 py-0.2 rounded-full font-bold ml-0.5',
          activeCategory === 'all' ? 'bg-white/25 text-white' : 'bg-(--bg-surface-subtle) text-(--text-muted)',
        ]"
      >
        {{ totalCount }}
      </span>
    </button>

    <!-- 7 Nút Danh mục Chuẩn hóa -->
    <button
      v-for="cat in ORDERED_CATEGORIES"
      :key="cat.slug"
      type="button"
      :class="[
        'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer',
        activeCategory === cat.slug
          ? 'text-white shadow-sm'
          : 'text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle)',
      ]"
      :style="
        activeCategory === cat.slug
          ? { backgroundColor: cat.color, boxShadow: `0 2px 8px ${cat.color}40` }
          : {}
      "
      @click="handleSelect(cat.slug)"
    >
      <!-- Icon danh mục -->
      <component
        :is="cat.iconComponent"
        class="w-3.5 h-3.5"
        :style="activeCategory !== cat.slug ? { color: cat.color } : {}"
      />
      <span>{{ cat.shortName }}</span>

      <!-- Badge số lượng nếu có -->
      <span
        v-if="countsByCategory[cat.slug] !== undefined"
        :class="[
          'text-[10px] px-1.5 py-0.2 rounded-full font-bold ml-0.5',
          activeCategory === cat.slug ? 'bg-white/25 text-white' : 'bg-(--bg-surface-subtle) text-(--text-muted)',
        ]"
      >
        {{ countsByCategory[cat.slug] }}
      </span>
    </button>
  </nav>
</template>

<style scoped>
/* Ẩn thanh cuộn nhưng vẫn cuộn ngang mượt mà trên thiết bị di động */
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
