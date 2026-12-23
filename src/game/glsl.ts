import * as THREE from 'three';

// Toàn bộ pipeline tính trong không gian màu hiển thị, giống hoạ sĩ tô màu phẳng:
// màu trong code là đúng màu trên màn hình, không đi qua tone mapping.
THREE.ColorManagement.enabled = false;

export const SHADOW_SIZE = 2048;

/** Uniform dùng chung cho mọi vật liệu. */
export const G = {
  uTick: { value: 0 },
  uRes: { value: new THREE.Vector2(1280, 720) },
  /** 0 = màu, 1 = mực dương, 2 = mực âm (impact frame) */
  uInk: { value: 0 },
  /** 0..1: biến cả thế giới thành hình vẽ phấn trên bảng */
  uBoard: { value: 0 },
  uHatch: { value: 0.6 },
  uLine: { value: 1 },
  uSun: { value: new THREE.Vector3(-0.9, 0.38, 0.2).normalize() },
  uShadow: { value: null as THREE.Texture | null },
  uShadowM: { value: new THREE.Matrix4() },
  uEnvLit: { value: new THREE.Vector3(1.36, 1.1, 0.8) },
  uEnvSh: { value: new THREE.Vector3(0.74, 0.68, 0.86) },
  /** nửa bề ngang, nửa bề dọc, chiều cao phòng */
  uRoom: { value: new THREE.Vector3(7.2, 7.6, 4.2) },
  /** bàn ghế nằm gần máy quay hơn mức này sẽ tan thành hạt để không che đấu sĩ */
  uFadeZ: { value: 0 },
};

export const GLSL_COMMON = /* glsl */ `
uniform float uTick; uniform vec2 uRes; uniform float uInk; uniform float uBoard; uniform float uHatch; uniform float uLine; uniform vec3 uRoom; uniform float uFadeZ;
const vec3 BOARD=vec3(.071,.224,.180);
const vec3 CHALK=vec3(.945,.965,.915);
const vec3 INKC=vec3(.052,.034,.072);
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
// Nét gạch bóng vẽ tay: mỗi nét có độ đậm riêng và "sôi" theo nhịp 12 hình/giây.
float hatch(vec2 px,float a,float gap,float w){
  float c=cos(a),s=sin(a);vec2 q=vec2(c*px.x+s*px.y,c*px.y-s*px.x);
  q.y+=(vn(vec2(q.x*.018,floor(q.y/gap)*1.7)+uTick*5.1)-.5)*gap*.5;
  float id=floor(q.y/gap);float d=abs(fract(q.y/gap)-.5)*gap;
  float ww=w*(.3+1.15*vn(vec2(q.x*.022+id*9.1,id*3.3+uTick*2.3)));
  return 1.-smoothstep(ww-.7,ww+.7,d);
}
float dith(vec2 p){return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715))));}
float chalkGrain(vec2 px){return .62+.38*step(.34,vn(px*.55))*(.7+.3*vn(px*.13));}
`;
