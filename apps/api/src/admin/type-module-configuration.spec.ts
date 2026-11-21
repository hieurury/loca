import { describe, expect, it, vi } from 'vitest';
import { AdminService } from './admin.service.js';
import { ServiceTypeEntity } from '../services/entities/service-type.entity.js';
import { ServiceCategoryEntity } from '../services/entities/service-category.entity.js';
import { ConfigModuleEntity } from '../services/entities/config-module.entity.js';
import { ServiceTypeModuleEntity } from '../services/entities/service-type-module.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
function setup(options: { existing?: boolean; activeType?: boolean; activeCategory?: boolean; activeModule?: boolean; code?: string; enabled?: boolean; auditFails?: boolean } = {}) {
  const admin: any = Object.create(AdminService.prototype);
  const state = { enabled: options.enabled ?? false, audits: [] as any[] };
  const repos = new Map<any, any>([
    [ServiceTypeEntity, { findOne: vi.fn(async () => ({ id: 'type', categoryId: 'category', isActive: options.activeType ?? true })) }],
    [ServiceCategoryEntity, { findOne: vi.fn(async () => ({ id: 'category', isActive: options.activeCategory ?? true })) }],
    [ConfigModuleEntity, { findOne: vi.fn(async () => ({ id: 'module', code: options.code ?? 'ride_hailing', isActive: options.activeModule ?? true })) }],
    [ServiceTypeModuleEntity, { findOne: vi.fn(async () => options.existing === false ? null : ({ serviceTypeId: 'type', configModuleId: 'module', isEnabled: state.enabled })), save: vi.fn(async (row: any) => { state.enabled = row.isEnabled; return row; }) }],
    [AdminAuditLogEntity, { create: vi.fn((v: any) => v), save: vi.fn(async (v: any) => { if (options.auditFails) throw Error('Audit unavailable'); state.audits.push(v); return v; }) }],
  ]);
  admin.dataSource = { transaction: vi.fn(async (fn: any) => {
    const before = state.enabled;
    try { return await fn({ getRepository: (entity: any) => repos.get(entity) }); }
    catch (e) { state.enabled = before; throw e; }
  }) };
  return { admin, state, repos };
}
const body = { isEnabled: true, expectedEnabled: false, reason: 'Cho phép nhận yêu cầu đã hỗ trợ' };
describe('Established type capabilities are changed transactionally', () => {
  it('enables an existing supported association and records actor/reason/previous state', async () => {
    const { admin, state, repos } = setup();
    await admin.updateTypeModule('type', 'module', body, 'admin');
    expect(state.enabled).toBe(true);
    expect(state.audits).toEqual([expect.objectContaining({ adminId: 'admin', action: 'update_service_type_module', metadata: expect.objectContaining({ previousEnabled: false, isEnabled: true, reason: body.reason }) })]);
    expect(repos.get(ServiceTypeModuleEntity).findOne).toHaveBeenCalledWith({ where: { serviceTypeId: 'type', configModuleId: 'module' }, lock: { mode: 'pessimistic_write' } });
    expect(admin.dataSource.transaction).toHaveBeenCalledOnce();
  });
  it('assigns an unlinked system capability and records that no grant existed', async () => {
    const { admin, state, repos } = setup({ existing: false });
    await admin.updateTypeModule('type', 'module', { ...body, expectedEnabled: null }, 'admin');
    expect(repos.get(ServiceTypeModuleEntity).save).toHaveBeenCalledWith({
      serviceTypeId: 'type', configModuleId: 'module', isEnabled: true,
    });
    expect(state.audits[0].metadata).toMatchObject({ previousEnabled: null, isEnabled: true });
  });
  it('rejects a new grant when the capability is unsupported or has already been assigned', async () => {
    const assignment = { ...body, expectedEnabled: null };
    for (const options of [{ existing: false, code: 'invented_module' }, { existing: false, activeModule: false }, { existing: true }]) {
      const { admin, repos } = setup(options);
      await expect(admin.updateTypeModule('type', 'module', assignment, 'admin')).rejects.toThrow();
      expect(repos.get(ServiceTypeModuleEntity).save).not.toHaveBeenCalled();
    }
  });
  for (const options of [{ existing: false }, { activeType: false }, { activeCategory: false }, { activeModule: false }, { code: 'invented_module' }]) {
    it('rejects unsupported or inactive activation '+JSON.stringify(options), async () => {
      const { admin, state, repos } = setup(options);
      await expect(admin.updateTypeModule('type', 'module', body, 'admin')).rejects.toThrow();
      expect(state.enabled).toBe(false);
      expect(repos.get(ServiceTypeModuleEntity).save).not.toHaveBeenCalled();
      expect(state.audits).toEqual([]);
    });
  }
  it('allows disabling an existing grant without deleting its historical relationship', async () => {
    const { admin, state, repos } = setup({ enabled: true, activeType: false, activeModule: false });
    await admin.updateTypeModule('type', 'module', { ...body, isEnabled: false, expectedEnabled: true }, 'admin');
    expect(state.enabled).toBe(false);
    expect(repos.get(ServiceTypeModuleEntity).save).toHaveBeenCalledWith(expect.objectContaining({ serviceTypeId: 'type', configModuleId: 'module', isEnabled: false }));
  });
  it('rejects stale state without overwriting another decision', async () => {
    const { admin, state, repos } = setup({ enabled: true });
    await expect(admin.updateTypeModule('type', 'module', body, 'admin')).rejects.toThrow('đã thay đổi');
    expect(state.enabled).toBe(true);
    expect(repos.get(ServiceTypeModuleEntity).save).not.toHaveBeenCalled();
  });
  it('keeps grant mutation and audit in the same transaction when audit fails', async () => {
    const { admin, state } = setup({ auditFails: true });
    await expect(admin.updateTypeModule('type', 'module', body, 'admin')).rejects.toThrow('Audit unavailable');
    expect(state.enabled).toBe(false);
    expect(state.audits).toEqual([]);
  });
  for (const change of [{ reason: ' ' }, { reason: 'x'.repeat(1001) }, { expectedEnabled: undefined }, { isEnabled: 'true' }]) {
    it('validates decision fields before mutation '+Object.keys(change).join(','), async () => {
      const { admin } = setup();
      await expect(admin.updateTypeModule('type', 'module', { ...body, ...change }, 'admin')).rejects.toThrow();
      expect(admin.dataSource.transaction).not.toHaveBeenCalled();
    });
  }
});
