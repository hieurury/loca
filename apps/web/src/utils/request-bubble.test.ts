import {describe,it,expect} from 'vitest';
import {requestBubbleHtml} from './request-bubble';
describe('Public request bubble',()=>{
 it('shows type and full content as escaped text',()=>{
  const html=requestBubbleHtml('Taxi <script>','Cần xe\n<img src=x onerror=alert(1)>');
  expect(html).toContain('Taxi &lt;script&gt;');expect(html).toContain('Cần xe\n&lt;img');
  expect(html).not.toContain('<script>');expect(html).not.toContain('<img');
 });
});
