import { api } from "./api";
import type {
  LocalConnection,
  ServiceConnectionPolicies,
  ConnectionReport,
  ConnectionEvent,
  AvailableConnectionService,
} from "../../../../packages/connections/src/model";
export const localConnections = {
  capabilities: () =>
    api.get<{ schemaReady: boolean; kinds: string[]; policies?: ServiceConnectionPolicies }>(
      "/service-connections/capabilities",
    ),
  mine: () =>
    api.get<{ sessions: LocalConnection[]; reports: ConnectionReport[] }>(
      "/service-connections/mine",
    ),
  services: () =>
    api.get<{ services: AvailableConnectionService[]; policies?: ServiceConnectionPolicies }>(
      "/service-connections/services",
    ),
  discovery: (radarKm?: number) =>
    api.get<{ sessions: LocalConnection[] }>(
      radarKm !== undefined
        ? `/service-connections/discovery?radarKm=${encodeURIComponent(String(radarKm))}`
        : "/service-connections/discovery",
    ),
  detail: (id: string) =>
    api.get<{ session: LocalConnection; events: ConnectionEvent[] }>(
      `/service-connections/${id}`,
    ),
  command: (body: Record<string, unknown>, key: string) =>
    api.post<unknown>("/service-connections/commands", body, {
      headers: { "idempotency-key": key },
    }),
  report: (body: Record<string, unknown>, key: string) =>
    api.post("/service-connections/reports", body, {
      headers: { "idempotency-key": key },
    }),
  reportAction: (id: string, body: Record<string, unknown>, key: string) =>
    api.post(`/service-connections/reports/${id}/actions`, body, {
      headers: { "idempotency-key": key },
    }),
  positions: (id: string) =>
    api.get<{
      positions: {
        actorId: string;
        lat: number;
        lng: number;
        updatedAt: string;
      }[];
    }>(`/service-connections/${id}/positions`),
  position: (id: string, point: { lat: number; lng: number }) =>
    api.post(`/service-connections/${id}/position`, point),
  stopPosition: (id: string) =>
    api.post(`/service-connections/${id}/stop-position`),
  module: (id: string, moduleCode: string, isEnabled: boolean, key: string) =>
    api.post(
      `/service-connections/services/${id}/modules`,
      { moduleCode, isEnabled },
      { headers: { "idempotency-key": key } },
    ),
};
