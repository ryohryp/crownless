// Small dependency-free, loopback-only server. Only playable-slice files are served.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const isAllowed = name => !name.includes('..') && (
  ['index.html','expedition.html','trace-proto.html','architecture-lab.html','architecture-lab.js','gemini-feel-lab.html','bridge-comparison-lab.html','hero-art-review.html','vendor/three.module.min.js','vendor/GLTFLoader.js','vendor/BufferGeometryUtils.js'].includes(name) ||
  name === 'ruin-run.html' || name === 'painted-run.html' ||
  (name.startsWith('src/voxel-rpg-painted/') && name.endsWith('.js') && name.slice('src/voxel-rpg-painted/'.length).indexOf('/') === -1) ||
  (name.startsWith('src/voxel-rpg-ruin/') && name.endsWith('.js') && name.slice('src/voxel-rpg-ruin/'.length).indexOf('/') === -1) ||
  (name.endsWith('.css') && !name.includes('/')) ||
  (name.startsWith('src/') && name.endsWith('.js') && name.indexOf('/', 4) === -1) ||
  (name.startsWith('src/voxel-rpg/') && name.endsWith('.js') && name.indexOf('/', 14) === -1) ||
  (name.startsWith('assets/models/') && name.endsWith('.glb') && name.indexOf('/', 14) === -1) ||
  ['docs/assets/candidates/forest-hd2d-v0.2.png','docs/assets/candidates/forest-objects-v1.png',
   'docs/assets/candidates/hero-still-v1/hero-review.png',
   'docs/assets/player-unarmed-approved-pixel-anchor-v1.png',
   'docs/assets/candidates/hero-walk-v1/walk.png',
   'assets/action-forest/terrain.png','assets/action-forest/objects.png',
   'assets/action-forest/hero-idle.png','assets/action-forest/hero-walk.png',
   'assets/action-forest/hero-red-scarf-atlas.png',
   'assets/action-forest/bridge-hd2d-candidate-v1.webp',
   'assets/action-forest/vista-castle.svg',
   'assets/action-forest/vista-canyon.svg',
   'assets/action-forest/vista-canopy.svg'].includes(name) ||
  (name.startsWith('assets/castle-bridge/') && name.endsWith('.png') && name.indexOf('/', 21) === -1) ||
  (name.startsWith('assets/') && name.endsWith('.svg') && name.indexOf('/', 7) === -1)
);
const types = {'.png':'image/png','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp'};
const server = http.createServer((req,res) => {
  const name = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html';
  if (!['GET','HEAD'].includes(req.method) || !isAllowed(name)) { res.writeHead(404); res.end('Not found'); return; }
  fs.readFile(path.join(__dirname,'..',name),(error,data) => {
    if(error) {res.writeHead(500);res.end('Unable to read game file');return;}
    res.writeHead(200,{'Content-Type':types[path.extname(name)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
    res.end(req.method === 'HEAD' ? undefined : data);
  });
});
server.on('error',error => { console.error(`Cannot start Crownless: ${error.message}`); process.exitCode=1; });
server.listen(Number(process.env.PORT || 4173),'127.0.0.1',() => console.log(`Crownless playable slice: http://localhost:${server.address().port}`));
