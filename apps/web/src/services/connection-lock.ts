import { ref } from 'vue';
const key='loca_active_connection';
export const connectionLock=ref(typeof sessionStorage!=='undefined'?sessionStorage.getItem(key)||'':'');
export function setConnectionLock(id:string){
  connectionLock.value=id;
  if(typeof sessionStorage!=='undefined'){if(id)sessionStorage.setItem(key,id);else sessionStorage.removeItem(key);}
}
