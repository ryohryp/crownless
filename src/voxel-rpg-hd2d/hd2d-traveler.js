// A genuine 2D, alpha-cutout, frame-animated actor inside the 3D depth buffer.
export const FRAME = Object.freeze({ width:48,height:64, columns:4, rows:4, footX:24, footY:59 });
export const FACE = Object.freeze({ down:0,left:1,right:2,up:3 });
export function facingRow(dx, dy, previous=FACE.up) {
  if (Math.hypot(dx,dy)<.0008) return previous;
  return Math.abs(dx)>Math.abs(dy)*1.10 ? (dx<0?FACE.left:FACE.right) : (dy<0?FACE.down:FACE.up);
}
export function walkFrame(distance, walking, strike=false) {
  if(strike) return 3;
  if(!walking) return 0;
  return [1,2,3,2][Math.floor(distance/.17)%4];
}
export async function loadHd2dTraveler(T, url) {
  const atlas = await new T.TextureLoader().loadAsync(url);
  const {width,height,columns,rows,footX,footY}=FRAME;
  if(atlas.image.width!==width*columns || atlas.image.height!==height*rows) {
    atlas.dispose();
    throw new Error('HD-2D traveler atlas has incorrect dimensions');
  }
  atlas.magFilter=T.NearestFilter;
  atlas.minFilter=T.NearestFilter;
  atlas.generateMipmaps=false;
  atlas.colorSpace=T.SRGBColorSpace;
  atlas.repeat.set(1/columns,1/rows);
  const size=2.27;
  const plane = new T.PlaneGeometry(size*width/height,size);
  // Pixel 58 is the last opaque row; align its lower edge (59) to the foot origin.
  plane.translate(size*(.5-footX/width)*width/height,size*(footY/height-.5),0);
  const pigment=new T.MeshBasicMaterial({
    map:atlas, color:0xffffff, alphaTest:.55, depthWrite:true, depthTest:true,
    transparent:false, side:T.DoubleSide, toneMapped:false, fog:true,
  });
  const sprite=new T.Mesh(plane,pigment);
  const shadow=new T.Mesh(new T.PlaneGeometry(1.17,.84), new T.ShaderMaterial({
    transparent:true,depthWrite:false, uniforms:{ tint:{value:new T.Color(0x241a34)} },
    vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:'uniform vec3 tint;varying vec2 vUv;void main(){vec2 d=(vUv-0.5)*2.0; float a=0.51*(1.0-smoothstep(.05,.99,length(d)));gl_FragColor=vec4(tint,a);}',
  }));
  shadow.rotation.x=-Math.PI/2;
  shadow.renderOrder=1;
  const last=new T.Vector3(), now=new T.Vector3(), old=new T.Vector3(), dir=new T.Vector3();
  const look=new T.Vector3(), forward=new T.Vector3();
  let row=FACE.up, distance=0, ready=false, column=0, sceneName='';
  const applyFrame=(x,y)=>{ atlas.offset.set(x/columns,(rows-y-1)/rows); };
  const colors={overlook:0xffe9d5,battle:0xe4e8ff,town:0xffd0a5};
  applyFrame(column,row);
  return { sprite,shadow,
    update(p,camera,scene,dt,strike=false){
      let walking=false;
      if(!ready || sceneName!==scene) {
        last.copy(p); distance=0; row=scene==='battle'?FACE.right:FACE.up;
        sceneName=scene; ready=true;
        pigment.color.setHex(colors[scene]||0xffffff);
      } else {
        dir.copy(p).sub(last);
        const step=Math.hypot(dir.x,dir.z);
        walking=step>.00025 && step < 1.5 && dt>0;
        if(walking) {
          distance+=step;
          now.copy(p).project(camera); old.copy(last).project(camera);
          row=facingRow((now.x-old.x)*camera.aspect,now.y-old.y,row);
        }
        last.copy(p);
      }
      column=walkFrame(distance,walking,strike);
      applyFrame(column,row);
      sprite.position.copy(p);
      sprite.position.y+=.07;
      // A cylindrical billboard: completely upright in the scene, always readable from this camera.
      look.set(camera.position.x,p.y+.07,camera.position.z);
      sprite.lookAt(look);
      if(strike) {
        forward.set(1,0,-.25).normalize();
        sprite.position.addScaledVector(forward,.11);
      }
      shadow.position.copy(p);
      shadow.position.y+=.065;
    },
    read(){ return {row,column,walking:column!==0,depthTest:pigment.depthTest,depthWrite:pigment.depthWrite,alphaCutoff:pigment.alphaTest,
      position:sprite.position.toArray().map(n=>+n.toFixed(3))}; },
  };
}

// Low, narrow bands reflect the sunset; opaque geometry still hides them.
export function addHd2dRiver(T) {
  const count=118, verts=[], phase=[];
  for(let i=0;i<count;i++) {
    const r=n=>{const q=Math.sin(i*38.71+n*6.14)*14709.19;return q-Math.floor(q); };
    const x=5.9+r(1)*7.2, z=-24+r(2)*32, wid=.08+r(3)*.43, dep=.055+r(4)*.16;
    verts.push(x-wid,-4.093,z-dep,x+wid,-4.093,z-dep,x+wid,-4.093,z+dep,
               x-wid,-4.093,z-dep,x+wid,-4.093,z+dep,x-wid,-4.093,z+dep);
    for(let j=0;j<6;j++)phase.push(r(5)*7);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('glint',new T.Float32BufferAttribute(phase,1));
  return new T.Mesh(geo,new T.ShaderMaterial({
    side:T.DoubleSide, transparent:true,depthWrite:false,
    uniforms:{time:{value:0}, color:{value:new T.Color(0xc9936b)}},
    vertexShader:`attribute float glint; varying float g; void main(){g=glint; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform float time;uniform vec3 color;varying float g;void main(){ float pulse=.11+.24*pow(.5+.5*sin(time*1.2+g),1.8);gl_FragColor=vec4(color,pulse); }`,
  }));
}
