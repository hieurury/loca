<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from "vue";
import {
  init,
  use,
  type EChartsCoreOption,
  type EChartsType,
} from "echarts/core";
import { LineChart, PieChart, BarChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  AriaComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
use([
  LineChart,
  PieChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  AriaComponent,
  SVGRenderer,
]);
const props = defineProps<{ option: EChartsCoreOption; label: string }>();
const element = ref<HTMLElement>();
let chart: EChartsType | undefined,
  resize: ResizeObserver | undefined,
  theme: MutationObserver | undefined;
function render() {
  if (!chart || !element.value) return;
  const css = getComputedStyle(element.value);
  const text = css.getPropertyValue("--text-muted").trim() || "#64748b";
  const axes = (axis: any) => {
    if (!axis) return undefined;
    const styleAxis = (item: any) => ({
      ...item,
      axisLabel: { ...item.axisLabel, color: text },
    });
    return Array.isArray(axis) ? axis.map(styleAxis) : styleAxis(axis);
  };
  const palette = Array.from(
    { length: 6 },
    (_, i) => css.getPropertyValue("--chart-" + (i + 1)).trim() || "#437a69",
  );
  chart.setOption(
    {
      animation: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      animationDuration: 300,
      textStyle: {
        fontFamily: "Be Vietnam Pro, sans-serif",
        color: css.getPropertyValue("--text-muted").trim() || "#64748b",
      },
      ...props.option,
      color: palette,
      xAxis: axes(props.option.xAxis),
      yAxis: axes(props.option.yAxis),
    },
    true,
  );
}
onMounted(() => {
  if (!element.value || typeof ResizeObserver === "undefined") return;
  chart = init(element.value, undefined, { renderer: "svg" });
  resize = new ResizeObserver(() => chart?.resize());
  resize.observe(element.value);
  theme = new MutationObserver(render);
  theme.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme", "style"],
  });
  render();
});
watch(() => props.option, render, { deep: true });
onBeforeUnmount(() => {
  resize?.disconnect();
  theme?.disconnect();
  chart?.dispose();
});
</script>
<template>
  <div ref="element" class="admin-chart" role="img" :aria-label="label"></div>
</template>
<style scoped>
.admin-chart {
  height: 280px;
  width: 100%;
  min-width: 0;
}
@media (max-width: 480px) {
  .admin-chart {
    height: 260px;
  }
}
</style>
