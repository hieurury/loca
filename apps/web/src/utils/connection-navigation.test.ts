import {describe,it,expect} from 'vitest';
import {bearingBetween,distanceBetween,pointAlongRoute,routeLength,plainInstruction} from './connection-navigation';
describe('Connection navigation geometry',()=>{
 it('moves along all legs instead of jumping directly between endpoints',()=>{
  const points:[number,number][]=[[105,10],[105.001,10],[105.001,10.001]];
  const first=distanceBetween(points[0]!,points[1]!);
  const mid=pointAlongRoute(points,first/2)!;
  expect(mid.point[0]).toBeCloseTo(105.0005,5);expect(mid.point[1]).toBe(10);
  expect(mid.remaining).toHaveLength(3);
  const end=pointAlongRoute(points,routeLength(points)+50)!;
  expect(end.arrived).toBe(true);expect(end.point).toEqual(points[2]);
 });
 it('calculates forward headings and handles an absent or zero-length route',()=>{
  expect(bearingBetween([105,10],[105,11])).toBeCloseTo(0,5);
  expect(bearingBetween([105,10],[106,10])).toBeGreaterThan(80);
  expect(pointAlongRoute([],10)).toBeNull();
  expect(pointAlongRoute([[105,10],[105,10]],10)?.arrived).toBe(true);
 });
 it('treats instruction markup as plain text',()=>{
  expect(plainInstruction('Rẽ <b>phải</b> vào A &amp; B')).toBe('Rẽ phải vào A & B');
  expect(plainInstruction(null)).toBe('');
 });
});
