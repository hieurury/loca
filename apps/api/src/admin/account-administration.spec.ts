import { describe, expect, it, vi } from 'vitest';
import { AdminService } from './admin.service.js';
import { UserSecurityEntity } from '../auth/entities/user-security.entity.js';
import { UserEntity } from '../auth/entities/user.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { UserRole, UserStatus } from '../auth/enums/auth.enums.js';
function setup(failAudit=false) {
  const admin:any=Object.create(AdminService.prototype);
  const state:any={users:{a:{id:'a',role:UserRole.ADMIN,status:UserStatus.ACTIVE},b:{id:'b',role:UserRole.ADMIN,status:UserStatus.ACTIVE},u:{id:'u',role:UserRole.USER,status:UserStatus.ACTIVE}},security:{u:{userId:'u',failedLoginCount:4,lockedUntil:null,lockedReason:null,lockedBy:null}},audit:[]};
  let queue=Promise.resolve();
  const queries=vi.fn();
  admin.dataSource={transaction:vi.fn(async(fn:any)=>{
    let release!:()=>void; const turn=queue;queue=new Promise<void>(r=>{release=r});await turn;
    const before=structuredClone(state);
    const users={findOne:vi.fn(async({where}:any)=>{const row=state.users[where.id];return row&&!row.deletedAt&&Object.entries(where).every(([k,v])=>row[k]===v)?structuredClone(row):null}),save:vi.fn(async(row:any)=>{state.users[row.id]=structuredClone(row);return row}),softDelete:vi.fn(async(id:string)=>{state.users[id].deletedAt='now'})};
    try{return await fn({query:queries,getRepository:(entity:any)=>entity===UserEntity?users:entity===UserSecurityEntity?{findOne:async({where}:any)=>state.security[where.userId]?structuredClone(state.security[where.userId]):null,save:async(row:any)=>{state.security[row.userId]=structuredClone(row);return row}}:entity===AdminAuditLogEntity?{create:(v:any)=>v,save:async(v:any)=>{if(failAudit)throw Error('audit failed');state.audit.push(v)}}:undefined})}
    catch(e){state.users=before.users;state.security=before.security;state.audit=before.audit;throw e}finally{release()}
  })};return {admin,state,queries};
}
describe('Account administration rechecks the actor under one transaction lock',()=>{
  it('changes role with actor, prior role and reason in audit',async()=>{const{admin,state,queries}=setup();await admin.updateUserRole('u','a',UserRole.ADMIN,'Phân công quản trị',UserRole.USER);expect(state.users.u.role).toBe(UserRole.ADMIN);expect(state.audit[0]).toMatchObject({adminId:'a',metadata:{oldRole:'USER',newRole:'ADMIN',reason:'Phân công quản trị'}});expect(queries).toHaveBeenCalledWith('SELECT pg_advisory_xact_lock(830180)')});
  for(const actor of ['u','missing'])it('rejects wrong actor '+actor,async()=>{const{admin,state}=setup();await expect(admin.updateUserRole('b',actor,UserRole.USER,'Thay đổi phân công')).rejects.toThrow('quản trị viên');expect(state.users.b.role).toBe('ADMIN');expect(state.audit).toHaveLength(0)});
  it('rejects inactive or soft-deleted actors',async()=>{const{admin,state}=setup();state.users.a.status='LOCKED';await expect(admin.deleteUser('u','a','Ngừng tài khoản')).rejects.toThrow('quản trị viên');state.users.a.status='ACTIVE';state.users.a.deletedAt='now';await expect(admin.updateUserRole('b','a',UserRole.USER,'Thay đổi phân công')).rejects.toThrow('quản trị viên')});
  it('blocks self demotion and self deletion before changes',async()=>{const{admin,state}=setup();await expect(admin.updateUserRole('a','a',UserRole.USER,'Tự đổi')).rejects.toThrow('chính mình');await expect(admin.deleteUser('a','a','Tự xóa')).rejects.toThrow('chính mình');expect(state.audit).toHaveLength(0)});
  it('rejects stale expected role',async()=>{const{admin,state}=setup();await expect(admin.updateUserRole('b','a',UserRole.USER,'Đổi quyền',UserRole.USER)).rejects.toThrow('đã thay đổi');expect(state.users.b.role).toBe('ADMIN');expect(state.audit).toHaveLength(0)});
  it('serializes cross-demotion: the demoted actor cannot remove the remaining admin',async()=>{const{admin,state}=setup();const result=await Promise.allSettled([admin.updateUserRole('b','a',UserRole.USER,'Đổi phân công B',UserRole.ADMIN),admin.updateUserRole('a','b',UserRole.USER,'Đổi phân công A',UserRole.ADMIN)]);expect(result.map(r=>r.status)).toEqual(['fulfilled','rejected']);expect(Object.values(state.users).filter((u:any)=>u.role==='ADMIN')).toHaveLength(1);expect(state.users.a.role).toBe('ADMIN')});
  it('keeps state when role audit fails',async()=>{const{admin,state}=setup(true);await expect(admin.updateUserRole('u','a',UserRole.ADMIN,'Phân công')).rejects.toThrow('audit failed');expect(state.users.u.role).toBe('USER')});
  it('soft deletes only USER, preserving identity and logging reason',async()=>{const{admin,state}=setup();await admin.deleteUser('u','a','Ngừng tài khoản theo xác minh');expect(state.users.u).toMatchObject({id:'u',status:'DEACTIVATED',deletedAt:'now'});expect(state.audit[0]).toMatchObject({action:'delete_user',metadata:{reason:'Ngừng tài khoản theo xác minh'}})});
  it('cannot delete an ADMIN account',async()=>{const{admin,state}=setup();await expect(admin.deleteUser('b','a','Ngừng tài khoản')).rejects.toThrow('Quản trị viên');expect(state.users.b.deletedAt).toBeUndefined()});
  it('rolls back soft deletion if audit fails',async()=>{const{admin,state}=setup(true);await expect(admin.deleteUser('u','a','Ngừng tài khoản')).rejects.toThrow('audit failed');expect(state.users.u.status).toBe('ACTIVE');expect(state.users.u.deletedAt).toBeUndefined()});
  it('rejects missing or overlong reasons before changing data',async()=>{const{admin}=setup();await expect(admin.deleteUser('u','a',' ')).rejects.toThrow('lý do');await expect(admin.updateUserRole('u','a',UserRole.ADMIN,'x'.repeat(1001))).rejects.toThrow('lý do')});
});

describe('Audit metadata exposed to Admin is allowlisted',()=>{
 it('keeps reason, role enums and boolean permission transitions only',()=>{const admin:any=Object.create(AdminService.prototype);expect(admin.auditMetadata({reason:'Đổi phân công',oldRole:'ADMIN',newRole:'USER',previousEnabled:true,isEnabled:false,password:'hidden',email:'private',changes:{token:'hidden'}})).toEqual({reason:'Đổi phân công',oldRole:'ADMIN',newRole:'USER',previousEnabled:true,isEnabled:false})});
 it('omits invalid role/permission values and arbitrary payloads',()=>{const admin:any=Object.create(AdminService.prototype);expect(admin.auditMetadata({oldRole:'SUPERADMIN',newRole:[],previousEnabled:'true',isEnabled:1,changes:{name:'private'}})).toBeNull();expect(admin.auditMetadata(null)).toBeNull()});
});

describe('Account lock/unlock share role administration serialization',()=>{
 it('locks user/security/audit atomically and unlock resets security',async()=>{const {admin,state,queries}=setup();await admin.lockUser('u','a');expect(state.users.u.status).toBe('LOCKED');expect(state.security.u).toMatchObject({lockedReason:'Admin lock',lockedBy:'a'});expect(state.audit[0].action).toBe('lock_user');await admin.unlockUser('u','a');expect(state.users.u.status).toBe('ACTIVE');expect(state.security.u).toMatchObject({failedLoginCount:0,lockedUntil:null,lockedReason:null,lockedBy:null});expect(state.audit[1].action).toBe('unlock_user');expect(queries.mock.calls.filter(([sql]:[string])=>sql.includes('pg_advisory_xact_lock'))).toHaveLength(2);expect(queries.mock.calls.some(([sql]:[string])=>sql.includes('UPDATE refresh_tokens'))).toBe(true)});
 it('refuses locking admin/self and non-admin actor',async()=>{const {admin,state}=setup();await expect(admin.lockUser('b','a')).rejects.toThrow('Quản trị viên');await expect(admin.lockUser('a','a')).rejects.toThrow('Quản trị viên');await expect(admin.lockUser('a','u')).rejects.toThrow('quản trị viên');expect(state.audit).toHaveLength(0)});
 it('cannot overwrite a concurrent promotion with a stale lock save',async()=>{const {admin,state}=setup();const result=await Promise.allSettled([admin.updateUserRole('u','a',UserRole.ADMIN,'Phân công',UserRole.USER),admin.lockUser('u','b')]);expect(result.map(r=>r.status)).toEqual(['fulfilled','rejected']);expect(state.users.u).toMatchObject({role:'ADMIN',status:'ACTIVE'})});
 it('unlock reads current role after promotion and never restores stale USER role',async()=>{const {admin,state}=setup();state.users.u.status='LOCKED';await Promise.all([admin.updateUserRole('u','a',UserRole.ADMIN,'Phân công',UserRole.USER),admin.unlockUser('u','b')]);expect(state.users.u).toMatchObject({role:'ADMIN',status:'ACTIVE'})});
 it('rolls security and status back when lock/unlock audit fails',async()=>{const {admin,state}=setup(true);await expect(admin.lockUser('u','a')).rejects.toThrow('audit failed');expect(state.users.u.status).toBe('ACTIVE');expect(state.security.u.lockedBy).toBeNull();state.users.u.status='LOCKED';state.security.u.lockedReason='Existing';await expect(admin.unlockUser('u','a')).rejects.toThrow('audit failed');expect(state.users.u.status).toBe('LOCKED');expect(state.security.u.lockedReason).toBe('Existing')});
});


it('does not report a successful lock when the security row is missing',async()=>{const {admin,state}=setup();delete state.security.u;await expect(admin.lockUser('u','a')).rejects.toThrow('Thiếu hồ sơ bảo mật');expect(state.users.u.status).toBe('ACTIVE');expect(state.audit).toHaveLength(0)});
