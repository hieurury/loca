import {io} from 'socket.io-client';
/** Payloads invalidate authorized HTTP reads; they never carry chat contents. */
export function subscribeConnectionUpdates(token:string,onChanged:()=>void,onDisconnected?:()=>void){
 const socket=io(`${import.meta.env.VITE_API_BASE_URL||'http://localhost:3000'}/service-connections`,{auth:{token}});
 socket.on('connect',onChanged);socket.on('service-connections:changed',onChanged);socket.on('disconnect',()=>onDisconnected?.());socket.on('connect_error',()=>onDisconnected?.());
 return ()=>socket.disconnect();
}
