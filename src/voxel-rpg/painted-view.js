// Camera backdrop and real-time effects for the non-voxel Blender stages.
export function buildPaintedBackdrop(T, mood) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const palettes = {
    valley: ['#293d69', '#8889a1', '#e1a288', '#f7cca1', '#c9b9a0'],
    arena: ['#3b4d6b', '#7c8791', '#b6a295', '#dbc5a1', '#c1bbb2'],
    forge: ['#263956', '#767789', '#e5aa85', '#f3c49c', '#bc9c83'],
  };
  const sky = g.createLinearGradient(0,0,0,512);
  palettes[mood].forEach((col,i)=>sky.addColorStop([0,.33,.58,.76,1][i],col));
  g.fillStyle=sky; g.fillRect(0,0,512,512);
  for (let i=0;i<28;i++) {
    const x=(i*89+31)%512, y=95+(i*63%240);
    const size=29+i%7*12;
    g.save(); g.translate(x,y); g.scale(2.4,.39);
    const a=g.createRadialGradient(0,0,1,0,0,size);
    a.addColorStop(0,i%3 ? '#ffc0a16a':'#b2aec86b'); a.addColorStop(1,'#eac6bd00');
    g.fillStyle=a; g.fillRect(-size,-size,size*2,size*2); g.restore();
  }
  const tex=new T.CanvasTexture(c); tex.colorSpace=T.SRGBColorSpace;
  const skyPlane=new T.Mesh(new T.PlaneGeometry(145,76),new T.MeshBasicMaterial({
    map:tex,toneMapped:false,fog:false,depthWrite:false,
  }));
  skyPlane.position.set(0,18,-51); skyPlane.renderOrder=-20;
  const pivot=new T.Group(); pivot.add(skyPlane);
  if (mood==='valley') {
    const sun=new T.Mesh(new T.CircleGeometry(2.0,40),new T.MeshBasicMaterial({
      color:0xffd69e,fog:false,toneMapped:false,depthWrite:false,
    }));
    sun.position.set(-8,10,-50); sun.renderOrder=-19; pivot.add(sun);
  }
  return pivot;
}

// A world-space glaze gives stone, vegetation and varnished wood directional brush grain.
// It is deterministic and works on authored Blender vertex colours without extra textures.
export function glazePaintedMesh(mesh) {
  if (!mesh.isMesh || !mesh.material || Array.isArray(mesh.material)) return;
  const mat=mesh.material.clone();
  const prior=mat.onBeforeCompile;
  mat.onBeforeCompile=function(shader, renderer) {
    prior.call(this,shader,renderer);
    shader.vertexShader=shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPigmentPos;')
      .replace('#include <project_vertex>', 'vPigmentPos=(modelMatrix * vec4(transformed,1.0)).xyz;\n#include <project_vertex>');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPigmentPos;
      float brushHash(vec3 q){return fract(sin(dot(q,vec3(27.17,17.91,69.43)))*48137.73);}
      float brushNoise(vec3 q){
        vec3 p=floor(q), f=fract(q); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(brushHash(p),brushHash(p+vec3(1,0,0)),f.x),
          mix(brushHash(p+vec3(0,1,0)),brushHash(p+vec3(1,1,0)),f.x),f.y),
          mix(mix(brushHash(p+vec3(0,0,1)),brushHash(p+vec3(1,0,1)),f.x),
          mix(brushHash(p+vec3(0,1,1)),brushHash(p+vec3(1,1,1)),f.x),f.y),f.z);
      }`).replace('#include <color_fragment>', `#include <color_fragment>
      vec3 stroke=vec3(vPigmentPos.x+vPigmentPos.y*.47,vPigmentPos.y,vPigmentPos.z-vPigmentPos.x*.34);
      float wash=brushNoise(stroke*vec3(7.0,10.1,8.4));
      float grain=brushNoise(stroke*vec3(26.0,39.0,32.0));
      diffuseColor.rgb*=0.83+wash*.24+grain*.11;
      diffuseColor.rgb+=vec3(.022,.010,-.003)*(wash-.37);
      `);
  };
  mat.customProgramCacheKey=()=> 'painted-pigment-v1';
  mesh.material=mat;
}

export function paintedWeapon(T, rawTier) {
  const tier=rawTier||'rusty';
  const g=new T.Group();
  const short=tier==='rusty';
  const length=short?.75:1.14;
  const tint=tier==='rune'?0x94cfe7:tier==='dragon'?0xf5ce72:short?0x9b7462:0xc3d9de;
  const metal=new T.MeshStandardMaterial({color:tint,metalness:.48,roughness:.30});
  const edge=new T.MeshStandardMaterial({color:0xe7e3c8,metalness:.38,roughness:.32});
  const leather=new T.MeshStandardMaterial({color:0x38251f,roughness:.92});
  const brass=new T.MeshStandardMaterial({color:0xac7445,metalness:.57,roughness:.45});
  const swordFace=new T.Shape();
  const w=short?.079:.108;
  swordFace.moveTo(-w,.09); swordFace.lineTo(w,.09); swordFace.lineTo(w*.84,length-.16); swordFace.lineTo(0,length); swordFace.lineTo(-w*.84,length-.16); swordFace.closePath();
  const blade=new T.Mesh(new T.ExtrudeGeometry(swordFace,{depth:.029,bevelEnabled:true,bevelSegments:1,bevelSize:.012,bevelThickness:.009}),[metal,edge]);
  blade.castShadow=true; g.add(blade);
  const grip=new T.Mesh(new T.CylinderGeometry(.035,.043,.235,10),leather); grip.position.y=-.045; g.add(grip);
  const guard=new T.Mesh(new T.CapsuleGeometry(.028,.22,4,12),brass); guard.position.y=.08; guard.rotation.z=Math.PI/2; g.add(guard);
  const pommel=new T.Mesh(new T.SphereGeometry(.046,12,8),brass); pommel.position.y=-.177; g.add(pommel);
  return g;
}

export function emberMotes(T, mode) {
  const g=new T.BufferGeometry();
  const pts=[];
  for(let i=0;i<46;i++) {
    pts.push(Math.sin(i*12.98)*6, .3+(i%9)*.35, Math.cos(i*14.3)*6);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  const mat=new T.PointsMaterial({color:mode==='valley'?0xfdd49f:0xffaf51,size:.065,opacity:.61,transparent:true,depthWrite:false});
  return new T.Points(g,mat);
}
