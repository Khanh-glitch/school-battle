import * as THREE from 'three';
import { G, GLSL_COMMON, SHADOW_SIZE } from './glsl';

const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

const BLUR_FRAG = /* glsl */ `
uniform sampler2D tIn; uniform vec2 uDir; uniform float uCut; varying vec2 vUv;
void main(){
  vec3 s=vec3(0.); float w=0.;
  for(int i=-5;i<=5;i++){ float k=exp(-float(i*i)/14.); vec3 c=texture2D(tIn,vUv+uDir*float(i)).rgb;
    if(uCut>0.) c*=smoothstep(uCut,1.,max(c.r,max(c.g,c.b))); s+=c*k; w+=k; }
  gl_FragColor=vec4(s/w,1.);
}`;

// All of these are exactly zero during an ordinary frame. Compile a second
// program without their unreachable branches to reduce fragment register
// pressure. Any nonzero value selects the original, full cinematic program.
const ORDINARY_POST = ['uSlice', 'uGlitch', 'uDom', 'uBg', 'uManga', 'uStyle', 'uStyleK', 'uSolar', 'uLid', 'uBoard', 'uInk'] as const;

const POST_FRAG = /* glsl */ `
${GLSL_COMMON}
uniform sampler2D tCol; uniform sampler2D tAux; uniform sampler2D tBloom;
uniform float uGrey; uniform float uBloom; uniform float uEdge; uniform float uZoom; uniform float uLines; uniform float uLinesIn;
uniform float uSplit; uniform float uVig; uniform float uLid; uniform vec4 uFlashS; uniform float uBg; uniform float uBgMode;
uniform float uDesat; uniform vec3 uPar1; uniform vec3 uPar2; uniform vec3 uVoid; uniform float uCut; uniform float uParaffin; uniform float uSolar;
uniform vec2 uCtr; uniform vec3 uBgA; uniform vec3 uBgB; uniform vec3 uLinesC;
uniform float uDom; uniform sampler2D tDom; uniform vec4 uDomT; uniform float uManga; uniform vec3 uMangaC;
uniform float uStyle; uniform float uStyleK; uniform float uSlice; uniform float uGlitch; uniform vec3 uAccent;
varying vec2 vUv;
#ifdef ORDINARY
${ORDINARY_POST.map(name => '#define '+name+' 0.0').join('\n')}
#endif
float radial(vec2 uv,float n,float inner,float seed){
  vec2 d=(uv-uCtr)*vec2(uRes.x/uRes.y,1.); float a=atan(d.y,d.x)/6.2831853+.5; float r=length(d);
  float k=floor(a*n); float f=fract(a*n)-.5; float rnd=h11(k+seed*17.3);
  float st=inner+rnd*.34; float w=(.06+.44*h11(k*3.1+seed))*smoothstep(st,st+.55,r);
  return (1.-smoothstep(w-.07,w+.07,abs(f)))*step(.3,h11(k*7.7+seed*3.))*step(.004,w);
}
float flow(vec2 uv,float seed){
  float y=uv.y*70.+uv.x*4.; float k=floor(y); float f=abs(fract(y)-.5); float r=h11(k+seed*9.1);
  float w=.46*r*smoothstep(.0,.5,fract(uv.x*.7+h11(k*2.3)+seed*.37)); return (1.-smoothstep(w-.1,w+.1,f))*step(.45,r);
}
float edgeEnv(vec2 uv,vec4 a){
  vec2 o=max(uEdge*(uRes.y/1080.),1.)/uRes;
  vec4 r=texture2D(tAux,uv+vec2(o.x,0.)),l=texture2D(tAux,uv-vec2(o.x,0.)),t=texture2D(tAux,uv+vec2(0.,o.y)),b=texture2D(tAux,uv-vec2(0.,o.y));
  float nd=distance(r.xy,l.xy)+distance(t.xy,b.xy);
  float zd=abs(r.z+l.z-2.*a.z)+abs(t.z+b.z-2.*a.z);
  float e=max(smoothstep(.2,.5,nd),smoothstep(.018,.045,zd/max(a.z,.2)));
  float fl=max(max(max(r.w,l.w),max(t.w,b.w)),a.w);
  return e*(1.-smoothstep(.05,.4,fl));
}
void main(){
  vec2 uv=vUv; vec3 c; float cutLine=0.;
  // SHINO: khung hình bị chém thành mảnh đa giác, mỗi mảnh trượt dọc theo nhát cắt của nó.
  if(uSlice>0.){
    float asp=uRes.x/uRes.y; vec2 q=(uv-.5)*vec2(asp,1.);
    for(int i=0;i<5;i++){ float f=float(i); float an=f*1.257+.42; vec2 n=vec2(cos(an),sin(an)); float d=dot(q,n)-(h11(f+2.)-.5)*.34;
      float sd=sign(d); q+=vec2(-n.y,n.x)*sd*uSlice*(.035+.05*h11(f*3.1)); q+=n*sd*uSlice*.012; cutLine=max(cutLine,1.-smoothstep(.0012,.0022+min(uSlice,.7)*.007,abs(d))); }
    uv=q/vec2(asp,1.)+.5; cutLine*=step(.001,uSlice);
  }
  // RIN: tín hiệu hỏng, từng dải ngang nhảy lung tung.
  if(uGlitch>0.){ float row=floor(uv.y*26.+h11(uTick)*9.); float g=h11(row+uTick*3.7); uv.x+=(g-.5)*uGlitch*.24*step(.62,h11(row*1.7+uTick)); uv=mix(uv,floor(uv*vec2(96.,54.))/vec2(96.,54.),step(.93,h11(floor(uv.x*8.)+row*3.+uTick))*step(.2,uGlitch)); }
  if(uZoom>.002){ vec3 s=vec3(0.); float j=h21(gl_FragCoord.xy); for(int i=0;i<10;i++){ float k=(float(i)+j)/10.; s+=texture2D(tCol,mix(uv,uCtr,k*uZoom)).rgb; } c=s*.1; }
  else c=texture2D(tCol,uv).rgb;
  if(uSplit>.0001){ vec2 d=(uv-uCtr)*uSplit; c.r=texture2D(tCol,uv+d).r; c.b=texture2D(tCol,uv-d).b; }
  vec4 a=texture2D(tAux,uv);
  float ch=smoothstep(.25,.7,a.w);
  // Nét mực của bối cảnh: màu ấm và mềm hơn nét nhân vật để nhân vật luôn nổi.
  if(uEdge>0.){
    float e=edgeEnv(uv,a)*clamp(7./max(a.z,.5),.3,1.);
    vec2 pxl=gl_FragCoord.xy/uRes.y*1080.; e*=.62+.5*vn(pxl*.03);
    vec3 lc=c*vec3(.30,.20,.30); if(uInk>.5) lc=vec3(uInk>1.5?1.:0.);
    lc=mix(lc,CHALK*chalkGrain(gl_FragCoord.xy),uBoard);
    c=mix(c,lc,clamp(e,0.,1.));
  }
  // Domain Shift: painted backdrop behind the character mask, revealed by an ink tear.
  if(uDom>0.){
    vec2 q=(uv-.5)*uDomT.z+.5+uDomT.xy; vec3 d=texture2D(tDom,clamp(1.-abs(mod(q,2.)-1.),vec2(.002),vec2(.998))).rgb;
    float tear=vn(uv*vec2(7.,4.)+3.)*.55+vn(uv*vec2(23.,17.))*.15+distance(uv,vec2(.5))*.42;
    float limit=uDom*1.45; float rv=step(tear,limit); float body=step(.5,a.w);
    if(uInk>.5){ float v=step(.45,dot(d,vec3(.33))); d=vec3(uInk>1.5?1.-v:v); }
    c=mix(c,d,(1.-body)*rv);
    c=mix(c,INKC,(1.-body)*rv*step(limit-.05,tear)*step(uDom,.99));
  }
  // Thay phông nền bằng nền manga, giữ nguyên nhân vật nhờ mặt nạ MRT.
  if(uBg>0.){
    vec3 bg;
    if(uBgMode<1.5) bg=mix(uBgA,uBgB,radial(uv,150.,.12,floor(uTick)));
    else if(uBgMode<2.5) bg=mix(uBgA,uBgB,flow(uv,floor(uTick)));
    else { vec2 p=gl_FragCoord.xy/uRes.y*1080.; p=mat2(.707,-.707,.707,.707)*p; vec2 g=fract(p/13.)-.5; float rr=mix(.06,.62,smoothstep(.0,1.,uv.y*.7+uv.x*.35)); bg=mix(uBgA,uBgB,1.-smoothstep(rr-.06,rr+.06,length(g)*1.35)); }
    c=mix(c,mix(bg,c,ch),uBg);
  }
  // Khoảng trống ngoài phòng: tô như giấy tram manga chứ không để đen.
  if(a.z<.001&&a.w<.01&&uBg<.5&&uDom<.001){ vec2 q=mat2(.707,-.707,.707,.707)*(gl_FragCoord.xy/uRes.y*1080.)/11.; float dt=length(fract(q)-.5); c=mix(uVoid,uVoid*1.5+.03,1.-smoothstep(.12+.24*uv.y,.18+.24*uv.y,dt)); c=mix(c,BOARD*.8,uBoard); if(uInk>.5) c=vec3(uInk>1.5?0.:1.); }
  float raw=1.-min(1.,uInk+uBoard);
  if(raw>.01){
    vec3 bl=texture2D(tBloom,uv).rgb; c=mix(c,1.-(1.-c)*(1.-bl*uBloom),raw);
    // "Paraffin" của phim anime: lớp gradient phẳng phủ lên cả khung.
    vec3 g1=1.-(1.-c)*(1.-uPar1*.34*smoothstep(1.15,.0,distance(uv,vec2(0.,1.))));
    vec3 g2=g1*mix(vec3(1.),uPar2,.4*smoothstep(.25,1.35,distance(uv,vec2(.05,1.))));
    c=mix(c,g2,uParaffin*raw);
  }
  float L=dot(c,vec3(.299,.587,.114));
  c=mix(c,vec3(L)*vec3(.92,.98,1.05),uDesat);
  if(uSolar>0.) c=mix(c,abs(c-vec3(.5))*2.,uSolar);
  if(uLines>0.){ float r=radial(uv,190.,uLinesIn,floor(uTick)+31.); c=mix(c,uLinesC,r*uLines); }
  float vg=smoothstep(.45,1.15,length((vUv-.5)*vec2(1.15,1.))*1.35); c=mix(c,c*vec3(.34,.24,.42),vg*uVig*raw);
  if(uLid>0.){
    float x=(vUv.x-.5)*2.; float y=(vUv.y-.5)*2.; float open=(1.-uLid)*1.5*(1.-x*x*.5);
    float lash=(vn(vec2(vUv.x*90.,1.))*.05+vn(vec2(vUv.x*31.,5.))*.05)*step(0.,y);
    float m=smoothstep(open-.035,open+.012,abs(y)+lash); c=mix(c,vec3(.085,.03,.05),m);
  }
  // Manga finish panel: paper, screentone, hatching, one accent colour and speed lines.
  if(uManga>0.){
    float Lm=dot(c,vec3(.299,.587,.114)); vec2 px=gl_FragCoord.xy/uRes.y*1080.;
    vec2 rp=mat2(.707,-.707,.707,.707)*px/7.; float dots=length(fract(rp)-.5);
    vec3 paper=vec3(.965,.94,.87), ink=vec3(.07,.04,.1), m;
    if(Lm>.62) m=paper;
    else if(Lm>.36) m=mix(paper,ink,1.-smoothstep(.27,.34,dots+(Lm-.36)*.75));
    else if(Lm>.17) m=mix(paper,ink,max(1.-smoothstep(.44,.52,dots),hatch(px,.72,8.,1.7)));
    else m=ink;
    float sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
    m=mix(m,uMangaC*(.55+.6*Lm),smoothstep(.34,.56,sat)*step(.26,Lm)*step(Lm,.82)*.92);
    float rr=radial(uv,130.,.56,7.); m=mix(m,ink,rr*.9*smoothstep(.2,.48,distance(uv,vec2(.5))));
    c=mix(c,m,uManga);
  }
  if(uGlitch>0.){ float s=uGlitch*.02; c.r=mix(c.r,texture2D(tCol,uv+vec2(s,0.)).r,.8); c.b=mix(c.b,texture2D(tCol,uv-vec2(s,0.)).b,.8); }
  if(uStyle>.5&&uStyleK>0.){
    float Ls=dot(c,vec3(.299,.587,.114)); vec2 px=gl_FragCoord.xy/uRes.y*1080.; vec3 m=c; float sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
    if(uStyle<1.5){ // FUMI: thuỷ mặc, giấy dó và ba độ mực loang
      float bd=step(.5,a.w); float wet=(vn(px*.012+3.)*.22+vn(px*.05)*.12-.17)*(1.-bd*.85); float l=mix(Ls*.75+.3,Ls*1.12,bd)+wet; vec3 paper=vec3(.955,.925,.845)-vn(px*.35)*.05-vn(px*vec2(.02,.4))*.03;
      float ink=1.-smoothstep(.12,.2,l)*.42-smoothstep(.34,.42,l)*.33-smoothstep(.56,.68,l)*.25; m=mix(paper,vec3(.09,.06,.13),ink); m=mix(m,mix(m,uAccent*(.55+.75*Ls),.9),smoothstep(.36,.5,sat)*step(.16,Ls)*bd);
    } else if(uStyle<2.5){ // SHIBU: pop-art, ba tông gắt và chấm halftone
      vec3 q=floor(c*4.+.55)/4.; q=mix(vec3(dot(q,vec3(.33))),q,1.55); vec2 rp=mat2(.966,-.259,.259,.966)*px/9.; float dt=length(fract(rp)-.5); float shade=1.-smoothstep(.5,.72,Ls); m=mix(q,q*vec3(.62,.3,.36),(1.-smoothstep(shade*.62-.05,shade*.62+.05,dt))*.8);
    } else if(uStyle<3.5){ // SENSEI: thời gian đứng, âm bản lan từ tâm rồi còn lại màu tro
      float asp=uRes.x/uRes.y; float r=length((uv-uCtr)*vec2(asp,1.)); float R=uStyleK*2.2; float in_=step(r,R); float ring=step(abs(r-R),.05)+step(abs(r-R+.12),.018); float bd=step(.5,a.w); float Lg=pow(Ls,mix(.85,.55,bd)); vec3 gr=floor(vec3(Lg)*7.+.5)/7.*mix(vec3(.4,.6,.6),vec3(.86,1.,.95),bd)+vec3(.02,.05,.06); m=mix(c,mix(gr,1.-c.gbr,smoothstep(R-.5,R,r)*step(uStyleK,.98)),in_); m=mix(m,vec3(1.),min(ring,1.)*step(uStyleK,.98));
    } else if(uStyle<4.5){ // REI: phiên toà, chỉ còn đen, đỏ, trắng ngà
      float bd=step(.5,a.w); float l=mix(Ls*.95,Ls*1.3+.05,bd)+(vn(px*.6)-.5)*.05; m=l<.17?vec3(.05,.01,.03):(l<.4?mix(vec3(.05,.01,.03),uAccent*.78,step(.5,fract((px.x+px.y)/9.)+(l-.17)*2.2)):(l<.62?uAccent:vec3(1.,.95,.88))); if(bd>.5&&Ls>.17) m=mix(m,uAccent,step(.4,sat));
    } else { // RIN: dương bản hỏng, cầu vồng hoá chất
      float h=fract(Ls*1.6+uTick*.031+uv.x*.3); vec3 rb=.55+.45*cos(6.2831*(h+vec3(0.,.33,.67))); m=mix(c,rb*(.62+.8*Ls),.62);
    }
    c=mix(c,m,uStyle>2.5&&uStyle<3.5?1.:uStyleK);
  }
  c=mix(c,vec3(1.),cutLine);
  c=mix(c,vec3(dot(c,vec3(.299,.587,.114))),uGrey);
  c=mix(c,uFlashS.rgb,uFlashS.a);
  gl_FragColor=vec4(c,uCut>.5?ch:1.);
}`;

/** Toàn bộ khâu hậu kỳ, điều khiển bằng các con số trong `p`. */
export class Pipeline {
  readonly r: THREE.WebGLRenderer;
  readonly p = {
    uGrey: { value: 0 },
    uBloom: { value: 0.42 },
    uEdge: { value: 1.15 },
    uZoom: { value: 0 },
    uLines: { value: 0 },
    uLinesIn: { value: 0.34 },
    uLinesC: { value: new THREE.Vector3(1, 1, 1) },
    uSplit: { value: 0 },
    uVig: { value: 0.5 },
    uLid: { value: 0 },
    uFlashS: { value: new THREE.Vector4(1, 1, 1, 0) },
    uBg: { value: 0 },
    uBgMode: { value: 1 },
    uBgA: { value: new THREE.Vector3(1, 1, 1) },
    uBgB: { value: new THREE.Vector3(0, 0, 0) },
    uDesat: { value: 0 },
    uParaffin: { value: 1 },
    uPar1: { value: new THREE.Vector3(1, 0.6, 0.26) },
    uPar2: { value: new THREE.Vector3(0.66, 0.6, 0.9) },
    uVoid: { value: new THREE.Vector3(0.16, 0.11, 0.2) },
    uCut: { value: 0 },
    uSolar: { value: 0 },
    uDom: { value: 0 },
    tDom: { value: null as THREE.Texture | null },
    uDomT: { value: new THREE.Vector4(0, 0, 0.85, 0) },
    uStyle: { value: 0 },
    uStyleK: { value: 0 },
    uSlice: { value: 0 },
    uGlitch: { value: 0 },
    uAccent: { value: new THREE.Vector3(0.9, 0.12, 0.16) },
    uManga: { value: 0 },
    uMangaC: { value: new THREE.Vector3(1, 0.5, 0.2) },
    uCtr: { value: new THREE.Vector2(0.5, 0.5) },
  };
  private rt: THREE.WebGLRenderTarget;
  private b1: THREE.WebGLRenderTarget;
  private b2: THREE.WebGLRenderTarget;
  private shadow: THREE.WebGLRenderTarget;
  private sunCam = new THREE.OrthographicCamera(-12.6, 12.6, 9.4, -9.4, 1, 60);
  private depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private quad: THREE.Mesh;
  private qs = new THREE.Scene();
  private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private blur: THREE.ShaderMaterial;
  private post: THREE.ShaderMaterial;
  private postFast: THREE.ShaderMaterial;
  shadowsOn = true;

  constructor(canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r.autoClear = false;
    this.r.setClearColor(0x000000, 0);
    this.rt = new THREE.WebGLRenderTarget(4, 4, { count: 2, samples: 4, stencilBuffer: true, depthBuffer: true, resolveDepthBuffer: false, resolveStencilBuffer: false, generateMipmaps: false });
    this.rt.textures[1].type = THREE.HalfFloatType;
    this.rt.textures[1].minFilter = this.rt.textures[1].magFilter = THREE.NearestFilter;
    this.b1 = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.b2 = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.shadow = new THREE.WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.shadow.depthTexture = new THREE.DepthTexture(SHADOW_SIZE, SHADOW_SIZE, THREE.UnsignedIntType);
    this.shadow.depthTexture.minFilter = this.shadow.depthTexture.magFilter = THREE.NearestFilter;
    G.uShadow.value = this.shadow.depthTexture;
    this.sunCam.layers.set(1);
    this.aimSun();

    this.blur = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
      uniforms: { tIn: { value: null }, uDir: { value: new THREE.Vector2() }, uCut: { value: 0 } },
    });
    this.post = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: POST_FRAG, depthTest: false, depthWrite: false,
      uniforms: { ...G, ...this.p, tCol: { value: this.rt.textures[0] }, tAux: { value: this.rt.textures[1] }, tBloom: { value: this.b2.texture } },
    });
    this.postFast = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: POST_FRAG, defines: { ORDINARY: '1' },
      depthTest: false, depthWrite: false, uniforms: this.post.uniforms,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post);
    this.quad.frustumCulled = false;
    this.qs.add(this.quad);
    // Link both programs while loading, including the cinematic fallback.
    this.r.compile(this.qs, this.qc);
    this.quad.material = this.postFast;
    this.r.compile(this.qs, this.qc);
    this.quad.material = this.post;
  }

  /** Gọi lại mỗi khi hướng nắng đổi theo tiết học. */
  aimSun() {
    this.sunCam.position.copy(G.uSun.value).multiplyScalar(26).add(new THREE.Vector3(0, 1, 0));
    this.sunCam.lookAt(0, 1, 0);
    this.sunCam.updateMatrixWorld();
    this.sunCam.updateProjectionMatrix();
    G.uShadowM.value.multiplyMatrices(this.sunCam.projectionMatrix, this.sunCam.matrixWorldInverse);
  }

  /** Chụp riêng nhân vật trên nền trong suốt nhờ mặt nạ MRT: chân dung HUD, bìa các-tông thế thân. */
  snapshot(scene: THREE.Scene, cam: THREE.Camera, W: number, H: number) {
    const old = G.uRes.value.clone();
    this.rt.setSize(W, H);
    this.b1.setSize(Math.ceil(W / 4), Math.ceil(H / 4));
    this.b2.setSize(Math.ceil(W / 4), Math.ceil(H / 4));
    G.uRes.value.set(W, H);
    const out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
    const keep = [this.p.uVig.value, this.p.uParaffin.value, this.p.uBloom.value];
    this.p.uVig.value = this.p.uParaffin.value = this.p.uBloom.value = 0;
    this.p.uCut.value = 1;
    this.target = out;
    this.render(scene, cam);
    this.target = null;
    this.p.uCut.value = 0;
    [this.p.uVig.value, this.p.uParaffin.value, this.p.uBloom.value] = keep;
    const px = new Uint8Array(W * H * 4);
    this.r.readRenderTargetPixels(out, 0, 0, W, H, px);
    out.dispose();
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    const im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    g.putImageData(im, 0, 0);
    this.rt.setSize(old.x, old.y);
    this.b1.setSize(Math.ceil(old.x / 4), Math.ceil(old.y / 4));
    this.b2.setSize(Math.ceil(old.x / 4), Math.ceil(old.y / 4));
    G.uRes.value.copy(old);
    return c;
  }
  private target: THREE.WebGLRenderTarget | null = null;

  setSize(w: number, h: number, dpr: number) {
    const W = Math.max(2, Math.round(w * dpr));
    const H = Math.max(2, Math.round(h * dpr));
    this.r.setPixelRatio(1);
    this.r.setSize(W, H, false);
    this.rt.setSize(W, H);
    this.b1.setSize(Math.ceil(W / 4), Math.ceil(H / 4));
    this.b2.setSize(Math.ceil(W / 4), Math.ceil(H / 4));
    G.uRes.value.set(W, H);
  }

  render(scene: THREE.Scene, cam: THREE.Camera) {
    const r = this.r;
    // Shadow and beauty use exactly the same world transforms. Neither pass
    // changes the scene graph, so update it once, not once per camera.
    const auto = scene.matrixWorldAutoUpdate;
    if (auto) scene.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false;
    try {
      if (this.shadowsOn) {
        r.setRenderTarget(this.shadow);
        r.clear();
        scene.overrideMaterial = this.depthMat;
        r.render(scene, this.sunCam);
        scene.overrideMaterial = null;
      }
      r.setRenderTarget(this.rt);
      r.clear();
      r.render(scene, cam);
    } finally {
      scene.overrideMaterial = null;
      scene.matrixWorldAutoUpdate = auto;
    }
    this.pass(this.blur, this.b1, () => {
      this.blur.uniforms.tIn.value = this.rt.textures[0];
      this.blur.uniforms.uDir.value.set(5 / G.uRes.value.x, 0);
      this.blur.uniforms.uCut.value = 0.55;
    });
    this.pass(this.blur, this.b2, () => {
      this.blur.uniforms.tIn.value = this.b1.texture;
      this.blur.uniforms.uDir.value.set(0, 5 / G.uRes.value.y);
      this.blur.uniforms.uCut.value = 0;
    });
    const ordinary = ORDINARY_POST.every(name => this.post.uniforms[name].value === 0);
    this.pass(ordinary ? this.postFast : this.post, this.target);
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null, set?: () => void) {
    set?.();
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.qs, this.qc);
  }

  dispose() {
    [this.rt, this.b1, this.b2, this.shadow].forEach((t) => t.dispose());
    this.postFast.dispose();
    this.r.dispose();
  }
}
