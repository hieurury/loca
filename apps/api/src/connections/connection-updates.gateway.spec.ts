import {describe,it,expect,vi,afterEach} from 'vitest';
import {ConnectionUpdatesGateway} from './connection-updates.gateway.js';
afterEach(()=>vi.useRealTimers());
describe('private connection invalidation socket',()=>{
 it('validates credentials and joins only the authenticated session room until token expiry',async()=>{
  vi.useFakeTimers();const jwt={verifyAsync:vi.fn().mockResolvedValue({sub:'user',exp:Math.floor(Date.now()/1000)+10})},auth={validate:vi.fn().mockResolvedValue({id:'user',sessionId:'active'})};
  const gateway=new ConnectionUpdatesGateway(jwt as any,auth as any,{} as any),socket={handshake:{auth:{token:'fixture',room:'other-user'}},join:vi.fn(),on:vi.fn(),disconnect:vi.fn()};
  await gateway.handleConnection(socket as any);expect(socket.join).toHaveBeenCalledExactlyOnceWith('session:active');expect(auth.validate).toHaveBeenCalled();await vi.advanceTimersByTimeAsync(10001);expect(socket.disconnect).toHaveBeenCalledWith(true);
 });
 it('rejects revoked or invalid credentials without a room subscription',async()=>{
  const gateway=new ConnectionUpdatesGateway({verifyAsync:vi.fn().mockResolvedValue({sub:'u',exp:1})} as any,{validate:vi.fn().mockRejectedValue(Error())} as any,{} as any),socket={handshake:{auth:{token:'bad'}},join:vi.fn(),on:vi.fn(),disconnect:vi.fn()};await gateway.handleConnection(socket as any);expect(socket.join).not.toHaveBeenCalled();expect(socket.disconnect).toHaveBeenCalledWith(true);
 });
 it('sends only invalidation metadata to the two participants, never message contents',async()=>{
  const db={query:vi.fn().mockResolvedValue([{id:'customer-session'},{id:'provider-session'}])},gateway=new ConnectionUpdatesGateway({} as any,{} as any,db as any),emit=vi.fn(),to=vi.fn().mockReturnValue({emit});gateway.server={to} as any;await gateway.changed('session');expect(to).toHaveBeenCalledExactlyOnceWith(['session:customer-session','session:provider-session']);expect(emit).toHaveBeenCalledExactlyOnceWith('service-connections:changed',{sessionId:'session'});
 });
});
