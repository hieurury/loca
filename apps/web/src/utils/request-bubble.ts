import {escapeHtml} from './html';

export function requestBubbleHtml(type:string,content:string):string {
 return `<strong>${escapeHtml(type)}</strong><p>${escapeHtml(content)}</p>`;
}
