<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";
import { useAuthStore } from "../../store/auth";
import { localConnections } from "../../services/local-connections";
import {
  connectionNotice,
  connectionNoticeState,
  type ConnectionNoticeState,
} from "../../utils/connection-notices";
import {canUseDeliveryChat,chatIncoming,unreadChat,noticeKinds,workflowNoticeCategory,type NoticeCategory} from '../../utils/connection-chat';
import {subscribeConnectionUpdates} from '../../services/connection-updates';
import {feedbackOutcomes} from "../../utils/feedback";
import {api} from '../../services/api';
import {publicRequestNotice,type RequestNoticeState} from '../../utils/public-request-notices';
import {
  decisionNotificationId,
  loadSeenNotificationIds,
  loadToastedNotificationIds,
  markNotificationsSeen,
  saveSeenNotificationIds,
  saveToastedNotificationIds,
} from '../../utils/user-notifications';
const requestVersions=new Map<string,RequestNoticeState>();
let requestTime=0,identityEpoch=0;
const auth = useAuthStore();
const notices = ref<{ id: string; text: string; kind: string;category:NoticeCategory; sourceKind?: string; sourceId?: string }[]>([]);
let actor = "",
  initialized = false,
  inFlight = false,
  readyAt = 0,
  ready = false;
const decisionSeen = new Set<string>();
let decisionsAt = 0;
const chatCounts=new Map<string,number>();
const versions = new Map<string, ConnectionNoticeState>();
let timer: ReturnType<typeof setInterval> | undefined;
async function sync() {
  if (
    inFlight ||
    !auth.isAuthenticated ||
    !auth.user?.id ||
    document.visibilityState !== "visible" ||
    !navigator.onLine
  )
    return;
  if (actor !== auth.user.id) {
    actor = auth.user.id;
    versions.clear();decisionSeen.clear();decisionsAt=0;chatCounts.clear();requestVersions.clear();requestTime=0;
    initialized = false;
    readyAt = 0;
    notices.value = [];
  }
  const identity = actor,epoch=identityEpoch;
  inFlight = true;
  try {
    try {
    const snapshot=await api.get<any>('/connections');
    if(auth.user?.id!==identity || epoch!==identityEpoch)return;
    if(snapshot.serverTime>=requestTime){
      requestTime=snapshot.serverTime;
      for(const r of snapshot.requests){
        if(r.customerId!==identity && !snapshot.services.some((s:any)=>s.id===r.serviceId && s.mine))continue;
        if(r.status!=='PENDING_ACCEPTANCE' || r.expiresAt<=snapshot.serverTime)notices.value=notices.value.filter(n=>n.id!==r.id||n.category!=='request');
        const offerCount = Array.isArray(snapshot.offers)
          ? snapshot.offers.filter((o: any) => o.requestId === r.id && o.status === 'PENDING').length
          : 0;
        const state={requestKind:r.requestKind,status:r.status,progress:r.progress,offerCount,...snapshot.bookings.find((b:any)=>b.requestId===r.id)};
        const text=r.status==='PENDING_ACCEPTANCE' && r.expiresAt<=snapshot.serverTime ? '' : publicRequestNotice(state,requestVersions.get(r.id),r.customerId===identity);
        if(text)notices.value=[{id:r.id,text,kind:'PUBLIC_REQUEST',category:r.status==='PENDING_ACCEPTANCE'?'request':workflowNoticeCategory({status:r.status,offers:[]})},...notices.value.filter(n=>n.id!==r.id)].slice(0,3);
        requestVersions.set(r.id,state);
      }
    }
    } catch { /* A failed request sync must not suppress updates from other connection workflows. */ }
    if(auth.user?.id!==identity || epoch!==identityEpoch)return;
    if (Date.now() >= decisionsAt) {
      decisionsAt = Date.now() + 30000;
      try {
        const decisions = await api.get<{
          id: string;
          sourceId: string;
          sourceKind: string;
          type: string;
          at: string;
          outcome?: string | null;
          target?: string;
          serviceName?: string;
        }[]>('/feedback/decisions');
        if (auth.user?.id !== identity || epoch !== identityEpoch) return;
        const persistedSeen = loadSeenNotificationIds(identity);
        const persistedToasted = loadToastedNotificationIds(identity);
        const newlyToasted: string[] = [];
        let hasNewDecision = false;
        for (const decision of [...decisions].reverse()) {
          const id = decisionNotificationId(decision);
          if (decisionSeen.has(id)) continue;
          decisionSeen.add(id);
          if (persistedSeen.has(id) || persistedToasted.has(id)) continue;
          hasNewDecision = true;
          newlyToasted.push(id);
          if (Date.now() - Date.parse(decision.at) > 86400000) continue;
          if (decision.type === 'filed') {
            const text = decision.target === 'SERVICE'
              ? `${decision.serviceName ? `Dịch vụ "${decision.serviceName}"` : 'Dịch vụ của bạn'} có báo cáo mới đang chờ xem xét`
              : 'Tài khoản của bạn có báo cáo mới đang chờ xem xét';
            notices.value = [{ id, text, kind: 'FEEDBACK', category: 'issue' as const, sourceId: decision.sourceId, sourceKind: decision.sourceKind }, ...notices.value].slice(0, 3);
          } else {
            const outcomeText = (decision.outcome && feedbackOutcomes[decision.outcome]) || decision.outcome || '';
            const appealAccepted =
              decision.type === 'reviewAppeal' &&
              (decision.outcome === 'UNSUBSTANTIATED' || decision.outcome === 'INSUFFICIENT_EVIDENCE');
            const heading = appealAccepted
              ? 'Kháng cáo được chấp thuận'
              : decision.type === 'reviewAppeal'
                ? 'Kết quả kháng cáo'
                : 'Kết quả báo cáo';
            const text = heading + (outcomeText ? ' · ' + outcomeText : '');
            notices.value = [{ id, text, kind: 'FEEDBACK', category: 'system' as const, sourceId: decision.sourceId, sourceKind: decision.sourceKind }, ...notices.value].slice(0, 3);
          }
        }
        if (newlyToasted.length) {
          saveToastedNotificationIds(
            identity,
            markNotificationsSeen(persistedToasted, newlyToasted),
          );
        }
        if (hasNewDecision && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
          window.dispatchEvent(new CustomEvent('loca-notifications-refresh'));
        }
      } catch { /* Report decisions remain available in their history. */ }
    }
    if (Date.now() > readyAt) {
      const c = await localConnections.capabilities();
      ready = c.schemaReady;
      readyAt = Date.now() + 60000;
    }
    if (!ready) return;
    const result = await localConnections.mine();
    if (auth.user?.id !== identity || epoch!==identityEpoch) return;
    for (const s of result.sessions) {
      const old = versions.get(s.id);
      const pendingPreorderForProvider =
        s.kind === "PREORDER" &&
        s.providerId === identity &&
        s.status === "PENDING" &&
        (!s.expiresAt || Date.parse(s.expiresAt) > Date.now());
      if (s.kind === "PREORDER" && !pendingPreorderForProvider) {
        notices.value = notices.value.filter(
          (n) => n.id !== s.id || n.category !== "request",
        );
      }
      if (
        (initialized && (old === undefined || old.version < s.version)) ||
        (!initialized && pendingPreorderForProvider)
      ) {
        const text = connectionNotice(s, identity, old);
        if (text)
          notices.value = [
            { id: s.id, text, kind: s.kind,category:workflowNoticeCategory(s) },
            ...notices.value.filter((n) => n.id !== s.id),
          ].slice(0, 3);
      }
      const oldCount=chatCounts.get(s.id)||0,currentCount=chatIncoming(s);
      if(!canUseDeliveryChat(s,identity))notices.value=notices.value.filter(n=>!(n.id===s.id&&n.category==='message'));
      else if(initialized&&currentCount>oldCount&&unreadChat(s,identity)>0)notices.value=[{id:s.id,text:`${unreadChat(s,identity)} tin nhắn chưa đọc trong kênh kết nối.`,kind:s.kind,category:'message' as NoticeCategory},...notices.value.filter(n=>n.id!==s.id||n.category!=='message')].slice(0,3);
      chatCounts.set(s.id,currentCount);
      versions.set(s.id, connectionNoticeState(s));
    }
    initialized = true;
  } catch {
    /* Polling resumes on reconnect; an unavailable optional module does not interrupt map use. */
  } finally {
    inFlight = false;
  }
}
watch(
  () => auth.user?.id,
  () => {
    identityEpoch++;actor = "";
    notices.value = [];
    void sync();
  },
);
let stopSocket:(()=>void)|undefined;
watch(()=>auth.accessToken,token=>{stopSocket?.();if(token)stopSocket=subscribeConnectionUpdates(token,()=>void sync())},{immediate:true});
function readNotice(event:Event){const id=(event as CustomEvent).detail?.sessionId;notices.value=notices.value.filter(n=>n.id!==id||n.category!=='message')}
function handleNotificationsSeen(event:Event){const ids=(event as CustomEvent).detail?.ids;if(!Array.isArray(ids)||!ids.length)return;const seen=new Set<string>(ids);notices.value=notices.value.filter(n=>n.kind!=='FEEDBACK'||!seen.has(n.id));}
function openNotice(n:{id:string;kind:string}){
  notices.value=notices.value.filter((x)=>x.id!==n.id);
  if(n.kind==='FEEDBACK' && auth.user?.id){
    const next=markNotificationsSeen(loadSeenNotificationIds(auth.user.id),[n.id]);
    saveSeenNotificationIds(auth.user.id,next);
    if(typeof window!=='undefined' && typeof window.dispatchEvent==='function' && typeof CustomEvent==='function'){
      window.dispatchEvent(new CustomEvent('loca-notifications-refresh'));
    }
  }
}
onMounted(() => {
  window.addEventListener('connection-chat-read',readNotice);
  window.addEventListener('loca-notifications-seen',handleNotificationsSeen);
  void sync();
  timer = setInterval(sync, 5000);
  window.addEventListener("online", sync);
  document.addEventListener("visibilitychange", sync);
});
onUnmounted(() => {
  stopSocket?.();window.removeEventListener('connection-chat-read',readNotice);
  window.removeEventListener('loca-notifications-seen',handleNotificationsSeen);
  if (timer) clearInterval(timer);
  window.removeEventListener("online", sync);
  document.removeEventListener("visibilitychange", sync);
});
</script>
<template>
  <aside
    v-if="notices.length"
    class="local-connection-updates"
    aria-label="Cập nhật kết nối"
    aria-live="polite"
  >
    <article v-for="n in notices" :key="n.id+n.category" :data-notice-tone="noticeKinds[n.category].tone">
      <div>
        <span class="notice-kind">{{noticeKinds[n.category].label}}</span><p>{{ n.text }}</p>
        <RouterLink
          :to="n.kind === 'FEEDBACK' ? {path:'/',query:{layers:'services',feedback:'1',sourceId:n.sourceId,sourceKind:n.sourceKind}} : n.kind === 'PUBLIC_REQUEST' ? {path:'/',query:{layers:'services',request:n.id}} : n.kind === 'PREORDER' ? { path: '/services', query: { preorder: n.id } } : { path: '/', query: { layers:'services', delivery: n.id,...(n.category==='message'?{channel:'chat'}:{}) } }"
          @click="openNotice(n)"
          >{{n.kind === 'FEEDBACK' ? 'Xem kết quả' : n.category==='message'?'Mở kênh chat':'Xem kết nối'}}</RouterLink
        >
      </div>
      <button
        type="button"
        aria-label="Đóng thông báo"
        @click="notices = notices.filter((x) => x.id !== n.id)"
      >
        ×
      </button>
    </article>
  </aside>
</template>
<style scoped>
.local-connection-updates {
  position: fixed;
  right: 20px;
  top: 88px;
  z-index: 90;
  width: min(360px, calc(100vw - 32px));
  display: grid;
  gap: 8px;
  color: var(--text-main);
}
article {
  display: flex;
  gap: 16px;
  align-items: start;
  padding: 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border-color, #d8e2dc);
  border-radius: 10px;
  box-shadow: 0 6px 18px #0002;
}
p {
  margin: 0 0 8px;
  font-size: 14px;
  line-height: 1.5;
}
a {
  color: var(--color-primary-ink);
  font-weight: 600;
  font-size: 14px;
}
button {
  font-size: 24px;
  line-height: 1;
  background: none;
  border: 0;
  padding: 4px;
  color: var(--text-main);
  cursor: pointer;
}
button:focus-visible,
a:focus-visible {
  outline: 3px solid var(--color-primary-ink);
  outline-offset: 3px;
}
@media(max-width:767px){
 .local-connection-updates{top:88px;right:12px;width:calc(100vw - 24px)}
 article{padding:12px;gap:12px}
 article:not(:first-child){display:none}
 p{font-size:13px;margin-bottom:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
 a{font-size:12px}
}
</style>

<style scoped>
article{border-left:4px solid var(--notice-ink);--notice-ink:var(--text-muted);--notice-bg:var(--bg-surface-subtle)}article[data-notice-tone=info]{--notice-ink:#2563a4;--notice-bg:#e9f2ff}article[data-notice-tone=success]{--notice-ink:#236843;--notice-bg:#e6f4eb}article[data-notice-tone=attention]{--notice-ink:#8a570b;--notice-bg:#fff2d6}article[data-notice-tone=danger]{--notice-ink:#a12621;--notice-bg:#fce8e6}.notice-kind{display:inline-block;font-size:11px;font-weight:650;padding:4px 7px;border-radius:5px;color:var(--notice-ink);background:var(--notice-bg);margin-bottom:8px}.dark article[data-notice-tone=info]{--notice-ink:#b2ccff;--notice-bg:#23344e}.dark article[data-notice-tone=success]{--notice-ink:#a4dfba;--notice-bg:#1f3a2c}.dark article[data-notice-tone=attention]{--notice-ink:#ffd68b;--notice-bg:#493719}.dark article[data-notice-tone=danger]{--notice-ink:#ffb4ab;--notice-bg:#4b2426}
</style>
