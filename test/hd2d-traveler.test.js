import test from 'node:test';
import assert from 'node:assert/strict';
import { FACE, FRAME, facingRow, walkFrame } from '../src/voxel-rpg-hd2d/hd2d-traveler.js';

test('HD-2D traveller keeps four cardinal silhouettes and avoids idle jitter',()=>{
  assert.equal(facingRow(0,.1), FACE.up);
  assert.equal(facingRow(0,-.1), FACE.down);
  assert.equal(facingRow(.1,.02), FACE.right);
  assert.equal(facingRow(-.1,.02), FACE.left);
  assert.equal(facingRow(.00001,.00002,FACE.left), FACE.left);
  assert.deepEqual([.02,.19,.37,.58,.73].map(x=>walkFrame(x,true)),[1,2,3,2,1]);
  assert.equal(walkFrame(.55,false),0);
  assert.deepEqual([FRAME.width*FRAME.columns,FRAME.height*FRAME.rows],[192,256]);
});
