<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { MapPin, ArrowUpRight, RefreshCw } from 'lucide-vue-next'
import { api, API_BASE_URL } from '../services/api'
import type { TourismPlaceFeature } from '../ui/components/TourismPlaceDetail.vue'
const places=ref<TourismPlaceFeature[]>([]), categories=ref<{id:string;name:string;is_active:boolean}[]>([])
const keyword=ref(''),category=ref(''),page=ref(1),total=ref(0),loading=ref(false),error=ref(''),categoryError=ref(false)
const failed=ref(new Set<string>()),limit=12
let generation=0
function photo(place:TourismPlaceFeature){const media=place.properties.media??[];return media.find(item=>item.is_cover)??media[0]}
function imageUrl(place:TourismPlaceFeature){
 const value=photo(place)?.url
 if(!value||failed.value.has(place.id))return null
 try{const url=new URL(value,API_BASE_URL);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null}catch{return null}
}
async function load(){
 const n=++generation;loading.value=true;error.value=''
 try{
  const data=await api.get<{features:TourismPlaceFeature[];total:number}>('/tourism/places',{params:{q:keyword.value.trim()||undefined,category_id:category.value||undefined,page:page.value,limit}})
  if(n!==generation)return
  places.value=data.features;total.value=data.total
 }catch{if(n===generation){error.value='Chưa tải được địa điểm. Vui lòng thử lại.';places.value=[];total.value=0}}
 finally{if(n===generation)loading.value=false}
}
async function loadCategories(){try{categories.value=(await api.get<typeof categories.value>('/tourism/categories')).filter(c=>c.is_active);categoryError.value=false}catch{categoryError.value=true}}
function search(){page.value=1;void load()}
function changePage(delta:number){page.value+=delta;void load();window.scrollTo({top:0,behavior:'auto'})}
onMounted(()=>{void loadCategories();void load()})
onUnmounted(()=>generation++)
</script>
<template>
 <div class="tourism-catalog">
  <header class="catalog-nav"><RouterLink class="catalog-brand" to="/" aria-label="LOCA — về bản đồ"><MapPin :size="23"/>LOCA.</RouterLink><nav aria-label="Điều hướng chính"><RouterLink to="/">Bản đồ</RouterLink><RouterLink to="/catalog" aria-current="page">Danh mục</RouterLink></nav></header>
  <main class="catalog-content">
   <header class="catalog-heading"><div><h1>Địa điểm du lịch</h1><p>Khám phá địa điểm, xem thông tin và mở chỉ đường trên bản đồ.</p></div><span v-if="!loading && !error">{{total}} địa điểm</span></header>
   <form class="catalog-filters" @submit.prevent="search"><div><label for="catalog-search">Tên hoặc khu vực</label><input id="catalog-search" v-model="keyword" maxlength="200" type="search" placeholder="Tìm địa điểm"/></div><div><label for="catalog-category">Danh mục du lịch</label><select id="catalog-category" v-model="category" @change="search"><option value="">Tất cả danh mục</option><option v-for="c in categories" :key="c.id" :value="c.id">{{c.name}}</option></select></div><button class="catalog-primary" type="submit">Tìm kiếm</button></form>
   <p v-if="categoryError" role="status">Chưa tải được danh mục lọc. <button type="button" @click="loadCategories">Thử lại</button></p>
   <div v-if="loading" class="catalog-state" role="status">Đang tải địa điểm…</div>
   <div v-else-if="error" class="catalog-state" role="alert"><p>{{error}}</p><button type="button" @click="load"><RefreshCw :size="16"/>Thử lại</button></div>
   <div v-else-if="!places.length" class="catalog-state"><h2>Chưa có địa điểm phù hợp</h2><p>Thử tên khác hoặc chọn tất cả danh mục.</p></div>
   <ul v-else class="catalog-grid"><li v-for="place in places" :key="place.id"><RouterLink :to="{path:'/',query:{layers:'tourism',place:place.id}}" class="catalog-place">
     <div class="catalog-image"><img v-if="imageUrl(place)" :src="imageUrl(place)!" :alt="place.properties.media?.find(m=>m.is_cover)?.caption || place.properties.name" loading="lazy" @error="failed.add(place.id)"/><MapPin v-else :size="32" aria-hidden="true"/></div>
     <div class="catalog-place-copy"><p v-if="imageUrl(place) && photo(place)?.credit" class="catalog-meta">Ảnh: {{photo(place)?.credit}}</p><p class="catalog-meta">{{place.properties.categories?.map(c=>c.name).join(' · ')||'Địa điểm du lịch'}}</p><h2>{{place.properties.name}}</h2><p v-if="place.properties.address" class="catalog-address">{{place.properties.address}}</p><p v-if="place.properties.summary" class="catalog-summary">{{place.properties.summary}}</p><span class="catalog-open">Xem trên bản đồ <ArrowUpRight :size="16"/></span></div>
   </RouterLink></li></ul>
   <nav v-if="total>limit && !loading && !error" class="catalog-pagination" aria-label="Trang địa điểm"><button type="button" :disabled="page===1" @click="changePage(-1)">Trang trước</button><span>{{(page-1)*limit+1}}–{{Math.min(page*limit,total)}} / {{total}}</span><button type="button" :disabled="page*limit>=total" @click="changePage(1)">Trang sau</button></nav>
  </main>
 </div>
</template>
<style scoped>
.tourism-catalog{min-height:100vh;color:var(--text-main);background:var(--bg-app)}.catalog-nav{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:20px max(24px,calc((100vw - 1200px)/2));border-bottom:1px solid var(--border-subtle);background:var(--bg-surface)}.catalog-brand{display:flex;align-items:center;gap:8px;font-size:23px;font-weight:700;text-decoration:none;color:inherit}.catalog-nav nav{display:flex;gap:24px}.catalog-nav nav a{color:var(--text-muted);text-decoration:none;padding:8px 0}.catalog-nav nav a[aria-current]{color:var(--text-main);border-bottom:2px solid currentColor}.catalog-content{max-width:1248px;margin:auto;padding:40px 24px}.catalog-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin-bottom:28px}.catalog-heading h1{font-size:28px;line-height:1.3;font-weight:650;margin:0 0 8px}.catalog-heading p{margin:0;color:var(--text-muted);line-height:1.6}.catalog-heading>span{white-space:nowrap;font-size:14px;font-variant-numeric:tabular-nums}.catalog-filters{display:flex;align-items:flex-end;gap:16px;margin-bottom:28px}.catalog-filters>div:first-child{flex:1}.catalog-filters>div:nth-child(2){width:260px}.catalog-filters label{display:block;font-size:14px;margin-bottom:8px}.catalog-filters input,.catalog-filters select{width:100%;height:44px;padding:0 12px;border:1px solid var(--border-subtle);border-radius:8px;background:var(--bg-surface);color:inherit;font:inherit}.tourism-catalog button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 16px;border-radius:8px;border:1px solid var(--border-subtle);background:var(--bg-surface);color:inherit;font:inherit;cursor:pointer}.tourism-catalog .catalog-primary{background:var(--text-main);color:var(--bg-surface);border-color:transparent}.tourism-catalog button:disabled{cursor:default;color:var(--text-muted)}.catalog-grid{list-style:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;padding:0;margin:0}.catalog-grid>li{min-width:0}.catalog-place{display:flex;flex-direction:column;height:100%;border:1px solid var(--border-subtle);border-radius:12px;overflow:hidden;background:var(--bg-surface);text-decoration:none;color:inherit}.catalog-place:focus-visible,.tourism-catalog button:focus-visible{outline:2px solid var(--text-main);outline-offset:4px}.catalog-image{aspect-ratio:16/10;display:flex;align-items:center;justify-content:center;background:var(--bg-surface-subtle);color:var(--text-muted);overflow:hidden}.catalog-image img{width:100%;height:100%;object-fit:cover}.catalog-place-copy{padding:20px;display:flex;flex:1;flex-direction:column}.catalog-meta{font-size:12px;color:var(--text-muted);margin:0 0 8px}.catalog-place h2{font-size:19px;line-height:1.4;font-weight:600;margin:0 0 8px}.catalog-address,.catalog-summary{font-size:14px;line-height:1.6;margin:0 0 12px;color:var(--text-muted)}.catalog-summary{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.catalog-open{display:flex;align-items:center;gap:6px;margin-top:auto;padding-top:12px;font-size:14px;font-weight:600}.catalog-state{padding:40px 24px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--bg-surface)}.catalog-state h2{font-size:20px;margin:0 0 8px}.catalog-pagination{display:flex;align-items:center;justify-content:center;gap:20px;margin-top:32px;font-size:14px}@media(max-width:1000px){.catalog-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.catalog-filters>div:nth-child(2){width:220px}}@media(max-width:600px){.catalog-nav{padding:16px;gap:16px}.catalog-nav nav{gap:16px}.catalog-content{padding:28px 16px}.catalog-heading{display:block}.catalog-heading h1{font-size:24px}.catalog-heading>span{display:block;margin-top:12px}.catalog-filters{display:grid;grid-template-columns:1fr 1fr;gap:12px}.catalog-filters>div:first-child{grid-column:1/-1}.catalog-filters>div:nth-child(2){width:auto}.catalog-grid{grid-template-columns:1fr;gap:20px}.catalog-pagination{gap:10px}.catalog-pagination button{padding:0 12px}}
</style>
