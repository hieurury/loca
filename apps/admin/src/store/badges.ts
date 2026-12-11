import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { adminService, type AdminPendingQueues } from "@/services/admin.service";

const EMPTY_QUEUES = (): AdminPendingQueues => ({
  pendingServices: 0,
  pendingRevisions: 0,
  pendingApprovals: 0,
  feedbackReports: null,
  connectionReports: null,
  tourismReports: null,
  bookingIncidents: null,
});

function nonNegative(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

export const useAdminBadgesStore = defineStore("adminBadges", () => {
  const queues = ref<AdminPendingQueues>(EMPTY_QUEUES());
  const loaded = ref(false);
  const lastFetchedAt = ref(0);
  const inflight = ref<Promise<void> | null>(null);

  const pendingServices = computed(() => nonNegative(queues.value.pendingServices));
  const pendingApprovals = computed(() => nonNegative(queues.value.pendingApprovals));
  const feedbackReports = computed(() => nonNegative(queues.value.feedbackReports));
  const connectionReports = computed(() => nonNegative(queues.value.connectionReports));
  const tourismReports = computed(() => nonNegative(queues.value.tourismReports));
  const bookingIncidents = computed(() => nonNegative(queues.value.bookingIncidents));

  async function refresh(force = false): Promise<void> {
    if (!force && Date.now() - lastFetchedAt.value < 8000) return;
    if (inflight.value) return inflight.value;
    const task = (async () => {
      try {
        const stats = await adminService.getDashboardStats();
        if (stats.queues) {
          queues.value = stats.queues;
        } else {
          const pendingServicesCount = nonNegative(stats.services?.pending);
          const pendingApprovalsCount = nonNegative(stats.pendingRequests);
          queues.value = {
            pendingServices: pendingServicesCount,
            pendingRevisions: Math.max(0, pendingApprovalsCount - pendingServicesCount),
            pendingApprovals: pendingApprovalsCount,
            feedbackReports: null,
            connectionReports: null,
            tourismReports: null,
            bookingIncidents: null,
          };
        }
        loaded.value = true;
        lastFetchedAt.value = Date.now();
      } catch {
        // Keep last known badge counts on transient network errors.
      } finally {
        inflight.value = null;
      }
    })();
    inflight.value = task;
    return task;
  }

  function reset() {
    queues.value = EMPTY_QUEUES();
    loaded.value = false;
    lastFetchedAt.value = 0;
  }

  function countForPath(path: string): number {
    switch (path) {
      case "/services":
        return pendingServices.value;
      case "/services?review=pending":
        return pendingApprovals.value;
      case "/tourism":
        return tourismReports.value;
      case "/feedback":
        return feedbackReports.value;
      case "/connection-reports":
        return connectionReports.value;
      case "/booking-incidents":
        return bookingIncidents.value;
      default:
        return 0;
    }
  }

  function formatCount(n: number): string {
    return n > 99 ? "99+" : String(n);
  }

  return {
    queues,
    loaded,
    pendingServices,
    pendingApprovals,
    feedbackReports,
    connectionReports,
    tourismReports,
    bookingIncidents,
    refresh,
    reset,
    countForPath,
    formatCount,
  };
});
