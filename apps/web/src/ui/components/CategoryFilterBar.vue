<script setup lang="ts">
/**
 * CategoryFilterBar.vue — Thanh bộ lọc danh mục dịch vụ nổi trên bản đồ
 * Thiết kế chuẩn Design System LOCA:
 * - Surface solid, sắc độ xanh theo Taste accent ladder
 * - Nút "Tất cả" + 7 danh mục chuẩn hóa (icon Lucide & màu nhận diện riêng)
 * - Tương thích mượt mà Dual Theme (Sáng/Tối)
 */
import MapCategorySelect from './MapCategorySelect.vue'
import { LayoutGrid } from 'lucide-vue-next'
import { onMounted, shallowRef } from 'vue'
import { getCategoryConfig, type CategoryDefinition } from '../../constants/categories'
import { serviceApiService } from '../../services/service.service'

const activeCategories = shallowRef<CategoryDefinition[]>([])
onMounted(async () => {
  try {
    const categories = await serviceApiService.getCategories()
    activeCategories.value = categories.filter(category => category.isActive !== false).map(category => ({
      ...getCategoryConfig(category.slug),
      name: category.name,
      shortName: category.name,
    }))
  } catch {
    // Keep All available; never restore inactive categories from display presets.
    activeCategories.value = []
  }
})

interface Props {
  compact?: boolean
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
  <MapCategorySelect v-if="compact" label="Danh mục dịch vụ" :model-value="activeCategory" :options="[{value:'all',label:'Tất cả',icon:LayoutGrid},...activeCategories.map(c=>({value:c.slug,label:c.shortName,icon:c.iconComponent}))]" @update:model-value="handleSelect" />
  <nav v-else
    class="map-categories flex items-center gap-1 p-1 max-w-[calc(100vw-32px)] overflow-x-auto no-scrollbar rounded-md bg-(--bg-surface)  border border-(--border-subtle) shadow-sm  select-none transition-all duration-300 pointer-events-auto"
    aria-label="Bộ lọc danh mục dịch vụ"
  >
    <!-- Nút "Tất cả" -->
    <button
      type="button"
      :class="[
        'flex items-center gap-1 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer',
        activeCategory === 'all'
          ? 'bg-(--color-primary) text-white '
          : 'text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle)',
      ]"
      :aria-pressed="activeCategory === 'all'"
      @click="handleSelect('all')"
    >
      <LayoutGrid class="w-3.5 h-3.5" />
      <span>Tất cả</span>
      <span
        v-if="totalCount !== undefined"
        :class="[
          'text-[11px] px-1.5 py-0.2 rounded-md font-bold ml-0.5',
          activeCategory === 'all' ? 'bg-(--color-primary) text-white' : 'bg-(--bg-surface-subtle) text-(--text-muted)',
        ]"
      >
        {{ totalCount }}
      </span>
    </button>

    <!-- 7 Nút Danh mục Chuẩn hóa -->
    <button
      v-for="cat in activeCategories"
      :key="cat.slug"
      :style="{ '--category-color': cat.color }"
      type="button"
      :class="[
        'flex items-center gap-1 px-3 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer',
        activeCategory === cat.slug
          ? 'bg-(--color-primary) text-white'
          : 'text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle)',
      ]"
      :aria-pressed="activeCategory === cat.slug"
      @click="handleSelect(cat.slug)"
    >
      <!-- Icon danh mục -->
      <component
        :is="cat.iconComponent"
        class="category-symbol w-3.5 h-3.5"
      />
      <span>{{ cat.shortName }}</span>

      <!-- Badge số lượng nếu có -->
      <span
        v-if="countsByCategory[cat.slug] !== undefined"
        :class="[
          'text-[11px] px-1.5 py-0.2 rounded-md font-bold ml-0.5',
          activeCategory === cat.slug ? 'bg-(--color-primary) text-white' : 'bg-(--bg-surface-subtle) text-(--text-muted)',
        ]"
      >
        {{ countsByCategory[cat.slug] }}
      </span>
    </button>
  </nav>
</template>

<style scoped>
nav{border-radius:var(--radius-md);box-shadow:var(--shadow-card)}
button{min-height:40px;border-radius:var(--radius-sm)}
button:focus-visible{outline:2px solid var(--color-primary);outline-offset:-2px}

/* Ẩn thanh cuộn nhưng vẫn cuộn ngang mượt mà trên thiết bị di động */
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
