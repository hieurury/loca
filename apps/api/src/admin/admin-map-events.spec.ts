import { GUARDS_METADATA } from '@nestjs/common/constants';
import { take, toArray, firstValueFrom } from 'rxjs';
import { expect, it } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { TrackingGateway } from '../tracking/tracking.gateway.js';
import { AdminController } from './admin.controller.js';

it('keeps the map stream behind the admin controller guards and forwards tracking deltas', async () => {
  expect(Reflect.getMetadata(GUARDS_METADATA, AdminController)).toEqual([
    JwtAuthGuard, RolesGuard,
  ]);
  expect(Reflect.getMetadata('roles', AdminController)).toEqual(['ADMIN']);

  const tracking = new TrackingGateway(null!, null!);
  const controller = new AdminController(null!, null!, tracking);
  const events = firstValueFrom(controller.mapEvents().pipe(take(3), toArray()));
  tracking.broadcastServiceMoved({
    serviceId: 'service', lat: 10, lng: 105, updatedAt: 1, name: 'Service name',
  });
  tracking.broadcastServiceStatusChanged({ serviceId: 'service', status: 'BUSY', isActive: true });
  await expect(events).resolves.toEqual([
    { type: 'heartbeat', data: {} },
    { type: 'position', data: { serviceId: 'service', lat: 10, lng: 105, updatedAt: 1 } },
    { type: 'status', data: { serviceId: 'service', status: 'BUSY', isActive: true } },
  ]);
});
