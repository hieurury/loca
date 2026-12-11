<script setup lang="ts">
import {computed,ref,onMounted,onBeforeUnmount,watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {Plus,ArrowLeft,MapPin,Upload,X,ArrowRight,Images,Clock} from 'lucide-vue-next'
import {adminApi,ApiError,ADMIN_ACCESS_TOKEN_KEY,API_BASE_URL,authenticatedFetch} from '../services/api'
import TourismLocationPicker from '../components/TourismLocationPicker.vue'
import {parseTourismCoordinate,readTourismFile} from '../utils/tourism-import'
import AdminAnalytics from '@/ui/components/AdminAnalytics.vue'
import ServiceArtwork from '@/ui/components/ServiceArtwork.vue'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import ConfirmDialog from '@/ui/components/ConfirmDialog.vue'
import ReportContextMap, { type ReportMapPoint } from '@/ui/components/ReportContextMap.vue'
import { useAdminBadgesStore } from '@/store/badges'

const badges = useAdminBadgesStore()
const router = useRouter()
const placeLoading = ref(false)
const hideReason = ref('')
const publicationAction = ref<'PUBLISHED' | 'HIDDEN' | null>(null)
const operationLabels: Record<string, string> = {
  UNKNOWN: 'Chưa xác minh', OPEN: 'Đang hoạt động', TEMPORARILY_CLOSED: 'Tạm đóng cửa', CLOSED: 'Ngừng hoạt động',
}
const publicationTones: Record<string, string> = { DRAFT: 'pending', PUBLISHED: 'approved', HIDDEN: 'inactive' }
const operationTones: Record<string, string> = { OPEN: 'active', TEMPORARILY_CLOSED: 'paused', CLOSED: 'inactive' }
const weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật']
const route=useRoute()
const items=ref<any[]>([]),cats=ref<any[]>([]),reports=ref<any[]>([]),selected=ref<any>(null),tab=ref('places'),error=ref(''),notice=ref(''),busy=ref(false),q=ref(''),status=ref(''),total=ref(0),page=ref(1)
const categoryFilter=ref(''),categorySearch=ref(''),categoryState=ref('')
const filteredCategories=computed(()=>cats.value.filter(c=>(!categoryState.value||c.is_active===(categoryState.value==='active'))&&(c.name+' '+c.code).toLocaleLowerCase('vi').includes(categorySearch.value.trim().toLocaleLowerCase('vi'))))
const reportPage=ref(1),reportTotal=ref(0),reportSearch=ref(''),reportStatus=ref(''),reportLoading=ref(false),reportError=ref(''),reportApplied=ref({q:'',status:''})
let reportEpoch=0
onBeforeUnmount(()=>{reportEpoch++})
const reportReasons:Record<string,string>={WRONG_LOCATION:'Sai vị trí',WRONG_INFORMATION:'Thông tin không đúng',CLOSED:'Đã đóng cửa',DUPLICATE:'Địa điểm trùng',INAPPROPRIATE_MEDIA:'Ảnh không phù hợp',OTHER:'Vấn đề khác'}
const form=ref<any>({}),point=ref<number[]|null>(null),categoryIds=ref<string[]>([]),media=ref<any[]>([]),lat=ref(''),lng=ref(''),reportNotes=ref<Record<string,string>>({}),categoryName=ref(''),categoryCode=ref('')
const rawRows=ref<any[]>([]),preview=ref<any[]>([]),checked=ref<number[]>([]),columns=ref<string[]>([]),mapping=ref<Record<string,string>>({name:'',longitude:'',latitude:'',address:'',description:'',summary:'',visit_notes:'',id:''}),importCategory=ref(''),fileName=ref('')
const statusLabels:any={DRAFT:'Nháp',PUBLISHED:'Công khai',HIDDEN:'Đã ẩn',PENDING:'Chờ xử lý',IN_REVIEW:'Đang xác minh',RESOLVED:'Đã xử lý',DISMISSED:'Không đủ căn cứ'}
function message(e:unknown){return e instanceof Error?e.message:'Thao tác chưa hoàn tất.'}
let placeEpoch=0
onBeforeUnmount(()=>{placeEpoch++})
async function load() {
  const epoch = ++placeEpoch
  placeLoading.value = true
  try {
    const query = new URLSearchParams({ page: String(page.value), limit: '20' })
    if (q.value.trim()) query.set('q', q.value.trim())
    if (status.value) query.set('publication_status', status.value)
    if (categoryFilter.value) query.set('category_id', categoryFilter.value)
    const [places, categories] = await Promise.allSettled([
      adminApi.get<{ items: any[]; total: number }>('/tourism/places?' + query),
      adminApi.get<any[]>('/tourism/categories'),
    ])
    if (epoch !== placeEpoch) return
    if (places.status === 'fulfilled') {
      items.value = places.value.items
      total.value = places.value.total
    } else error.value = message(places.reason)
    if (categories.status === 'fulfilled') cats.value = categories.value
    else if (!error.value) error.value = message(categories.reason)
  } finally {
    if (epoch === placeEpoch) placeLoading.value = false
  }
}
function filterPlaces() {
  page.value = 1
  error.value = ''
  void load()
}
let filterTimer: ReturnType<typeof setTimeout>
watch([q, status, categoryFilter], () => {
  clearTimeout(filterTimer)
  filterTimer = setTimeout(filterPlaces, 250)
})
onBeforeUnmount(() => clearTimeout(filterTimer))
function edit(row?:any){detailEpoch++;selected.value=row||{id:null};form.value=row?JSON.parse(JSON.stringify(row.profile)):{name:'',operation_status:'UNKNOWN',description:'',summary:'',opening_hours:[],admission:null,recognition:[],verification:[],alternative_names:[]};delete form.value.place_id;form.value.opening_hours ??= [];point.value=form.value.location?.coordinates||null;lat.value=point.value?String(point.value[1]):'';lng.value=point.value?String(point.value[0]):'';categoryIds.value=row?.categories.map((c:any)=>c.id)||[];media.value=row?JSON.parse(JSON.stringify(row.media)).map(({id,url,caption,credit,usage_rights,source_url,sort_order,is_cover}:any)=>({id,url,caption,credit,usage_rights,source_url,sort_order,is_cover})):[];notice.value='';error.value=''}
function changePoint(p:number[]){point.value=p;lng.value=String(p[0]);lat.value=String(p[1])}
function coordinate(){point.value=parseTourismCoordinate(lng.value,lat.value)}
async function save(){coordinate();busy.value=true;error.value='';try{const clean={...form.value,opening_hours:form.value.opening_hours.map((hour:any)=>({...hour,opens_at:hour.is_closed?null:hour.opens_at,closes_at:hour.is_closed?null:hour.closes_at,valid_from:hour.valid_from||null,valid_to:hour.valid_to||null,note:hour.note||null})),location:point.value?{type:'Point',coordinates:point.value}:null};for(const k of ['address_original','address','summary','description','phone','email','website','visit_notes'])if(clean[k]==='')clean[k]=null;const payload={profile:clean,category_ids:categoryIds.value,media:media.value.map(m=>({...m,caption:m.caption||null,credit:m.credit||null,source_url:m.source_url||null}))};const row=selected.value.id?await adminPut('/tourism/places/'+selected.value.id,{...payload,expected_updated_at:selected.value.updated_at}):await adminApi.post<any>('/tourism/places',payload);edit(row);notice.value='Đã lưu địa điểm.';await load()}catch(e){error.value=message(e)}finally{busy.value=false}}
async function adminPut(path:string,body:unknown){const response=await authenticatedFetch(API_BASE_URL+'/admin'+path,{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY)},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw new Error(Array.isArray(data.message)?data.message.join(', '):data.message||'Không lưu được');return data}
function requestPublication(next: 'PUBLISHED' | 'HIDDEN') {
  hideReason.value = ''
  publicationAction.value = next
}
async function publish() {
  const next = publicationAction.value
  if (busy.value || !selected.value?.id || !next || (next === 'HIDDEN' && !hideReason.value.trim())) return
  busy.value = true
  error.value = ''
  try {
    selected.value = await adminApi.patch('/tourism/places/' + selected.value.id + '/publication', {
      publication_status: next,
      hidden_reason: next === 'HIDDEN' ? hideReason.value.trim() : null,
      expected_updated_at: selected.value.updated_at,
    })
    publicationAction.value = null
    notice.value = next === 'PUBLISHED' ? 'Địa điểm đã được công khai.' : 'Đã ẩn địa điểm khỏi bản đồ.'
    await load()
  } catch (e) {
    publicationAction.value = null
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
function addHours() {
  form.value.opening_hours.push({ timezone: 'Asia/Ho_Chi_Minh', weekdays: [1, 2, 3, 4, 5, 6, 7], opens_at: '08:00', closes_at: '17:00', is_closed: false })
}
function closeEditor() {
  detailEpoch++
  selected.value = null
  error.value = notice.value = ''
  if (route.query.place) {
    const query = { ...route.query }
    delete query.place
    void router.replace({ query })
  }
}
function chooseTab(next: string) {
  closeEditor()
  tab.value = next
  if (next === 'reports') void loadReports()
}
async function addImage(e:Event){const file=(e.target as HTMLInputElement).files?.[0];if(!file)return;busy.value=true;try{const data=new FormData();data.append('file',file);const response=await authenticatedFetch(API_BASE_URL+'/upload/image',{method:'POST',headers:{Authorization:'Bearer '+localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY)},body:data});const result=await response.json();if(!response.ok)throw new Error(result.message||'Chưa tải được ảnh');media.value.push({url:new URL(result.url||result.data?.url,API_BASE_URL).href,caption:'',credit:'',usage_rights:'Ảnh do quản trị viên cung cấp có quyền sử dụng',sort_order:media.value.length,is_cover:!media.value.length});}catch(e){error.value=message(e)}finally{busy.value=false}}
const selectedReportId = ref<string | null>(null)
const selectedReport = computed(() => reports.value.find(r => r.id === selectedReportId.value) || null)
const reportedPlaceLocation = ref<{ lat: number; lng: number; address?: string } | null>(null)
let reportPlaceEpoch = 0
async function selectTourismReport(r: any) {
  selectedReportId.value = r.id
  reportError.value = ''
  notice.value = ''
  reportedPlaceLocation.value = null
  const current = ++reportPlaceEpoch
  if (r.place_id) {
    try {
      const place = await adminApi.get<any>('/tourism/places/' + r.place_id)
      if (current !== reportPlaceEpoch) return
      const coords = place?.profile?.location?.coordinates
      if (Array.isArray(coords) && coords.length >= 2) {
        reportedPlaceLocation.value = { lat: Number(coords[1]), lng: Number(coords[0]), address: place?.profile?.address || undefined }
      }
    } catch {
      // Optional current place coordinates
    }
  }
}
const tourismReportMapPoints = computed<ReportMapPoint[]>(() => {
  const r = selectedReport.value
  if (!r) return []
  const pts: ReportMapPoint[] = []
  const isOpen = r.status === 'PENDING' || r.status === 'IN_REVIEW'
  if (reportedPlaceLocation.value) {
    pts.push({
      id: 'current-place',
      step: '1',
      title: r.name || 'Vị trí hiện tại',
      stageLabel: 'Dữ liệu đang lưu trên hệ thống',
      statusText: 'Vị trí hiện tại',
      tone: 'neutral',
      lat: reportedPlaceLocation.value.lat,
      lng: reportedPlaceLocation.value.lng,
      detail: reportedPlaceLocation.value.address,
    })
  }
  const suggested = r.suggested_location?.coordinates
  if (Array.isArray(suggested) && suggested.length >= 2) {
    pts.push({
      id: 'suggested-place',
      step: isOpen ? '!' : '2',
      title: 'Vị trí người dùng đề xuất',
      stageLabel: `Phản ánh · ${reportReasons[r.reason] || r.reason}`,
      statusText: statusLabels[r.status] || r.status,
      tone: isOpen ? 'issue' : r.status === 'RESOLVED' ? 'done' : 'neutral',
      lat: Number(suggested[1]),
      lng: Number(suggested[0]),
      timestamp: new Date(r.created_at).toLocaleString('vi-VN'),
      detail: r.description?.slice(0, 120),
    })
  }
  return pts
})
async function loadReports(){
 const current=++reportEpoch;reportLoading.value=true;reportError.value=''
 try{
  const query=new URLSearchParams({page:String(reportPage.value),limit:'20',q:reportApplied.value.q,status:reportApplied.value.status})
  const data=await adminApi.get<any>('/tourism/reports?'+query)
  if(current!==reportEpoch)return
  reportTotal.value=data.total
  if(reportPage.value>Math.max(1,Math.ceil(data.total/20))){reportPage.value=Math.max(1,Math.ceil(data.total/20));await loadReports();return}
  reports.value=data.items
  if(selectedReportId.value && !reports.value.some(r => r.id === selectedReportId.value)) selectedReportId.value = null
 }catch(e){if(current===reportEpoch)reportError.value=message(e)}finally{if(current===reportEpoch)reportLoading.value=false}
}
function applyReportFilters(){reportPage.value=1;reportApplied.value={q:reportSearch.value.trim(),status:reportStatus.value};void loadReports()}
function changeReportPage(delta:number){reportPage.value+=delta;void loadReports()}
async function resolve(r:any,next:string){
 if(busy.value)return
 busy.value=true;reportError.value='';notice.value=''
 try{await adminApi.patch('/tourism/reports/'+r.id,{status:next,expected_updated_at:r.updated_at,resolution_note:reportNotes.value[r.id]});await loadReports();notice.value='Đã cập nhật báo cáo.'}
 catch(e){const msg=message(e);if(e instanceof ApiError&&e.statusCode===409)await loadReports();reportError.value=msg}
 finally{busy.value=false}
}
async function openReported(r:any){try{edit(await adminApi.get('/tourism/places/'+r.place_id));tab.value='places'}catch(e){error.value=message(e)}}
async function createCategory(){error.value='';try{await adminApi.post('/tourism/categories',{name:categoryName.value,code:categoryCode.value});categoryName.value='';categoryCode.value='';await load()}catch(e){error.value=message(e)}}
async function toggleCategory(c:any){error.value='';try{await adminApi.patch('/tourism/categories/'+c.id,{is_active:!c.is_active,expected_updated_at:c.updated_at});await load()}catch(e){error.value=message(e)}}
async function readFile(e:Event){const file=(e.target as HTMLInputElement).files?.[0];if(!file)return;error.value='';preview.value=[];try{rawRows.value=await readTourismFile(file);if(rawRows.value.length>200)throw new Error('Mỗi lần nhập tối đa 200 dòng.');fileName.value=file.name;columns.value=Array.from(new Set(rawRows.value.flatMap(Object.keys)));for(const k of Object.keys(mapping.value))mapping.value[k]=columns.value.find(c=>c.toLowerCase()===k)||'';}catch(e){rawRows.value=[];error.value=message(e)}}
async function previewFile(){busy.value=true;error.value='';try{const rows=rawRows.value.map(r=>{const get=(k:string)=>mapping.value[k]?r[mapping.value[k]!]??'':undefined;const profile:any={};for(const k of ['name','address','description','summary','visit_notes'])if(mapping.value[k])profile[k]=get(k)||null;const lon=get('longitude'),latitude=get('latitude');if(lon!==undefined&&latitude!==undefined&&lon!==''&&latitude!=='')profile.location={type:'Point',coordinates:[Number(lon),Number(latitude)]};const id=get('id');return {...(id?{id}:{}),profile,...(importCategory.value?{category_ids:[importCategory.value]}:{})}});const result=await adminApi.post<any>('/tourism/imports/preview',{rows});preview.value=result.rows;checked.value=preview.value.filter(r=>!r.error&&(r.id||!r.matches?.length)).map(r=>r.row)}catch(e){error.value=message(e)}finally{busy.value=false}}
async function applyFile(){busy.value=true;error.value='';try{const rows=preview.value.filter(r=>checked.value.includes(r.row)&&!r.error).map(r=>({id:r.id,data:r.data}));const result=await adminApi.post<any>('/tourism/imports',{rows});notice.value=`Đã lưu ${result.count} địa điểm. Điểm tạo mới được giữ ở trạng thái nháp.`;preview.value=[];rawRows.value=[];await load()}catch(e){error.value=message(e)}finally{busy.value=false}}
watch(()=>route.query.tab, value=>{if(['places','categories','import','reports'].includes(String(value))){tab.value=String(value);selected.value=null;if(value==='reports')void loadReports()}},{immediate:true})
onMounted(load)
let detailEpoch = 0
onBeforeUnmount(() => { detailEpoch++ })
watch(() => route.query.place, async id => {
  const epoch = ++detailEpoch
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return
  tab.value = 'places'
  try {
    const place = await adminApi.get('/tourism/places/' + id)
    if (epoch === detailEpoch) edit(place)
  } catch (e) {
    if (epoch === detailEpoch) error.value = message(e)
  }
}, { immediate: true })
</script>
<template>
 <section class="admin-page tourism-admin">
  <header v-if="!selected" class="admin-heading">
    <div><h1>Địa điểm du lịch</h1><p v-if="tab === 'places' && !placeLoading">{{ total }} địa điểm</p></div>
    <button class="admin-button primary" @click="chooseTab('places'); edit()"><Plus :size="17" /> Thêm địa điểm</button>
  </header>
  <template v-if="!selected">
    <AdminAnalytics scope="tourism" />
    <nav class="admin-tabs" aria-label="Quản lý du lịch">
      <button v-for="item in [{ id: 'places', label: 'Địa điểm' }, { id: 'categories', label: 'Phân loại' }, { id: 'import', label: 'Nhập dữ liệu' }, { id: 'reports', label: 'Báo cáo địa điểm' }]" :key="item.id" :aria-pressed="tab === item.id" :aria-current="tab === item.id ? 'page' : undefined" @click="chooseTab(item.id)">{{ item.label }}<span v-if="item.id === 'reports' && badges.tourismReports > 0" class="admin-count-badge ta-tab-badge">{{ badges.formatCount(badges.tourismReports) }}</span></button>
    </nav>
  </template>
  <p v-if="error" class="admin-notice admin-error" role="alert">{{ error }}</p>
  <p v-if="notice" class="admin-notice admin-notice--success" role="status">{{ notice }}</p>
  <template v-if="tab === 'places'">
    <form v-if="selected" class="ta-editor" @submit.prevent="save">
      <button type="button" class="ta-back" :disabled="busy" @click="closeEditor"><ArrowLeft :size="17" /> Danh sách địa điểm</button>
      <header class="ta-panel ta-editor-head">
        <ServiceArtwork :src="media.find(item => item.is_cover)?.url" cover />
        <div class="ta-edit-head">
          <div><h1>{{ selected.id ? selected.profile?.name : 'Địa điểm mới' }}</h1><StatusBadge v-if="selected.id" :status="publicationTones[selected.publication_status] || 'inactive'" :label="statusLabels[selected.publication_status]" /></div>
          <div class="ta-editor-actions">
            <button v-if="selected.id && selected.publication_status !== 'PUBLISHED'" type="button" :disabled="busy" @click="requestPublication('PUBLISHED')">Công khai</button>
            <button v-if="selected.publication_status === 'PUBLISHED'" type="button" :disabled="busy" @click="requestPublication('HIDDEN')">Ẩn khỏi bản đồ</button>
            <button class="ta-primary" type="submit" :disabled="busy">Lưu địa điểm</button>
          </div>
        </div>
      </header>
      <div class="ta-grid ta-editor-columns">
        <div class="ta-stack">
          <section class="ta-panel">
            <h2>Thông tin địa điểm</h2>
            <label>Tên địa điểm<input v-model="form.name" required maxlength="255" /></label>
            <label>Tình trạng hoạt động<select v-model="form.operation_status"><option v-for="(label, value) in operationLabels" :key="value" :value="value">{{ label }}</option></select></label>
            <fieldset><legend>Phân loại</legend><label v-for="c in cats" :key="c.id" class="ta-check"><input v-model="categoryIds" type="checkbox" :value="c.id" :disabled="!c.is_active && !categoryIds.includes(c.id)" />{{ c.name }}{{ c.is_active ? '' : ' (ngừng chọn mới)' }}</label></fieldset>
            <label>Giới thiệu ngắn<textarea v-model="form.summary" rows="3" /></label>
            <label>Nội dung giới thiệu<textarea v-model="form.description" rows="6" /></label>
            <label>Lưu ý tham quan<textarea v-model="form.visit_notes" rows="3" /></label>
          </section>
          <section class="ta-panel">
            <div class="ta-section-heading"><h2><Clock :size="17" /> Giờ tham quan</h2><button type="button" :disabled="busy || form.opening_hours.length >= 100" @click="addHours"><Plus :size="16" /> Thêm lịch</button></div>
            <p v-if="!form.opening_hours.length" class="ta-muted">Chưa có giờ tham quan.</p>
            <fieldset v-for="(hour, index) in form.opening_hours" :key="index" class="ta-hours">
              <legend>Lịch {{ Number(index) + 1 }}</legend>
              <div class="ta-weekdays">
                <label v-for="(day, dayIndex) in weekdays" :key="day" class="ta-check"><input v-model="hour.weekdays" type="checkbox" :value="dayIndex + 1" />{{ day }}</label>
              </div>
              <label class="ta-check"><input v-model="hour.is_closed" type="checkbox" /> Đóng cửa</label>
              <div v-if="!hour.is_closed" class="ta-grid ta-compact-grid">
                <label>Mở cửa<input v-model="hour.opens_at" type="time" required /></label>
                <label>Đóng cửa<input v-model="hour.closes_at" type="time" required /></label>
              </div>
              <div class="ta-grid ta-compact-grid">
                <label>Từ ngày<input v-model="hour.valid_from" type="date" :max="hour.valid_to || undefined" /></label>
                <label>Đến ngày<input v-model="hour.valid_to" type="date" :min="hour.valid_from || undefined" /></label>
              </div>
              <label>Ghi chú<input v-model="hour.note" /></label>
              <button type="button" :disabled="busy" @click="form.opening_hours.splice(index, 1)">Gỡ lịch</button>
            </fieldset>
          </section>
          <section class="ta-panel">
            <h2><Images :size="17" /> Hình ảnh</h2>
            <label>Thêm ảnh<input type="file" accept="image/jpeg,image/png,image/webp" :disabled="busy" @change="addImage" /></label>
            <p v-if="!media.length" class="ta-muted">Chưa có hình ảnh.</p>
            <div v-for="(image, index) in media" :key="image.id || index" class="ta-photo">
              <ServiceArtwork :src="image.url" />
              <div>
                <label>Chú thích<input v-model="image.caption" /></label>
                <label>Tác giả / nguồn ảnh<input v-model="image.credit" /></label>
                <label>Quyền sử dụng<input v-model="image.usage_rights" required /></label>
                <label class="ta-check"><input type="radio" name="tourism-cover" :checked="image.is_cover" @change="media.forEach((item, i) => item.is_cover = i === index)" /> Dùng làm ảnh bìa</label>
                <button type="button" :disabled="busy" @click="media.splice(index, 1)">Gỡ ảnh</button>
              </div>
            </div>
          </section>
        </div>
        <aside class="ta-stack">
          <section class="ta-panel">
            <h2><MapPin :size="17" /> Vị trí</h2>
            <label>Địa chỉ<input v-model="form.address" /></label>
            <TourismLocationPicker :model-value="point" @update:model-value="changePoint" />
            <div class="ta-grid ta-compact-grid">
              <label>Kinh độ<input v-model="lng" type="number" step="any" min="-180" max="180" @change="coordinate" /></label>
              <label>Vĩ độ<input v-model="lat" type="number" step="any" min="-90" max="90" @change="coordinate" /></label>
            </div>
          </section>
          <section class="ta-panel">
            <h2>Liên hệ</h2>
            <label>Điện thoại<input v-model="form.phone" type="tel" /></label>
            <label>Email<input v-model="form.email" type="email" /></label>
            <label>Website<input v-model="form.website" type="url" /></label>
          </section>
        </aside>
      </div>
    </form>
    <section v-else class="ta-panel" aria-label="Danh sách địa điểm">
      <div class="admin-filterbar" role="search" aria-label="Bộ lọc du lịch">
        <label class="admin-filter admin-filter--search">Tìm địa điểm<input v-model="q" class="admin-input" type="search" placeholder="Tên địa điểm" maxlength="200" /></label>
        <label class="admin-filter">Phân loại<select v-model="categoryFilter" class="admin-input"><option value="">Tất cả</option><option v-for="c in cats" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
        <label class="admin-filter">Công khai<select v-model="status" class="admin-input"><option value="">Tất cả</option><option v-for="value in ['DRAFT', 'PUBLISHED', 'HIDDEN']" :key="value" :value="value">{{ statusLabels[value] }}</option></select></label>
        <button type="button" class="admin-button" @click="q = ''; status = ''; categoryFilter = ''">Đặt lại</button>
      </div>
      <p v-if="placeLoading" class="admin-empty" role="status">Đang tải địa điểm…</p>
      <p v-else-if="!items.length" class="admin-empty">{{ error ? 'Chưa tải được danh sách.' : 'Không có địa điểm phù hợp.' }} <button v-if="error" type="button" class="admin-button" @click="filterPlaces">Thử lại</button></p>
      <div v-else class="admin-table-wrap"><table class="admin-table">
        <thead><tr><th>Địa điểm</th><th>Phân loại</th><th>Công khai</th><th>Hoạt động</th><th class="actions"></th></tr></thead>
        <tbody><tr v-for="place in items" :key="place.id">
          <td><div class="ta-place"><ServiceArtwork :src="place.media?.find((image: any) => image.is_cover)?.url || place.media?.[0]?.url" /><div><strong>{{ place.profile.name }}</strong><small>{{ place.profile.address || 'Chưa có địa chỉ' }}</small></div></div></td>
          <td>{{ place.categories.map((c: any) => c.name).join(', ') || 'Chưa phân loại' }}</td>
          <td><StatusBadge :status="publicationTones[place.publication_status] || 'inactive'" :label="statusLabels[place.publication_status]" /></td>
          <td><StatusBadge :status="operationTones[place.profile.operation_status] || 'inactive'" :label="operationLabels[place.profile.operation_status] || 'Chưa xác minh'" /></td>
          <td class="actions"><button type="button" class="admin-button" @click="edit(place)">Chi tiết <ArrowRight :size="15" /></button></td>
        </tr></tbody>
      </table></div>
      <footer v-if="total > 20" class="admin-pagination"><span>Trang {{ page }} / {{ Math.ceil(total / 20) }}</span><div class="admin-pagination-actions"><button class="admin-button" :disabled="page === 1 || placeLoading" @click="page--; load()">Trước</button><button class="admin-button" :disabled="page * 20 >= total || placeLoading" @click="page++; load()">Tiếp</button></div></footer>
    </section>
  </template>
 <section v-else-if="tab==='categories'" class="ta-panel" aria-label="Phân loại du lịch"><div class="admin-filterbar"><label class="admin-filter admin-filter--search">Tìm phân loại<input v-model="categorySearch" class="admin-input" placeholder="Tên hoặc mã phân loại" aria-label="Tìm phân loại Du lịch"/></label><label class="admin-filter">Trạng thái<select v-model="categoryState" class="admin-input" aria-label="Trạng thái phân loại Du lịch"><option value="">Tất cả</option><option value="active">Cho phép chọn mới</option><option value="inactive">Ngừng chọn mới</option></select></label><button type="button" class="admin-button" @click="categorySearch='';categoryState=''">Đặt lại bộ lọc</button><span class="admin-muted">{{filteredCategories.length}} phân loại phù hợp</span></div><p v-if="!filteredCategories.length" class="admin-empty">Không có phân loại phù hợp bộ lọc.</p><article v-for="c in filteredCategories" :key="c.id" class="ta-row"><div><strong>{{c.name}}</strong><small>{{c.code}}</small></div><button class="admin-button" @click="toggleCategory(c)">{{c.is_active?'Ngừng chọn mới':'Cho phép chọn'}}</button></article><h2>Thêm phân loại</h2><form class="ta-toolbar" @submit.prevent="createCategory"><input v-model="categoryName" class="admin-input" required placeholder="Tên phân loại" aria-label="Tên phân loại"/><input v-model="categoryCode" class="admin-input" required pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="Mã, ví dụ: van-hoa" aria-label="Mã phân loại"/><button class="admin-button primary">Thêm phân loại</button></form></section>
 <section v-else-if="tab==='import'" class="ta-panel"><h2>Nhập địa điểm từ tệp</h2><p>Chọn tệp, ghép các cột thông tin và xem trước trước khi lưu. Địa điểm mới được lưu nháp.</p><label>Tệp dữ liệu<input type="file" accept=".csv,.xlsx,.json,.geojson" @change="readFile"/></label><p>CSV, XLSX, JSON hoặc GeoJSON · tối đa 5 MB và 200 dòng mỗi lần.</p><template v-if="rawRows.length"><p>{{fileName}} · {{rawRows.length}} dòng</p><div class="ta-grid"><label v-for="(value,key) in mapping" :key="key">{{({name:'Tên địa điểm',longitude:'Kinh độ',latitude:'Vĩ độ',address:'Địa chỉ',description:'Giới thiệu',summary:'Tóm tắt',visit_notes:'Lưu ý / nguồn tham khảo',id:'ID địa điểm LOCA (chỉ khi cập nhật)'} as any)[key]}}<select v-model="mapping[key]"><option value="">Không có cột này</option><option v-for="c in columns" :key="c">{{c}}</option></select></label><label>Phân loại dùng cho tệp<select v-model="importCategory"><option value="">Giữ nguyên / chưa chọn</option><option v-for="c in cats.filter(c=>c.is_active)" :key="c.id" :value="c.id">{{c.name}}</option></select></label></div><button class="admin-button primary" :disabled="busy" @click="previewFile">Kiểm tra và xem trước</button></template><div v-if="preview.length" class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Chọn</th><th>Dòng</th><th>Địa điểm</th><th>Kết quả kiểm tra</th></tr></thead><tbody><tr v-for="r in preview" :key="r.row"><td><input type="checkbox" v-model="checked" :value="r.row" :disabled="!!r.error"/></td><td>{{r.row}}</td><td>{{r.data?.profile.name||'—'}}</td><td>{{r.error||(r.id?'Cập nhật địa điểm đã chọn':r.matches?.length?'Có tên tương tự — kiểm tra trước khi tạo':'Tạo địa điểm mới')}}</td></tr></tbody></table></div><button v-if="preview.length" class="admin-button primary" style="margin-top:12px" :disabled="busy||!checked.length" @click="applyFile">Lưu {{checked.length}} dòng đã chọn</button></section>
 <section v-else class="ta-reports-section">
   <!-- Chế độ danh sách báo cáo dạng bảng -->
   <template v-if="!selectedReport">
     <form class="admin-filterbar" @submit.prevent="applyReportFilters">
       <label class="admin-filter admin-filter--search">Tìm báo cáo<input v-model="reportSearch" class="admin-input" maxlength="200" placeholder="Địa điểm, nội dung hoặc mã báo cáo"/></label>
       <label class="admin-filter">Trạng thái<select v-model="reportStatus" class="admin-input"><option value="">Mọi trạng thái</option><option v-for="value in ['PENDING','IN_REVIEW','RESOLVED','DISMISSED']" :key="value" :value="value">{{statusLabels[value]}}</option></select></label>
       <button class="admin-button primary" :disabled="reportLoading||busy">Lọc</button>
       <button type="button" class="admin-button" :disabled="reportLoading||busy" @click="reportSearch='';reportStatus='';applyReportFilters()">Đặt lại</button>
     </form>
     <div class="admin-list-summary">
       <p class="admin-muted" style="font-variant-numeric: tabular-nums">{{ reportTotal.toLocaleString('vi-VN') }} báo cáo địa điểm</p>
     </div>
     <p v-if="reportError" class="admin-notice admin-error" role="alert">{{reportError}} <button class="admin-button" :disabled="reportLoading" @click="loadReports">Thử lại</button></p>
     <p v-if="reportLoading && !reports.length" class="admin-empty" role="status">Đang tải báo cáo địa điểm…</p>
     <p v-else-if="!reports.length && !reportError" class="admin-empty">Không có báo cáo phù hợp bộ lọc.</p>
     <div v-else class="admin-table-wrap">
       <table class="admin-table">
         <thead>
           <tr>
             <th>Địa điểm / Lý do</th>
             <th>Nội dung phản ánh</th>
             <th>Người báo cáo</th>
             <th>Trạng thái</th>
             <th>Thời gian</th>
             <th class="actions"></th>
           </tr>
         </thead>
         <tbody>
           <tr v-for="r in reports" :key="r.id" class="ta-clickable-row" @click="selectTourismReport(r)">
             <td>
               <strong>{{ r.name }}</strong>
               <small>{{ reportReasons[r.reason] || r.reason }}</small>
             </td>
             <td>
               <p class="ta-cell-excerpt">{{ r.description }}</p>
               <small v-if="r.evidence?.length">Có {{ r.evidence.length }} bằng chứng bổ sung</small>
             </td>
             <td>{{ r.reporter_name || 'Người báo cáo' }}</td>
             <td>
               <StatusBadge :status="r.status === 'RESOLVED' ? 'resolved' : r.status === 'DISMISSED' ? 'dismissed' : r.status === 'IN_REVIEW' ? 'in_review' : 'open'" :label="statusLabels[r.status]" />
             </td>
             <td style="white-space: nowrap; font-variant-numeric: tabular-nums; color: var(--text-muted); font-size: 13px">{{ new Date(r.created_at).toLocaleString('vi-VN') }}</td>
             <td class="actions">
               <button type="button" class="admin-button" @click.stop="selectTourismReport(r)">Chi tiết <ArrowRight :size="15" /></button>
             </td>
           </tr>
         </tbody>
       </table>
     </div>
     <footer v-if="reportTotal > 20" class="admin-pagination ta-report-pagination">
       <span>{{ reports.length ? (reportPage - 1) * 20 + 1 : 0 }}–{{ Math.min(reportPage * 20, reportTotal) }} / {{ reportTotal }}</span>
       <div class="admin-pagination-actions">
         <button type="button" class="admin-button" :disabled="reportPage === 1 || reportLoading || busy" @click="changeReportPage(-1)">Trước</button>
         <button type="button" class="admin-button" :disabled="reportPage * 20 >= reportTotal || reportLoading || busy" @click="changeReportPage(1)">Tiếp</button>
       </div>
     </footer>
   </template>

   <!-- Chế độ chi tiết báo cáo toàn trang -->
   <template v-else>
     <div class="ta-rd-topbar">
       <button type="button" class="admin-button" @click="selectedReportId = null">← Quay lại danh sách báo cáo</button>
       <button type="button" class="admin-button" :disabled="busy" @click="openReported(selectedReport)">Mở & chỉnh sửa địa điểm</button>
     </div>
     <p v-if="reportError" class="admin-notice admin-error" role="alert">{{ reportError }}</p>
     <div class="ta-rd-layout">
       <div class="ta-rd-main">
         <section class="admin-card">
           <div class="ta-rd-title-row">
             <h2 style="margin: 0">{{ selectedReport.name }}</h2>
             <StatusBadge :status="selectedReport.status === 'RESOLVED' ? 'resolved' : selectedReport.status === 'DISMISSED' ? 'dismissed' : selectedReport.status === 'IN_REVIEW' ? 'in_review' : 'open'" :label="statusLabels[selectedReport.status]" size="md" />
           </div>
           <p class="ta-report-meta" style="margin-top: 8px">{{ reportReasons[selectedReport.reason] || selectedReport.reason }} · {{ selectedReport.reporter_name || 'Người báo cáo' }} · {{ new Date(selectedReport.created_at).toLocaleString('vi-VN') }}</p>
           <div class="ta-rd-block">
             <h4>Nội dung phản ánh</h4>
             <div class="ta-rd-box">{{ selectedReport.description }}</div>
           </div>
           <div v-if="selectedReport.suggested_location" class="ta-rd-block">
             <h4>Vị trí đề xuất</h4>
             <p class="ta-report-meta" style="font-variant-numeric: tabular-nums">{{ selectedReport.suggested_location.coordinates.join(', ') }}</p>
           </div>
           <div v-if="selectedReport.evidence?.length" class="ta-rd-block">
             <h4>Bằng chứng bổ sung ({{ selectedReport.evidence.length }})</h4>
             <div class="ta-rd-evidence">
               <div v-for="(item, index) in selectedReport.evidence" :key="index" class="ta-rd-ev-item">
                 <strong>{{ item.caption || (item.kind === 'IMAGE' ? 'Ảnh' : 'Đường dẫn') }}</strong>
                 <span>{{ item.reference }}</span>
               </div>
             </div>
           </div>
         </section>
         <ReportContextMap
           style="margin-top: 16px"
           :points="tourismReportMapPoints"
           title="Bản đồ đối chiếu vị trí địa điểm"
           empty-text="Báo cáo này chưa có dữ liệu tọa độ hiện tại hoặc vị trí đề xuất."
         />
       </div>
       <aside class="ta-rd-side">
         <section class="admin-card">
           <template v-if="selectedReport.status === 'PENDING' || selectedReport.status === 'IN_REVIEW'">
             <h4 style="margin: 0 0 12px">Xác minh & xử lý báo cáo</h4>
             <label style="margin: 0">
               Kết quả xác minh *
               <textarea v-model="reportNotes[selectedReport.id]" class="admin-input" rows="4" maxlength="4000" placeholder="Ghi rõ kết quả đối chiếu thực tế hoặc lý do xử lý…" :disabled="busy" />
             </label>
             <div class="ta-rd-decision-btns" style="margin-top: 14px">
               <button type="button" class="admin-button" :disabled="busy || reportLoading || selectedReport.status === 'IN_REVIEW'" @click="resolve(selectedReport, 'IN_REVIEW')">{{ selectedReport.status === 'IN_REVIEW' ? 'Đang xác minh' : 'Nhận xử lý' }}</button>
               <button type="button" class="admin-button" :disabled="busy || reportLoading || !reportNotes[selectedReport.id]?.trim()" @click="resolve(selectedReport, 'DISMISSED')">Không đủ căn cứ</button>
               <button type="button" class="admin-button primary" :disabled="busy || reportLoading || !reportNotes[selectedReport.id]?.trim()" @click="resolve(selectedReport, 'RESOLVED')">Đánh dấu đã xử lý</button>
             </div>
           </template>
           <template v-else>
             <h4 style="margin: 0 0 10px">Kết quả đã xử lý</h4>
             <div class="ta-rd-box">{{ selectedReport.resolution_note || 'Không có ghi chú thêm.' }}</div>
           </template>
         </section>
       </aside>
     </div>
   </template>
 </section>
  <ConfirmDialog
    :open="publicationAction !== null"
    :title="publicationAction === 'HIDDEN' ? 'Ẩn địa điểm khỏi bản đồ' : 'Công khai địa điểm'"
    :message="publicationAction === 'HIDDEN' ? 'Ghi lý do để lưu vào lịch sử kiểm duyệt.' : 'Bản đã lưu sẽ hiển thị trên bản đồ du lịch.'"
    :confirm-label="publicationAction === 'HIDDEN' ? 'Ẩn địa điểm' : 'Công khai'"
    :loading="busy"
    :confirm-disabled="publicationAction === 'HIDDEN' && !hideReason.trim()"
    @confirm="publish"
    @cancel="publicationAction = null"
  >
    <label v-if="publicationAction === 'HIDDEN'">Lý do ẩn<textarea v-model="hideReason" rows="3" maxlength="1000" required /></label>
    <p v-if="publicationAction === 'HIDDEN' && !hideReason.trim()" class="ta-muted">Cần nhập lý do trước khi xác nhận.</p>
  </ConfirmDialog>
 </section>
</template>
<style scoped>
.ta-report-filter{display:grid!important;gap:6px;margin:0!important;font-size:13px!important}.ta-report-meta{color:var(--text-muted);font-size:13px}.ta-report-prose{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.7}.ta-report-pagination{font-variant-numeric:tabular-nums}

.tourism-admin{max-width:1300px;margin:auto;color:var(--text-main,#183b36);padding-bottom:40px}.ta-heading{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-bottom:22px}.ta-heading p{font-size:13px;color:var(--text-muted,#64748b);margin:0 0 5px}.ta-heading h1{font-size:26px;font-weight:700;margin:0}.tourism-admin h2{font-size:19px;font-weight:650;margin:20px 0 12px}.tourism-admin h3{font-size:17px;font-weight:650}.tourism-admin button{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 14px;border:1px solid var(--border-subtle,#d9e2df);border-radius:8px;background:var(--bg-surface,white);cursor:pointer;color:inherit;font:inherit}.tourism-admin button:disabled{opacity:.5;cursor:default}.tourism-admin .ta-primary{background:#0d766e;color:white;border:0}.ta-tabs{display:flex;gap:8px;flex-wrap:wrap;border-bottom:1px solid var(--border-subtle,#e5e7eb);padding-bottom:14px;margin-bottom:20px}.ta-tabs .active{background:var(--bg-app,#edf3f0);font-weight:650}.ta-grid{display:grid;grid-template-columns:1fr 1fr;gap:26px}.tourism-admin label{display:block;font-size:14px;font-weight:550;margin:14px 0}.tourism-admin input:not([type=checkbox]):not([type=radio]),.tourism-admin textarea,.tourism-admin select{display:block;width:100%;padding:10px 12px;margin-top:7px;border:1px solid var(--border-subtle,#d8e0dc);border-radius:8px;background:var(--bg-surface,white);color:inherit;font:inherit}.tourism-admin .ta-check{display:flex;align-items:center;gap:8px;font-weight:400;margin:8px 0}.tourism-admin input[type=checkbox]{accent-color:#0d766e}.tourism-admin fieldset{border:1px solid var(--border-subtle,#d8e0dc);border-radius:8px;padding:12px}.ta-edit-head,.ta-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:15px 0}.ta-toolbar input:not([type=checkbox]):not([type=radio]),.ta-toolbar select{width:auto;max-width:100%;margin:0}.ta-edit-head .ta-primary{margin-left:auto}.ta-error{padding:12px;color:#a12828;background:#fff0ef;border-radius:8px}.ta-notice{padding:12px;background:#e6f3ef;color:#16564b;border-radius:8px}.ta-table{overflow-x:auto}.ta-table table{width:100%;border-collapse:collapse}.ta-table th,.ta-table td{text-align:left;padding:15px 12px;border-bottom:1px solid var(--border-subtle,#e5e7eb)}.ta-table th{font-size:13px;font-weight:600}.ta-table small,.ta-row small{display:block;color:var(--text-muted,#64748b);font-size:13px;margin-top:5px}.ta-photo{display:flex;gap:15px;border-bottom:1px solid var(--border-subtle,#e5e7eb);padding:12px 0}.ta-photo img{width:100px;height:100px;object-fit:cover;border-radius:8px}.ta-photo>div{flex:1}.ta-row{display:flex;justify-content:space-between;align-items:center;padding:15px 0;border-bottom:1px solid var(--border-subtle,#e5e7eb)}.ta-report{padding:15px 0 25px;border-bottom:1px solid var(--border-subtle,#e5e7eb)}@media(max-width:760px){.ta-grid{grid-template-columns:1fr;gap:10px}.ta-heading{align-items:start}.ta-heading h1{font-size:22px}.ta-edit-head .ta-primary{margin-left:0}.ta-photo{flex-direction:column}.ta-table th,.ta-table td{padding:10px;font-size:13px}.ta-toolbar input:not([type=checkbox]):not([type=radio]){width:100%}}
.ta-heading { flex-wrap: wrap; margin-bottom: 16px; }
.ta-heading p, .ta-muted { color: var(--text-muted); }
.ta-heading p { margin: 4px 0 0; }
.ta-tabs button[aria-pressed=true] { background: var(--color-primary-subtle); color: var(--text-main); font-weight: 650; }
.ta-panel { min-width: 0; padding: 14px; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 10px; }
.ta-panel h2 { display: flex; gap: 7px; align-items: center; margin: 0; font-size: 16px; }
.ta-panel .ta-table thead, .ta-panel .ta-table tbody tr:hover { background: var(--bg-surface-subtle); }
.ta-panel .ta-table table { min-width: 630px; }
.ta-place { display: flex; gap: 10px; align-items: center; }
.ta-table td:last-child button { white-space: nowrap; }
.ta-stack, .ta-editor { display: grid; gap: 14px; min-width: 0; }
.ta-clickable-row { cursor: pointer; }
.ta-cell-excerpt { margin: 0; max-width: 360px; font-size: 13px; line-height: 1.5; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ta-rd-topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
.ta-rd-layout { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 20px; align-items: start; }
.ta-rd-main, .ta-rd-side { min-width: 0; }
.ta-rd-title-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ta-rd-block { margin-top: 18px; }
.ta-rd-block h4 { margin: 0 0 8px; font-size: 13px; font-weight: 600; }
.ta-rd-box { padding: 14px; border-radius: 6px; background: var(--bg-surface-subtle); font-size: 13.5px; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
.ta-rd-evidence { display: grid; gap: 8px; }
.ta-rd-ev-item { padding: 10px 12px; border: 1px solid var(--border-subtle); border-radius: 6px; background: var(--bg-app); font-size: 13px; display: flex; flex-direction: column; gap: 4px; overflow-wrap: anywhere; }
.ta-rd-decision-btns { display: flex; flex-direction: column; gap: 8px; }
.ta-rd-decision-btns button { width: 100%; }
@media (max-width: 1024px) { .ta-rd-layout { grid-template-columns: 1fr; } }
.ta-back { justify-self: start; }
.ta-editor-head { padding: 0; overflow: hidden; }
.ta-editor-head .ta-edit-head { display: flex; justify-content: space-between; gap: 12px; margin: 0; padding: 14px; }
.ta-editor-head h1 { margin: 0 0 5px; font-size: clamp(20px, 3vw, 27px); font-weight: 650; overflow-wrap: anywhere; }
.ta-editor-actions, .ta-section-heading { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.ta-section-heading { justify-content: space-between; }
.ta-editor-columns { grid-template-columns: minmax(0, 1fr) minmax(275px, 0.8fr); gap: 14px; align-items: start; }
.ta-compact-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.ta-weekdays { display: flex; flex-wrap: wrap; gap: 8px 12px; }
.ta-hours { margin-top: 12px; }
.ta-photo :deep(.service-artwork) { width: 96px; height: 96px; }
.ta-error { color: var(--color-danger); background: var(--bg-surface-subtle); }
.ta-notice { color: var(--text-main); background: var(--color-primary-subtle); }
.ta-tab-badge { margin-left: 6px; }
@media (max-width: 950px) { .ta-editor-columns { grid-template-columns: 1fr; } }
</style>
