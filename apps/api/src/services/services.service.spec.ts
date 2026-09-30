import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ServicesService } from './services.service.js';
import { ApprovalStatus, RevisionStatus, OperatingStatus, LocationType } from './enums/services.enums.js';
import { NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers tạo mock data
// ─────────────────────────────────────────────────────────────────────────────
const makeMockService = (overrides: Record<string, any> = {}) => ({
  id: 'svc-uuid-001',
  providerId: 'provider-uuid-001',
  categoryId: 'cat-uuid-001',
  name: 'Cà phê LOCA',
  description: 'Quán cà phê view đẹp',
  avatarUrl: null,
  coverImageUrl: null,
  phone: '0901234567',
  address: '123 Nguyễn Huệ',
  location: null,
  locationType: null,
  locationSharingEnabled: false,
  locationUpdatedAt: null,
  locationAccuracyM: null,
  status: OperatingStatus.INACTIVE,
  approvalStatus: ApprovalStatus.PENDING,
  rejectionReason: null,
  approvedBy: null,
  approvedAt: null,
  deletedAt: null,
  ...overrides,
});

const makeMockRevision = (overrides: Record<string, any> = {}) => ({
  id: 'rev-uuid-001',
  serviceId: 'svc-uuid-001',
  submittedBy: 'provider-uuid-001',
  name: 'Cà phê LOCA (Chỉnh sửa)',
  description: 'Mô tả mới',
  categoryId: 'cat-uuid-001',
  avatarUrl: null,
  coverImageUrl: null,
  phone: '0907654321',
  address: '456 Lê Lợi',
  location: null,
  locationType: null,
  status: RevisionStatus.PENDING,
  rejectionReason: null,
  reviewedBy: null,
  reviewedAt: null,
  ...overrides,
});

// ─────────────────────────────────────────────────────────────────────────────
// Setup mock repositories
// ─────────────────────────────────────────────────────────────────────────────
describe('ServicesService (Unit Tests)', () => {
  let servicesService: ServicesService;
  let mockServiceRepo: any;
  let mockRevisionRepo: any;
  let mockAuditRepo: any;
  let mockDataSource: any;

  beforeEach(() => {
    mockServiceRepo = {
      findOne: vi.fn(),
      create: vi.fn((data) => ({ id: 'new-svc-uuid', ...data })),
      save: vi.fn((entity) => Promise.resolve(entity)),
    };

    mockRevisionRepo = {
      findOne: vi.fn(),
      find: vi.fn(),
      create: vi.fn((data) => ({ id: 'new-rev-uuid', ...data })),
      save: vi.fn((entity) => Promise.resolve(entity)),
    };

    mockAuditRepo = {
      create: vi.fn((data) => ({ id: 'audit-uuid', ...data })),
      save: vi.fn((entity) => Promise.resolve(entity)),
    };

    // Mock DataSource + QueryRunner cho transaction-based methods
    const mockQueryRunner = {
      connect: vi.fn(),
      startTransaction: vi.fn(),
      commitTransaction: vi.fn(),
      rollbackTransaction: vi.fn(),
      release: vi.fn(),
      manager: {
        save: vi.fn((EntityClass: any, entity: any) => Promise.resolve(entity)),
      },
    };

    mockDataSource = {
      createQueryRunner: vi.fn(() => mockQueryRunner),
    };

    servicesService = new ServicesService(
      mockServiceRepo,
      mockRevisionRepo,
      mockAuditRepo,
      mockDataSource,
    );
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Case (a): Sửa dịch vụ đang pending → cập nhật trực tiếp trên services
  // ─────────────────────────────────────────────────────────────────────────
  it('(a) sửa dịch vụ đang pending → cập nhật trực tiếp, reset approval về pending', async () => {
    const service = makeMockService({ approvalStatus: ApprovalStatus.PENDING });
    mockServiceRepo.findOne.mockResolvedValue(service);

    const result = await servicesService.updateService('svc-uuid-001', 'provider-uuid-001', {
      name: 'Cà phê LOCA Mới',
      phone: '0900000001',
    });

    expect(result.directUpdate).toBe(true);
    expect(result.service).toBeDefined();
    expect(mockServiceRepo.save).toHaveBeenCalled();

    // Kiểm tra service được cập nhật đúng
    const savedService = (mockServiceRepo.save as any).mock.calls[0][0];
    expect(savedService.name).toBe('Cà phê LOCA Mới');
    expect(savedService.phone).toBe('0900000001');
    expect(savedService.approvalStatus).toBe(ApprovalStatus.PENDING);
    expect(savedService.rejectionReason).toBeNull();
    expect(savedService.approvedBy).toBeNull();
    expect(savedService.approvedAt).toBeNull();

    // Không tạo revision
    expect(mockRevisionRepo.save).not.toHaveBeenCalled();
  });

  it('(a) sửa dịch vụ đang rejected → cập nhật trực tiếp, reset về pending', async () => {
    const service = makeMockService({
      approvalStatus: ApprovalStatus.REJECTED,
      rejectionReason: 'Thông tin chưa đủ',
    });
    mockServiceRepo.findOne.mockResolvedValue(service);

    const result = await servicesService.updateService('svc-uuid-001', 'provider-uuid-001', {
      description: 'Mô tả đầy đủ hơn',
    });

    expect(result.directUpdate).toBe(true);
    const savedService = (mockServiceRepo.save as any).mock.calls[0][0];
    expect(savedService.approvalStatus).toBe(ApprovalStatus.PENDING);
    expect(savedService.rejectionReason).toBeNull();
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Case (b): Sửa dịch vụ đang approved → tạo revision, dịch vụ gốc không đổi
  // ─────────────────────────────────────────────────────────────────────────
  it('(b) sửa dịch vụ đang approved → tạo revision mới, dịch vụ gốc không đổi', async () => {
    const service = makeMockService({ approvalStatus: ApprovalStatus.APPROVED });
    mockServiceRepo.findOne.mockResolvedValue(service);
    mockRevisionRepo.findOne.mockResolvedValue(null); // Chưa có revision pending

    const result = await servicesService.updateService('svc-uuid-001', 'provider-uuid-001', {
      name: 'Cà phê LOCA (Bản chỉnh sửa)',
      address: '789 Đinh Tiên Hoàng',
    });

    expect(result.directUpdate).toBe(false);
    expect(result.revision).toBeDefined();
    expect(result.revision?.status).toBe(RevisionStatus.PENDING);

    // Service gốc KHÔNG được save (approval_status vẫn là approved)
    expect(mockServiceRepo.save).not.toHaveBeenCalled();

    // Revision được tạo với nội dung mới
    const savedRevision = (mockRevisionRepo.save as any).mock.calls[0][0];
    expect(savedRevision.name).toBe('Cà phê LOCA (Bản chỉnh sửa)');
    expect(savedRevision.address).toBe('789 Đinh Tiên Hoàng');
    expect(savedRevision.serviceId).toBe('svc-uuid-001');
    expect(savedRevision.submittedBy).toBe('provider-uuid-001');
    expect(savedRevision.status).toBe(RevisionStatus.PENDING);
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Case (c): Sửa dịch vụ approved lần 2 khi đã có revision pending → ghi đè
  // ─────────────────────────────────────────────────────────────────────────
  it('(c) sửa dịch vụ approved lần 2 khi đã có revision pending → ghi đè revision cũ', async () => {
    const service = makeMockService({ approvalStatus: ApprovalStatus.APPROVED });
    const existingRevision = makeMockRevision({
      name: 'Cà phê LOCA (Lần 1)',
      address: 'Địa chỉ cũ',
    });

    mockServiceRepo.findOne.mockResolvedValue(service);
    mockRevisionRepo.findOne.mockResolvedValue(existingRevision); // Đã có revision pending

    const result = await servicesService.updateService('svc-uuid-001', 'provider-uuid-001', {
      name: 'Cà phê LOCA (Lần 2)',
      address: 'Địa chỉ mới hơn',
    });

    expect(result.directUpdate).toBe(false);

    // Chỉ gọi save 1 lần (không tạo mới, chỉ cập nhật)
    expect(mockRevisionRepo.save).toHaveBeenCalledTimes(1);
    expect(mockRevisionRepo.create).not.toHaveBeenCalled(); // Không tạo entity mới

    // Nội dung revision được cập nhật sang bản mới nhất
    const savedRevision = (mockRevisionRepo.save as any).mock.calls[0][0];
    expect(savedRevision.name).toBe('Cà phê LOCA (Lần 2)');
    expect(savedRevision.address).toBe('Địa chỉ mới hơn');

    // ID revision giữ nguyên (ghi đè, không tạo thêm dòng)
    expect(savedRevision.id).toBe('rev-uuid-001');
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Case (d): Duyệt revision → nội dung services được cập nhật, approval_status không đổi
  // ─────────────────────────────────────────────────────────────────────────
  it('(d) duyệt revision → nội dung services cập nhật đúng, approval_status vẫn là approved', async () => {
    const service = makeMockService({ approvalStatus: ApprovalStatus.APPROVED });
    const revision = makeMockRevision({
      name: 'Cà phê LOCA Đã Duyệt',
      description: 'Mô tả đã được duyệt',
      phone: '0911111111',
    });

    mockRevisionRepo.findOne.mockResolvedValue(revision);
    mockServiceRepo.findOne.mockResolvedValue(service);

    const result = await servicesService.approveRevision('svc-uuid-001', 'rev-uuid-001', 'admin-uuid-001');

    // QueryRunner.manager.save được gọi 3 lần (service, revision, audit log)
    const qrManager = mockDataSource.createQueryRunner().manager;
    expect(qrManager.save).toHaveBeenCalledTimes(3);

    // Xác minh service được cập nhật đúng nội dung
    const savedServiceArgs = (qrManager.save as any).mock.calls[0];
    const savedService = savedServiceArgs[1];
    expect(savedService.name).toBe('Cà phê LOCA Đã Duyệt');
    expect(savedService.description).toBe('Mô tả đã được duyệt');
    expect(savedService.phone).toBe('0911111111');

    // approval_status KHÔNG đổi
    expect(savedService.approvalStatus).toBe(ApprovalStatus.APPROVED);
    expect(savedService.approvedBy).toBe('admin-uuid-001');

    // Revision được đánh dấu approved
    const savedRevisionArgs = (qrManager.save as any).mock.calls[1];
    const savedRevision = savedRevisionArgs[1];
    expect(savedRevision.status).toBe(RevisionStatus.APPROVED);
    expect(savedRevision.reviewedBy).toBe('admin-uuid-001');
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Case (e): Từ chối revision → services không đổi, rejection_reason được set
  // ─────────────────────────────────────────────────────────────────────────
  it('(e) từ chối revision → services không đổi nội dung, rejection_reason được ghi nhận', async () => {
    const originalName = 'Cà phê LOCA Gốc';
    const service = makeMockService({
      approvalStatus: ApprovalStatus.APPROVED,
      name: originalName,
    });
    const revision = makeMockRevision({ name: 'Cà phê LOCA Thay Đổi' });

    mockRevisionRepo.findOne.mockResolvedValue(revision);
    mockServiceRepo.findOne.mockResolvedValue(service);

    const reason = 'Tên dịch vụ vi phạm tiêu chuẩn cộng đồng';
    const result = await servicesService.rejectRevision('svc-uuid-001', 'rev-uuid-001', 'admin-uuid-001', {
      rejectionReason: reason,
    });

    const qrManager = mockDataSource.createQueryRunner().manager;
    expect(qrManager.save).toHaveBeenCalledTimes(3);

    // Revision bị từ chối đúng cách
    const savedRevisionArgs = (qrManager.save as any).mock.calls[0];
    const savedRevision = savedRevisionArgs[1];
    expect(savedRevision.status).toBe(RevisionStatus.REJECTED);
    expect(savedRevision.rejectionReason).toBe(reason);
    expect(savedRevision.reviewedBy).toBe('admin-uuid-001');

    // Service vẫn giữ nguyên tên (nội dung không đổi)
    const savedServiceArgs = (qrManager.save as any).mock.calls[1];
    const savedService = savedServiceArgs[1];
    expect(savedService.name).toBe(originalName); // name KHÔNG bị ghi đè
    expect(savedService.approvalStatus).toBe(ApprovalStatus.APPROVED);

    // Nhưng rejection_reason được ghi để Provider thấy (với prefix phân biệt)
    expect(savedService.rejectionReason).toContain('[Bản chỉnh sửa bị từ chối]');
    expect(savedService.rejectionReason).toContain(reason);
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Các case lỗi cơ bản
  // ─────────────────────────────────────────────────────────────────────────
  it('ném NotFoundException khi dịch vụ không tồn tại', async () => {
    mockServiceRepo.findOne.mockResolvedValue(null);

    await expect(
      servicesService.updateService('non-existent-uuid', 'provider-uuid-001', { name: 'Test' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('ném ForbiddenException khi Provider không phải chủ dịch vụ', async () => {
    const service = makeMockService({ providerId: 'another-provider' });
    mockServiceRepo.findOne.mockResolvedValue(service);

    await expect(
      servicesService.updateService('svc-uuid-001', 'provider-uuid-001', { name: 'Hack' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('ném BadRequestException khi duyệt service không phải trạng thái pending', async () => {
    const service = makeMockService({ approvalStatus: ApprovalStatus.APPROVED });
    mockServiceRepo.findOne.mockResolvedValue(service);

    await expect(
      servicesService.approveService('svc-uuid-001', 'admin-uuid-001'),
    ).rejects.toThrow(BadRequestException);
  });
});
