import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {h} from 'vue'
import {renderer,node,all,text,flush} from './helpers/renderer'
const api=vi.hoisted(()=>({verifyEmail:vi.fn(),resendVerification:vi.fn(),forgotPassword:vi.fn(),resetPassword:vi.fn()}))
vi.mock('../src/services/auth.service',()=>({authApiService:api}))
import Recovery from '../src/ui/components/CredentialRecoveryForm.vue'
let app:ReturnType<typeof renderer.createApp>
beforeEach(()=>{Object.values(api).forEach(fn=>fn.mockReset());vi.stubGlobal('Document',class {});vi.stubGlobal('ShadowRoot',class {});vi.stubGlobal('document',{activeElement:null})})
afterEach(()=>{app?.unmount();vi.unstubAllGlobals()})
async function mount(mode:'verify'|'recover'){
 const root=node('root'),done=vi.fn();app=renderer.createApp({render:()=>h(Recovery,{mode,initialEmail:'isolated@example.invalid',onDone:done})});app.mount(root);await flush();return {root,done}
}
const inputs=(root:any)=>all(root).filter(n=>n.type==='input')
const submit=async(root:any)=>{all(root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush()}
it('verifies the submitted email/code and emits completion only after server success',async()=>{
 const {root,done}=await mount('verify');inputs(root)[1]!.props['onUpdate:modelValue']('123456');api.verifyEmail.mockResolvedValue({success:true})
 await submit(root);expect(api.verifyEmail).toHaveBeenCalledWith({email:'isolated@example.invalid',code:'123456'});expect(done).toHaveBeenCalledOnce()
})
it('requests reset code, blocks mismatched passwords and displays server errors',async()=>{
 const {root,done}=await mount('recover');api.forgotPassword.mockResolvedValue({message:'Đã nhận yêu cầu'})
 await submit(root);expect(api.forgotPassword).toHaveBeenCalledWith({email:'isolated@example.invalid'})
 inputs(root)[1]!.props['onUpdate:modelValue']('123456');inputs(root)[2]!.props['onUpdate:modelValue']('new-password');inputs(root)[3]!.props['onUpdate:modelValue']('mismatch')
 await submit(root);expect(api.resetPassword).not.toHaveBeenCalled();expect(text(root)).toContain('không trùng khớp')
 inputs(root)[3]!.props['onUpdate:modelValue']('new-password');api.resetPassword.mockRejectedValueOnce(new Error('Mã đã hết hạn'))
 await submit(root);expect(text(root)).toContain('Mã đã hết hạn');expect(done).not.toHaveBeenCalled()
 api.resetPassword.mockResolvedValue({success:true});await submit(root);expect(done).toHaveBeenCalledOnce()
})
it('resending validates email independently of the unfinished reset fields',async()=>{
 const {root}=await mount('verify')
 const button=all(root).find(n=>n.type==='button'&&text(n)==='Gửi lại mã')!
 api.resendVerification.mockResolvedValue({message:'Đã tiếp nhận yêu cầu'})
 await button.props.onClick();await flush()
 expect(api.resendVerification).toHaveBeenCalledWith({email:'isolated@example.invalid'})
 expect(text(root)).toContain('Đã tiếp nhận yêu cầu')
 all(root).find(n=>n.type==='button'&&text(n)==='Đổi email')!.props.onClick();await flush()
 expect(inputs(root)).toHaveLength(1)
 inputs(root)[0]!.props['onUpdate:modelValue']('invalid')
 await submit(root)
 expect(api.resendVerification).toHaveBeenCalledTimes(1)
 expect(text(root)).toContain('email hợp lệ')
})
it('changing the recovery address clears the old code and requires another request',async()=>{
 const {root,done}=await mount('recover');api.forgotPassword.mockResolvedValue({message:'Đã tiếp nhận yêu cầu'})
 await submit(root)
 expect(inputs(root)[0]!.props.readonly).toBe(true)
 inputs(root)[1]!.props['onUpdate:modelValue']('123456')
 inputs(root)[2]!.props['onUpdate:modelValue']('new-password')
 all(root).find(n=>n.type==='button'&&text(n)==='Đổi email')!.props.onClick();await flush()
 expect(inputs(root)).toHaveLength(1)
 expect(inputs(root)[0]!.props.readonly).toBe(false)
 inputs(root)[0]!.props['onUpdate:modelValue']('other@example.invalid')
 await submit(root)
 expect(api.forgotPassword).toHaveBeenLastCalledWith({email:'other@example.invalid'})
 expect(api.resetPassword).not.toHaveBeenCalled()
 expect(done).not.toHaveBeenCalled()
})
it('supports two-step email verification when entered before sending a code, then verifies on step 2', async () => {
  const root = node('root'), done = vi.fn()
  app = renderer.createApp({
    render: () => h(Recovery, { mode: 'verify', initialEmail: 'pending@example.invalid', autoRequested: false, onDone: done }),
  })
  app.mount(root)
  await flush()

  // Step 1: only email input is shown
  expect(inputs(root)).toHaveLength(1)
  expect(text(root)).toContain('Bước 1/2')
  expect(text(root)).toContain('Gửi mã xác thực')

  api.resendVerification.mockResolvedValue({ message: 'Đã gửi mã xác thực tới hộp thư' })
  await submit(root)
  expect(api.resendVerification).toHaveBeenCalledWith({ email: 'pending@example.invalid' })

  // Step 2: OTP input appears and email becomes readonly
  expect(inputs(root)).toHaveLength(2)
  expect(inputs(root)[0]!.props.readonly).toBe(true)
  expect(text(root)).toContain('Bước 2/2')

  inputs(root)[1]!.props['onUpdate:modelValue']('654321')
  api.verifyEmail.mockResolvedValue({ success: true })
  await submit(root)
  expect(api.verifyEmail).toHaveBeenCalledWith({ email: 'pending@example.invalid', code: '654321' })
  expect(done).toHaveBeenCalledWith('pending@example.invalid')
})

it('keeps the request step and offers retry after a mail configuration error',async()=>{
 const {root}=await mount('recover');api.forgotPassword.mockRejectedValue(new Error('Tạm thời chưa thể gửi email'))
 await submit(root)
 expect(inputs(root)).toHaveLength(1)
 expect(text(root)).toContain('Tạm thời chưa thể gửi email')
 api.forgotPassword.mockResolvedValue({message:'Đã tiếp nhận yêu cầu'})
 await submit(root)
 expect(inputs(root)).toHaveLength(4)
})
