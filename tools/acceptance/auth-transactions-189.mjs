/** Fresh disposable PostgreSQL only; no .env, current DB, migration, or account files. */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const { DataSource, EntitySchema } = require('typeorm');
const { JwtService } = require('@nestjs/jwt');
const { TokenService } = await import('../../apps/api/dist/auth/token.service.js');
const { AuthService } = await import('../../apps/api/dist/auth/auth.service.js');
const { JwtStrategy } = await import('../../apps/api/dist/auth/strategies/jwt.strategy.js');
const { UserEntity } = await import('../../apps/api/dist/auth/entities/user.entity.js');
const { UserSecurityEntity } = await import('../../apps/api/dist/auth/entities/user-security.entity.js');
const { RefreshTokenEntity } = await import('../../apps/api/dist/auth/entities/refresh-token.entity.js');
const { VerificationTokenEntity } = await import('../../apps/api/dist/auth/entities/verification-token.entity.js');
const { PasswordService } = await import('../../apps/api/dist/auth/password.service.js');
const name = `loca-auth189-${randomBytes(4).toString('hex')}`;
const password = randomBytes(24).toString('hex');
const docker = args => execFileSync('docker', args, { encoding:'utf8', stdio:['pipe','pipe','pipe'] }).trim();
const column = (type, name, extra={}) => ({type,name,...extra});
const schema = (target, tableName, columns) => new EntitySchema({ name:target.name, target, tableName, columns });
const entities = [
  schema(UserEntity,'users',{id:column('uuid','id',{primary:true}),email:column('varchar','email'),role:column('varchar','role'),status:column('varchar','status'),deletedAt:column('timestamptz','deleted_at',{nullable:true}),emailVerifiedAt:column('timestamptz','email_verified_at',{nullable:true})}),
  schema(UserSecurityEntity,'user_security',{userId:column('uuid','user_id',{primary:true}),passwordHash:column('varchar','password_hash'),passwordChangedAt:column('timestamptz','password_changed_at',{nullable:true}),failedLoginCount:column('int','failed_login_count',{default:0}),lockedUntil:column('timestamptz','locked_until',{nullable:true}),lockedReason:column('varchar','locked_reason',{nullable:true}),lockedBy:column('uuid','locked_by',{nullable:true}),lastLoginAt:column('timestamptz','last_login_at',{nullable:true})}),
  schema(RefreshTokenEntity,'refresh_tokens',{id:column('uuid','id',{primary:true,generated:'uuid'}),userId:column('uuid','user_id'),tokenHash:column('varchar','token_hash'),deviceInfo:column('varchar','device_info',{nullable:true}),expiresAt:column('timestamptz','expires_at'),revokedAt:column('timestamptz','revoked_at',{nullable:true})}),
  schema(VerificationTokenEntity,'verification_tokens',{id:column('uuid','id',{primary:true,generated:'uuid'}),userId:column('uuid','user_id'),codeHash:column('varchar','code_hash'),type:column('varchar','type'),expiresAt:column('timestamptz','expires_at'),usedAt:column('timestamptz','used_at',{nullable:true})}),
];
let db;
try {
  const image = docker(['inspect','--format','{{.Config.Image}}','loca-postgres']);
  docker(['run','--pull=never','--rm','-d','--name',name,'-e',`POSTGRES_PASSWORD=${password}`,'-p','127.0.0.1::5432',image]);
  const port = Number(docker(['port',name,'5432/tcp']).split(':').at(-1));
  for(let i=0;i<100;i++) { try { docker(['exec',name,'pg_isready','-U','postgres']); break; } catch { await new Promise(r=>setTimeout(r,200)); } }
  db = new DataSource({type:'postgres',host:'127.0.0.1',port,username:'postgres',password,database:'postgres',entities,synchronize:true,logging:false});
  for (let attempt=0;;attempt++) {
    try { await db.initialize(); break; }
    catch (error) { if(attempt>=30)throw error; await new Promise(resolve=>setTimeout(resolve,200)); }
  }
  const users=db.getRepository(UserEntity), security=db.getRepository(UserSecurityEntity), refresh=db.getRepository(RefreshTokenEntity), codes=db.getRepository(VerificationTokenEntity);
  const jwt=new JwtService({secret:randomBytes(32).toString('hex'),signOptions:{expiresIn:'15m'}});
  const token=new TokenService(jwt,refresh), passwords=new PasswordService();
  const auth=new AuthService(users,security,{},codes,passwords,token);
  const user=await users.save({id:randomUUID(),email:'isolated@example.invalid',role:'USER',status:'ACTIVE'});
  await security.save({userId:user.id,passwordHash:await passwords.hashPassword('initial-password')});
  const initial=await token.createTokenPair(user);
  const race=await Promise.allSettled([token.rotateRefreshToken(initial.refreshToken),token.rotateRefreshToken(initial.refreshToken)]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1,'only one concurrent rotation succeeds');
  const originalSign=jwt.sign.bind(jwt);
  jwt.sign=()=>{throw new Error('isolated signing failure')};
  const winner=race.find(r=>r.status==='fulfilled').value.tokenPair;
  await assert.rejects(token.rotateRefreshToken(winner.refreshToken));
  jwt.sign=originalSign;
  await token.rotateRefreshToken(winner.refreshToken); // failed issuance rolled back consumption
  const before=await token.createTokenPair(user);
  const oldPayload=jwt.decode(before.accessToken);
  await codes.save({userId:user.id,type:'PASSWORD_RESET',codeHash:token.hashToken('333333'),expiresAt:new Date(Date.now()+60000)});
  await auth.changePassword(user.id,{currentPassword:'initial-password',newPassword:'second-password'});
  await assert.rejects(auth.resetPassword({email:user.email,code:'333333',newPassword:'must-not-replace-password'}));
  assert.equal(await passwords.comparePassword('second-password',(await security.findOneByOrFail({userId:user.id})).passwordHash),true);
  await assert.rejects(token.rotateRefreshToken(before.refreshToken));
  const secretBefore=process.env.JWT_ACCESS_SECRET;
  process.env.JWT_ACCESS_SECRET='isolated-constructor-only';
  const strategy=new JwtStrategy(users,security,refresh);
  if(secretBefore===undefined)delete process.env.JWT_ACCESS_SECRET;else process.env.JWT_ACCESS_SECRET=secretBefore;
  await assert.rejects(strategy.validate(oldPayload));
  const after=await token.createTokenPair(user);
  await strategy.validate(jwt.decode(after.accessToken));
  await codes.save({userId:user.id,type:'PASSWORD_RESET',codeHash:token.hashToken('123456'),expiresAt:new Date(Date.now()+60000)});
  const resets=await Promise.allSettled([auth.resetPassword({email:user.email,code:'123456',newPassword:'third-password'}),auth.resetPassword({email:user.email,code:'123456',newPassword:'fourth-password'})]);
  assert.equal(resets.filter(r=>r.status==='fulfilled').length,1,'reset code consumed once');
  await token.createTokenPair(user);
  // A failure after password save must roll back the password itself.
  const hashBefore=(await security.findOneByOrFail({userId:user.id})).passwordHash;
  await db.query(`CREATE FUNCTION reject_revoke() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated failure'; END $$`);
  await db.query('CREATE TRIGGER reject_revoke BEFORE UPDATE ON refresh_tokens FOR EACH ROW EXECUTE FUNCTION reject_revoke()');
  const current=await passwords.comparePassword('third-password',hashBefore)?'third-password':'fourth-password';
  await assert.rejects(auth.changePassword(user.id,{currentPassword:current,newPassword:'rollback-password'}));
  assert.equal((await security.findOneByOrFail({userId:user.id})).passwordHash,hashBefore);
  await db.query('DROP TRIGGER reject_revoke ON refresh_tokens');
  const staleHash=await passwords.hashPassword('unrelated-old-password');
  await assert.rejects(token.createTokenPair(user,undefined,undefined,staleHash));
  const failures=await Promise.allSettled(Array.from({length:5},()=>auth.login({email:user.email,password:'incorrect-password'})));
  assert.equal(failures.filter(result=>result.status==='rejected').length,5);
  assert.equal((await security.findOneByOrFail({userId:user.id})).failedLoginCount,5,'concurrent login failures are counted');
  assert.equal((await users.findOneByOrFail({id:user.id})).status,'LOCKED');
  await codes.save({userId:user.id,type:'PASSWORD_RESET',codeHash:token.hashToken('654321'),expiresAt:new Date(Date.now()+60000)});
  await auth.resetPassword({email:user.email,code:'654321',newPassword:'after-temporary-lock'});
  assert.equal((await users.findOneByOrFail({id:user.id})).status,'ACTIVE');
  // Admin locks must survive both password reset and old email verification codes.
  await users.update({id:user.id},{status:'LOCKED'});
  await security.update({userId:user.id},{lockedBy:randomUUID(),lockedUntil:new Date(Date.now()+60000)});
  await codes.save({userId:user.id,type:'PASSWORD_RESET',codeHash:token.hashToken('111111'),expiresAt:new Date(Date.now()+60000)});
  await assert.rejects(auth.resetPassword({email:user.email,code:'111111',newPassword:'cannot-unlock-admin'}));
  await codes.save({userId:user.id,type:'EMAIL_VERIFY',codeHash:token.hashToken('222222'),expiresAt:new Date(Date.now()+60000)});
  await assert.rejects(auth.verifyEmail({email:user.email,code:'222222'}));
  assert.equal((await users.findOneByOrFail({id:user.id})).status,'LOCKED');
  await users.update({id:user.id},{status:'ACTIVE'});
  const pending=await users.save({id:randomUUID(),email:'pending@example.invalid',role:'USER',status:'PENDING_VERIFICATION'});
  await codes.save({userId:pending.id,type:'EMAIL_VERIFY',codeHash:token.hashToken('444444'),expiresAt:new Date(Date.now()-60000)});
  await assert.rejects(auth.verifyEmail({email:pending.email,code:'444444'}));
  await codes.save({userId:pending.id,type:'PASSWORD_RESET',codeHash:token.hashToken('555555'),expiresAt:new Date(Date.now()+60000)});
  await assert.rejects(auth.verifyEmail({email:pending.email,code:'555555'}));
  await codes.save({userId:pending.id,type:'EMAIL_VERIFY',codeHash:token.hashToken('666666'),expiresAt:new Date(Date.now()+60000)});
  const verifications=await Promise.allSettled([auth.verifyEmail({email:pending.email,code:'666666'}),auth.verifyEmail({email:pending.email,code:'666666'})]);
  assert.equal(verifications.filter(r=>r.status==='fulfilled').length,1,'email code consumed once');
  assert.equal((await users.findOneByOrFail({id:pending.id})).status,'ACTIVE');
  await assert.rejects(auth.resetPassword({email:pending.email,code:'666666',newPassword:'wrong-purpose-password'}));
  if(!process.argv.includes('--auth-only')){
    const { checkFeedback } = await import('./feedback-database-189.mjs');
    await checkFeedback(db,user.id);
  }
  if(process.argv.includes('--admin-analytics')){const {checkAdminAnalytics}=await import('./admin-analytics-190.mjs');await checkAdminAnalytics(db);}
  console.log('PASS: concurrent rotation, issuance rollback, password refresh/access revocation, single-use reset, password rollback');
} finally {
  if(db?.isInitialized)await db.destroy();
  try { docker(['rm','-f',name]); console.log('Disposable PostgreSQL removed; no persistent test accounts.'); } catch { /* container may not have started */ }
}
