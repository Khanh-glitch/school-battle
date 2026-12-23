import * as THREE from 'three';
import { G, GLSL_COMMON } from './glsl';

/** Mỗi nhân vật mang một nguồn sáng riêng (cách làm của Guilty Gear Xrd). */
export interface CharUniforms {
  uL: { value: THREE.Vector3 };
  uRimDir: { value: THREE.Vector3 };
  uRimCol: { value: THREE.Vector3 };
  uRim: { value: number };
  uFlash: { value: THREE.Vector4 };
  /** 1 = normal chỉnh tay (proxy cầu), 0 = normal thô từ lưới */
  uNrm: { value: number };
  uShOff: { value: THREE.Vector2 };
  /** Kéo cả nhân vật vào bóng tối, 0..1 */
  uDark: { value: number };
  /** per-shot lighting tints for cinematics */
  uShadeT: { value: THREE.Vector3 };
  uKeyT: { value: THREE.Vector3 };
  /** 1 = uniform broken: soot and scratches (clothes never open) */
  uScuff: { value: number };
}

export const newCharUniforms = (): CharUniforms => ({
  uL: { value: new THREE.Vector3(-0.5, 0.6, 0.6).normalize() },
  uRimDir: { value: new THREE.Vector3(-1, 0.3, -0.2).normalize() },
  uRimCol: { value: new THREE.Vector3(1, 0.76, 0.42) },
  uRim: { value: 1 },
  uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
  uNrm: { value: 1 },
  uShOff: { value: new THREE.Vector2(0.01, -0.018) },
  uDark: { value: 0 },
  uShadeT: { value: new THREE.Vector3(1, 1, 1) },
  uKeyT: { value: new THREE.Vector3(1, 1, 1) },
  uScuff: { value: 0 },
});

const CHAR_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
${GLSL_COMMON}
attribute float aOcc; attribute float aDye; varying float vDye;
#ifdef FACE
attribute vec3 aRaw; uniform vec3 uFaceC; uniform vec3 uFaceR; uniform float uNrm;
#endif
#ifdef PULL
uniform float uPull;
#endif
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vOcc; varying float vZ; varying vec2 vOrg; varying vec3 vNv;
void main(){
  vUv=uv; vOcc=aOcc; vDye=aDye;
  #include <beginnormal_vertex>
  #ifdef FACE
    objectNormal=normalize(mix(aRaw,normalize((position-uFaceC)/uFaceR),uNrm));
  #endif
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vec4 wp=modelMatrix*vec4(transformed,1.);
  vW=wp.xyz; vN=normalize(mat3(modelMatrix)*objectNormal);
  vec4 mv=viewMatrix*wp; vZ=-mv.z; vNv=normalize(mat3(viewMatrix)*vN);
  gl_Position=projectionMatrix*mv;
  #ifdef PULL
    vec4 q=projectionMatrix*vec4(mv.xyz*(1.-uPull/length(mv.xyz)),1.);
    gl_Position.z=q.z/q.w*gl_Position.w;
  #endif
  vec4 oc=projectionMatrix*viewMatrix*vec4(modelMatrix[3].xyz,1.);
  vOrg=(oc.xy/max(abs(oc.w),.1)*.5+.5)*uRes;
}`;

const CHAR_FRAG = /* glsl */ `
#include <common>
${GLSL_COMMON}
uniform sampler2D map; uniform vec3 uCol; uniform vec3 uSh1; uniform vec3 uSh2; uniform vec3 uLitC; uniform float uThr;
uniform vec3 uShadeT; uniform vec3 uKeyT; uniform float uScuff;
uniform vec4 uDye; uniform vec3 uDyeK; uniform vec3 uL; uniform vec3 uRimDir; uniform vec3 uRimCol; uniform float uRim; uniform vec4 uFlash; uniform float uDark;
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vOcc; varying float vZ; varying vec2 vOrg; varying vec3 vNv; varying float vDye;
layout(location=1) out highp vec4 gAux;
void main(){
  vec4 t=texture2D(map,vUv);
  #ifdef CUT
    if(t.a<.5) discard;
  #endif
  vec3 base=t.rgb*uCol;
  #ifndef FLAT
    if(uDye.a>.5){ float lm=dot(t.rgb,vec3(.3,.59,.11)); base=mix(base,min(uDye.rgb*(uDyeK.x+uDyeK.y*lm),vec3(1.)),1.-smoothstep(uDyeK.z,uDyeK.z+.14,lm)); }
  #endif
  #ifdef SKIN
    base=mix(base,vec3(.15,.17,.27),step(.5,vDye));
  #endif
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 V=normalize(cameraPosition-vW);
  vec2 px=(gl_FragCoord.xy-vOrg)/uRes.y*1080.;
  float ndl=dot(N,uL)-vOcc;
  #ifdef HAIR
    ndl+=(vn(vec2(vUv.x*34.,vUv.y*1.5))-.5)*.34;
  #endif
  float w=fwidth(ndl)*.7+.004;
  float lit=smoothstep(uThr-w,uThr+w,ndl);
  float deep=1.-smoothstep(uThr-.74-w,uThr-.74+w,ndl);
  #ifdef FLAT
    lit=mix(.55,1.,lit); deep=0.;
  #endif
  vec3 c=mix(base*uSh1*uShadeT,min(base*uLitC*uKeyT,vec3(1.)),lit);
  c=mix(c,base*uSh2*uShadeT,deep);
  #ifdef CLOTH
    if(uScuff>0.){
      float n=vn(vUv*26.)*.62+vn(vUv*71.)*.38;
      float scratch=step(.8,vn(vec2(vUv.x*9.+vUv.y*34.,vUv.y*3.)))*step(.5,vn(vUv*9.));
      c=mix(c,c*vec3(.4,.32,.38),smoothstep(.6,.66,n)*uScuff);
      c=mix(c,vec3(.93,.9,.84),scratch*uScuff*.75);
    }
  #endif
  float ht=0.;
  #ifdef HATCHED
    ht=max(hatch(px,.72,7.5,1.15)*(1.-lit)*smoothstep(uThr-.62,uThr-.05,ndl),hatch(px,-.72,7.5,1.05)*deep);
    c=mix(c,c*vec3(.5,.45,.6),ht*uHatch);
  #endif
  float fr=1.-clamp(dot(N,V),0.,1.);
  float rv=fr*smoothstep(-.15,.55,dot(N,uRimDir)); float rw=fwidth(rv)+.008;
  float rim=0.;
  #ifndef FLAT
    #ifdef FACE
      rim=smoothstep(.62-rw,.62+rw,rv)*uRim;
    #else
      rim=smoothstep(.45-rw,.45+rw,rv)*uRim;
    #endif
    c=mix(c,min(base*.6+uRimCol*.78,vec3(1.)),rim*.95);
  #endif
  float sp=0.;
  #ifdef HAIR
    float sv=dot(N,normalize(V+vec3(0.,.62,0.)));
    float zig=vn(vec2(vUv.x*70.,3.))*.05+vn(vec2(vUv.x*19.,8.))*.04;
    sp=smoothstep(.915,.922,sv-zig+.045)*(1.-smoothstep(.985,.99,sv+zig*.6))*(.25+.75*lit);
    c=mix(c,min(base*1.35+vec3(.26,.30,.42),vec3(1.)),sp*mix(.8,.26,smoothstep(.45,.75,dot(base,vec3(.3,.59,.11)))));
  #endif
  #ifndef FLAT
    c=mix(c,c*vec3(.20,.16,.30),uDark*(1.-rim));
  #endif
  // Impact frame: tái dựng khung hình thành mực đen/giấy trắng từ chính lớp bóng 2 tông.
  if(uInk>.5){
    float L=dot(base,vec3(.3,.59,.11));
    float v=lit*step(.36,L);
    float mid=(1.-lit)*step(.42,L);
    v=max(v,mid*(1.-hatch(px,.72,9.,2.6))*(1.-deep));
    v=max(v,max(rim,sp*step(.3,sp)));
    #ifdef FLAT
      v=step(.42,L);
    #endif
    c=vec3(v); if(uInk>1.5) c=1.-c;
  }
  if(uBoard>0.){
    float g=chalkGrain(gl_FragCoord.xy);
    vec3 bc=mix(BOARD*1.06,CHALK,(lit*.42+rim*.3)*g);
    #ifdef FLAT
      bc=mix(BOARD,CHALK,step(.5,dot(base,vec3(.33)))*.7*g);
    #endif
    c=mix(c,bc,uBoard);
  }
  c=mix(c,uFlash.rgb,uFlash.a);
  #ifdef BLEND
    gl_FragColor=vec4(c,t.a); gAux=vec4(0.);
  #else
    gl_FragColor=vec4(c,1.); gAux=vec4(normalize(vNv).xy,vZ,1.);
  #endif
}`;

const HULL_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
${GLSL_COMMON}
uniform float uW; uniform float uBias;
varying vec2 vUv; varying float vZ;
void main(){
  vUv=uv;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vec4 mv=viewMatrix*modelMatrix*vec4(transformed,1.);
  vec3 nv=normalize(mat3(viewMatrix)*mat3(modelMatrix)*objectNormal);
  vec4 clip=projectionMatrix*mv; vZ=-mv.z;
  float px=uW*uLine*(uRes.y/1080.)*clamp(3.6/clip.w,.45,1.9);
  px*=.72+.56*vn(vec2(position.x*7.+position.z*5.,position.y*6.)+floor(uTick*.5)*1.3);
  clip.xy+=nv.xy*px*2./uRes*clip.w;
  vec4 q=projectionMatrix*vec4(mv.xyz*(1.+uBias/length(mv.xyz)),1.);
  clip.z=q.z/q.w*clip.w;
  gl_Position=clip;
}`;

const HULL_FRAG = /* glsl */ `
#include <common>
${GLSL_COMMON}
uniform sampler2D map; uniform vec3 uCol; uniform vec3 uLineC; uniform float uLineMix; uniform vec4 uFlash;
varying vec2 vUv; varying float vZ;
layout(location=1) out highp vec4 gAux;
void main(){
  vec4 t=texture2D(map,vUv);
  #ifdef CUT
    if(t.a<.5) discard;
  #endif
  vec3 c=mix(uLineC,t.rgb*uCol*.24,uLineMix);
  if(uInk>.5) c=uInk>1.5?vec3(1.):vec3(0.);
  c=mix(c,CHALK*chalkGrain(gl_FragCoord.xy),uBoard);
  gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.);
}`;

// Bóng tóc mái đổ lên trán: vẽ lại tóc, xê dịch theo hướng sáng trong không gian camera,
// chỉ được phép chạm vào pixel đã đánh dấu stencil là "mặt".
const HAIRSH_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform vec2 uShOff;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 mv=viewMatrix*modelMatrix*vec4(transformed,1.);
  mv.xy+=uShOff;
  gl_Position=projectionMatrix*mv;
}`;
const HAIRSH_FRAG = /* glsl */ `
uniform vec3 uC; uniform float uInk; uniform float uBoard;
layout(location=1) out highp vec4 gAux;
void main(){ vec3 c=mix(uC,vec3(1.),max(step(.5,uInk),uBoard)); gl_FragColor=vec4(c,1.); gAux=vec4(1.); }`;

const v3 = (a: number[]) => ({ value: new THREE.Vector3(a[0], a[1], a[2]) });

const PAL = {
  SKIN: { sh1: [0.95, 0.71, 0.68], sh2: [0.76, 0.5, 0.55], lit: [1.02, 1, 0.97] },
  CLOTH: { sh1: [0.64, 0.6, 0.84], sh2: [0.43, 0.39, 0.66], lit: [1.14, 1.08, 1.0] },
  HAIR: { sh1: [0.6, 0.53, 0.72], sh2: [0.46, 0.39, 0.58], lit: [1.14, 1.1, 1.06] },
  FLAT: { sh1: [0.88, 0.83, 0.88], sh2: [0.8, 0.75, 0.8], lit: [1, 1, 1] },
};

export type Kind =
  | 'FACE' | 'BODY' | 'TOPS' | 'NECK' | 'BOTTOMS' | 'SHOES' | 'HAIR' | 'HAIRBACK'
  | 'MOUTH' | 'EYEWHITE' | 'IRIS' | 'EYELINE' | 'EYELASH' | 'BROW' | 'HIGHLIGHT';

const FLATS: Kind[] = ['MOUTH', 'EYEWHITE', 'IRIS', 'EYELINE', 'EYELASH', 'BROW', 'HIGHLIGHT'];
const BLENDS: Kind[] = ['EYELINE', 'EYELASH', 'BROW', 'HIGHLIGHT'];
export const HULLED: Kind[] = ['FACE', 'BODY', 'TOPS', 'NECK', 'BOTTOMS', 'SHOES', 'HAIR', 'HAIRBACK'];

export interface ToonOpts {
  map: THREE.Texture;
  col: number[];
  cull: number;
  shared: CharUniforms;
  faceC?: THREE.Vector3;
  faceR?: THREE.Vector3;
  /** nhuộm lại vùng tối của texture gốc, giữ nguyên nếp gấp */
  dye?: number[];
}

export function toonMaterial(kind: Kind, o: ToonOpts) {
  const flat = FLATS.includes(kind);
  const blend = BLENDS.includes(kind);
  const hair = kind === 'HAIR' || kind === 'HAIRBACK';
  const pal = flat ? PAL.FLAT : hair ? PAL.HAIR : kind === 'FACE' || kind === 'BODY' ? PAL.SKIN : PAL.CLOTH;
  const defines: Record<string, string> = {};
  if (kind === 'FACE') defines.FACE = '1';
  if (hair) defines.HAIR = '1';
  if (kind === 'BODY') defines.SKIN = '1';
  if (kind === 'TOPS' || kind === 'BOTTOMS' || kind === 'SHOES' || kind === 'NECK') defines.CLOTH = '1';
  if (flat) defines.FLAT = '1';
  if (blend) defines.BLEND = '1';
  if (!flat && pal !== PAL.SKIN) defines.HATCHED = '1';
  if (kind === 'IRIS' || (!flat && kind !== 'FACE')) defines.CUT = '1';
  const pull = kind === 'BROW' ? 0.05 : kind === 'EYELASH' || kind === 'EYELINE' ? 0.022 : 0;
  if (pull) defines.PULL = '1';
  const m = new THREE.ShaderMaterial({
    name: kind,
    defines,
    vertexShader: CHAR_VERT,
    fragmentShader: CHAR_FRAG,
    uniforms: {
      ...G,
      ...o.shared,
      map: { value: o.map },
      uCol: v3(o.col),
      uDye: { value: new THREE.Vector4(...((o.dye ?? [0, 0, 0]) as [number, number, number]), o.dye ? 1 : 0) },
      uDyeK: v3(hair ? [0.66, 1.5, 3] : [0.6, 1.7, 0.5]),
      uSh1: v3(pal.sh1),
      uSh2: v3(pal.sh2),
      uLitC: v3(pal.lit),
      uThr: { value: kind === 'FACE' ? 0.02 : hair ? 0.06 : 0.08 },
      uPull: { value: pull },
      uFaceC: { value: o.faceC ?? new THREE.Vector3() },
      uFaceR: { value: o.faceR ?? new THREE.Vector3(1, 1, 1) },
    },
    side: o.cull === 0 || blend ? THREE.DoubleSide : THREE.FrontSide,
    transparent: blend,
    depthWrite: !blend,
  });
  if (kind === 'FACE' || (flat && !blend)) {
    m.stencilWrite = true;
    m.stencilRef = 1;
    m.stencilFunc = THREE.AlwaysStencilFunc;
    m.stencilZPass = THREE.ReplaceStencilOp;
  } else if (!blend) {
    // Mọi thứ khác xoá dấu "mặt" để bóng tóc không tràn sang.
    m.stencilWrite = true;
    m.stencilRef = 0;
    m.stencilFunc = THREE.AlwaysStencilFunc;
    m.stencilZPass = THREE.ReplaceStencilOp;
  }
  return m;
}

export function hullMaterial(kind: Kind, o: ToonOpts) {
  const hair = kind === 'HAIR' || kind === 'HAIRBACK';
  const skin = kind === 'FACE' || kind === 'BODY';
  return new THREE.ShaderMaterial({
    name: 'HULL_' + kind,
    defines: kind === 'FACE' ? {} : { CUT: '1' },
    vertexShader: HULL_VERT,
    fragmentShader: HULL_FRAG,
    uniforms: {
      ...G,
      uFlash: o.shared.uFlash,
      map: { value: o.map },
      uCol: v3(o.col),
      uW: { value: kind === 'FACE' ? 1.9 : skin ? 2.3 : hair ? 2.1 : 2.9 },
      uBias: { value: kind === 'FACE' ? 0.02 : hair ? 0.007 : 0.003 },
      uLineC: v3(skin ? [0.24, 0.085, 0.11] : [0.05, 0.034, 0.075]),
      uLineMix: { value: skin ? 0.12 : 0.3 },
    },
    side: THREE.BackSide,
  });
}

export function hairShadowMaterial(shared: CharUniforms) {
  const m = new THREE.ShaderMaterial({
    name: 'HAIR_SHADOW',
    vertexShader: HAIRSH_VERT,
    fragmentShader: HAIRSH_FRAG,
    uniforms: { uShOff: shared.uShOff, uC: v3([0.92, 0.72, 0.72]), uInk: G.uInk, uBoard: G.uBoard },
    blending: THREE.MultiplyBlending,
    premultipliedAlpha: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  m.stencilWrite = true;
  m.stencilRef = 1;
  m.stencilFunc = THREE.EqualStencilFunc;
  m.stencilZPass = THREE.IncrementStencilOp;
  return m;
}

/* ------------------------------------------------------------------ */
/* Môi trường: nền vẽ, hai tông nắng/bóng, bóng đổ sắc cạnh            */
/* ------------------------------------------------------------------ */

const ENV_VERT = /* glsl */ `
#include <common>
${GLSL_COMMON}
#ifdef VCOL
attribute vec3 aCol;
#endif
#ifdef BOB
attribute float aBob;
#endif
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying vec3 vO; varying vec3 vC; varying float vZ; varying vec3 vNv;
void main(){
  vUv=uv; vO=position; vC=vec3(1.);
  #ifdef VCOL
    vC=aCol;
  #endif
  vec4 p=vec4(position,1.); vec3 n=normal;
  #ifdef USE_INSTANCING
    #ifdef BOB
      float k=h11(instanceMatrix[3].x*3.1+instanceMatrix[3].z*7.7);
      float b=sin(uTick*.33+k*40.)*.02*aBob; p.z-=b; p.y-=abs(b)*.5;
    #endif
    p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vC*=instanceColor;
  #endif
  vec4 wp=modelMatrix*p; vW=wp.xyz; vN=normalize(mat3(modelMatrix)*n);
  vec4 mv=viewMatrix*wp; vZ=-mv.z; vNv=normalize(mat3(viewMatrix)*vN);
  gl_Position=projectionMatrix*mv;
}`;

export const SHADOW_GLSL = /* glsl */ `
uniform sampler2D uShadow; uniform mat4 uShadowM;
float sunShadow(vec3 w,vec3 n){
  vec4 s=uShadowM*vec4(w+n*.02,1.); vec3 p=s.xyz*.5+.5;
  if(p.x<0.||p.y<0.||p.x>1.||p.y>1.||p.z>1.) return 1.;
  float a=0.; vec2 e=vec2(1./2048.);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) a+=step(p.z-.0011,texture2D(uShadow,p.xy+vec2(float(i),float(j))*e).r);
  return smoothstep(.3,.7,a/9.);
}`;

const ENV_FRAG = /* glsl */ `
#include <common>
${GLSL_COMMON}
${SHADOW_GLSL}
uniform vec3 uSun; uniform vec3 uEnvLit; uniform vec3 uEnvSh; uniform vec3 uColor; uniform float uPaint;
#ifdef TEX
uniform sampler2D map;
#endif
#ifdef WRITE
uniform sampler2D uText; uniform float uReveal; uniform float uRows;
#endif
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying vec3 vO; varying vec3 vC; varying float vZ; varying vec3 vNv;
layout(location=1) out highp vec4 gAux;
void main(){
  vec3 base=uColor*vC; float a=1.;
  #ifdef TEX
    vec4 t=texture2D(map,vUv); base*=t.rgb; a=t.a; if(a<.4) discard;
  #endif
  #ifdef FADE
    if(uFadeZ>0.&&vZ<uFadeZ&&smoothstep(uFadeZ,uFadeZ-.7,vZ)>dith(gl_FragCoord.xy)*.98) discard;
  #endif
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec2 px=gl_FragCoord.xy/uRes.y*1080.;
  // vệt cọ: biến thiên giá trị theo mảng lớn
  vec3 an=abs(N); vec2 pc=an.y>.6?vW.xz:(an.x>.6?vW.zy:vW.xy);
  float br=vn(pc*vec2(2.1,5.3))*.6+vn(pc*vec2(9.,2.7)+4.)*.4;
  base*=1.+(br-.5)*uPaint;
  #ifdef UNLIT
    vec3 c=base; float lit=1.;
  #else
    float lit=smoothstep(.0,.07,dot(N,uSun))*sunShadow(vW,N)*step(vW.y,uRoom.z-.04);
    float ao=smoothstep(0.,1.1,min(min(uRoom.x-abs(vW.x),uRoom.y-abs(vW.z)),vW.y+.55));
    float win=smoothstep(uRoom.x*.86,-uRoom.x,vW.x);
    #ifdef OUTSIDE
      lit=smoothstep(.0,.07,dot(N,normalize(uSun+vec3(0.,.1,.62)))); ao=1.; win=.7;
    #endif
    vec3 sh=uEnvSh*(.80+.24*win+.10*N.y)*(.74+.26*ao);
    vec3 c=mix(base*sh,min(base*uEnvLit,vec3(1.)),lit);
    float h=hatch(px,.72,9.,.95)*(1.-lit)*(1.-ao)*.5;
    c*=1.-h*uHatch*.26;
  #endif
  #ifdef WRITE
    float col=floor(vUv.x*uRows); float prog=col+1.-vUv.y;
    float tx=texture2D(uText,vUv).r*step(prog,uReveal)*(.72+.28*vn(px*.5));
    float smear=vn(vUv*vec2(14.,3.))*vn(vUv*vec2(5.,9.)+3.);
    c=mix(c,c+vec3(.10,.12,.11),smear); c=mix(c,vec3(.93,.95,.88)*mix(.86,1.05,lit),tx);
  #endif
  if(uInk>.5){ float v=mix(.0,1.,step(.28,dot(c,vec3(.33)))); c=vec3(max(v,.0)); c=mix(c,vec3(1.),.86); if(uInk>1.5) c=1.-c; }
  if(uBoard>0.){
    float sm=vn(px*vec2(.004,.012))*.5+vn(px*vec2(.02,.006)+9.)*.5;
    c=mix(c,BOARD*(.86+.34*sm),uBoard);
  }
  #ifdef PROP
    gl_FragColor=vec4(c,1.); gAux=vec4(normalize(vNv).xy,vZ,1.);
  #else
    gl_FragColor=vec4(c,1.); gAux=vec4(normalize(vNv).xy,vZ,0.);
  #endif
}`;

export interface EnvOpts {
  /** vật thể tiền cảnh: được tính là nhân vật trong mặt nạ MRT */
  prop?: boolean;
  color?: number[];
  map?: THREE.Texture;
  vcol?: boolean;
  bob?: boolean;
  unlit?: boolean;
  /** ngoài trời: bỏ AO phòng và bóng đổ */
  out?: boolean;
  /** tan ra khi chắn máy quay */
  fade?: boolean;
  paint?: number;
  side?: THREE.Side;
  write?: { text: THREE.Texture; reveal: { value: number }; rows: number };
}

export function envMaterial(o: EnvOpts = {}) {
  const defines: Record<string, string> = {};
  if (o.map) defines.TEX = '1';
  if (o.vcol) defines.VCOL = '1';
  if (o.bob) defines.BOB = '1';
  if (o.unlit) defines.UNLIT = '1';
  if (o.out) defines.OUTSIDE = '1';
  if (o.fade) defines.FADE = '1';
  if (o.write) defines.WRITE = '1';
  if (o.prop) defines.PROP = '1';
  return new THREE.ShaderMaterial({
    name: 'ENV',
    defines,
    vertexShader: ENV_VERT,
    fragmentShader: ENV_FRAG,
    uniforms: {
      ...G,
      map: { value: o.map ?? null },
      uColor: v3(o.color ?? [1, 1, 1]),
      uPaint: { value: o.paint ?? 0.1 },
      uText: { value: o.write?.text ?? null },
      uReveal: o.write?.reveal ?? { value: 0 },
      uRows: { value: o.write?.rows ?? 1 },
    },
    side: o.side ?? THREE.FrontSide,
  });
}

const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;

/** Inverted hull cho đạo cụ cứng. */
export function plainHull(width = 2.6, line: number[] = [0.05, 0.034, 0.075]) {
  return new THREE.ShaderMaterial({
    name: 'HULL_PROP',
    vertexShader: HULL_VERT,
    fragmentShader: HULL_FRAG,
    uniforms: { ...G, uFlash: { value: new THREE.Vector4() }, map: { value: white }, uCol: v3([1, 1, 1]), uW: { value: width }, uBias: { value: 0.002 }, uLineC: v3(line), uLineMix: { value: 0 } },
    side: THREE.BackSide,
  });
}
