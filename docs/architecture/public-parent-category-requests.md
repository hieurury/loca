# Public requests by parent category

New public create commands use categoryId, pickup, requirement and durationSeconds, with optional destination. serviceTypeId/serviceId must be absent. Active categories come from connections snapshot.requestCategories. Legacy public and direct requests retain serviceTypeId for compatibility.

BookingRequest.categoryId is stored in existing booking.requests JSONB, no DDL. New category demand matches ServiceCapacity.categoryId rather than child type. Discovery and offer/select recheck availability, approval/activity, owner isolation, capacity and provider radar. Parent-category demand does not require the ride_hailing module; direct rides retain the existing module checks. Snapshot.publicRequestAvailable is separate from direct available/bookingEnabled. Capacity for services without a booking.capacity row is one, with occupied requests derived from durable ACCEPTED requests.

UI uses a standalone create section inside the persistent map sidebar, hides lifecycle tabs and provides Back. Embedded catalog goes directly from parent category to public form. No child type is fabricated or inferred.

Validation:250APItests and173Webtests, API/Web builds. Browser verified active category list→public form→Back, one map instance. Full multi-account live create/offer/select regression remains beyond this UI pass; no synthetic public demand was posted on loca_db.

## Live acceptance175

2026-11-01: real5173/5174 UI created food parent demand, provider map marker→offer, customer select, then both confirm completion. Completed request receipt and screenshots are in reviews/public-request-live-175. categoryId sessions use PublicRequestSession, not ConnectionNavigation. Generic completion releases occupied slot and AVAILABLE; direct/legacy ride semantics stay unchanged. Provider processing/history includes requests assigned to their own service, while public-demand tab stays customer-owned.250APItests/174Webtests andbuildpass.

## Session continuity177

The server owns request lifetime; the selected sidebar is presentation state. Router navigation no longer consults connection-lock. ServiceConnectionPanel only emits a map session for an explicitly selected, opened accepted request, and polling never reopens dismissed views. Closing/switching tabs does not cancel requests or stop participant GPS. Existing same-actor token refresh, generation guards and server transactions remain authoritative. Public category sessions retain the generic UI; direct ride navigation remains separate.

`POST /connections/commands` adds `progress` with requestId, expectedStatus ACCEPTED and progress READY/ARRIVED. BookingService validates category (an-uong / mobility-freight); domain validates assigned owner, active state, immutable first progress and idempotency. BookingRequest.progress/progressAt persist in existing JSONB; no migration. Progress leaves ACCEPTED, booking confirmations and occupied capacity unchanged. Repeating the same milestone preserves its original timestamp; incompatible or terminal updates fail.

LocalConnectionUpdates globally reconciles participant snapshots every5s and on online/visibility recovery, independently of the selected route. Auth epoch/serverTime guards prevent stale cross-account updates. Notifications cover matching, readiness/arrival, peer completion and cancellation/completion, without GPS/poll spam. Links carry request id; initial hydration queues the selection until its authorized snapshot arrives. Dismiss/tab switch removes that deep link so the same notification can reopen it later. Existing local preorder/collection notifications remain independent if request sync fails. This is in-app notification, not OS push or a persistent notification inbox.

Harmful actions use ActionModal: cancel requires reason, completion explains two-party finalization, progress confirms its accuracy, and new demand warns about an existing accepted demand. HTTP remains usable if only the socket is disconnected; browser offline prevents commands and server errors preserve the session. API254/Web179 tests, builds and two real public food/travel UI sessions verified; see [continuity acceptance](../reviews/request-continuity-177/README.md).
