import {test} from 'node:test';
import assert from 'node:assert/strict';
import {distanceKm,quintalPrice,landedEstimate,gradeKey,usdTonne} from '../src/domain/sugarGeo.ts';
test('geographic distance is straight line and bounded',()=>{
 assert.equal(distanceKm({latitude:18,longitude:74},{latitude:18,longitude:74}),0);
 assert.ok(Math.abs(distanceKm({latitude:0,longitude:0},{latitude:0,longitude:1})-111.195)<.01);
 assert.equal(distanceKm({latitude:100,longitude:0},{latitude:0,longitude:0}),Infinity);
});
test('unit conversion and estimated freight per quintal',()=>{
 assert.equal(quintalPrice(55,'kg'),5500);assert.equal(quintalPrice(55000,'tonne'),5500);assert.equal(quintalPrice(2750,'50kg'),5500);assert.equal(quintalPrice(10,'unknown'),null);
 assert.equal(landedEstimate(5500,100,1.2,3,10),5546);
 assert.equal(landedEstimate(5500,100,.8,3,10),null);
 assert.equal(gradeKey('M/30'),'M30');assert.ok(Math.abs(usdTonne(18.24,'US-cent/lb')-402.123)<.01);
});
