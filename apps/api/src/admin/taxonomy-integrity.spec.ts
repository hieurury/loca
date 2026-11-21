import { describe, expect, it, vi } from 'vitest';
import { ServiceCategoryEntity } from '../services/entities/service-category.entity.js';
import { ServiceTypeEntity } from '../services/entities/service-type.entity.js';
import { ServiceEntity } from '../services/entities/service.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { AdminService } from './admin.service.js';

function subject(used: boolean) {
  const admin: any = Object.create(AdminService.prototype);
  const type = {
    id: 'type',
    categoryId: 'food',
    slug: 'bakery',
    name: 'Tiệm bánh',
  };
  admin.serviceTypeRepo = {
    findOne: vi.fn().mockResolvedValueOnce(type).mockResolvedValue(null),
    exists: vi.fn().mockResolvedValue(used),
    save: vi.fn(async (value) => value),
    create: vi.fn((value) => ({ id: 'created', ...value })),
    remove: vi.fn(),
  };
  admin.serviceRepo = { exists: vi.fn().mockResolvedValue(used), count: vi.fn().mockResolvedValue(used ? 1 : 0) };
  admin.categoryRepo = {
    findOne: vi.fn().mockResolvedValue({ id: 'transport', slug: 'di-chuyen' }),
    save: vi.fn(async (value) => value),
    remove: vi.fn(),
  };
  admin.auditRepo = { create: vi.fn((value) => value), save: vi.fn() };
  admin.dataSource = { transaction: vi.fn(async (fn) => fn({ getRepository: (entity) => {
    if (entity === ServiceCategoryEntity) return admin.categoryRepo;
    if (entity === ServiceTypeEntity) return admin.serviceTypeRepo;
    if (entity === ServiceEntity) return admin.serviceRepo;
    if (entity === AdminAuditLogEntity) return admin.auditRepo;
    throw new Error('Unexpected repository');
  } })) };
  return { admin, type };
}

describe('Taxonomy protects the meaning of existing profiles', () => {
  for (const changes of [{ categoryId: 'transport' }, { slug: 'new-code' }]) {
    it(
      'rejects reclassification of used type: ' + JSON.stringify(changes),
      async () => {
        const { admin, type } = subject(true);
        await expect(
          admin.updateServiceType('type', changes, 'admin'),
        ).rejects.toThrow('đã được sử dụng');
        expect(type.categoryId).toBe('food');
        expect(type.slug).toBe('bakery');
        expect(admin.serviceRepo.exists).toHaveBeenCalledWith({
          where: { serviceTypeId: 'type' },
          withDeleted: true,
        });
        expect(admin.serviceTypeRepo.save).not.toHaveBeenCalled();
        expect(admin.auditRepo.save).not.toHaveBeenCalled();
      },
    );
  }
  it('still permits display name and availability updates for used types', async () => {
    const { admin } = subject(true);
    expect(
      await admin.updateServiceType(
        'type',
        { name: 'Tiệm bánh ngọt', isActive: false },
        'admin',
      ),
    ).toMatchObject({ name: 'Tiệm bánh ngọt', isActive: false });
    expect(admin.serviceRepo.exists).not.toHaveBeenCalled();
    expect(admin.auditRepo.save).toHaveBeenCalledOnce();
  });
  it('allows reclassification before a type is used', async () => {
    const { admin } = subject(false);
    expect(
      await admin.updateServiceType(
        'type',
        { categoryId: 'transport', slug: 'unused-code' },
        'admin',
      ),
    ).toMatchObject({ categoryId: 'transport', slug: 'unused-code' });
    expect(admin.categoryRepo.findOne).toHaveBeenCalledWith({ where: { id: 'transport' }, lock: { mode: 'pessimistic_read' } });
  });
  it('prevents changing category codes while types still reference the category', async () => {
    const { admin } = subject(true);
    admin.categoryRepo.findOne.mockResolvedValue({
      id: 'cat',
      slug: 'an-uong',
    });
    await expect(
      admin.updateCategory('cat', { slug: 'new-food' }, 'admin'),
    ).rejects.toThrow('đã có loại hình');
    expect(admin.categoryRepo.save).not.toHaveBeenCalled();
  });
});


describe('Taxonomy creation and deletion preserve references', () => {
  it('creates a type and audit in the same transaction while keeping its category stable', async () => {
    const { admin } = subject(false);
    admin.serviceTypeRepo.findOne.mockReset().mockResolvedValue(null);
    const result = await admin.createServiceType({ categoryId: 'food', slug: 'cake', name: 'Bánh' }, 'admin');
    expect(result).toMatchObject({ categoryId: 'food', slug: 'cake' });
    expect(admin.categoryRepo.findOne).toHaveBeenCalledWith({ where: { id: 'food' }, lock: { mode: 'pessimistic_read' } });
    expect(admin.dataSource.transaction).toHaveBeenCalledOnce();
    expect(admin.auditRepo.save).toHaveBeenCalledOnce();
  });
  it('refuses deleting a category containing types, without deletion or audit', async () => {
    const { admin } = subject(true);
    await expect(admin.deleteCategory('food', 'admin')).rejects.toThrow('đang chứa');
    expect(admin.categoryRepo.findOne).toHaveBeenCalledWith({ where: { id: 'food' }, lock: { mode: 'pessimistic_write' } });
    expect(admin.categoryRepo.remove).not.toHaveBeenCalled();
    expect(admin.auditRepo.save).not.toHaveBeenCalled();
  });
  it('refuses deleting types referenced even by soft-deleted services', async () => {
    const { admin } = subject(true);
    await expect(admin.deleteServiceType('type', 'admin')).rejects.toThrow('đang được sử dụng');
    expect(admin.serviceRepo.count).toHaveBeenCalledWith({ where: { serviceTypeId: 'type' }, withDeleted: true });
    expect(admin.serviceTypeRepo.remove).not.toHaveBeenCalled();
    expect(admin.auditRepo.save).not.toHaveBeenCalled();
  });
  it('deletes an unused type and records audit inside the transaction', async () => {
    const { admin, type } = subject(false);
    await expect(admin.deleteServiceType('type', 'admin')).resolves.toMatchObject({ success: true });
    expect(admin.serviceTypeRepo.remove).toHaveBeenCalledWith(type);
    expect(admin.auditRepo.save).toHaveBeenCalledOnce();
  });
});
