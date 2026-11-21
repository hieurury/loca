import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ sendMail:vi.fn(),createTransport:vi.fn() }));
vi.mock('nodemailer',()=>({default:{createTransport:mocks.createTransport}}));
import { CredentialMailService } from './credential-mail.service.js';
const saved={...process.env};
const keys=['NODE_ENV','SMTP_HOST','SMTP_PORT','SMTP_SECURE','SMTP_USER','SMTP_PASSWORD','SMTP_FROM'];
beforeEach(()=>{mocks.sendMail.mockReset().mockResolvedValue({});mocks.createTransport.mockReset().mockReturnValue({sendMail:mocks.sendMail});for(const key of keys)delete process.env[key];});
afterEach(()=>{for(const key of keys) { if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key]; }});
function configured() { Object.assign(process.env,{NODE_ENV:'production',SMTP_HOST:'smtp.example.invalid',SMTP_PORT:'587',SMTP_USER:'isolated',SMTP_PASSWORD:'isolated-test-password',SMTP_FROM:'LOCA <noreply@example.invalid>'}); }
it('does not claim production delivery without SMTP configuration',()=>{
 process.env.NODE_ENV='production';expect(()=>new CredentialMailService().assertReady()).toThrow();
});
it('uses SMTP STARTTLS and sends a purpose-specific plain text OTP',async()=>{
 configured();const mail=new CredentialMailService();
 await mail.send('person@example.invalid','123456','PASSWORD_RESET');
 expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({port:587,secure:false,requireTLS:true,debug:false,disableFileAccess:true,disableUrlAccess:true}));
 expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({to:{address:'person@example.invalid',name:''},text:expect.stringContaining('123456'),subject:'LOCA — Mã đặt lại mật khẩu'}));
 await mail.send('person@example.invalid','654321','EMAIL_VERIFY');expect(mocks.createTransport).toHaveBeenCalledOnce();
 expect(mocks.sendMail.mock.calls[1][0].text).toContain('24 giờ');
});
it('enables immediate TLS on 465 and rejects contradictory configuration',async()=>{
 configured();process.env.SMTP_PORT='465';await new CredentialMailService().send('person@example.invalid','123456','EMAIL_VERIFY');
 expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({secure:true,port:465}));
 process.env.SMTP_SECURE='false';expect(()=>new CredentialMailService().assertReady()).toThrow();
});
it('does not expose SMTP internals when delivery fails',async()=>{
 configured();mocks.sendMail.mockRejectedValue(new Error('upstream internal credential'));
 await expect(new CredentialMailService().send('person@example.invalid','123456','PASSWORD_RESET')).rejects.toThrow('Chưa gửi được email');
});
it('keeps the development code flow without making an SMTP connection',async()=>{
 process.env.NODE_ENV='development';await new CredentialMailService().send('person@example.invalid','123456','EMAIL_VERIFY');expect(mocks.createTransport).not.toHaveBeenCalled();
});
