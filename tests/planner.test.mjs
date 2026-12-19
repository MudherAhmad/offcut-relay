import test from 'node:test';
import assert from 'node:assert/strict';
import { planComparison } from '../planner.mjs';
const sheet = { length: 1200, width: 800 };
const part = (length, width, quantity=1) => ({length,width,quantity});
const plan = (offcuts, parts, kerf=0, fresh=sheet) => planComparison({offcuts, parts, kerf, sheet:fresh});

test('reserves kerf at exact fit', () => {
  const p=plan([part(304,204)],[part(300,200)],4).reuseFirst.offcutBoards[0].placements[0];
  assert.deepEqual([p.slotLength,p.slotWidth],[304,204]);
});
test('rejects one millimetre short', () => {
  const p=plan([part(303,204)],[part(300,200)],4).reuseFirst;
  assert.deepEqual([p.offcutPartCount,p.newSheetCount],[0,1]);
});
test('records 90 degree rotation', () => {
  const p=plan([part(500,310)],[part(300,490)],3).reuseFirst.offcutBoards[0].placements[0];
  assert.deepEqual([p.rotated,p.length],[true,490]);
});
test('reserved slots are disjoint and in-bounds', () => {
  const p=plan([part(500,300)],[part(240,140,2)],3).reuseFirst.offcutBoards[0].placements;
  assert.equal(p.length,2);
  const [a,b]=p;
  assert.ok(a.x+a.slotLength<=b.x || b.x+b.slotLength<=a.x || a.y+a.slotWidth<=b.y || b.y+b.slotWidth<=a.y);
  for(const item of p) assert.ok(item.x>=0 && item.y>=0 && item.x+item.slotLength<=500 && item.y+item.slotWidth<=300);
});
test('uses fresh stock only for the remainder', () => {
  const p=plan([part(500,300)],[part(240,140,2),part(600,400)],3);
  assert.deepEqual([p.totalParts,p.reuseFirst.offcutPartCount,p.baseline.offcutPartCount,p.reuseFirst.newSheetCount,p.baseline.newSheetCount,p.reuseFirst.uncovered.length],[3,2,0,1,1,0]);
});
test('reports a part that fits no stock', () => {
  const p=plan([part(100,100)],[part(1300,900)],2);
  assert.deepEqual([p.reuseFirst.uncovered.length,p.baseline.uncovered.length],[1,1]);
});
test('rejects invalid dimensions', () => assert.throws(()=>plan([],[part(0,10)],-1),/positive length and width/));
test('default preset covers every part using leftovers only', () => {
  const p=plan([part(1200,600),part(900,500),part(600,400,2),part(500,400)],[part(1100,500),part(800,450),part(500,350,2),part(400,300)],3,{length:2440,width:1220});
  assert.deepEqual([p.reuseFirst.offcutPartCount,p.reuseFirst.newSheetCount,p.baseline.newSheetCount,p.sheetsAvoided],[5,0,1,1]);
});
test('suppresses claims when both plans are incomplete', () => {
  const p=plan([part(100,100)],[part(100,100),part(1300,900)]);
  assert.deepEqual([p.reuseFirst.newSheetCount,p.baseline.newSheetCount,p.reuseFirst.uncovered.length,p.baseline.uncovered.length,p.comparable,p.sheetsAvoided],[0,1,1,1,false,null]);
});
test('complete offcuts plan and incomplete baseline cannot be compared', () => {
  const p=plan([part(1300,900)],[part(1300,900)]);
  assert.deepEqual([p.reuseFirst.uncovered.length,p.baseline.uncovered.length,p.sheetsAvoided],[0,1,null]);
});
