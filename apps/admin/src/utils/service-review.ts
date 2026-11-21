import type { ServiceDetail, ServiceProfileItem } from '../services/admin.service'

/** Review a pending object, never a summary flag left behind by an older response. */
export function serviceReviewState(service: ServiceDetail | null, profiles: ServiceProfileItem[], historyFailed = false) {
  const pending = (value?: string) => value?.toUpperCase() === 'PENDING'
  const fallback = service?.pendingProfile
  const pendingProfile = profiles.find(profile => pending(profile.status)) ||
    (fallback && pending(fallback.status) && !profiles.some(profile => profile.id === fallback.id) ? fallback : undefined)
  const pendingRevision = pending(service?.pendingRevision?.revisionStatus)
  // Preserve the legacy service-only flow; versioned histories require a pending version.
  const legacyPending = !historyFailed && profiles.length === 0 && !service?.publishedProfileId && !fallback && !service?.pendingRevision && pending(service?.approvalStatus)
  return {
    pendingProfile,
    canReview: Boolean(pendingProfile || pendingRevision || legacyPending),
    isRevision: Boolean(service?.publishedProfileId && (pendingProfile || pendingRevision)),
  }
}
