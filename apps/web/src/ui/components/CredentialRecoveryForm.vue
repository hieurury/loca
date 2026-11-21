<script setup lang="ts">
import { ref } from 'vue'
import { authApiService } from '../../services/auth.service'
const props=defineProps<{mode:'verify'|'recover';initialEmail?:string;initialNotice?:string}>()
const emit=defineEmits<{done:[email:string];back:[]}>()
const email=ref(props.initialEmail??''),code=ref(''),password=ref(''),confirm=ref('')
const requested=ref(props.mode==='verify'&&!!props.initialEmail),busy=ref(false),error=ref(''),notice=ref(props.initialNotice??'')
function validEmail(){
 if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()))return true
 error.value='Nhập địa chỉ email hợp lệ.';return false
}
function changeEmail(){
 requested.value=false;code.value='';password.value='';confirm.value='';error.value='';notice.value=''
}
async function send(){
 if(busy.value)return
 error.value=''
 if(!validEmail())return
 busy.value=true;error.value='';notice.value=''
 try{
  const result=props.mode==='verify'?await authApiService.resendVerification({email:email.value.trim()}):await authApiService.forgotPassword({email:email.value.trim()})
  requested.value=true;code.value='';notice.value=result.message
 }catch(e){error.value=e instanceof Error?e.message:'Chưa gửi được mã. Vui lòng thử lại.'}
 finally{busy.value=false}
}
async function submit(){
 if(props.mode==='recover'&&!requested.value){await send();return}
 if(busy.value)return
 error.value='';notice.value=''
 if(!validEmail())return
 if(!/^[0-9]{6}$/.test(code.value.trim())){error.value='Nhập mã gồm đúng 6 chữ số.';return}
 if(props.mode==='recover'&&password.value.length<6){error.value='Mật khẩu cần ít nhất 6 ký tự.';return}
 if(props.mode==='recover'&&password.value!==confirm.value){error.value='Mật khẩu xác nhận không trùng khớp.';return}
 busy.value=true
 try{
  if(props.mode==='verify')await authApiService.verifyEmail({email:email.value.trim(),code:code.value.trim()})
  else await authApiService.resetPassword({email:email.value.trim(),code:code.value.trim(),newPassword:password.value})
  code.value='';password.value='';confirm.value='';emit('done',email.value.trim())
 }catch(e){error.value=e instanceof Error?e.message:'Chưa xử lý được yêu cầu. Vui lòng thử lại.'}
 finally{busy.value=false}
}
</script>
<template>
 <form class="credential-form" @submit.prevent="submit">
  <p>{{mode==='verify'?'Nhập mã trong email để kích hoạt tài khoản.':'Nhận mã qua email để đặt mật khẩu mới.'}}</p>
  <div v-if="error" class="credential-error" role="alert">{{error}}</div><p v-if="notice" role="status">{{notice}}</p>
  <label>Email<input v-model="email" type="email" autocomplete="email" maxlength="255" required :readonly="requested" :disabled="busy"/></label>
  <button v-if="requested" type="button" :disabled="busy" @click="changeEmail">Đổi email</button>
  <template v-if="mode==='verify'||requested">
   <label>Mã xác thực<input v-model="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required :disabled="busy"/></label>
   <p>{{mode==='verify'?'Mã có hiệu lực 24 giờ. Gửi lại mã sẽ thay thế mã cũ.':'Mã có hiệu lực 15 phút. Gửi lại mã sẽ thay thế mã cũ.'}}</p>
   <template v-if="mode==='recover'">
    <label>Mật khẩu mới<input v-model="password" type="password" minlength="6" autocomplete="new-password" required :disabled="busy"/></label>
    <label>Xác nhận mật khẩu mới<input v-model="confirm" type="password" minlength="6" autocomplete="new-password" required :disabled="busy"/></label>
   </template>
  </template>
  <button class="credential-submit" type="submit" :disabled="busy">{{busy?'Đang xử lý…':mode==='verify'?'Xác thực email':requested?'Đặt mật khẩu mới':'Gửi mã khôi phục'}}</button>
  <button v-if="mode==='verify'||requested" type="button" :disabled="busy" @click="send">Gửi lại mã</button>
  <button type="button" :disabled="busy" @click="emit('back')">Quay lại đăng nhập</button>
 </form>
</template>
<style scoped>
.credential-form{display:flex;flex-direction:column;gap:16px}.credential-form p{margin:0;color:var(--text-muted);font-size:14px;line-height:1.6}.credential-form label{display:flex;flex-direction:column;gap:8px;font-size:14px;font-weight:500}.credential-form input{height:46px;width:100%;padding:10px 12px;border:1px solid var(--border-subtle);border-radius:8px;background:var(--bg-surface);color:var(--text-main);font:inherit}.credential-form button{min-height:44px;border:1px solid var(--border-subtle);border-radius:8px;background:var(--bg-surface);color:var(--text-main);padding:10px 16px;font:inherit;cursor:pointer}.credential-form .credential-submit{background:var(--color-primary);color:white;border:0;font-weight:600}.credential-error{color:var(--color-error,#b42318);font-size:14px}.credential-form :focus-visible{outline:2px solid var(--color-primary);outline-offset:3px}.credential-form button:disabled{cursor:default}
</style>
