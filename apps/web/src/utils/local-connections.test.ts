import {describe,it,expect} from 'vitest';
import {parsePoint,localDate,connectionTitle,type LocalConnection} from '../../../../packages/connections/src/model';
describe('local connection display contract',()=>{
 it('does not turn an empty selected location into Gulf of Guinea',()=>{expect(()=>parsePoint('','')).toThrow();expect(()=>parsePoint('91','105')).toThrow();expect(parsePoint('10.03','105.77')).toEqual({lat:10.03,lng:105.77});});
 it('keeps requested quantity distinct from inventory and handles redacted collection',()=>{expect(connectionTitle({kind:'PREORDER',details:{items:[{name:'Bánh flan',quantity:2}]}} as LocalConnection)).toBe('2 × Bánh flan');expect(connectionTitle({kind:'COLLECTION',details:{}} as LocalConnection)).toBe('Lấy và giao hộ');});
 it('does not invent missing timestamps',()=>{expect(localDate(undefined)).toBe('—');expect(localDate('bad')).toBe('—');});
});
