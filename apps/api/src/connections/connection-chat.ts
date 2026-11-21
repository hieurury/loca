import type {Session} from './connection.domain.js';
export function chatOpen(s:Pick<Session,'kind'|'status'|'details'>):boolean {
 return ['ACCEPTED','PICKED_UP'].includes(s.status);
}
export function visibleConnectionEvents(s:Session,actor:string,admin:boolean,events:any[]):any[]{
 return events.filter(e=>(admin||e.type!=='message'||chatOpen(s))&&(admin||s.customerId===actor||!['offer','withdrawOffer'].includes(e.type)||e.actorId===actor));
}
