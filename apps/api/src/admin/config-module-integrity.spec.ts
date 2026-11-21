import { describe, expect, it, vi } from 'vitest';
import { AdminService } from './admin.service.js';
import { ConfigModuleEntity } from '../services/entities/config-module.entity.js';
import { ServiceTypeModuleEntity } from '../services/entities/service-type-module.entity.js';
import { ServiceModuleConfigEntity } from '../service-requests/entities/service-module-config.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
function setup(typeLinked = false, serviceLinked = false, failAudit = false) {
  const admin: any = Object.create(AdminService.prototype);
  const module = { id: 'module', code: 'ride_hailing', name: 'Đặt xe', isActive: true };
  const modules = { findOne: vi.fn(async (q: any) => q.where.id ? module : null), save: vi.fn(async (r: any) => r), remove: vi.fn() };
  const links = { exists: vi.fn(async () => typeLinked) }, configs = { exists: vi.fn(async () => serviceLinked) };
  const audit = { create: vi.fn((v: any) => v), save: vi.fn(async () => { if (failAudit) throw Error('audit failed'); }) };
  const repos = new Map<any, any>([[ConfigModuleEntity, modules], [ServiceTypeModuleEntity, links], [ServiceModuleConfigEntity, configs], [AdminAuditLogEntity, audit]]);
  admin.dataSource = { transaction: vi.fn(async (fn: any) => fn({ getRepository: (entity: any) => repos.get(entity) })) };
  return { admin, module, modules, links, configs, audit };
}
describe('Module codes preserve established capability associations', () => {
  for (const [typeLinked, serviceLinked] of [[true, false], [false, true]]) {
    it(`rejects renaming referenced module (type=${typeLinked},service=${serviceLinked}) before mutation`, async () => {
      const { admin, module, modules, audit } = setup(typeLinked, serviceLinked);
      await expect(admin.updateConfigModule('module', { code: 'delivery' }, 'admin')).rejects.toThrow('không đổi mã');
      expect(module.code).toBe('ride_hailing');
      expect(modules.save).not.toHaveBeenCalled();
      expect(audit.save).not.toHaveBeenCalled();
    });
    it(`rejects deleting referenced module (type=${typeLinked},service=${serviceLinked}) including inactive associations`, async () => {
      const { admin, modules, audit } = setup(typeLinked, serviceLinked);
      await expect(admin.deleteConfigModule('module', 'admin')).rejects.toThrow('không thể xóa');
      expect(modules.remove).not.toHaveBeenCalled();
      expect(audit.save).not.toHaveBeenCalled();
    });
  }
  it('allows display and availability changes without changing linked capability identity', async () => {
    const { admin, module, audit, links } = setup(true, true);
    await admin.updateConfigModule('module', { name: 'Yêu cầu trực tiếp', isActive: false }, 'admin');
    expect(module).toMatchObject({ code: 'ride_hailing', isActive: false });
    expect(links.exists).not.toHaveBeenCalled();
    expect(audit.save).toHaveBeenCalledOnce();
  });
  it('renames unused modules and records audit in one transaction', async () => {
    const { admin, modules, configs, audit } = setup();
    await admin.updateConfigModule('module', { code: 'new-capability' }, 'admin');
    expect(configs.exists).toHaveBeenCalledWith({ where: { moduleCode: 'ride_hailing' } });
    expect(modules.findOne).toHaveBeenCalledWith({ where: { id: 'module' }, lock: { mode: 'pessimistic_write' } });
    expect(admin.dataSource.transaction).toHaveBeenCalledOnce();
    expect(audit.save).toHaveBeenCalledOnce();
  });
  it('deletes only unused modules and records audit in the same transaction', async () => {
    const { admin, modules, audit } = setup();
    await expect(admin.deleteConfigModule('module', 'admin')).resolves.toMatchObject({ success: true });
    expect(modules.remove).toHaveBeenCalledOnce();
    expect(audit.save).toHaveBeenCalledOnce();
    expect(admin.dataSource.transaction).toHaveBeenCalledOnce();
  });
  it('propagates audit failure to the enclosing mutation transaction', async () => {
    const { admin } = setup(false, false, true);
    await expect(admin.updateConfigModule('module', { name: 'New' }, 'admin')).rejects.toThrow('audit failed');
    await expect(admin.deleteConfigModule('module', 'admin')).rejects.toThrow('audit failed');
  });
});
