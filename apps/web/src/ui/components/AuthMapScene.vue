<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'

// Preset positions cho SVG canvas 400×520
const USER = { x: 200, y: 290 }

const SERVICES = [
  { id: 1, x: 120, y: 178, label: 'Café Phố',  icon: '☕', color: '#e8a45a', isTarget: false },
  { id: 2, x: 285, y: 158, label: 'Phở 24',    icon: '🍜', color: '#E85A2A', isTarget: true  },
  { id: 3, x: 312, y: 362, label: 'Gym Zone',  icon: '💪', color: '#5a8be8', isTarget: false },
  { id: 4, x: 88,  y: 392, label: 'Spa Lotus', icon: '🌸', color: '#c45ae8', isTarget: false },
]

// Route: user(200,290) -> turn(200,215) -> turn(285,215) -> target(285,158)
// Length: 75 + 85 + 57 = 217px
const ROUTE_POINTS = '200,290 200,215 285,215 285,158'
const ROUTE_LEN = 217

type Phase = 0 | 1 | 2 | 3 | 4 | 5
const phase = ref<Phase>(0)
const routeProgress = ref(0)
let timers: ReturnType<typeof setTimeout>[] = []
let rafId: number | null = null
let keepLooping = true

function clearAll() {
  timers.forEach(clearTimeout)
  timers = []
  if (rafId) cancelAnimationFrame(rafId)
}

function animateRoute() {
  const start = performance.now()
  const dur = 1500
  const tick = (now: number) => {
    const t = Math.min((now - start) / dur, 1)
    routeProgress.value = t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2
    if (t < 1) rafId = requestAnimationFrame(tick)
  }
  rafId = requestAnimationFrame(tick)
}

function run() {
  clearAll()
  phase.value = 0
  routeProgress.value = 0

  timers.push(setTimeout(() => { phase.value = 1 }, 250))   // Map + user appear
  timers.push(setTimeout(() => { phase.value = 2 }, 1500))  // Services appear
  timers.push(setTimeout(() => { phase.value = 3 }, 3300))  // Select target
  timers.push(setTimeout(() => { phase.value = 4; animateRoute() }, 4500)) // Route
  timers.push(setTimeout(() => { phase.value = 5 }, 6200))  // Complete
  timers.push(setTimeout(() => { if (keepLooping) run() }, 10000)) // Loop
}

onMounted(run)
onUnmounted(() => { keepLooping = false; clearAll() })

function svcPhase(svc: typeof SERVICES[0]) {
  if (phase.value < 2) return 'hidden'
  if (phase.value === 2) return 'appear'
  if (phase.value >= 3 && svc.isTarget) return 'selected'
  if (phase.value >= 3 && !svc.isTarget) return 'dismissed'
  return 'appear'
}

const dashOffset = (p: number) => ROUTE_LEN * (1 - p)
</script>

<template>
  <div class="ams-root" aria-hidden="true">
    <svg viewBox="0 0 400 520" xmlns="http://www.w3.org/2000/svg" class="ams-svg">
      <defs>
        <filter id="ams-shadow">
          <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#00000050"/>
        </filter>
        <filter id="ams-glow">
          <feGaussianBlur stdDeviation="5" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <linearGradient id="ams-route-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0F6E56"/>
          <stop offset="100%" stop-color="#30d9a0"/>
        </linearGradient>
        <radialGradient id="ams-vignette" cx="50%" cy="50%" r="70%">
          <stop offset="0%" stop-color="transparent"/>
          <stop offset="100%" stop-color="#040d18" stop-opacity="0.7"/>
        </radialGradient>
      </defs>

      <!-- ── MAP BASE ── -->
      <g :class="['ams-map', phase >= 1 && 'ams-map-in']">
        <rect width="400" height="520" fill="#0e1c2e"/>
        <!-- Đường phố -->
        <line x1="0" y1="140" x2="400" y2="140" stroke="#1e3050" stroke-width="10"/>
        <line x1="0" y1="280" x2="400" y2="280" stroke="#1e3050" stroke-width="12"/>
        <line x1="0" y1="415" x2="400" y2="415" stroke="#1e3050" stroke-width="10"/>
        <line x1="120" y1="0" x2="120" y2="520" stroke="#1e3050" stroke-width="8"/>
        <line x1="200" y1="0" x2="200" y2="520" stroke="#1e3050" stroke-width="14"/>
        <line x1="300" y1="0" x2="300" y2="520" stroke="#1e3050" stroke-width="8"/>
        <!-- Đường nhỏ -->
        <line x1="0" y1="200" x2="400" y2="200" stroke="#162236" stroke-width="4"/>
        <line x1="0" y1="345" x2="400" y2="345" stroke="#162236" stroke-width="4"/>
        <line x1="60" y1="0" x2="60" y2="520" stroke="#162236" stroke-width="4"/>
        <line x1="160" y1="0" x2="160" y2="520" stroke="#162236" stroke-width="4"/>
        <line x1="265" y1="0" x2="265" y2="520" stroke="#162236" stroke-width="4"/>
        <line x1="350" y1="0" x2="350" y2="520" stroke="#162236" stroke-width="5"/>
        <!-- Ô phố -->
        <rect x="42" y="30"  width="120" height="96" rx="5" fill="#12233a" opacity="0.9"/>
        <rect x="205" y="30" width="88"  height="55" rx="5" fill="#12233a" opacity="0.85"/>
        <rect x="225" y="103" width="58" height="66" rx="5" fill="#12233a" opacity="0.8"/>
        <rect x="310" y="100" width="82" height="58" rx="5" fill="#12233a" opacity="0.85"/>
        <rect x="32" y="152" width="76" height="118" rx="5" fill="#12233a" opacity="0.8"/>
        <rect x="132" y="210" width="58" height="55" rx="5" fill="#12233a" opacity="0.8"/>
        <rect x="220" y="192" width="58" height="72" rx="5" fill="#12233a" opacity="0.8"/>
        <rect x="308" y="195" width="82" height="68" rx="5" fill="#12233a" opacity="0.85"/>
        <rect x="42" y="295" width="58"  height="95" rx="5" fill="#12233a" opacity="0.85"/>
        <rect x="122" y="352" width="65" height="52" rx="5" fill="#12233a" opacity="0.8"/>
        <rect x="205" y="295" width="58" height="38" rx="5" fill="#12233a" opacity="0.8"/>
        <rect x="225" y="350" width="65" height="52" rx="5" fill="#12233a" opacity="0.85"/>
        <rect x="310" y="295" width="82" height="75" rx="5" fill="#12233a" opacity="0.9"/>
        <rect x="42" y="428"  width="155" height="78" rx="5" fill="#12233a" opacity="0.8"/>
        <rect x="225" y="428" width="165" height="78" rx="5" fill="#12233a" opacity="0.85"/>
        <!-- Khu vườn nhỏ -->
        <ellipse cx="172" cy="452" rx="14" ry="10" fill="#0F6E56" opacity="0.22"/>
        <ellipse cx="338" cy="370" rx="20" ry="14" fill="#0F6E56" opacity="0.18"/>
        <!-- Label đường -->
        <text x="203" y="268" fill="#2d4a68" font-size="8.5" font-family="monospace" opacity="0.8">Đường Lê Lợi</text>
        <text x="112" y="300" fill="#2d4a68" font-size="8" font-family="monospace" transform="rotate(-90,112,300)" opacity="0.8">Nguyễn Huệ</text>
      </g>

      <!-- ── ROUTE ── -->
      <g v-if="phase >= 4">
        <polyline :points="ROUTE_POINTS" fill="none" stroke="#0F6E56" stroke-width="9"
          stroke-linecap="round" stroke-linejoin="round" opacity="0.2"
          :stroke-dasharray="ROUTE_LEN" :stroke-dashoffset="dashOffset(routeProgress)"/>
        <polyline :points="ROUTE_POINTS" fill="none" stroke="url(#ams-route-g)" stroke-width="4.5"
          stroke-linecap="round" stroke-linejoin="round"
          :stroke-dasharray="ROUTE_LEN" :stroke-dashoffset="dashOffset(routeProgress)"/>
        <g v-if="routeProgress > 0.4">
          <polygon points="196,218 204,218 200,208" fill="#0F6E56" opacity="0.9" class="ams-arrow-in"/>
        </g>
      </g>

      <!-- ── SERVICE MARKERS ── -->
      <g v-for="(svc, i) in SERVICES" :key="svc.id"
        :class="['ams-svc', `ams-svc-${svcPhase(svc)}`]"
        :style="`--sd: ${i * 200}ms`"
        :transform="`translate(${svc.x},${svc.y})`">
        <!-- Pulse ring (selected only) -->
        <circle v-if="svcPhase(svc)==='selected'" cx="0" cy="0" r="30" :fill="svc.color" opacity="0.15" class="ams-ring-a"/>
        <circle v-if="svcPhase(svc)==='selected'" cx="0" cy="0" r="20" :fill="svc.color" opacity="0.2"  class="ams-ring-b"/>
        <!-- Body -->
        <g filter="url(#ams-shadow)">
          <rect x="-20" y="-38" width="40" height="40" rx="20"
            :fill="svcPhase(svc)==='selected' ? svc.color : '#162436'"
            :stroke="svc.color" stroke-width="2.5"/>
          <polygon :points="'-6,2 6,2 0,16'"
            :fill="svcPhase(svc)==='selected' ? svc.color : '#162436'"/>
        </g>
        <text x="0" y="-13" text-anchor="middle" dominant-baseline="middle" font-size="15">{{ svc.icon }}</text>
        <!-- Label -->
        <g v-if="svcPhase(svc)==='selected' || phase===2">
          <rect x="-28" y="20" width="56" height="16" rx="8" :fill="svc.color" opacity="0.95"/>
          <text x="0" y="28" text-anchor="middle" dominant-baseline="middle"
            fill="white" font-size="8.5" font-family="Inter,sans-serif" font-weight="700">{{ svc.label }}</text>
        </g>
      </g>

      <!-- ── USER MARKER ── -->
      <g :class="['ams-user', phase >= 1 && 'ams-user-in']" :transform="`translate(${USER.x},${USER.y})`">
        <circle cx="0" cy="0" r="18" fill="#0F6E56" opacity="0.12" class="ams-radar"/>
        <circle cx="0" cy="0" r="30" fill="#0F6E56" opacity="0.06" class="ams-radar-out"/>
        <circle cx="0" cy="0" r="14" fill="none" stroke="white" stroke-width="2.5"
          opacity="0.9" filter="url(#ams-shadow)"/>
        <circle cx="0" cy="0" r="10" fill="#0F6E56"/>
        <circle cx="-3" cy="-3" r="3" fill="white" opacity="0.5"/>
        <rect x="-16" y="16" width="32" height="14" rx="7" fill="#0F6E56" opacity="0.95"/>
        <text x="0" y="23" text-anchor="middle" dominant-baseline="middle"
          fill="white" font-size="8.5" font-family="Inter,sans-serif" font-weight="700">Bạn</text>
      </g>

      <!-- ── ETA CARD ── -->
      <g v-if="phase >= 4" :class="['ams-eta', routeProgress > 0.68 && 'ams-eta-in']"
        transform="translate(200,454)">
        <rect x="-78" y="-22" width="156" height="44" rx="13" fill="#09172a" opacity="0.97"/>
        <rect x="-78" y="-22" width="156" height="44" rx="13" fill="none" stroke="#0F6E56" stroke-width="1.5" opacity="0.55"/>
        <text x="-62" y="1" font-size="15" dominant-baseline="middle">🛵</text>
        <line x1="-35" y1="-14" x2="-35" y2="22" stroke="#1a3050" stroke-width="1"/>
        <text x="-22" y="-7" fill="#0F6E56" font-size="13.5" font-family="Inter,sans-serif" font-weight="800" dominant-baseline="middle">4 phút</text>
        <text x="-22" y="11" fill="#6688aa" font-size="8" font-family="Inter,sans-serif" dominant-baseline="middle">thời gian dự kiến</text>
        <line x1="40" y1="-14" x2="40" y2="22" stroke="#1a3050" stroke-width="1"/>
        <text x="50" y="-7" fill="#aabbcc" font-size="13.5" font-family="Inter,sans-serif" font-weight="800" dominant-baseline="middle">1.2 km</text>
        <text x="50" y="11" fill="#6688aa" font-size="8" font-family="Inter,sans-serif" dominant-baseline="middle">khoảng cách</text>
      </g>

      <!-- Vignette -->
      <rect width="400" height="520" fill="url(#ams-vignette)" pointer-events="none"/>
    </svg>

    <!-- LIVE badge -->
    <div :class="['ams-live', phase >= 2 && 'ams-live-on']">
      <span class="ams-dot"/>LIVE
    </div>
  </div>
</template>

<style scoped>
.ams-root{position:relative;width:100%;height:100%;overflow:hidden;background:#09172a;}
.ams-svg{display:block;width:100%;height:100%;}

/* Map fade+zoom in */
.ams-map{opacity:0;transform-origin:center;transform:scale(0.86);transition:opacity 1.3s cubic-bezier(.4,0,.2,1),transform 1.3s cubic-bezier(.34,1.56,.64,1);}
.ams-map-in{opacity:1;transform:scale(1);}

/* User marker */
.ams-user{opacity:0;transform-origin:0 0;transform:scale(0) translateY(14px);transition:opacity .65s ease,transform .65s cubic-bezier(.34,1.56,.64,1);transition-delay:.45s;}
.ams-user-in{opacity:1;transform:scale(1) translateY(0);}

@keyframes ams-radar-p{0%{r:16;opacity:.2}70%{r:30;opacity:.04}100%{r:30;opacity:0}}
@keyframes ams-radar-o{0%{r:26;opacity:.1}70%{r:46;opacity:.02}100%{r:46;opacity:0}}
.ams-radar{animation:ams-radar-p 2.2s ease-out infinite;}
.ams-radar-out{animation:ams-radar-o 2.2s ease-out .65s infinite;}

/* Service markers */
.ams-svc{opacity:0;transform-origin:0 0;transform:translateY(22px) scale(0.45);}

.ams-svc-appear{
  opacity:1;transform:translateY(0) scale(1);
  transition:opacity .6s cubic-bezier(.34,1.56,.64,1),transform .6s cubic-bezier(.34,1.56,.64,1);
  transition-delay:var(--sd,0ms);
}
.ams-svc-selected{
  opacity:1;transform:translateY(0) scale(1.18);
  transition:opacity .45s ease,transform .5s cubic-bezier(.34,1.56,.64,1);
}
@keyframes ams-dismiss{0%{opacity:1;transform:translateY(0) scale(1);}100%{opacity:0;transform:translateY(-44px) scale(0.55);}}
.ams-svc-dismissed{animation:ams-dismiss .65s cubic-bezier(.4,0,.6,1) forwards;animation-delay:var(--sd,0ms);}

@keyframes ams-ring-a{0%{r:26;opacity:.2}70%{r:42;opacity:.05}100%{r:42;opacity:0}}
@keyframes ams-ring-b{0%{r:18;opacity:.28}70%{r:30;opacity:.07}100%{r:30;opacity:0}}
.ams-ring-a{animation:ams-ring-a 1.9s ease-out infinite;}
.ams-ring-b{animation:ams-ring-b 1.9s ease-out .35s infinite;}

/* Arrow */
@keyframes ams-arr{from{opacity:0;transform:scale(.4)}to{opacity:.9;transform:scale(1)}}
.ams-arrow-in{animation:ams-arr .3s ease forwards;}

/* ETA card */
@keyframes ams-eta-in{from{opacity:0;transform:translateY(18px) scale(.9)}to{opacity:1;transform:translateY(0) scale(1)}}
.ams-eta{opacity:0;}
.ams-eta-in{animation:ams-eta-in .55s cubic-bezier(.34,1.56,.64,1) forwards;}

/* Live badge */
.ams-live{position:absolute;top:12px;right:14px;display:flex;align-items:center;gap:5px;padding:3px 10px;border-radius:99px;background:rgba(9,23,42,.84);border:1px solid rgba(15,110,86,.25);font-size:10px;font-weight:700;letter-spacing:.08em;color:#4a6680;opacity:0;transition:opacity .5s,color .5s,border-color .5s;}
.ams-live-on{opacity:1;color:#0F6E56;border-color:rgba(15,110,86,.55);}
.ams-dot{width:6px;height:6px;border-radius:50%;background:#0F6E56;animation:ams-blink 1.4s ease-in-out infinite;}
@keyframes ams-blink{0%,100%{opacity:1}50%{opacity:.2}}
</style>
