'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
test('rejected bridge styles are isolated from current lab and production save keys',()=>{
 const current=fs.readFileSync('gemini-feel-lab.html','utf8');const trial=fs.readFileSync('bridge-comparison-lab.html','utf8');
 assert.doesNotMatch(current,/hd2d-bridge-(vista|reprise|depth)/);assert.match(trial,/hd2d-bridge-reprise/);
 assert.match(trial,/actionKey = 'crownless-bridge-comparison:' \+ actionSave\.key/);assert.doesNotMatch(current,/crownless-bridge-comparison:/);
});
