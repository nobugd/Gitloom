(()=>{var k=(t,e,o)=>()=>{if(t)try{e=t(t=0)}catch(n){o=[n]}if(o)throw o[0];return e};var Et=((t)=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(t,{get:(e,o)=>(typeof require<"u"?require:e)[o]}):t)(function(t){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+t+'" is not supported')});var ne=100,nt=3.05,re,se=2,wt=.3,Y,U=512,rt=80,_t=1.5;var z=k(()=>{re=[.74,.68],Y=Math.PI*2});function V(t,e=0,o=1){return Math.min(Math.max(t,e),o)}function y(t,e,o){return t+(e-t)*o}function ae(t,e,o){return 1/(1+(t/e)**o)}function xn(t,e=1){return(t%e+e)%e}function Ot(t,e,o){return V((t-e)/(o-e))}function F(t,e,o){let n=Ot(t,e,o),r=Math.min(n,1-n),s=r**3*(10+r*(6*r-15));return n<=.5?s:1-s}function ht(t,e,o,n,r){return F(t,e,o)*(1-F(t,n,r))}function j(t){return t*Math.PI/180}var B=()=>{};function Lr(t,e,o,n){let r=t.createShader(o);if(!r)throw Error("Unable to allocate a shader");try{if(t.shaderSource(r,n),t.compileShader(r),!t.getShaderParameter(r,t.COMPILE_STATUS))throw Error(t.getShaderInfoLog(r)??"Shader compilation failed");t.attachShader(e,r)}finally{t.deleteShader(r)}}function vc(t,e,o){let n=t.createProgram();if(!n)throw Error("Unable to allocate a shader program");try{if(Lr(t,n,t.VERTEX_SHADER,e),Lr(t,n,t.FRAGMENT_SHADER,o),t.linkProgram(n),!t.getProgramParameter(n,t.LINK_STATUS))throw Error(t.getProgramInfoLog(n)??"Shader linking failed")}catch(r){throw t.deleteProgram(n),r}return n}function it(t,e,o){let n=vc(t,e,o),r=new Map;function s(f){let i=r.get(f);if(i===void 0)i=t.getUniformLocation(n,f),r.set(f,i);return i}function a(f,...i){let l=s(f),[u=0,d=0,p=0,E=0]=i;switch(i.length){case 1:t.uniform1f(l,u);break;case 2:t.uniform2f(l,u,d);break;case 3:t.uniform3f(l,u,d,p);break;default:t.uniform4f(l,u,d,p,E)}}function c(f,i,l){let u=s(`${f}[0]`);if(l===2)t.uniform2fv(u,i);else t.uniform4fv(u,i)}return{use:()=>t.useProgram(n),set:a,setInt:(f,i)=>t.uniform1i(s(f),i),setArray:c,dispose:()=>t.deleteProgram(n)}}var vt=()=>{};var Wt,Nr;var Pe=k(()=>{z();Wt=`#version 300 es
precision highp float;

const int MAX_PATH_POINTS = ${rt};
const float ANTIALIAS_HALF_WIDTH = 0.69;
const float MIN_PIXEL_WIDTH = 1e-6;
const float MIN_NORMAL_LENGTH = 1e-6;
const float MIN_EDGE_SQUARED = 1e-12;
const float MAX_DISTANCE_SQUARED = 1e8;

in vec2 p;
uniform vec2 points[MAX_PATH_POINTS];
uniform float count;
uniform vec3 tint;
out vec4 result;

float distanceToPath(vec2 position, out vec2 normal) {
  bool inside = false;
  int n = int(count);
  vec2 a = points[n - 1];
  float nearest = MAX_DISTANCE_SQUARED;
  vec2 delta = vec2(0.0);

  for (int i = 0; i < n; i++) {
    vec2 b = points[i];
    vec2 edge = b - a;
    vec2 q = position - a;
    float along = clamp(dot(q, edge) / max(dot(edge, edge), MIN_EDGE_SQUARED), 0.0, 1.0);
    vec2 offset = q - edge * along;
    float squared = dot(offset, offset);
    if (squared < nearest) {
      nearest = squared;
      delta = offset;
    }

    if ((a.y > position.y) != (b.y > position.y) && q.x < edge.x * q.y / edge.y) {
      inside = !inside;
    }
    a = b;
  }

  float dist = sqrt(nearest);
  float signedDistance = inside ? -dist : dist;
  normal = dist > MIN_NORMAL_LENGTH ? delta / dist : vec2(1.0, 0.0);
  return signedDistance;
}

float distanceToPath(out vec2 normal) {
  return distanceToPath(p, normal);
}
`,Nr=Wt+`
void main() {
  vec2 normal;
  float signedDistance = distanceToPath(normal);
  float pixel = length(vec2(dot(normal, dFdx(p)), dot(normal, dFdy(p))));
  float w = ANTIALIAS_HALF_WIDTH * max(pixel, MIN_PIXEL_WIDTH);
  result = vec4(tint, 1.) * (1.0 - smoothstep(-w, w, signedDistance));
}
`});var ct=`#version 300 es

uniform vec4 model, view;
uniform vec4 bounds;
out vec2 p;

vec4 project(vec2 p) {
  vec2 world = mat2(model.xy, model.zw) * p + view.xy;

  return vec4(world * view.zw, 0.0, 1.0);
}

void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  p = bounds.xy + corner * bounds.zw;
  gl_Position = project(p);
}
`;var yt=()=>{};var Go,De,at=52,Me=1.34,Rt=1.6,Xt=.23,Fe=1.36,Yt=255,Ge=128,He=127;var gt=k(()=>{Go=[2,4,4],De=Go.reduce((t,e)=>t+e,0)});function Uo({stiffness:t,damping:e},o){let n=e/2,r=Math.sqrt(t-n*n),s=Math.exp(-n*o),a=s*Math.cos(r*o),c=s*Math.sin(r*o)/r;return{xx:a+n*c,xv:c,vx:-t*c,vv:a-n*c}}function Ho(t){return V(Math.round(t*He)+Ge,0,Yt)}function Qc({state:t,field:e},o,n,r,s,a,c){let f=Uo(Oc,o),i=Uo(Pc,o),l=s*s+a*a,u=Math.sqrt(l),d=Math.min(1,u/(kr+o*kc)),p=Vc*d/Math.sqrt(kr**2+l),E=Uc*o/(1+zc*u);for(let h=0;h<ko;h++){let A=(h%at+.5)*Br-Rt-n,T=(Math.floor(h/at)+.5)*Br-Rt-r,m=h*Wr,C=t[m+3],I=t[m+4],g=t[m+5];if(l>0){let _=V(-(A*s+T*a)/l),x=A+_*s,D=T+_*a,G=x*x+D*D;if(G<Bc){let N=Math.exp(-G*Wc)*E;C+=(s*p+x*d*Ur)*N,I+=(a*p+D*d*Ur)*N,g+=Xc*N*d}}let v=c>0?c*Math.exp(-(A*A+T*T)*qc):0,L=zr*A*v,S=zr*T*v,b=t[m]-L,R=t[m+1]-S,w=t[m+2]-v,M=V(L+b*f.xx+C*f.xv,-ke,ke),P=V(S+R*f.xx+I*f.xv,-ke,ke),X=v+w*i.xx+g*i.xv;t[m]=M,t[m+1]=P,t[m+2]=X,t[m+3]=V(b*f.vx+C*f.vv,-Ue,Ue),t[m+4]=V(R*f.vx+I*f.vv,-Ue,Ue),t[m+5]=w*i.vx+g*i.vv;let W=h*4;e[W]=Ho(M/Xt),e[W+1]=Ho(P/Xt),e[W+2]=Ho(X/Fe),e[W+3]=Math.round(Yt*V(Math.sqrt(M*M+P*P)*Yc))}}function Jc(){let t,e=null,o,n=-1/0,r=-1/0,s=0,a=0,c=0,f=0,i=Lt;function l(d,p){let E=d.x+d.roll*Kc,h=d.y,A=i.drift[0]+(s-E),T=i.drift[1]+(a-h);if(s=E,a=h,!p||!(A||T||c||f))return Lt.drift;let m=Uo(Hr,p),C=V(A*m.xx+c*m.xv,-ze,ze),I=V(T*m.xx+f*m.xv,-ze,ze);if(c=A*m.vx+c*m.vv,f=T*m.vx+f*m.vv,Math.abs(C)+Math.abs(I)+(Math.abs(c)+Math.abs(f))/Hr.damping<jc)return c=0,f=0,Lt.drift;return[C,I]}function u(d,p){if(d.still)return e=null,i;if(d.clock===o)return i;let E=o===void 0?Zc:Math.min(d.clock-o,$c),h=l(p,o===void 0?0:E);o=d.clock;let A=d.contact,T=A?.x??0,m=A?.y??0,C=A&&e?T-e.x:0,I=A&&e?m-e.y:0,g=C*C+I*I,v=g>Dc&&g<Mc;if(A?.pressed)r=o;e=A;let L=A?Math.max(0,1-(o-r)*Hc):0;if(o-n>=Fc)t=void 0;if(L||v)n=o,t??={state:new Float32Array(ko*Wr),field:new Uint8Array(ko*4)};if(t)Qc(t,v?Math.min(E,Gc):E,T,m,v?C:0,v?I:0,L);return i=t||h!==Lt.drift?{field:t?.field??null,drift:h}:Lt,i}return u}function qr(){let t=new WeakMap;return(e,o)=>{let{owner:n,settings:r}=e;if(r.type!=="plush")throw Error("Expected plush settings");if(!r.brush)return t.delete(n),Lt;let s=t.get(n);if(!s)s=Jc(),t.set(n,s);return s(e,o)}}var Oc,Pc,Hr,ke=.21,Ue=2.9,Dc=1e-7,Mc=1.15,Fc=1.2,Gc=.055,Hc=7,kr=.001,kc=4.4,Uc=49,zc=1.88,Bc=.27,Wc=23,qc=10.8,Vc=1.25,Xc=.9,Ur=6.4,Yc=5.6,zr=.63,Kc=.8,ze=.38,jc=1e-4,Zc=.016666666666666666,$c=2,Wr=6,Br,ko,Lt;var Vr=k(()=>{B();gt();Oc={stiffness:156,damping:17.5},Pc={stiffness:545,damping:26},Hr={stiffness:205,damping:14},Br=2*Rt/at,ko=at*at,Lt={field:null,drift:[0,0]}});function sa(t){return()=>(t=Math.imul(t,1664525)+1013904223>>>0,t/4294967296)}function Be(t,e){let o=ta[e],n=e==="guard",r=sa(o.seed),s=new Float32Array(t*De),{sin:a,cos:c,sqrt:f}=Math,i=0;for(let l=0;l<t;l++){let u=n?(l+.5)*ra%1:(l+r())/t,d=u*(n?.235+.765*u:.46+.54*u),p=f(d),E=f(1-d),h=1-r(),A=h*Y,T=c(A)*E,m=a(A)*E,C=T+.063*a(3*T-4*m)+.019*c(15*m+6*T),I=-m+.054*c(5*T+m)+.018*a(11*T-12*m),g=.52*a(9*C-6*I)+.33*c(14*I+5*C)+.18*a(22*C+17*I),v=.62*c(32*C-15*I+3*g)+.38*a(51*I+23*C+2*g),L=a(83*C+17*I+4*v)*c(61*I-39*C)+.43*c(133*C+94*I),S=.74*v+.26*L,b=Kr.flow*g+Kr.tuft*S,R=jr.flow*g+jr.tuft*S,w=T*(.46+.54*E)+(.24+.48*g)*p,M=m*E*E+(1.22+.18*c(3*T))*p,P=n&&r()<Xr.chance,X=P?Xr:o,W=P?Yr.stray:Yr.regular,_=Math.atan2(M,w)-b-(r()-.5)*W,x=zo.tuft*S+zo.flow*g+(r()-.5)*zo.variation,G=(.068+.088*r()+.047*r())*(.766+.294*E*E)*(1+R)*X.length,N=(.00119+.00248*r())*X.width,O=Kt.flow*g+Kt.locks*v+Kt.wisps*L+Kt.loft*R+Kt.variation*(r()-.5),q=r(),K=r();s[i++]=T,s[i++]=m,s[i++]=G*c(_),s[i++]=G*a(_),s[i++]=x,s[i++]=q,s[i++]=ea+oa*O+na*K**7,s[i++]=N,s[i++]=K,s[i++]=h}return s}var ta,Xr,ea=.427,oa=.49,na=.096,Yr,Kr,jr,zo,Kt,ra;var Zr=k(()=>{z();gt();ta={underfur:{seed:562,length:.455,width:1.38},pile:{seed:8955,length:.93,width:1},guard:{seed:17348,length:1.11,width:.76}},Xr={chance:.035,length:1.34,width:.47},Yr={regular:.55,stray:1.28},Kr={flow:.245,tuft:.14},jr={flow:.05,tuft:.11},zo={tuft:.058,flow:.049,variation:.16},Kt={flow:.05,locks:.055,wisps:.024,loft:.38,variation:.333},ra=(Math.sqrt(5)-1)/2});function We(t){let e=[];function o(){t.useProgram(null);for(let i of e.splice(0))i()}function n(i,l){if(!i)throw Error("WebGL could not allocate a plush resource");return e.push(()=>l(i)),i}function r(i,l){return n(it(t,i,l),(u)=>u.dispose())}function s(i,l,u,d=!1){let p=n(t.createTexture(),(h)=>t.deleteTexture(h));t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,p);let E=u===t.RGBA32F?t.NEAREST:t.LINEAR;return t.texStorage2D(t.TEXTURE_2D,d?1+Math.floor(Math.log2(i)):1,u,i,l),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,d?t.LINEAR_MIPMAP_LINEAR:E),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,E),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),p}function a(){return n(t.createBuffer(),(i)=>t.deleteBuffer(i))}function c(){return n(t.createVertexArray(),(i)=>t.deleteVertexArray(i))}function f(){return n(t.createFramebuffer(),(i)=>t.deleteFramebuffer(i))}return{program:r,texture:s,buffer:a,array:c,target:f,dispose:o}}var Bo=k(()=>{vt()});var Wo=`
const vec2 LIGHT = vec2(-.55919, -.82904);
`,Q,qe,$r=`
const float NAP_COVERAGE = .25;
const float NAP_BIAS = -1.03;
const vec2 PIXEL_RANGE = vec2(.045, .22);
const float PILE_RADIUS = 1.055;
const float EDGE_AA = .81;
const float MIN_ALPHA = .001;
uniform sampler2D uCoat;

vec4 coatAt(vec2 disk, float pixel, float compact) {
  vec4 texel = texture(uCoat, .5 + disk / (2. * BORDER), NAP_BIAS * compact);
  float r = length(disk);
  float aa = max(pixel, length(vec2(dFdx(r), dFdy(r)))) * EDGE_AA;
  float coverage = 1. - smoothstep(-aa, aa, r - PILE_RADIUS);
  float alpha = r < BORDER ? texel.a : 0.;
  float blend = mix(compact * NAP_COVERAGE, 1., smoothstep(PIXEL_RANGE.x, PIXEL_RANGE.y, pixel));
  return vec4(texel.rgb / max(texel.a, MIN_ALPHA), mix(alpha, coverage, blend));
}
`;var pt=k(()=>{z();gt();Q=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float TAU = ${Y};
const float BORDER = ${Me};
${Wo}
float sat(float x) { return clamp(x, 0., 1.); }
`,qe=`
const float MIN_RADIUS = 1e-5;
const float FIELD_EXTENT = ${Rt};
const float COMB_RANGE = ${Xt};
const float DENT_RANGE = ${Fe};
const float BYTE_MAX = ${Yt}.;
const float FIELD_ZERO = ${Ge}.;
const float FIELD_SPAN = ${He}.;
uniform vec2 uScreen;
uniform vec4 uScene;
uniform vec2 uTurn;
uniform float uPixel;
uniform sampler2D uProfile;
uniform sampler2D uField;
uniform bool uContact;

mat2 rotation() {
  return mat2(uTurn.x, uTurn.y, -uTurn.y, uTurn.x);
}

vec2 world(vec2 p) {
  return uScene.xy + rotation() * (p * uScene.zw);
}

vec4 deformation(vec2 p) {
  if (!uContact) return vec4(0.);
  vec4 stamp = textureLod(uField, p / (2. * FIELD_EXTENT) + .5, 0.);
  return vec4((stamp.xyz * BYTE_MAX - FIELD_ZERO) * vec3(COMB_RANGE, COMB_RANGE, DENT_RANGE) / FIELD_SPAN, stamp.w);
}

vec4 profileAt(float turn) {
  int n = textureSize(uProfile, 0).x;
  float index = fract(turn) * float(n);
  int i = int(index);
  vec4 a = texelFetch(uProfile, ivec2(i & (n - 1), 0), 0);
  vec4 b = texelFetch(uProfile, ivec2((i + 1) & (n - 1), 0), 0);
  vec4 profile = mix(a, b, fract(index));
  profile.xz = max(vec2(MIN_RADIUS), profile.xz);
  return profile;
}
`});var Qr;var Jr=k(()=>{pt();Qr=Q+`
const float BACKING_HEIGHT = .485;
const float EDGE_INSET = .07;
const float EDGE_OUTSET = .012;
in vec2 vPoint;
out vec4 frag;
void main() {
  float alpha = 1.-smoothstep(-EDGE_INSET, EDGE_OUTSET, length(vPoint*BORDER)-1.);
  frag = vec4(.5,.5,BACKING_HEIGHT,1.)*alpha;
}
`});var ts;var es=k(()=>{pt();ts=Q+`
in vec4 vColor;
in float vEdge;
out vec4 frag;
void main() {
  float a = vColor.a * (1. - smoothstep(.48, 1.04, abs(vEdge)));
  frag = vec4(vColor.rgb * a, a);
}
`});var Ve=`
layout(location = 0) in vec2 aRoot;
layout(location = 1) in vec4 aGuide;
layout(location = 2) in vec4 aTraits;
const float WAVE_FREQUENCY = 8.5;
const vec2 WAVE_AMPLITUDE = vec2(.024, .013);
const float TIP_FREQUENCY = 1.69;
const float BEND_LIMIT = .365;
const float TIP_TAPER = .84;
const float LOFT_GAIN = .165;
const float LOFT_WAVE = .025;
const float LOFT_FREQUENCY = 11.;
const float MIN_LENGTH = 1e-7;
uniform vec3 uGroom;
out float vEdge;
out vec4 vColor;

float section() {
  vEdge = (gl_VertexID & 1) == 0 ? -1. : 1.;
  return float(gl_VertexID >> 1) * uGroom.y;
}

float strand(float t, vec2 dir, float curvature, out vec2 path, out vec2 tangent) {
  vec2 across = vec2(dir.y, -dir.x) * curvature;
  float phase = aGuide.w * TAU;
  float phi = t * WAVE_FREQUENCY + phase;
  float arch = .5 * TAU * t;
  float tip = phi * TIP_FREQUENCY;
  float bend = aGuide.z * sin(arch) + WAVE_AMPLITUDE.x * (sin(phi) - sin(phase))
               + WAVE_AMPLITUDE.y * t * sin(tip);
  float turn = aGuide.z * .5 * TAU * cos(arch) + WAVE_AMPLITUDE.x * WAVE_FREQUENCY * cos(phi)
               + WAVE_AMPLITUDE.y * (sin(tip) + t * WAVE_FREQUENCY * TIP_FREQUENCY * cos(tip));
  float limit = 1. / (1. + abs(bend) / BEND_LIMIT);
  tangent = dir + across * turn * limit * limit;
  path = dir * t + across * bend * limit;
  return aTraits.x + LOFT_GAIN * t + LOFT_WAVE * sin(phase + t * LOFT_FREQUENCY);
}

float extrude(inout vec2 p, inout vec2 tangent, float t, float pixel) {
  tangent /= max(MIN_LENGTH, length(tangent));
  float width = aTraits.y * uGroom.x * (1. - TIP_TAPER * t * t);
  float span = max(width, pixel);
  p += vec2(-tangent.y, tangent.x) * span * vEdge;
  return width / span;
}

vec2 axis(vec2 n) {
  return vec2(n.x * n.x - n.y * n.y, 2. * n.x * n.y);
}
`;var qo=()=>{};var os;var ns=k(()=>{pt();qo();os=Q+Ve+`
const vec2 OPACITY = vec2(.92, .29);
uniform float uTexel;
void main() {
  float t = section();
  vec2 p, tangent;
  float loft = strand(t, aGuide.xy, 1., p, tangent);
  float coverage = extrude(p, tangent, t, uTexel);
  vColor = vec4(axis(tangent) * .5 + .5, sat(loft), (OPACITY.x - OPACITY.y * t * t) * coverage);
  gl_Position = vec4((aRoot + p) / BORDER, 0., 1.);
}
`});var Xe;var Vo=k(()=>{pt();Xe=Q+`
out vec2 vPoint;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vPoint = p * 2. - 1.;
  gl_Position = vec4(vPoint, 0., 1.);
}
`});function ls(t,e,o){let n=o.texture(jt,jt,t.RGBA8,!0),r=o.array(),s=o.buffer();function a(u,d,p,E){t.bindVertexArray(r),u.set("uGroom",E,1/p,d),t.drawArraysInstanced(t.TRIANGLE_STRIP,0,2*(p+1),Math.ceil(d))}t.bindVertexArray(r),t.bindBuffer(t.ARRAY_BUFFER,s);let c=Float32Array.BYTES_PER_ELEMENT,f=0;for(let[u,d]of Go.entries())t.enableVertexAttribArray(u),t.vertexAttribPointer(u,d,t.FLOAT,!1,De*c,f),f+=d*c,t.vertexAttribDivisor(u,1);let i=We(t);try{let u=i.program(Xe,Qr),d=i.program(os,ts);if(e.bind(),t.bindFramebuffer(t.FRAMEBUFFER,i.target()),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,n,0),t.checkFramebufferStatus(t.FRAMEBUFFER)!==t.FRAMEBUFFER_COMPLETE)throw Error("Incomplete plush framebuffer");t.viewport(0,0,jt,jt),t.clear(t.COLOR_BUFFER_BIT),u.use(),t.drawArrays(t.TRIANGLES,0,3),d.use(),d.set("uTexel",2*Me/jt),t.bufferData(t.ARRAY_BUFFER,Be(rs,"underfur"),t.STATIC_DRAW),a(d,rs,cs,as),t.bufferData(t.ARRAY_BUFFER,Be(ss,"pile"),t.STATIC_DRAW),a(d,ss,cs,as),t.bindFramebuffer(t.FRAMEBUFFER,null),t.generateMipmap(t.TEXTURE_2D),t.bufferData(t.ARRAY_BUFFER,Be(is,"guard"),t.STATIC_DRAW)}finally{t.bindFramebuffer(t.FRAMEBUFFER,null),t.viewport(0,0,t.drawingBufferWidth,t.drawingBufferHeight),t.bindBuffer(t.ARRAY_BUFFER,null),e.bind(),i.dispose()}function l(u,d,p){if(d<=Yo)return;let h=V(d/aa)**y(la,1,p),A=is*h*F(d,Yo,2*Yo),T=fa*nt/(ua*d),m=(ca**Xo+T**Xo)**(1/Xo);a(u,A,ia,m)}return{texture:n,drawGuards:l}}var jt=832,rs=9664,ss=20536,is=10800,cs=5,ia=8,as=1.59,ca=1.1,aa=880,la=1.36,fa=.45,Xo=4,ua=.00185,Yo=18;var fs=k(()=>{z();B();gt();Zr();Bo();Jr();es();ns();Vo()});function Qt(t){return(t+U)%U}function Ko(t,e){let o=0;for(let n=-Zt;n<=Zt;n++)o+=t[Qt(n)];for(let n=0;n<U;n++)e[n]=o/da,o+=t[Qt(n+Zt+1)]-t[Qt(n-Zt)]}function ma(t,e,o){for(let n=0;n<U;n++){let r=e[n],s=e[Qt(n-1)],a=e[Qt(n+1)],c=(a-s)/(2*$t),f=(a+s-2*r)/($t*$t),i=r*r+c*c,l=Math.max(0,r*f-i-c*c);o[4*n]=t[n],o[4*n+1]=c,o[4*n+2]=r,o[4*n+3]=l>0?l/(l+pa*i*Math.sqrt(i)):0}}function us(t){let e=new Float32Array(U*4),o=new Float64Array(U),n=new Float64Array(U),r;return function(a,c){if(r!==a)Ko(a,o),Ko(o,n),Ko(n,o),ma(a,o,e),t.texSubImage2D(t.TEXTURE_2D,0,0,0,U,1,t.RGBA,t.FLOAT,e),r=a;let f=Math.sin(c.roll)*c.scaleX,i=Math.cos(c.roll)*c.scaleY,l=0;for(let u=0;u<U;u++)l=Math.max(l,a[u]*(Ea[u]*f+ha[u]*i));return l}}var $t,Zt=10,da,pa=4,Ea,ha;var ds=k(()=>{z();$t=Y/U,da=2*Zt+1,Ea=Float32Array.from({length:U},(t,e)=>Math.cos(e*$t)),ha=Float32Array.from({length:U},(t,e)=>Math.sin(e*$t))});var Ye=`
const vec3 KEY = normalize(vec3(LIGHT, 1.12));
const float WRAP = .48;
const float MID_LIGHT = .639;
const float MID_HEIGHT = .525;
const vec2 BODY_CONTRAST = vec2(1.185, .896);
const vec2 SHEEN = vec2(.073, .039);

const vec3 LUMA = vec3(.2126, .7152, .0722);
const vec2 DARK_RANGE = vec2(-.06, .42);
const float LIGHT_GAIN = .37;
const float MIN_LIGHT_GAIN = .24;
const float HIGHLIGHT_RANGE = .46;
const float TONE_RESERVE = .06;
const float SHOULDER = .12;
const float SPREAD_START = .6;
const float CONTRAST_GAIN = .30;
const float SHADOW_START = .87;
const vec2 SHADOW_CHROMA = vec2(1.7, .8);
const float RECOVERY_BASE = .4;
const float RECOVERY_GAIN = 3.;
const float RECOVERY_LIMIT = .95;
const float CUBIC_WEIGHT = .7;
const float EPSILON = 1e-6;
uniform vec3 uColor;
uniform float uTime;
uniform vec2 uDrift;
uniform float uCompact;
const vec3 HALF_VECTOR = normalize(KEY + vec3(0., 0., 1.));
const vec3 FILL = normalize(vec3(-LIGHT, -.16));
const float GLOSS_POWER = 12.;
const float RIM_POWER = 2.4;
const float RIM_BASE = .44;
const vec2 FIBER_CONTRAST = vec2(1.78, 1.6);
const vec2 RIM_LIGHT = vec2(.44, .32);
const float COMB_SHADE = .025;
const float DENT_SHADE = .09;
const float DENT_SCATTER = .24;
const float RIM_SOFTNESS = .09;
const float CROWN_HEIGHT = 1.26;
const vec2 OCCLUSION = vec2(.209, .125);
const float DRIFT_GAIN = .095;
const vec2 WIND = vec2(.004, .003);
const vec3 WIND_RATE = vec3(2.3, 1.7, 2.1);
const vec3 WIND_PHASE = vec3(-4., -8., 9.);

float wrappedLight(vec3 normal) {
  return sat((dot(normal, KEY) + WRAP) / (1. + WRAP));
}

float rollOff(float delta, float span) {
  return delta * span * inversesqrt(max(EPSILON, span * span + delta * delta));
}

float fiberTone(float luma, float white, float light, float detail) {
  float center = max(TONE_RESERVE, luma - TONE_RESERVE * white * white * white * white);
  float gain = max(MIN_LIGHT_GAIN, LIGHT_GAIN * smoothstep(DARK_RANGE.x, DARK_RANGE.y, luma));
  float span = light > 0. ? HIGHLIGHT_RANGE * (1. - center) : center;
  float tone = center + rollOff(gain * light, span) + gain * detail;
  float mid = clamp(tone, SHOULDER, 1. - SHOULDER);
  return mid + rollOff(tone - mid, SHOULDER);
}

vec3 dyeFiber(vec3 color, float light, float detail) {
  float luma = dot(color, LUMA);
  float low = min(min(color.r, color.g), color.b);
  float high = max(max(color.r, color.g), color.b);
  float weight = smoothstep(SPREAD_START, 1., high - low);
  float contrast = 1. + CONTRAST_GAIN * weight;
  float tone = fiberTone(luma, low, light * contrast, detail * contrast);

  float shadow = max(0., luma - tone) * smoothstep(SHADOW_START, 1., high);
  float chroma = 1. + mix(SHADOW_CHROMA.x, SHADOW_CHROMA.y, weight) * shadow;
  float limit = min(tone / max(luma - low, EPSILON), (1. - tone) / max(high - luma, EPSILON));
  vec3 rgb = tone + (color - luma) * min(chroma, limit);

  float room = dot(LUMA, color * (1. - color));
  float recovery = weight * min(RECOVERY_LIMIT, RECOVERY_BASE + RECOVERY_GAIN * room);
  vec3 axis = clamp(2. * color - luma - .5 * (high + low), -1., 1.);
  vec3 bend = mix(axis, axis * axis * axis, CUBIC_WEIGHT);
  return rgb + recovery * bend * rgb * (1. - rgb);
}

vec2 shift(vec2 p) {
  vec3 phase = uTime * WIND_RATE + p.yyx * WIND_PHASE;
  float r = min(1., dot(p, p));
  vec2 wind = vec2(WIND.x * sin(phase.x) + WIND.y * sin(phase.y),
                   -WIND.x * cos(phase.z));
  return (wind + uDrift * DRIFT_GAIN) * r;
}

float optical(vec2 weights) {
  return mix(weights.x, weights.y, uCompact);
}

vec4 volume(vec2 p, vec4 profile) {
  float radius = profile.z;
  float r2 = dot(p, p);
  float q = sat(r2 / (radius * radius));
  float d = mix(1., radius * radius, q);
  vec2 slope = p + vec2(p.y, -p.x) * (q * profile.y / radius);
  float z = sqrt((1. - q) * d * d * d + RIM_SOFTNESS * r2);
  return vec4(normalize(vec3(CROWN_HEIGHT * slope, z)), profile.w * q * (2. - q));
}

vec3 lit(vec4 surface, vec2 tangent, float height, float thin, vec2 touch) {
  mat2 turn = rotation();
  vec2 slope = surface.xy * (sqrt(uScene.z * uScene.w) / uScene.zw);
  vec3 normal = normalize(vec3(turn * slope, surface.z));
  float broad = wrappedLight(normal) - MID_LIGHT;
  float rim = pow(sat(1. - normal.z), RIM_POWER);
  float back = sat(dot(normal, FILL));
  float nh = dot(HALF_VECTOR, normal);
  vec2 h = transpose(turn) * (HALF_VECTOR.xy - normal.xy * ((nh + HALF_VECTOR.z) / (1. + normal.z)));
  vec2 angle = vec2(h.x * h.x - h.y * h.y, 2. * h.x * h.y);
  float parallel2 = .5 * (dot(h, h) + dot(tangent, angle));
  float glint = pow(sat(1. - parallel2), GLOSS_POWER) * sat(nh) * sat(nh);

  float relief = (height - MID_HEIGHT) * (1. - DENT_SCATTER * touch.x);
  float shade = optical(OCCLUSION) * surface.w + DENT_SHADE * touch.x + COMB_SHADE * touch.y;
  float scatter = mix(RIM_BASE, 1., back) * (rim + thin * (1. - uCompact));
  float light = broad * optical(BODY_CONTRAST) - shade;
  light += glint * optical(SHEEN) + scatter * optical(RIM_LIGHT);
  return dyeFiber(uColor, light, relief * optical(FIBER_CONTRAST));
}
`;var jo=()=>{};var ps;var Es=k(()=>{pt();jo();ps=Q+qe+$r+Ye+`
const float PRESS_LIGHT = .115;
const float DARK_PRESS_LIMIT = .26;
const float PRESS_SHEEN = .21;
const vec2 PRESS_SLOPE = vec2(.035, .4);
const vec2 PRESS_LOFT = vec2(.4, .61);
const float DENT_STEP = .065;
const float DENT_SLOPE = 1.11;
const float DENT_PRESS = .049;
const float COMB_TILT = .23;
const float COMB_GAIN = .48;
const float MIN_LOFT_RADIUS = .0284;
const float TUFT_GAIN = .18;
const float TUFT_SLOPE = .50;
const float LIGHT_REACH = .044;
const float CAVITY_SHADE = .34;
const vec3 SHADOW_TINT = vec3(.135, .081, .065);
const vec3 CONTACT = vec3(5.4, 140., .188);
const vec3 AMBIENT = vec3(2.15, 45., .119);
uniform vec4 uShadow;
in vec2 vPoint;
out vec4 frag;

vec4 ground(vec2 screen) {
  if (uShadow.w <= 0.) return vec4(0.);
  vec2 q = (screen - uShadow.xy) / uShadow.z;
  float contact = CONTACT.z * exp(-dot(q * q, CONTACT.xy));
  float ambient = AMBIENT.z * exp(-dot(q * q, AMBIENT.xy));
  return vec4(SHADOW_TINT, 1.) * ((ambient + contact) * uShadow.w);
}

vec2 relief(vec2 disk, float height) {
  vec2 uv = .5 + disk / (2. * BORDER);
  float texels = float(textureSize(uCoat, 0).x) / (2. * BORDER);
  float lod = log2(max(uPixel, MIN_LOFT_RADIUS) * texels);
  vec2 offset = transpose(rotation()) * LIGHT * (LIGHT_REACH / (2. * BORDER));
  vec4 local = textureLod(uCoat, uv, lod);
  vec4 ahead = textureLod(uCoat, uv + offset, lod);
  float loft = local.b / max(MIN_ALPHA, local.a);
  float slope = loft * ahead.a - ahead.b;
  float cavity = max(0., loft - height);
  float raised = height + TUFT_GAIN * (height - loft) - cavity * CAVITY_SHADE + slope * TUFT_SLOPE;
  return vec2(raised, 1. - local.a);
}

void main() {
  vec2 screen = vPoint * uScreen;
  mat2 inverseTurn = transpose(rotation());
  vec2 p = inverseTurn * (screen - uScene.xy) / uScene.zw;
  vec4 stamp = deformation(screen);
  vec2 bend = inverseTurn * stamp.xy;
  vec2 material = p - shift(p) - COMB_GAIN * bend + p * stamp.z * DENT_PRESS;
  vec4 profile = profileAt(atan(material.y, material.x + 1e-8) / TAU);
  vec2 disk = material / mix(1., profile.x, sat(length(material) / profile.x));
  vec4 silk = coatAt(disk, uPixel / profile.x, uCompact);
  vec4 coat = vec4(0.);
  if (silk.a > MIN_ALPHA) {
    vec2 tuft = relief(disk, silk.b);
    vec4 surface = volume(material, profile);
    float sheen = 0.;
    if (uContact) {
      vec2 h = vec2(DENT_STEP, 0.);
      vec2 dent = vec2(deformation(screen + h).z - deformation(screen - h).z,
                       deformation(screen + h.yx).z - deformation(screen - h.yx).z) * DENT_SLOPE;
      surface.xy += inverseTurn * dent - COMB_TILT * bend;
      float facing = max(0., dot(dent, LIGHT));
      float peak = max(uColor.r, max(uColor.g, uColor.b));
      float dark = 1. - smoothstep(0., DARK_PRESS_LIMIT, peak);
      float ridge = smoothstep(PRESS_SLOPE.x, PRESS_SLOPE.y, facing);
      sheen = PRESS_SHEEN * dark * ridge * smoothstep(PRESS_LOFT.x, PRESS_LOFT.y, tuft.x);
      tuft.x += PRESS_LIGHT * facing;
    }
    vec3 rgb = lit(surface, silk.rg * 2. - 1., tuft.x, tuft.y, stamp.zw);
    coat = vec4(mix(rgb, vec3(1.), sheen) * silk.a, silk.a);
  }
  frag = coat + ground(screen) * (1. - coat.a);
}
`});var hs;var ms=k(()=>{Pe();pt();hs=Wt+Wo+`
const vec3 HASH_SCALE = vec3(.1031, .1030, .0973);
const float HASH_OFFSET = 33.33;
const float TUFT_SCALE = .28;
const vec2 GRAIN_STRETCH = vec2(1., .62);
const vec2 CROSS_STRETCH = vec2(.94, .59);
const vec2 TUFT_SHIFT = vec2(1.7, 1.3);
const float CROSS_GAIN = .63;
const vec2 CONTACT_WIDTH = vec2(.025, .072);
const vec2 CONTACT_DEPTH = vec2(.10, .225);
const float MIN_CONTACT_PX = 1.5;
const float NAP_CONTACT = .12;
const vec2 BEVEL_LIGHT = vec2(.051, .044);
const float FELT_BEVEL = .042;
const float EDGE_SOFTNESS = 1.12;
const float ICON_SOFTNESS = .652;
const vec2 THIN_EYE = vec2(.008, .044);
const float GRAIN_INSET = 1.65;
const float GRAIN_SCALE = 177.;
const float GRAIN_GAIN = .075;
const vec2 FELT_SIZE = vec2(.28, .32);
const vec2 LEFT_SEED = vec2(13.71, 37.83);
const vec2 RIGHT_SEED = vec2(79.17, 11.59);
const vec2 GRAIN_FOOTPRINT = vec2(.77, 1.78);
const vec2 STITCH_WIDTH = vec2(1., 2.4);
const float STITCH_WEIGHT = .18;
uniform vec4 uFeltPose;
uniform vec4 uFeltBasis;
uniform vec4 uFeltArc;
uniform int uEyeIndex;
uniform float uCompact;

float hash(vec2 p) {
  vec3 h = fract(p.xyx * HASH_SCALE);
  h += dot(h, h.yzx + HASH_OFFSET);
  return fract((h.x + h.y) * h.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

vec2 feltUV() {
  vec4 arc = uFeltArc;
  vec2 q = mat2(uFeltBasis.xy, uFeltBasis.zw) * (p - uFeltPose.xy);
  if (arc.w != 0.) {
    q.y += arc.x;
    float angle = atan(q.x * arc.z, 1. - q.y * arc.z);
    float t = clamp(angle / arc.w, -1., 1.);
    vec2 tangent = vec2(cos(t * arc.w), sin(t * arc.w));
    vec2 center = vec2(1., tangent.y / (1. + tangent.x)) * (tangent.y / arc.z);
    vec2 delta = q - center;
    q = vec2(t * arc.y + dot(delta, tangent), dot(delta, vec2(-tangent.y, tangent.x)));
  }
  vec2 seed = uEyeIndex == 0 ? LEFT_SEED : RIGHT_SEED;
  return q / uFeltPose.zw * FELT_SIZE * GRAIN_SCALE + seed;
}

void main() {
  vec2 direction;
  float edge = distanceToPath(direction);
  vec2 outward = edge < 0. ? -direction : direction;
  vec2 gradient = vec2(dot(outward, dFdx(p)), dot(outward, dFdy(p)));
  float pixel = max(length(gradient), MIN_PIXEL_WIDTH);
  float aa = mix(EDGE_SOFTNESS, ICON_SOFTNESS, smoothstep(THIN_EYE.x, THIN_EYE.y, pixel)) * pixel;
  float widthPx = min(uFeltPose.z, uFeltPose.w) / pixel;
  float resolved = smoothstep(STITCH_WIDTH.x, STITCH_WIDTH.y, widthPx);
  float stitch = STITCH_WEIGHT * (1. - resolved);
  float coverage = 1. - smoothstep(-aa, aa, edge - stitch * pixel);

  float facing = dot(gradient / pixel, vec2(LIGHT.x, -LIGHT.y));
  float away = .5 - .5 * facing;
  float width = mix(CONTACT_WIDTH.x, CONTACT_WIDTH.y, away);
  float depth = mix(CONTACT_DEPTH.x, CONTACT_DEPTH.y, away) * (1. + uCompact * NAP_CONTACT);
  float spread = max(width, MIN_CONTACT_PX * pixel);
  float shadow = depth * (1. - smoothstep(0., spread, edge));

  vec2 uv = feltUV();
  float footprint = max(length(dFdx(uv)), length(dFdy(uv)));
  float detail = 1. - smoothstep(GRAIN_FOOTPRINT.x, GRAIN_FOOTPRINT.y, footprint);
  float grain = 0.;
  if (detail > 0. && edge < 0.) {
    float tuft = noise(uv * TUFT_SCALE);
    grain = noise(uv * GRAIN_STRETCH + tuft * TUFT_SHIFT.x) - .5;
    grain += CROSS_GAIN * (noise(uv.yx * CROSS_STRETCH - tuft * TUFT_SHIFT.y) - .5);
    grain *= smoothstep(0., GRAIN_INSET * aa, -edge);
  }
  float bevel = smoothstep(-FELT_BEVEL, 0., edge);
  float relief = (BEVEL_LIGHT.x * facing - BEVEL_LIGHT.y) * bevel;
  vec3 thread = tint + resolved * relief + detail * GRAIN_GAIN * grain;
  float alpha = coverage + shadow * (1. - coverage);
  result = vec4(clamp(thread, 0., 1.) * coverage, alpha);
}
`});var As;var Ts=k(()=>{pt();As=Q+`
const vec2 EDGE_FADE = vec2(.32, 1.04);
in vec4 vColor;
in float vEdge;
out vec4 frag;
void main(){
  float alpha = vColor.a * (1.-smoothstep(EDGE_FADE.x, EDGE_FADE.y, abs(vEdge)));
  frag = vec4(vColor.rgb * alpha, alpha);
}
`});var Cs;var _s=k(()=>{pt();qo();jo();Cs=Q+qe+Ye+Ve+`
const vec2 NAP_GUIDE = vec2(.72, 1.28);
const vec2 CURVATURE = vec2(1.12, .74);
const float SURFACE_TURN = .84;
const float PIXEL_PAD = .9;
const vec2 FLEX = vec2(.52, .73);
const float FLUTTER = .0055;
const vec2 FLUTTER_RATE = vec2(1.24, 1.17);
const vec2 FLUTTER_PHASE = vec2(3., 4.);
const vec2 PUFF_PHASE = vec2(2.45, .73);
const float PUFF = .007;
const vec2 DRAG = vec2(.29, .17);
const float ROOT_COMB = .23;
const vec2 TIP_FLEX = vec2(.25, 1.35);
const vec2 TIP_COMB = vec2(.85, .31);
const float PRESS_RETRACTION = .29;
const float PRESS_INSET = .036;
const float TIP_LOFT = .047;
const float TIP_SCATTER = .37;
const float TIP_ALPHA = .29;
const vec2 OPACITY = vec2(.35, .48);
const float DENSITY_FADE = .12;

void main() {
  float t = section();
  vec4 profile = profileAt(aTraits.w);
  vec2 base = aRoot * (profile.x / mix(profile.x, 1., length(aRoot)));
  vec4 surface = volume(base, profile);
  vec2 dir = aGuide.xy + (surface.xy - aRoot) * (length(aGuide.xy) * SURFACE_TURN);
  vec2 across = vec2(dir.y, -dir.x);
  dir = mix(dir, dir * NAP_GUIDE.x + across * (aGuide.w - .5) * NAP_GUIDE.y, uCompact);
  vec2 p, tangent;
  float loft = strand(t, dir, optical(CURVATURE), p, tangent);

  vec4 touch = deformation(world(base + shift(base)));
  vec2 comb = transpose(rotation()) * touch.xy;
  float flex = FLEX.x + FLEX.y * aTraits.z;
  float beat = uTime * (FLUTTER_RATE.x + aTraits.z) + aGuide.w * TAU;
  vec2 flutter = vec2(sin(beat - base.y * FLUTTER_PHASE.x),
                      -cos(beat * FLUTTER_RATE.y + base.x * FLUTTER_PHASE.y)) * FLUTTER;
  vec2 puff = surface.xy * (PUFF * sin(uTime * PUFF_PHASE.x - PUFF_PHASE.y * t));
  vec2 loose = (uDrift * (DRAG.x + DRAG.y * t) + flutter + puff) * flex;
  vec2 tip = comb * (TIP_COMB.x + TIP_COMB.y * aGuide.w) - dir * (PRESS_RETRACTION * touch.z);
  tip *= min(TIP_FLEX.y, flex + TIP_FLEX.x);
  p += base + shift(base + p) + ROOT_COMB * comb + tip * t + loose * t * t - surface.xy * PRESS_INSET * touch.z;
  tangent += tip + loose * 2. * t;
  float coverage = extrude(p, tangent, t, uPixel * PIXEL_PAD);

  vec3 rgb = lit(surface, axis(tangent), loft + TIP_LOFT * t, t * TIP_SCATTER, touch.zw);
  float opacity = (OPACITY.x + OPACITY.y * aTraits.z) * (1. - TIP_ALPHA * t * t);
  float visible = smoothstep(0., max(1., DENSITY_FADE * uGroom.z), uGroom.z - float(gl_InstanceID));
  vColor = vec4(rgb, opacity * coverage * visible);
  gl_Position = vec4(world(p) / uScreen, 0., 1.);
}
`});function Sa(t,e,o){let{x:n,y:r,width:s,height:a,matrix:c,points:f}=e,[i,l,u,d]=c,p=i*d-l*u,E=Math.abs(p)>Number.EPSILON?1/p:0;t.set("uFeltBasis",d*E,-l*E,-u*E,i*E),t.set("uFeltPose",n,r,s,a),t.setInt("uEyeIndex",o);let h=f[0],A=f[Math.floor(f.length/2)],T=((h.x+A.x-2*n)*l-(h.y+A.y-2*r)*i)*E,m=(s-a)/2,C=m>0&&Math.abs(T)>_a,I=C?2*Math.atan(T/m):0,g=C?2*T/(m*m+T*T):0;t.set("uFeltArc",T/2,m,g,I)}function va(t,e){let o=We(t);try{return ya(t,e,o)}catch(n){throw o.dispose(),n}}function ya(t,e,o){let n=o.program(ct,hs),r=o.program(Xe,ps),s=o.program(Cs,As),a=o.texture(U,1,t.RGBA32F),c=o.texture(at,at,t.RGBA8),f=ls(t,e,o),i=us(t),l=qr();function u(E,h){t.activeTexture(t.TEXTURE0+E),t.bindTexture(t.TEXTURE_2D,h)}function d(E,h,A,T){let{transform:m,eyes:C}=E;if(!C.length)return;let I=Math.max(Aa,2*A/Math.min(m.scaleX,m.scaleY));e.place(n,m,A),n.set("uCompact",T);for(let[g,v]of C.entries())e.uploadPath(n,v.points,I),Sa(n,v,g),n.set("tint",...h.eyes),t.drawArrays(t.TRIANGLE_STRIP,0,4)}function p(E,h,A,T){let{clock:m}=T,{transform:C}=E,I=Math.sqrt(C.scaleX*C.scaleY),g=nt*I/A,v=C.scaleX*Zo,L=C.scaleY*Zo,S=A/Math.min(v,L),b=l(T,C),R=ae(T.size*I,Ia,xa);u(0,f.texture),u(1,a);let w=i(E.body.radii,C);if(u(2,c),b.field)t.texSubImage2D(t.TEXTURE_2D,0,0,0,at,at,t.RGBA,t.UNSIGNED_BYTE,b.field);function M(P){P.use(),P.setInt("uProfile",1),P.setInt("uField",2),P.setInt("uContact",b.field?1:0),P.set("uScreen",t.drawingBufferWidth*A/2,-t.drawingBufferHeight*A/2),P.set("uScene",C.x,C.y,v,L),P.set("uTurn",Math.cos(C.roll),Math.sin(C.roll)),P.set("uTime",m),P.set("uDrift",...b.drift),P.set("uPixel",S),P.set("uCompact",R),P.set("uColor",...h.body)}M(r),r.setInt("uCoat",0),r.set("uShadow",C.x,C.y+w*Zo+Ta*L,v,Ca*(1-R)*V(L)),t.drawArrays(t.TRIANGLES,0,3),M(s),f.drawGuards(s,g,R),t.activeTexture(t.TEXTURE0),e.bind(),d(E,h,A,R)}return{drawBody:p,dispose:o.dispose}}var Aa=.08,Zo=.905,Ta=.165,Ca=.43,_a=1e-6,xs=220,Ss=560,Is=.9,Ia,xa;var vs=k(()=>{z();B();yt();Vr();fs();gt();ds();Bo();Es();ms();Ts();_s();Vo();Ia=Math.sqrt(xs*Ss),xa=2*Math.log(Is/(1-Is))/Math.log(Ss/xs)});function Ke(t,e,o,n,r,s){let{transform:a,body:c}=o,f={...a,scaleX:a.scaleX*s,scaleY:a.scaleY*s},i=r/Math.min(f.scaleX,f.scaleY),l=Math.max(...c.radii)+Ra+_t*i;return t.place(e,f,r),e.set("bounds",0,0,l,l),e.setArray("radii",c.radii,4),e.set("uColor",...n),e.set("uPixel",i),{pose:f,localPixel:i}}var Ra=.28;var $o=k(()=>{z()});var je;var Qo=k(()=>{z();je=`#version 300 es
precision highp float;
precision highp int;

const int SAMPLE_COUNT = ${U};
const float TAU = ${Y};
const float STEP = TAU / float(SAMPLE_COUNT);
const vec2 TURN = vec2(cos(STEP), sin(STEP));
const float ANGLE_EPSILON = 1e-8;
const float MIN_EDGE_SQUARED = 1e-12;
const float BAND = .51;
const int SPAN = 13;
const float AA_WIDTH = .69;

in vec2 p;
uniform vec4 radii[SAMPLE_COUNT / 4];
uniform vec3 uColor;
uniform float uPixel;
out vec4 result;

float coverage(float distance) {
  float w = AA_WIDTH * uPixel;
  return 1. - smoothstep(-w, w, distance);
}

float sampleAt(int i) {
  int wrapped = i & (SAMPLE_COUNT - 1);
  return radii[wrapped >> 2][wrapped & 3];
}

float edgeDistance(vec2 q) {
  float index = atan(q.y, q.x + ANGLE_EPSILON) / STEP;
  int mid = int(floor(index));
  float r = length(q);
  float delta = r - mix(sampleAt(mid), sampleAt(mid + 1), fract(index));
  if (abs(delta) > BAND) return delta;

  int start = mid - SPAN;
  float phase = (float(start) - index) * STEP;
  vec2 axis = vec2(cos(phase), sin(phase));
  vec2 a = axis * sampleAt(start) - vec2(r, 0.);
  float nearest = delta * delta;
  for (int k = 1; k <= 2 * SPAN + 1; ++k) {
    axis = mat2(TURN, vec2(-TURN.y, TURN.x)) * axis;
    vec2 b = axis * sampleAt(start + k) - vec2(r, 0.);
    vec2 stepVector = b - a;
    float t = clamp(-dot(a, stepVector) / max(dot(stepVector, stepVector), MIN_EDGE_SQUARED), 0., 1.);
    vec2 offset = a + stepVector * t;
    nearest = min(nearest, dot(offset, offset));
    a = b;
  }
  return sign(delta) * sqrt(nearest);
}
`});var ys;var Rs=k(()=>{z();Qo();ys=je+`
const vec3 PINK = vec3(1., .53, .77);
const vec3 LILAC = vec3(.78, .68, 1.);
const vec3 SKY = vec3(.53, .84, 1.);
const vec3 MINT = vec3(.51, 1., .87);
const vec3 HONEY = vec3(1., .90, .63);
const vec3 ROSE = vec3(1., .62, .75);
const vec2 LILAC_RANGE = vec2(.015, .32);
const vec2 SKY_RANGE = vec2(.23, .51);
const vec2 MINT_RANGE = vec2(.43, .69);
const vec2 HONEY_RANGE = vec2(.615, .86);
const vec2 ROSE_RANGE = vec2(.78, 1.);
const vec3 PAPER = vec3(1., .997, 1.);
const vec3 PAPER_EDGE = vec3(.785, .765, .863);
const vec3 SHADOW = vec3(.11, .063, .235);
const vec3 PEARL = vec3(.81, .78, 1.);
const vec2 SPECTRUM = vec2(.39, .29);
const vec2 SHINE = vec2(.92, .39);
const float DRIFT = .095;
const float TILT = .43;
const float GLINT_SPEED = 1.08;
const float GLINT_RANGE = .54;
const float GLINT_CENTER = -.42;
const float GLINT_TILT = 1.35;
const float GLOSS = .49;
const vec3 MAIN_GLINT = vec3(0., .037, .81);
const vec3 MAIN_GLOW = vec3(-.147, .101, .64);
const vec3 SECOND_GLINT = vec3(.54, .019, .38);
const vec3 SECOND_GLOW = vec3(.66, .17, .47);
const vec3 HUE_AXIS = vec3(.57735027);
const float HUE_SWEEP = 1.12;
const vec2 DYE_RANGE = vec2(.595, .812);
const vec3 SILVER = vec3(.69, .72, .79);
const float SILVER_TINT = .32;
const vec2 SILVER_MIDTONES = vec2(.46, .59);
const float SILVER_CHROMA = .035;
const float SILVER_CONTRAST = .54;
const float SILVER_LIFT_LIMIT = .05;
const float SHADOW_FADE = .12;
const float OPAL_MIX = .074;
const float PEARL_LIGHT = .062;
const float FULL_CHROMA = .16;
const float INK_FADE = .32;
const float INK_HIGHLIGHT = .14;
const float INK_WEIGHT = .027;
const float MIN_INK_PX = .64;
const float EDGE_WIDTH = .018;
const float EDGE_SHINE = .5;
const float DOT_PITCH = .05;
const float DOT_SIZE = .28;
const float DOT_INK = .19;
const vec2 DOT_SLOPE = vec2(.31, .95);
const vec2 PRINT_RANGE = vec2(.09, .79);
const vec2 DOT_FADE = vec2(.19, .5);
const int STAR_COUNT = 3;
const int MAX_PATH_POINTS = ${rt};
const float STAR_GAP = .015;
const float MIN_GAP_PX = .75;
const float STAR_STROKE = .011;
const float STAR_STRETCH = 1.18;
const float STAR_CURVE = 1.35;
const float STAR_PULSE = .075;
const float STAR_SPEED = 2.15;
const vec2 STAR_FADE = vec2(1.5, 4.);
const vec2 CAST_OFFSET = vec2(.008, .045);
const float CAST_SPREAD = .095;
const float CAST_DEPTH = .23;
const float CONTACT_DEPTH = .28;
const float CONTACT_SPREAD = .034;
const float PAPER_LIP = .014;
const float PAPER_BEVEL = .012;
const float FOLD_SHADOW = .46;
const float FOLD_SPREAD = .106;
const float FOLD_SOFTNESS = .06;
const float FOLD_TINT = .19;
const float FOLD_RANGE = .36;
const float FOLD_BRIGHT = .089;
const float FOLD_DARK = .032;
const float FOLD_RIM = .009;
const float BACK_LIGHT = .32;
const float CREASE_SHADE = .28;
const float EDGE_TINT = .66;
const float EDGE_GLINT = .68;
uniform vec3 uInk;
uniform vec4 uStars[STAR_COUNT];
uniform vec4 uPaths[MAX_PATH_POINTS];
uniform vec3 uEyes[2];
uniform vec2 uCounts;
uniform vec4 uFold;
uniform vec2 uLight;

float bell(float x, float width) {
  float t = x / width;
  return exp(-t * t);
}

vec3 iridescence(float t) {
  vec3 color = mix(PINK, LILAC, smoothstep(LILAC_RANGE.x, LILAC_RANGE.y, t));
  color = mix(color, SKY, smoothstep(SKY_RANGE.x, SKY_RANGE.y, t));
  color = mix(color, MINT, smoothstep(MINT_RANGE.x, MINT_RANGE.y, t));
  color = mix(color, HONEY, smoothstep(HONEY_RANGE.x, HONEY_RANGE.y, t));
  color = mix(color, ROSE, smoothstep(ROSE_RANGE.x, ROSE_RANGE.y, t));
  float high = max(uColor.r, max(uColor.g, uColor.b));
  float low = min(uColor.r, min(uColor.g, uColor.b));
  float spread = high - low;
  float value = (high + low) * .5;
  float silver = smoothstep(0., INK_FADE, min(value, 1. - value));
  vec3 ink = mix(color, PAPER, value * INK_HIGHLIGHT);
  float middle = (SILVER_MIDTONES.x + SILVER_MIDTONES.y) * .5;
  float anchor = clamp(value, SILVER_MIDTONES.x, SILVER_MIDTONES.y);
  float pivot = mix(anchor, middle, smoothstep(0., SILVER_CHROMA, spread));
  float tone = min((value - pivot) * SILVER_CONTRAST, SILVER_LIFT_LIMIT);
  float weight = tone < 0. ? smoothstep(0., SHADOW_FADE, value) : silver;
  vec3 metal = mix(ink, mix(SILVER, color, SILVER_TINT), silver) + tone * weight;
  float phase = (t - .5) * HUE_SWEEP;
  vec3 neutral = HUE_AXIS * dot(HUE_AXIS, uColor);
  vec3 pigment = neutral + (uColor - neutral) * cos(phase) + cross(HUE_AXIS, uColor) * sin(phase);
  float intensity = mix(DYE_RANGE.x, DYE_RANGE.y, spread);
  vec3 dye = mix(PAPER, clamp(pigment, 0., 1.), intensity + PEARL_LIGHT * cos(TAU * t));
  return mix(metal, mix(dye, color, OPAL_MIX), smoothstep(0., FULL_CHROMA, spread));
}

float halftone() {
  float footprint = uPixel / DOT_PITCH;
  float amount = smoothstep(PRINT_RANGE.x, PRINT_RANGE.y, dot(DOT_SLOPE, p));
  vec2 uv = p / DOT_PITCH;
  uv.x += .5 * mod(floor(uv.y), 2.);
  float d = length(fract(uv) - .5);
  float width = footprint * AA_WIDTH;
  float dots = 1. - smoothstep(-width, width, d - DOT_SIZE * amount);
  return dots * amount * (1. - smoothstep(DOT_FADE.x, DOT_FADE.y, footprint));
}

float band(float phase, vec3 profile) {
  return profile.z * bell(phase - profile.x, profile.y);
}

vec3 foil(float edge) {
  float shift = sin(uLight.x * GLINT_SPEED);
  float hue = dot(p, SPECTRUM) + .5 - DRIFT * shift - TILT * uLight.y;
  vec3 color = iridescence(hue);
  color = mix(color, uInk, DOT_INK * halftone());
  float shine = dot(p, SHINE) - GLINT_CENTER - GLINT_RANGE * shift - GLINT_TILT * uLight.y;
  float ribbon = band(shine, MAIN_GLINT) + band(shine, MAIN_GLOW);
  ribbon += band(shine, SECOND_GLINT) + band(shine, SECOND_GLOW);
  float sheen = GLOSS * ribbon + EDGE_SHINE * bell(edge + EDGE_WIDTH, EDGE_WIDTH);
  return mix(color, PAPER, sheen);
}

vec2 eyePoint(int side, int index) {
  vec4 pair = uPaths[index];
  return side == 0 ? pair.xy : pair.zw;
}

float printMask() {
  float gap = max(STAR_GAP, MIN_GAP_PX * uPixel);
  float reach = gap + AA_WIDTH * uPixel;
  float nearest = reach * reach;
  for (int side = 0; side < 2; ++side) {
    int n = int(uCounts[side]);
    vec3 eye = uEyes[side];
    if (n == 0 || length(p - eye.xy) > eye.z + reach) continue;
    vec2 a = eyePoint(side, n - 1);
    for (int i = 0; i < n; ++i) {
      vec2 b = eyePoint(side, i);
      vec2 edge = b - a;
      float t = clamp(dot(p - a, edge) / max(dot(edge, edge), MIN_EDGE_SQUARED), 0., 1.);
      vec2 offset = p - a - edge * t;
      nearest = min(nearest, dot(offset, offset));
      a = b;
    }
  }
  return 1. - coverage(sqrt(nearest) - gap);
}

vec3 printStars(vec3 color) {
  for (int i = 0; i < STAR_COUNT; ++i) {
    vec4 star = uStars[i];
    float pulse = 1. + STAR_PULSE * sin(STAR_SPEED * uLight.x + star.w);
    float r = star.z * pulse;
    vec2 q = abs(p - star.xy) / vec2(1., STAR_STRETCH);
    float c = r * STAR_CURVE;
    vec2 tip = vec2(max(q.x, q.y) - r, min(q.x, q.y));
    float d = tip.x * c > tip.y * (c - r)
      ? length(tip)
      : length(vec2(c - r, c)) - length(q - c);
    float stroke = coverage(d - STAR_STROKE);
    float fade = smoothstep(STAR_FADE.x, STAR_FADE.y, r / uPixel);
    if (stroke > 0. && fade > 0.) {
      vec3 print = mix(mix(color, uInk, stroke), PAPER, coverage(d));
      color = mix(color, print, fade * printMask());
    }
  }
  return color;
}

vec3 corner(vec3 color, float crease, float paper) {
  if (crease < -FOLD_RANGE || crease > uPixel) return color;
  vec2 reflected = p - 2. * crease * uFold.xy;
  float edge = edgeDistance(reflected) - paper;
  float shadow = 1. - smoothstep(-FOLD_SOFTNESS, FOLD_SPREAD, edge);
  color = mix(color, SHADOW, FOLD_SHADOW * shadow);
  vec3 back = mix(PEARL, clamp(uColor + BACK_LIGHT, 0., 1.), FOLD_TINT);
  float light = smoothstep(0., FOLD_BRIGHT, -crease);
  back = mix(back, PAPER, light);
  back = mix(back, SHADOW, CREASE_SHADE * bell(crease, FOLD_DARK));
  back = mix(back, PEARL, EDGE_TINT * bell(edge + FOLD_DARK, FOLD_DARK));
  back = mix(back, PAPER, EDGE_GLINT * bell(edge, FOLD_RIM));
  return mix(color, back, coverage(edge));
}

void main() {
  float edge = edgeDistance(p);
  float paper = uFold.w;
  float crease = dot(p, uFold.xy) - uFold.z;
  float cut = max(edge - paper, crease);
  float shadow = 0.;
  if (cut > -uPixel && cut < CAST_SPREAD + length(CAST_OFFSET)) {
    float castEdge = max(edgeDistance(p - CAST_OFFSET) - paper, crease - dot(CAST_OFFSET, uFold.xy));
    shadow = CAST_DEPTH * (1. - smoothstep(-CAST_SPREAD, CAST_SPREAD, castEdge));
    shadow += CONTACT_DEPTH * (1. - smoothstep(0., CONTACT_SPREAD, cut));
  }
  float ink = max(INK_WEIGHT, min(paper * .5, uPixel * MIN_INK_PX));
  vec3 stock = mix(PAPER_EDGE, PAPER, smoothstep(0., PAPER_BEVEL, paper - edge));
  vec3 printColor = mix(uInk, printStars(foil(edge)), coverage(edge));
  vec3 color = mix(stock, printColor, coverage(edge - ink));
  color = corner(color, crease, paper);
  float lip = cut - PAPER_LIP * smoothstep(0., 1., p.y);
  float alpha = coverage(lip);
  color = mix(PAPER_EDGE, color, coverage(cut));
  float shade = (1. - alpha) * shadow;
  result = vec4(color * alpha + SHADOW * shade, alpha + shade);
}
`});function Pa(t,e){let{radii:o}=t.body,n=0,r=0;for(let f=0;f<U;f++)n=Math.max(n,o[f]*ba[f]);for(let f of t.eyes)for(let i of f.points)r=Math.max(r,i.x*Ns+i.y*bs);let s=n+Ls,a=La+wa*Math.sin(e*Oa+t.transform.roll),c=Math.max(s-a,(s+r+Na)/2);return[Ns,bs,c,Ls]}function Da(t,e){let o=it(t,ct,ys),n=new Float32Array(ws.length*4),r=new Float32Array(rt*4);function s(c){if(o.set("uCounts",c[0]?.points.length??0,c[1]?.points.length??0),!c.length)return;for(let[f,i]of c.entries()){let l=0;for(let u=0;u<i.points.length;u++){let{x:d,y:p}=i.points[u],E=4*u+2*f;r[E]=d,r[E+1]=p,l=Math.max(l,(d-i.x)**2+(p-i.y)**2)}o.set(`uEyes[${f}]`,i.x,i.y,Math.sqrt(l))}o.setArray("uPaths",r,4)}function a(c,f,i,l){let{pose:u,localPixel:d}=Ke(e,o,c,f.body,i,ga),{clock:p}=l;o.set("uInk",...gs),o.set("uFold",...Pa(c,p)),o.set("uLight",p,u.roll),s(c.eyes);for(let[E,[h,A,T,m]]of ws.entries()){let C=j(h),I=A*c.body.radii[Math.round(C/Y*U)],g=Math.cos(C)*I,v=Math.sin(C)*I;n.set([g,v,T,m],E*4)}if(o.setArray("uStars",n,4),t.drawArrays(t.TRIANGLE_STRIP,0,4),c.eyes.length){e.place(e.path,u,i);for(let E of c.eyes)e.drawPath(E.points,gs,_t*d)}}return{drawBody:a,dispose:o.dispose}}var ga=.923,gs,Ls=.103,La=.185,Na=.09,Jo,Ns,bs,ba,wa=.012,Oa=1.6,ws;var Os=k(()=>{z();B();vt();yt();$o();Rs();gs=[.102,.073,.195],Jo=j(35),Ns=Math.cos(Jo),bs=Math.sin(Jo),ba=Float32Array.from({length:U},(t,e)=>Math.cos(e*Y/U-Jo)),ws=[[219,.713,.093,0],[235,.759,.041,1],[111,.7,.072,2]]});var Ze=`
const float DIODE_RADIUS = .342;
const float DIODE_AA = .68;
const float LENS_TILT = .12;
const float LENS_GAIN = .23;
const float LENS_POWER = 15.;
uniform vec3 uGrid;

vec2 withinCell() {
  return fract(p / uGrid.x + .5) - .5;
}

float disk(float r, float radius) {
  float w = DIODE_AA * uGrid.y;
  return 1. - smoothstep(radius - w, radius + w, r);
}

float lens(vec2 uv) {
  vec2 highlight = uv + LENS_TILT;
  return 1. + LENS_GAIN * exp(-LENS_POWER * dot(highlight, highlight));
}
`;var tn=()=>{};var Ps;var Ds=k(()=>{Qo();tn();Ps=je+Ze+`
const float RIM = .034;
const float TRIM = .009;
const float THICKNESS = .027;
const float SHADOW_WIDTH = .065;
const float SHADOW_DEPTH = .27;
const float GLASS_INSET = .03;
const float EDGE_FALLOFF = .10;
const vec3 GRAPHITE = vec3(.034, .037, .066);
const vec3 METAL = vec3(.43, .44, .52);
const vec2 LIGHT = vec2(-.52, -.85);
const vec2 REFLECTION = vec2(-.32, -.95);
const float REFLECTION_BIAS = .38;
const float REFLECTION_SHARPNESS = 10.;
const float REFLECTION_STRENGTH = .29;
const float GLASS_TINT = .064;
const float GLASS_REFLECTION = .088;
const float PANEL_GLOW = .039;
const float LAMP_TINT = .044;
const float LAMP_BASE = .031;
const float LAMP_FALLOFF = .22;
const float LAMP_COVERAGE = .38;
const float BEZEL_TINT = .15;
const float BEZEL_SHADE = .25;
const float EDGE_LIGHT = .42;
const float GRAZE = .19;
const float GLINT = .21;
const float GLINT_POWER = 16.;
const float RECESS = .52;
const float SHELL = .31;
const float SIDE = .048;
uniform float uRoll;

vec3 glass(float edge) {
  vec2 uv = withinCell();
  float r = length(uv);
  vec2 center = p - uv * uGrid.x;
  float sweep = dot(REFLECTION, p) - REFLECTION_BIAS - uRoll;
  float light = smoothstep(0., 1., sweep) + REFLECTION_STRENGTH * exp(-REFLECTION_SHARPNESS * sweep * sweep);
  vec3 panel = GRAPHITE + uColor * GLASS_TINT;
  panel += GLASS_REFLECTION * light;
  panel += PANEL_GLOW * smoothstep(0., 1., dot(p, -REFLECTION));
  vec3 sites = LAMP_BASE + uColor * LAMP_TINT;
  float visible = smoothstep(GLASS_INSET, EDGE_FALLOFF, -edge);
  float lamp = disk(r, DIODE_RADIUS) * lens(uv);
  float contrast = 1. + LAMP_FALLOFF * dot(REFLECTION, center);
  panel += sites * contrast * visible * mix(LAMP_COVERAGE, lamp, uGrid.z);
  return panel * mix(RECESS, 1., smoothstep(0., EDGE_FALLOFF, -edge));
}

void main() {
  float edge = edgeDistance(p);
  vec2 normal = vec2(dFdx(edge), -dFdy(edge));
  normal /= max(length(normal), ANGLE_EPSILON);
  float facing = dot(normal, LIGHT);
  float light = BEZEL_SHADE + EDGE_LIGHT * (.5 + .5 * facing);
  light += GLINT * pow(abs(facing), GLINT_POWER);
  vec3 metal = METAL + BEZEL_TINT * uColor;
  vec3 finish = metal * (light + GRAZE * abs(facing));
  float outer = edge - RIM;
  float trim = coverage(outer + TRIM) - coverage(edge - TRIM);
  finish = min(finish + trim * light * metal, vec3(1.));
  vec3 color = mix(finish, glass(edge), coverage(edge));
  float side = outer;
  if (outer > -uPixel && outer < THICKNESS + SHADOW_WIDTH) {
    side = min(side, edgeDistance(p - vec2(0., THICKNESS)) - RIM);
  }
  vec3 casing = mix(GRAPHITE + SIDE * uColor, finish * SHELL, 1. - max(0., normal.y));
  color = mix(casing, color, coverage(outer));
  float mask = coverage(side);
  float shadow = SHADOW_DEPTH * (1. - smoothstep(-SHADOW_WIDTH, SHADOW_WIDTH, side));
  result = vec4(color * mask, mask + (1. - mask) * shadow);
}
`});var Ms;var Fs=k(()=>{Pe();tn();Ms=Wt+Ze+`
const float CELL_FILTER = .76;
const float LIT_RADIUS = .389;
const float BLOOM_RADIUS = .12;
const float BLOOM_GAIN = .21;
const float NEAR_GAIN = .092;
const float NEAR_RADIUS = .044;
const float EMITTER_GAIN = .99;
const float CORE_GAIN = .61;
const float CORE_FALLOFF = 9.;
const float EDGE_GAIN = .235;
const float ICON_HIGHLIGHT = .64;
const float MIN_STROKE_PX = .13;

void main() {
  vec2 uv = withinCell();
  float pitch = uGrid.x;
  float pixel = pitch * uGrid.y;
  float detail = uGrid.z;
  vec2 offset = uv * pitch * detail;
  vec2 normal;
  float edge = distanceToPath(p - offset, normal);
  float shell = max(0., edge + sign(edge) * dot(normal, offset));
  float w = mix(ANTIALIAS_HALF_WIDTH * pixel, CELL_FILTER * pitch, detail);
  float power = 1. - smoothstep(-w, w, edge - (1. - detail) * MIN_STROKE_PX * pixel);
  float r = length(uv);
  float near = 1. - smoothstep(0., NEAR_RADIUS, shell);
  float bloom = 1. - smoothstep(0., BLOOM_RADIUS, shell);
  float glow = BLOOM_GAIN * bloom * bloom + NEAR_GAIN * near;
  float led = power * mix(1., disk(r, LIT_RADIUS), detail);
  float hot = CORE_GAIN * power * mix(1., exp(-CORE_FALLOFF * r * r), detail);
  vec3 peak = vec3(max(tint.r, max(tint.g, tint.b)));
  vec3 light = mix(tint * EMITTER_GAIN * lens(uv), peak, hot + EDGE_GAIN * power);
  light = mix(mix(tint, peak, ICON_HIGHLIGHT), light, detail);
  vec3 rgb = mix(glow * tint, light, led);
  result = vec4(rgb, glow + led * (1. - glow));
}
`});function $a(t){let e=Math.max(...t),o=Math.min(...t),n=(e+o)/2,r=e-o,s=1-F(r,0,Xa),a=s*(1-F(n,0,Gs)),c=s*F(n,1-Gs,1),f=(1-a-c)*y(qa,Va,n),i=F(r,0,Ya),l=e===0?0:y(ja,1,e)/e,u=o*(1-F(r,0,Ka));function d(p){let E=Ba[p]*a+Wa[p]*c+f,h=t[p]*l-(e-t[p])*u;return y(E,h,i)}return[d(0),d(1),d(2)]}function Qa(t){return Math.hypot(2/Ma,Fa*nt/(t*Hs))}function Ja(t,e){let o=it(t,ct,Ps),n;try{n=it(t,ct,Ms)}catch(a){throw o.dispose(),a}function r(a,c,f,i){let l=$a(c.body),u=y(Za,1,Math.max(...c.body)),d=[l[0]*u,l[1]*u,l[2]*u],{pose:p,localPixel:E}=Ke(e,o,a,d,f,Hs),h=Qa(i.size),A=F(h/E,ka,Ua),T=F(1/h,Ga,Ha)*A;if(o.set("uGrid",h,E/h,A),o.set("uRoll",p.roll),t.drawArrays(t.TRIANGLE_STRIP,0,4),a.eyes.length){e.place(n,p,f),n.set("uGrid",h,E/h,T);for(let m of a.eyes)e.uploadPath(n,m.points,za+E),n.set("tint",...l),t.drawArrays(t.TRIANGLE_STRIP,0,4)}}function s(){n.dispose(),o.dispose()}return{drawBody:r,dispose:s}}var Hs=.972,Ma=56,Fa=2.3,Ga=6,Ha=16,ka=1.4,Ua=3.1,za=.12,Ba,Wa,Gs=.34,qa=.66,Va=.92,Xa=.045,Ya=.08,Ka=.16,ja=.68,Za=.4;var ks=k(()=>{z();B();vt();yt();$o();Ds();Fs();Ba=[.69,.84,1],Wa=[.32,.73,1]});function hi(t,e){if(!t||typeof t!=="object"||Array.isArray(t))throw TypeError(`Expected an object for ${e}`)}function J(t,e,o){hi(t,o);for(let n of Object.keys(t))if(!e.includes(n))throw TypeError(`Unknown ${o} field "${n}"`)}function oo(t,e,o){if(J(t,e,o),"name"in t&&typeof t.name!=="string")throw TypeError(`Expected a name string for ${o}`)}function lt(t,e,o=-1/0,n=1/0){if(!Number.isFinite(t)||t<o||t>n)throw RangeError(`Invalid ${e}: ${t}`);return t}function ut(t){let e=new Map(t.map((n)=>[n.id,n]));function o(n){return e.get(n)}return o}var io="#000000",te="#ffffff",mi=[{id:"ink",light:io,dark:te},{id:"brown",light:"#a16c39",dark:"#a36e3a"},{id:"red",light:"#fb2c3f",dark:"#fe3342"},{id:"orange",light:"#fe6a10",dark:"#fd690d"},{id:"amber",light:"#f69312",dark:"#f79411"},{id:"green",light:"#13c16f",dark:"#13c16f"},{id:"turquoise",light:"#15b8a3",dark:"#15baa6"},{id:"blue",light:"#1e86fc",dark:"#1f87fc"},{id:"purple",light:"#905afa",dark:"#935efd"},{id:"pink",light:"#f93498",dark:"#fd369b"},{id:"gray",light:"#959595",dark:"#777777"}],ee=mi,oe="ink",Tn=Symbol("color"),no=["body","eyes"],Ai=ut(ee.map(({id:t,light:e,dark:o})=>({id:t,light:An(e),dark:An(o)})));function bt(t){let e=Number.parseInt(t.slice(1),16);return[(e>>16)/255,(e>>8&255)/255,(e&255)/255]}function Cn(t,e){return Object.freeze({body:Object.freeze(t),eyes:Object.freeze(e)})}function An(t){return Cn(bt(t),bt(t===te?io:te))}function ro(t){return typeof t==="string"&&/^#[\da-f]{6}$/i.test(t)}function Ti(t){let e=(n)=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4,o=.2126*e(t[0])+.7152*e(t[1])+.0722*e(t[2]);return bt((o+.05)**2>.052500000000000005?io:te)}function so({body:t,eyes:e}){if(!ro(t)||e!==void 0&&!ro(e))throw TypeError("Expected a six-digit hex color");let o=bt(t);return Cn(o,e===void 0?Ti(o):bt(e))}function co(t){if(oo(t,[...no,"dark","name"],"color"),t.dark!==void 0)J(t.dark,no,"dark");let e=so(t),o=t.dark?so({...t,...t.dark}):e,n={light:e,dark:o};return Object.freeze({name:t.name??"custom",[Tn]:n})}function ao(t,e){if(typeof t==="string")return ro(t)?so({body:t}):Ai(t)?.[e];return t?.[Tn]?.[e]}function _n(t,e){return t===e||no.every((o)=>t[o].every((n,r)=>n===e[o][r]))}z();z();function ie(t,e){let o=[];for(let n=0;n<t.length-1;n+=3){let r=t[n],s=t[n+1],a=t[n+2],c=t[n+3];for(let f=0;f<e;f++){let i=f/e,l=1-i,u=l**3,d=3*i*l**2,p=3*i**2*l,E=i**3;o.push({x:u*r.x+d*s.x+p*a.x+E*c.x,y:u*r.y+d*s.y+p*a.y+E*c.y})}}return o}function In(t){let e=t.replace(/([MCLZ])/g," $1 ").trim().split(/[\s,]+/);if(e[0]!=="M"||e.at(-1)!=="Z")throw Error("Expected a closed SVG path");let o=1;function n(){let f=Number(e[o++]),i=Number(e[o++]);if(!Number.isFinite(f)||!Number.isFinite(i))throw Error("Expected an SVG coordinate pair");return{x:f,y:i}}let r=n(),s=[r];function a(f){s.push(s.at(-1),f,f)}while(o<e.length-1){let f=e[o++];if(f==="C")s.push(n(),n(),n());else if(f==="L")a(n());else throw Error(`Unsupported SVG path command: ${f}`)}let c=s.at(-1);if(c.x!==r.x||c.y!==r.y)a(r);return s}function ce(t){let e=Number(t.toFixed(12));return e===0?0:e}z();B();var dt=Array.from({length:U},(t,e)=>e/U*Y);function Pt(t,e){let o=xn(e/Y)*t.length,n=Math.floor(o),r=t[n%t.length],s=t[(n+1)%t.length];return y(r,s,o-n)}function lo(t,e,o){if(t===e||o===0)return t;if(o===1)return e;return e.map((n,r)=>y(t[r],n,o))}var Ci=740,_i=10,vn=20.2,Ii=ce(vn/ne);function yn(t,e,o){if(t<=0||Math.abs(e)>=o)return 1/0;return t-Math.sqrt(o**2-e**2)}function Rn(t,e){let o=In(t),n=(o.length-1)/3,r=Math.max(_i,Math.ceil(Ci/n)),s=ie(o,r),a=[],c=[];for(let f of dt){let i=Math.cos(f),l=Math.sin(f),u=0,d=1/0;for(let p=0;p<s.length;p++){let{x:E,y:h}=s[p],A=s[(p+1)%s.length],T=E*i+h*l,m=E*l-h*i,C=A.x*l-A.y*i;if(m*C<=0&&m!==C){let I=m/(m-C);u=Math.max(u,T+I*((A.x-E)*i+(A.y-h)*l))}d=Math.min(d,yn(T,m,vn))}a.push(e?1:ce(u/ne)),c.push(ce(d/ne))}return{radii:a,safeRadii:c}}function Sn(t){return t.length===dt.length?[...t]:dt.map((e)=>Pt(t,e))}function gn(t,e){let o=Sn(t);if(!o.some((s)=>s>0))throw RangeError("Shape must have a positive radius after resampling");if(e!==void 0)return{radii:o,safeRadii:Sn(e)};let n=o.map((s,a)=>({x:s*Math.cos(dt[a]),y:s*Math.sin(dt[a])})),r=dt.map((s,a)=>{let c=Math.cos(s),f=Math.sin(s),i=o[a];for(let l of n){let u=l.x*c+l.y*f,d=l.x*f-l.y*c;i=Math.min(i,yn(u,d,Ii))}return Math.max(0,i)});return{radii:o,safeRadii:r}}z();B();var Ln=new WeakMap,le=new WeakMap;function bn(t){return le.get(t)??t.radii}function Nn(t,e){if(!Array.isArray(e))throw TypeError("Expected an array for "+t);if(e.length===0)throw RangeError(`${t} must contain at least one radius`);for(let o of e)if(!Number.isFinite(o)||o<0)throw RangeError(`${t} must contain finite, nonnegative radii`)}function wn(t){let e=Ln.get(t);if(e)return e;let{radii:o,safeRadii:n,zoom:r,shiftY:s,faceY:a=0,travel:c=re}=t;if(Nn("radii",o),n!==void 0)Nn("safeRadii",n);if(!Array.isArray(c)||c.length!==2)throw TypeError("Expected a travel pair");if(![r,s,a,c[0],c[1]].every(Number.isFinite))throw RangeError("Shape zoom, shiftY, faceY and travel must be finite");if(r<=0)throw RangeError("Shape must have positive zoom");let f={...gn(o,n),zoom:r,shiftY:s,faceY:a,travel:c},i=o.length===f.radii.length&&Object.isFrozen(o)?o:Object.freeze([...f.radii]);return le.set(f,i),Ln.set(t,f),f}function On(t,e,o){if(t===e||o===0){if(!le.has(t))le.set(t,Object.freeze([...t.radii]));return t}if(o===1)return e;return{radii:lo(t.radii,e.radii,o),safeRadii:lo(t.safeRadii,e.safeRadii,o),faceY:y(t.faceY,e.faceY,o),travel:[y(t.travel[0],e.travel[0],o),y(t.travel[1],e.travel[1],o)],zoom:y(t.zoom,e.zoom,o),shiftY:y(t.shiftY,e.shiftY,o)}}var Pn={circle:`M 100 0
    C 100 4.363 99.714 8.727 99.145 13.053
    C 98.575 17.379 97.722 21.667 96.593 25.882
    C 95.463 30.097 94.058 34.237 92.388 38.268
    C 90.718 42.3 88.784 46.221 86.603 50
    C 84.421 53.779 81.992 57.415 79.335 60.876
    C 76.679 64.338 73.796 67.625 70.711 70.711
    C 67.625 73.796 64.338 76.679 60.876 79.335
    C 57.415 81.992 53.779 84.421 50 86.603
    C 46.221 88.784 42.3 90.718 38.268 92.388
    C 34.237 94.058 30.097 95.463 25.882 96.593
    C 21.667 97.722 17.379 98.575 13.053 99.145
    C 8.727 99.714 4.363 100 0 100
    C -4.363 100 -8.727 99.714 -13.053 99.145
    C -17.379 98.575 -21.667 97.722 -25.882 96.593
    C -30.097 95.463 -34.237 94.058 -38.268 92.388
    C -42.3 90.718 -46.221 88.784 -50 86.603
    C -53.779 84.421 -57.415 81.992 -60.876 79.335
    C -64.338 76.679 -67.625 73.796 -70.711 70.711
    C -73.796 67.625 -76.679 64.338 -79.335 60.876
    C -81.992 57.415 -84.421 53.779 -86.603 50
    C -88.784 46.221 -90.718 42.3 -92.388 38.268
    C -94.058 34.237 -95.463 30.097 -96.593 25.882
    C -97.722 21.667 -98.575 17.379 -99.145 13.053
    C -99.714 8.727 -100 4.363 -100 0
    C -100 -4.363 -99.714 -8.727 -99.145 -13.053
    C -98.575 -17.379 -97.722 -21.667 -96.593 -25.882
    C -95.463 -30.097 -94.058 -34.237 -92.388 -38.268
    C -90.718 -42.3 -88.784 -46.221 -86.603 -50
    C -84.421 -53.779 -81.992 -57.415 -79.335 -60.876
    C -76.679 -64.338 -73.796 -67.625 -70.711 -70.711
    C -67.625 -73.796 -64.338 -76.679 -60.876 -79.335
    C -57.415 -81.992 -53.779 -84.421 -50 -86.603
    C -46.221 -88.784 -42.3 -90.718 -38.268 -92.388
    C -34.237 -94.058 -30.097 -95.463 -25.882 -96.593
    C -21.667 -97.722 -17.379 -98.575 -13.053 -99.145
    C -8.727 -99.714 -4.363 -100 0 -100
    C 4.363 -100 8.727 -99.714 13.053 -99.145
    C 17.379 -98.575 21.667 -97.722 25.882 -96.593
    C 30.097 -95.463 34.237 -94.058 38.268 -92.388
    C 42.3 -90.718 46.221 -88.784 50 -86.603
    C 53.779 -84.421 57.415 -81.992 60.876 -79.335
    C 64.338 -76.679 67.625 -73.796 70.711 -70.711
    C 73.796 -67.625 76.679 -64.338 79.335 -60.876
    C 81.992 -57.415 84.421 -53.779 86.603 -50
    C 88.784 -46.221 90.718 -42.3 92.388 -38.268
    C 94.058 -34.237 95.463 -30.097 96.593 -25.882
    C 97.722 -21.667 98.575 -17.379 99.145 -13.053
    C 99.714 -8.727 100 -4.363 100 0
    Z`,triangle:`M -23.242 -100.086
    C -7.438 -113.562 7.438 -113.562 23.242 -100.086
    C 39.046 -86.61 55.778 -59.657 71.632 -32.197
    C 87.486 -4.737 102.462 23.23 106.231 43.655
    C 109.999 64.08 102.562 76.962 82.989 83.911
    C 63.416 90.859 31.708 91.873 0 91.873
    C -31.708 91.873 -63.416 90.859 -82.989 83.911
    C -102.562 76.962 -109.999 64.08 -106.231 43.655
    C -102.462 23.23 -87.486 -4.737 -71.632 -32.197
    C -55.778 -59.657 -39.046 -86.61 -23.242 -100.086
    Z`,diamond:`M -17.723 -104.748
    C -4.661 -112.82 4.661 -112.82 17.723 -104.748
    C 30.784 -96.676 47.587 -80.533 64.06 -64.06
    C 80.533 -47.587 96.676 -30.784 104.748 -17.723
    C 112.82 -4.661 112.82 4.661 104.748 17.723
    C 96.676 30.784 80.533 47.587 64.06 64.06
    C 47.587 80.533 30.784 96.676 17.723 104.748
    C 4.661 112.82 -4.661 112.82 -17.723 104.748
    C -30.784 96.676 -47.587 80.533 -64.06 64.06
    C -80.533 47.587 -96.676 30.784 -104.748 17.723
    C -112.82 4.661 -112.82 -4.661 -104.748 -17.723
    C -96.676 -30.784 -80.533 -47.587 -64.06 -64.06
    C -47.587 -80.533 -30.784 -96.676 -17.723 -104.748
    Z`,squircle:`M 91.74 0
    C 91.74 5.348 91.747 10.696 91.713 16.045
    C 91.68 21.393 91.604 26.742 91.347 32.084
    C 91.09 37.426 90.651 42.762 89.793 48.044
    C 88.935 53.327 87.658 58.556 85.566 63.483
    C 83.474 68.41 80.567 73.036 76.801 76.801
    C 73.036 80.567 68.41 83.474 63.483 85.566
    C 58.556 87.658 53.327 88.935 48.044 89.793
    C 42.762 90.651 37.426 91.09 32.084 91.347
    C 26.742 91.604 21.393 91.68 16.045 91.713
    C 10.696 91.747 5.348 91.74 0 91.74
    C -5.348 91.74 -10.696 91.747 -16.045 91.713
    C -21.393 91.68 -26.742 91.604 -32.084 91.347
    C -37.426 91.09 -42.762 90.651 -48.044 89.793
    C -53.327 88.935 -58.556 87.658 -63.483 85.566
    C -68.41 83.474 -73.036 80.567 -76.801 76.801
    C -80.567 73.036 -83.474 68.41 -85.566 63.483
    C -87.658 58.556 -88.935 53.327 -89.793 48.044
    C -90.651 42.762 -91.09 37.426 -91.347 32.084
    C -91.604 26.742 -91.68 21.393 -91.713 16.045
    C -91.747 10.696 -91.74 5.348 -91.74 0
    C -91.74 -5.348 -91.747 -10.696 -91.713 -16.045
    C -91.68 -21.393 -91.604 -26.742 -91.347 -32.084
    C -91.09 -37.426 -90.651 -42.762 -89.793 -48.044
    C -88.935 -53.327 -87.658 -58.556 -85.566 -63.483
    C -83.474 -68.41 -80.567 -73.036 -76.801 -76.801
    C -73.036 -80.567 -68.41 -83.474 -63.483 -85.566
    C -58.556 -87.658 -53.327 -88.935 -48.044 -89.793
    C -42.762 -90.651 -37.426 -91.09 -32.084 -91.347
    C -26.742 -91.604 -21.393 -91.68 -16.045 -91.713
    C -10.696 -91.747 -5.348 -91.74 0 -91.74
    C 5.348 -91.74 10.696 -91.747 16.045 -91.713
    C 21.393 -91.68 26.742 -91.604 32.084 -91.347
    C 37.426 -91.09 42.762 -90.651 48.044 -89.793
    C 53.327 -88.935 58.556 -87.658 63.483 -85.566
    C 68.41 -83.474 73.036 -80.567 76.801 -76.801
    C 80.567 -73.036 83.474 -68.41 85.566 -63.483
    C 87.658 -58.556 88.935 -53.327 89.793 -48.044
    C 90.651 -42.762 91.09 -37.426 91.347 -32.084
    C 91.604 -26.742 91.68 -21.393 91.713 -16.045
    C 91.747 -10.696 91.74 -5.348 91.74 0
    Z`,capsule:`M 0 -73.544
    C 8.803 -73.544 17.606 -73.519 26.417 -73.396
    C 35.229 -73.274 44.049 -73.054 52.767 -71.826
    C 61.485 -70.598 70.101 -68.363 78.015 -64.561
    C 85.928 -60.759 93.137 -55.39 98.907 -48.776
    C 104.677 -42.161 109.008 -34.302 111.778 -25.965
    C 114.547 -17.628 115.757 -8.814 115.757 0
    C 115.757 8.814 114.547 17.628 111.778 25.965
    C 109.008 34.302 104.677 42.161 98.907 48.776
    C 93.137 55.39 85.928 60.759 78.015 64.561
    C 70.101 68.363 61.485 70.598 52.767 71.826
    C 44.049 73.054 35.229 73.274 26.417 73.396
    C 17.606 73.519 8.803 73.544 0 73.544
    C -8.803 73.544 -17.606 73.519 -26.417 73.396
    C -35.229 73.274 -44.049 73.054 -52.767 71.826
    C -61.485 70.598 -70.101 68.363 -78.015 64.561
    C -85.928 60.759 -93.137 55.39 -98.907 48.776
    C -104.677 42.161 -109.008 34.302 -111.778 25.965
    C -114.547 17.628 -115.757 8.814 -115.757 0
    C -115.757 -8.814 -114.547 -17.628 -111.778 -25.965
    C -109.008 -34.302 -104.677 -42.161 -98.907 -48.776
    C -93.137 -55.39 -85.928 -60.759 -78.015 -64.561
    C -70.101 -68.363 -61.485 -70.598 -52.767 -71.826
    C -44.049 -73.054 -35.229 -73.274 -26.417 -73.396
    C -17.606 -73.519 -8.803 -73.544 0 -73.544
    Z`,hexagon:`M 39.932 -93.746
    C 49.918 -92.231 54.915 -89.345 61.22 -81.455
    C 67.524 -73.565 75.136 -60.67 82.623 -47.702
    C 90.109 -34.735 97.471 -21.695 101.152 -12.29
    C 104.833 -2.885 104.833 2.885 101.152 12.29
    C 97.471 21.695 90.109 34.735 82.623 47.702
    C 75.136 60.67 67.524 73.565 61.22 81.455
    C 54.915 89.345 49.918 92.231 39.932 93.746
    C 29.947 95.26 14.973 95.405 0 95.405
    C -14.973 95.405 -29.947 95.26 -39.932 93.746
    C -49.918 92.231 -54.915 89.345 -61.22 81.455
    C -67.524 73.565 -75.136 60.67 -82.623 47.702
    C -90.109 34.735 -97.471 21.695 -101.152 12.29
    C -104.833 2.885 -104.833 -2.885 -101.152 -12.29
    C -97.471 -21.695 -90.109 -34.735 -82.623 -47.702
    C -75.136 -60.67 -67.524 -73.565 -61.22 -81.455
    C -54.915 -89.345 -49.918 -92.231 -39.932 -93.746
    C -29.947 -95.26 -14.973 -95.405 0 -95.405
    C 14.973 -95.405 29.947 -95.26 39.932 -93.746
    Z`,pebble:`M 103.663 -0.968
    C 103.145 2.404 102.429 5.724 101.572 8.976
    C 100.716 12.227 99.687 15.408 98.541 18.512
    C 97.394 21.615 96.103 24.637 94.712 27.578
    C 93.321 30.519 91.81 33.373 90.213 36.147
    C 88.615 38.92 86.917 41.608 85.14 44.215
    C 83.363 46.821 81.5 49.345 79.561 51.786
    C 77.622 54.228 75.607 56.589 73.514 58.864
    C 71.422 61.14 69.258 63.335 67.015 65.438
    C 64.772 67.541 62.458 69.561 60.065 71.48
    C 57.672 73.398 55.208 75.227 52.666 76.942
    C 50.124 78.657 47.513 80.272 44.828 81.761
    C 42.143 83.25 39.391 84.625 36.575 85.864
    C 33.759 87.102 30.883 88.214 27.954 89.178
    C 25.025 90.143 22.046 90.968 19.029 91.641
    C 16.012 92.314 12.959 92.837 9.883 93.206
    C 6.808 93.576 3.711 93.789 0.608 93.851
    C -2.495 93.913 -5.604 93.817 -8.704 93.575
    C -11.804 93.334 -14.894 92.937 -17.964 92.402
    C -21.034 91.866 -24.081 91.182 -27.098 90.367
    C -30.115 89.552 -33.098 88.596 -36.044 87.517
    C -38.989 86.438 -41.893 85.226 -44.753 83.896
    C -47.613 82.566 -50.425 81.111 -53.186 79.54
    C -55.947 77.969 -58.656 76.279 -61.304 74.472
    C -63.953 72.665 -66.543 70.742 -69.061 68.7
    C -71.579 66.658 -74.031 64.503 -76.393 62.224
    C -78.755 59.946 -81.04 57.554 -83.213 55.039
    C -85.386 52.523 -87.466 49.896 -89.409 47.147
    C -91.352 44.398 -93.18 41.54 -94.844 38.569
    C -96.508 35.599 -98.032 32.526 -99.365 29.358
    C -100.697 26.189 -101.863 22.933 -102.812 19.603
    C -103.761 16.273 -104.518 12.876 -105.038 9.437
    C -105.558 5.997 -105.863 2.518 -105.921 -0.968
    C -105.978 -4.455 -105.804 -7.947 -105.382 -11.408
    C -104.959 -14.868 -104.296 -18.297 -103.395 -21.656
    C -102.495 -25.015 -101.355 -28.303 -100 -31.488
    C -98.645 -34.672 -97.063 -37.748 -95.296 -40.693
    C -93.529 -43.638 -91.557 -46.443 -89.438 -49.099
    C -87.319 -51.755 -85.026 -54.248 -82.626 -56.584
    C -80.226 -58.92 -77.688 -61.079 -75.082 -63.086
    C -72.476 -65.093 -69.771 -66.92 -67.032 -68.608
    C -64.293 -70.296 -61.49 -71.814 -58.681 -73.213
    C -55.873 -74.612 -53.031 -75.858 -50.201 -77.009
    C -47.37 -78.16 -44.53 -79.184 -41.707 -80.135
    C -38.885 -81.086 -36.065 -81.937 -33.26 -82.734
    C -30.456 -83.532 -27.658 -84.256 -24.864 -84.938
    C -22.07 -85.62 -19.277 -86.25 -16.473 -86.84
    C -13.669 -87.43 -10.853 -87.98 -8.011 -88.482
    C -5.169 -88.984 -2.3 -89.449 0.608 -89.847
    C 3.517 -90.245 6.466 -90.599 9.461 -90.858
    C 12.457 -91.118 15.503 -91.316 18.593 -91.387
    C 21.684 -91.458 24.826 -91.443 28 -91.268
    C 31.174 -91.092 34.392 -90.801 37.618 -90.319
    C 40.845 -89.838 44.097 -89.21 47.325 -88.369
    C 50.553 -87.528 53.777 -86.514 56.939 -85.274
    C 60.102 -84.034 63.223 -82.602 66.241 -80.942
    C 69.259 -79.283 72.194 -77.422 74.985 -75.345
    C 77.776 -73.269 80.44 -70.993 82.925 -68.524
    C 85.41 -66.056 87.727 -63.403 89.838 -60.59
    C 91.948 -57.776 93.855 -54.804 95.539 -51.71
    C 97.223 -48.616 98.677 -45.397 99.903 -42.098
    C 101.128 -38.798 102.109 -35.413 102.866 -31.988
    C 103.623 -28.563 104.132 -25.093 104.432 -21.62
    C 104.731 -18.148 104.791 -14.668 104.662 -11.217
    C 104.532 -7.766 104.18 -4.341 103.663 -0.968
    Z`,cloud:`M 103.788 -7.624
    C 105.246 -4.278 106.38 -0.787 107.157 2.779
    C 107.933 6.346 108.362 9.99 108.427 13.64
    C 108.492 17.289 108.2 20.946 107.551 24.538
    C 106.902 28.13 105.9 31.658 104.562 35.055
    C 103.225 38.451 101.552 41.715 99.576 44.785
    C 97.601 47.854 95.322 50.728 92.785 53.353
    C 90.249 55.978 87.45 58.35 84.45 60.429
    C 81.45 62.508 78.24 64.288 74.892 65.741
    C 71.543 67.194 68.046 68.312 64.478 69.083
    C 60.91 69.854 56.47 69.082 53.61 70.324
    C 50.75 71.566 49.191 74.892 46.731 76.948
    C 44.272 79.004 41.658 80.909 38.903 82.612
    C 36.149 84.314 33.26 85.826 30.266 87.119
    C 27.273 88.412 24.177 89.491 21.012 90.336
    C 17.848 91.182 14.616 91.797 11.355 92.17
    C 8.095 92.543 4.805 92.676 1.527 92.567
    C -1.752 92.458 -5.02 92.105 -8.238 91.519
    C -11.456 90.932 -14.624 90.108 -17.706 89.064
    C -20.788 88.02 -23.782 86.75 -26.656 85.283
    C -29.531 83.815 -32.262 82.085 -34.891 80.295
    C -37.52 78.505 -39.435 75.48 -42.408 74.572
    C -45.381 73.664 -49.7 74.859 -53.346 74.498
    C -56.992 74.137 -60.625 73.449 -64.166 72.422
    C -67.708 71.396 -71.17 70.047 -74.479 68.381
    C -77.788 66.715 -80.953 64.744 -83.909 62.491
    C -86.865 60.238 -89.619 57.71 -92.114 54.944
    C -94.608 52.179 -96.85 49.18 -98.793 45.998
    C -100.736 42.816 -102.384 39.451 -103.706 35.965
    C -105.028 32.478 -106.023 28.867 -106.678 25.199
    C -107.333 21.531 -107.641 17.803 -107.608 14.084
    C -107.575 10.365 -107.19 6.652 -106.474 3.013
    C -105.759 -0.626 -104.699 -4.193 -103.334 -7.624
    C -101.969 -11.056 -100.28 -14.352 -98.322 -17.459
    C -96.365 -20.565 -94.116 -23.479 -91.647 -26.158
    C -89.178 -28.836 -85.736 -31.054 -83.582 -33.442
    C -81.427 -35.829 -79.572 -38.142 -78.655 -40.837
    C -77.739 -43.531 -78.414 -47.012 -77.886 -50.071
    C -77.359 -53.131 -76.568 -56.159 -75.511 -59.099
    C -74.453 -62.039 -73.138 -64.896 -71.576 -67.618
    C -70.015 -70.34 -68.212 -72.931 -66.192 -75.343
    C -64.172 -77.755 -61.938 -79.992 -59.524 -82.014
    C -57.109 -84.036 -54.515 -85.844 -51.784 -87.41
    C -49.054 -88.975 -46.186 -90.296 -43.229 -91.357
    C -40.273 -92.417 -37.226 -93.211 -34.142 -93.735
    C -31.058 -94.26 -27.933 -94.507 -24.823 -94.487
    C -21.713 -94.467 -18.613 -94.168 -15.578 -93.615
    C -12.543 -93.063 -9.568 -92.239 -6.704 -91.186
    C -3.839 -90.133 -1.082 -88.828 1.527 -87.327
    C 4.135 -85.825 6.538 -83.531 8.874 -82.22
    C 11.209 -80.91 13.371 -79.459 15.817 -79.468
    C 18.263 -79.478 21.274 -81.504 24.133 -82.146
    C 26.991 -82.789 29.924 -83.187 32.876 -83.309
    C 35.828 -83.43 38.805 -83.292 41.749 -82.876
    C 44.693 -82.46 47.611 -81.78 50.443 -80.833
    C 53.276 -79.887 56.03 -78.682 58.651 -77.231
    C 61.272 -75.78 63.765 -74.088 66.082 -72.18
    C 68.399 -70.271 70.542 -68.149 72.473 -65.848
    C 74.403 -63.547 76.121 -61.068 77.599 -58.454
    C 79.076 -55.84 80.31 -53.09 81.284 -50.255
    C 82.257 -47.42 82.966 -44.497 83.406 -41.54
    C 83.846 -38.583 82.616 -35.167 83.905 -32.614
    C 85.194 -30.061 88.913 -28.062 91.346 -25.491
    C 93.779 -22.919 96.365 -20.168 98.449 -17.17
    C 100.534 -14.173 102.33 -10.971 103.788 -7.624
    Z`,droplet:`M 0 -118.65
    C 5.408 -118.65 10.817 -115.405 15.405 -111.625
    C 19.993 -107.846 23.762 -103.532 27.473 -99.1
    C 31.185 -94.668 34.84 -90.117 38.478 -85.571
    C 42.116 -81.025 45.736 -76.484 49.335 -71.921
    C 52.934 -67.357 56.511 -62.772 59.99 -58.114
    C 63.469 -53.455 66.85 -48.724 70.059 -43.877
    C 73.269 -39.029 76.307 -34.066 79.049 -28.942
    C 81.791 -23.817 84.237 -18.531 86.225 -13.069
    C 88.213 -7.607 89.743 -1.969 90.625 3.767
    C 91.507 9.503 91.741 15.337 91.461 21.143
    C 91.18 26.948 90.385 32.726 89.067 38.383
    C 87.749 44.041 85.909 49.58 83.548 54.888
    C 81.186 60.196 78.305 65.273 74.948 70.014
    C 71.591 74.755 67.759 79.159 63.527 83.139
    C 59.295 87.118 54.663 90.672 49.729 93.738
    C 44.795 96.804 39.558 99.382 34.125 101.439
    C 28.692 103.497 23.062 105.034 17.342 106.051
    C 11.622 107.067 5.811 107.562 0 107.562
    C -5.811 107.562 -11.622 107.067 -17.342 106.051
    C -23.062 105.034 -28.692 103.497 -34.125 101.439
    C -39.558 99.382 -44.795 96.804 -49.729 93.738
    C -54.663 90.672 -59.295 87.118 -63.527 83.139
    C -67.759 79.159 -71.591 74.755 -74.948 70.014
    C -78.305 65.273 -81.186 60.196 -83.548 54.888
    C -85.909 49.58 -87.749 44.041 -89.067 38.383
    C -90.385 32.726 -91.18 26.948 -91.461 21.143
    C -91.741 15.337 -91.507 9.503 -90.625 3.767
    C -89.743 -1.969 -88.213 -7.607 -86.225 -13.069
    C -84.237 -18.531 -81.791 -23.817 -79.049 -28.942
    C -76.307 -34.066 -73.269 -39.029 -70.059 -43.877
    C -66.85 -48.724 -63.469 -53.455 -59.99 -58.114
    C -56.511 -62.772 -52.934 -67.357 -49.335 -71.921
    C -45.736 -76.484 -42.116 -81.025 -38.478 -85.571
    C -34.84 -90.117 -31.185 -94.668 -27.473 -99.1
    C -23.762 -103.532 -19.993 -107.846 -15.405 -111.625
    C -10.817 -115.405 -5.408 -118.65 0 -118.65
    Z`,ghost:`M 0 -101.99
    C 4.687 -101.99 9.374 -101.656 14.007 -100.959
    C 18.64 -100.262 23.22 -99.203 27.68 -97.766
    C 32.139 -96.329 36.478 -94.516 40.624 -92.336
    C 44.771 -90.156 48.725 -87.611 52.424 -84.736
    C 56.123 -81.862 59.566 -78.658 62.707 -75.183
    C 65.847 -71.707 68.686 -67.959 71.198 -64.003
    C 73.71 -60.048 75.895 -55.886 77.743 -51.581
    C 79.591 -47.276 81.102 -42.828 82.301 -38.295
    C 83.501 -33.763 84.39 -29.146 84.917 -24.492
    C 85.445 -19.839 85.611 -15.15 85.753 -10.461
    C 85.894 -5.772 86.011 -1.084 86.337 3.592
    C 86.662 8.268 87.197 12.932 87.886 17.571
    C 88.576 22.209 89.422 26.823 90.366 31.416
    C 91.311 36.01 92.354 40.584 93.285 45.179
    C 94.215 49.773 95.033 54.389 95.388 59.066
    C 95.743 63.744 95.636 68.482 94.408 72.962
    C 93.181 77.442 90.834 81.663 87.585 84.954
    C 84.336 88.245 80.187 90.605 75.699 91.943
    C 71.211 93.28 66.385 93.595 61.889 92.665
    C 57.392 91.735 53.226 89.56 49.215 86.946
    C 45.204 84.333 41.349 81.279 37.024 80.364
    C 32.698 79.448 27.902 80.671 23.94 83.082
    C 19.977 85.493 16.848 89.093 12.997 91.732
    C 9.146 94.372 4.573 96.051 0 96.051
    C -4.573 96.051 -9.146 94.372 -12.997 91.732
    C -16.848 89.093 -19.977 85.493 -23.94 83.082
    C -27.902 80.671 -32.698 79.448 -37.024 80.364
    C -41.349 81.279 -45.204 84.333 -49.215 86.946
    C -53.226 89.56 -57.392 91.735 -61.889 92.665
    C -66.385 93.595 -71.211 93.28 -75.699 91.943
    C -80.187 90.605 -84.336 88.245 -87.585 84.954
    C -90.834 81.663 -93.181 77.442 -94.408 72.962
    C -95.636 68.482 -95.743 63.744 -95.388 59.066
    C -95.033 54.389 -94.215 49.773 -93.285 45.179
    C -92.354 40.584 -91.311 36.01 -90.366 31.416
    C -89.422 26.823 -88.576 22.209 -87.886 17.571
    C -87.197 12.932 -86.662 8.268 -86.337 3.592
    C -86.011 -1.084 -85.894 -5.772 -85.753 -10.461
    C -85.611 -15.15 -85.445 -19.839 -84.917 -24.492
    C -84.39 -29.146 -83.501 -33.763 -82.301 -38.295
    C -81.102 -42.828 -79.591 -47.276 -77.743 -51.581
    C -75.895 -55.886 -73.71 -60.048 -71.198 -64.003
    C -68.686 -67.959 -65.847 -71.707 -62.707 -75.183
    C -59.566 -78.658 -56.123 -81.862 -52.424 -84.736
    C -48.725 -87.611 -44.771 -90.156 -40.624 -92.336
    C -36.478 -94.516 -32.139 -96.329 -27.68 -97.766
    C -23.22 -99.203 -18.64 -100.262 -14.007 -100.959
    C -9.374 -101.656 -4.687 -101.99 0 -101.99
    Z`,spark:`M 0 -121.5
    C 27.111 -121.5 30.124 -82.339 56.231 -56.231
    C 82.339 -30.124 121.5 -27.111 121.5 0
    C 121.5 27.111 82.339 30.124 56.231 56.231
    C 30.124 82.339 27.111 121.5 0 121.5
    C -27.111 121.5 -30.124 82.339 -56.231 56.231
    C -82.339 30.124 -121.5 27.111 -121.5 0
    C -121.5 -27.111 -82.339 -30.124 -56.231 -56.231
    C -30.124 -82.339 -27.111 -121.5 0 -121.5
    Z`,pentagon:`M 97.493 3.787
    C 96.447 6.977 95.458 10.067 94.47 13.091
    C 93.481 16.116 92.528 19.077 91.574 22.002
    C 90.621 24.928 89.684 27.821 88.746 30.708
    C 87.807 33.595 86.87 36.475 85.928 39.38
    C 84.987 42.284 84.03 45.207 83.067 48.187
    C 82.103 51.167 81.108 54.19 80.102 57.31
    C 79.097 60.429 78.043 63.62 76.969 66.954
    C 75.895 70.288 75.055 74.027 73.573 77.36
    C 72.092 80.694 70.481 84.126 68.152 86.83
    C 65.823 89.534 63.008 91.74 59.849 93.357
    C 56.689 94.974 53.086 95.817 49.478 96.354
    C 45.87 96.891 41.955 96.494 38.406 96.508
    C 34.858 96.523 31.443 96.517 28.127 96.508
    C 24.811 96.5 21.599 96.514 18.443 96.508
    C 15.288 96.503 12.196 96.511 9.132 96.508
    C 6.068 96.506 3.034 96.508 0 96.508
    C -3.034 96.508 -6.068 96.506 -9.132 96.508
    C -12.196 96.511 -15.288 96.503 -18.443 96.508
    C -21.599 96.514 -24.811 96.5 -28.127 96.508
    C -31.443 96.517 -34.858 96.523 -38.406 96.508
    C -41.955 96.494 -45.87 96.891 -49.478 96.354
    C -53.086 95.817 -56.689 94.974 -59.849 93.357
    C -63.008 91.74 -65.823 89.534 -68.152 86.83
    C -70.481 84.126 -72.092 80.694 -73.573 77.36
    C -75.055 74.027 -75.895 70.288 -76.969 66.954
    C -78.043 63.62 -79.097 60.429 -80.102 57.31
    C -81.108 54.19 -82.103 51.167 -83.067 48.187
    C -84.03 45.207 -84.987 42.284 -85.928 39.38
    C -86.87 36.475 -87.807 33.595 -88.746 30.708
    C -89.684 27.821 -90.621 24.928 -91.574 22.002
    C -92.528 19.077 -93.481 16.116 -94.47 13.091
    C -95.458 10.067 -96.447 6.977 -97.493 3.787
    C -98.539 0.597 -99.668 -2.702 -100.716 -6.133
    C -101.764 -9.564 -103.318 -13.235 -103.735 -16.847
    C -104.152 -20.459 -104.073 -24.094 -103.242 -27.531
    C -102.411 -30.969 -100.926 -34.228 -98.842 -37.154
    C -96.757 -40.081 -93.673 -42.458 -90.884 -44.792
    C -88.096 -47.125 -84.972 -49.1 -82.174 -51.12
    C -79.376 -53.14 -76.702 -55.104 -74.075 -57.004
    C -71.447 -58.905 -68.9 -60.769 -66.381 -62.594
    C -63.862 -64.42 -61.388 -66.224 -58.924 -68.012
    C -56.46 -69.801 -54.011 -71.58 -51.553 -73.367
    C -49.095 -75.155 -46.625 -76.944 -44.125 -78.764
    C -41.625 -80.585 -39.085 -82.418 -36.491 -84.311
    C -33.897 -86.203 -31.235 -88.117 -28.488 -90.125
    C -25.741 -92.133 -22.924 -94.335 -19.919 -96.351
    C -16.913 -98.367 -13.809 -100.865 -10.437 -102.186
    C -7.066 -103.506 -3.534 -104.213 0 -104.213
    C 3.534 -104.213 7.066 -103.506 10.437 -102.186
    C 13.809 -100.865 16.913 -98.367 19.919 -96.351
    C 22.924 -94.335 25.741 -92.133 28.488 -90.125
    C 31.235 -88.117 33.897 -86.203 36.491 -84.311
    C 39.085 -82.418 41.625 -80.585 44.125 -78.764
    C 46.625 -76.944 49.095 -75.155 51.553 -73.367
    C 54.011 -71.58 56.46 -69.801 58.924 -68.012
    C 61.388 -66.224 63.862 -64.42 66.381 -62.594
    C 68.9 -60.769 71.447 -58.905 74.075 -57.004
    C 76.702 -55.104 79.376 -53.14 82.174 -51.12
    C 84.972 -49.1 88.096 -47.125 90.884 -44.792
    C 93.673 -42.458 96.757 -40.081 98.842 -37.154
    C 100.926 -34.228 102.411 -30.969 103.242 -27.531
    C 104.073 -24.094 104.152 -20.459 103.735 -16.847
    C 103.318 -13.235 101.764 -9.564 100.716 -6.133
    C 99.668 -2.702 98.539 0.597 97.493 3.787
    Z`,octopus:`M 0 -101.822
    C 3.747 -101.822 7.493 -101.605 11.213 -101.163
    C 14.934 -100.722 18.627 -100.055 22.265 -99.161
    C 25.903 -98.267 29.485 -97.145 32.981 -95.797
    C 36.476 -94.45 39.885 -92.878 43.176 -91.09
    C 46.468 -89.302 49.642 -87.297 52.669 -85.09
    C 55.696 -82.884 58.575 -80.475 61.279 -77.882
    C 63.982 -75.29 66.51 -72.514 68.836 -69.578
    C 71.162 -66.642 73.286 -63.546 75.185 -60.317
    C 77.083 -57.089 78.757 -53.727 80.186 -50.266
    C 81.616 -46.804 82.803 -43.241 83.732 -39.613
    C 84.66 -35.984 85.331 -32.29 85.749 -28.568
    C 86.167 -24.846 86.332 -21.095 86.208 -17.35
    C 86.084 -13.605 85.671 -9.866 85.03 -6.185
    C 84.389 -2.504 83.519 1.118 82.706 4.811
    C 81.894 8.504 81.138 12.268 81.544 15.9
    C 81.95 19.532 83.518 23.032 85.732 26.015
    C 87.946 28.997 90.806 31.463 93.636 33.932
    C 96.466 36.401 99.267 38.874 101.723 41.705
    C 104.179 44.536 106.291 47.725 107.343 51.246
    C 108.394 54.766 108.386 58.619 107.526 62.244
    C 106.667 65.87 104.956 69.268 102.524 72.064
    C 100.093 74.86 96.941 77.054 93.453 78.293
    C 89.966 79.531 86.144 79.814 82.475 79.273
    C 78.806 78.732 75.29 77.367 71.948 75.616
    C 68.607 73.866 65.438 71.73 61.888 70.879
    C 58.337 70.028 54.404 70.461 51.594 72.487
    C 48.784 74.513 47.096 78.131 45.343 81.561
    C 43.59 84.99 41.772 88.23 39.296 90.955
    C 36.819 93.679 33.683 95.888 30.136 96.932
    C 26.589 97.975 22.63 97.853 19.205 96.633
    C 15.78 95.413 12.89 93.095 9.778 90.799
    C 6.666 88.503 3.333 86.229 0 86.229
    C -3.333 86.229 -6.666 88.503 -9.778 90.799
    C -12.89 93.095 -15.78 95.413 -19.205 96.633
    C -22.63 97.853 -26.589 97.975 -30.136 96.932
    C -33.683 95.888 -36.819 93.679 -39.296 90.955
    C -41.772 88.23 -43.59 84.99 -45.343 81.561
    C -47.096 78.131 -48.784 74.513 -51.594 72.487
    C -54.404 70.461 -58.337 70.028 -61.888 70.879
    C -65.438 71.73 -68.607 73.866 -71.948 75.616
    C -75.29 77.367 -78.806 78.732 -82.475 79.273
    C -86.144 79.814 -89.966 79.531 -93.453 78.293
    C -96.941 77.054 -100.093 74.86 -102.524 72.064
    C -104.956 69.268 -106.667 65.87 -107.526 62.244
    C -108.386 58.619 -108.394 54.766 -107.343 51.246
    C -106.291 47.725 -104.179 44.536 -101.723 41.705
    C -99.267 38.874 -96.466 36.401 -93.636 33.932
    C -90.806 31.463 -87.946 28.997 -85.732 26.015
    C -83.518 23.032 -81.95 19.532 -81.544 15.9
    C -81.138 12.268 -81.894 8.504 -82.706 4.811
    C -83.519 1.118 -84.389 -2.504 -85.03 -6.185
    C -85.671 -9.866 -86.084 -13.605 -86.208 -17.35
    C -86.332 -21.095 -86.167 -24.846 -85.749 -28.568
    C -85.331 -32.29 -84.66 -35.984 -83.732 -39.613
    C -82.803 -43.241 -81.616 -46.804 -80.186 -50.266
    C -78.757 -53.727 -77.083 -57.089 -75.185 -60.317
    C -73.286 -63.546 -71.162 -66.642 -68.836 -69.578
    C -66.51 -72.514 -63.982 -75.29 -61.279 -77.882
    C -58.575 -80.475 -55.696 -82.884 -52.669 -85.09
    C -49.642 -87.297 -46.468 -89.302 -43.176 -91.09
    C -39.885 -92.878 -36.476 -94.45 -32.981 -95.797
    C -29.485 -97.145 -25.903 -98.267 -22.265 -99.161
    C -18.627 -100.055 -14.934 -100.722 -11.213 -101.163
    C -7.493 -101.605 -3.747 -101.822 0 -101.822
    Z`,flower:`M 0 -110.293
    C 11.009 -110.293 22.018 -104.288 28.19 -96.282
    C 34.362 -88.275 35.696 -78.267 37.594 -71.441
    C 39.492 -64.616 41.953 -60.973 45.296 -58.544
    C 48.64 -56.115 52.865 -54.9 59.942 -55.204
    C 67.02 -55.508 76.951 -57.332 86.473 -53.937
    C 95.995 -50.541 105.108 -41.926 108.51 -31.456
    C 111.912 -20.986 109.603 -8.66 103.895 -0.316
    C 98.188 8.028 89.082 12.39 83.177 16.304
    C 77.272 20.218 74.568 23.685 73.291 27.615
    C 72.014 31.545 72.164 35.939 74.641 42.576
    C 77.117 49.214 81.92 58.095 81.633 68.2
    C 81.346 78.305 75.969 89.634 67.063 96.105
    C 58.156 102.576 45.72 104.189 36.021 101.339
    C 26.322 98.489 19.359 91.177 13.812 86.77
    C 8.265 82.364 4.132 80.864 0 80.864
    C -4.132 80.864 -8.265 82.364 -13.812 86.77
    C -19.359 91.177 -26.322 98.489 -36.021 101.339
    C -45.72 104.189 -58.156 102.576 -67.063 96.105
    C -75.969 89.634 -81.346 78.305 -81.633 68.2
    C -81.92 58.095 -77.117 49.214 -74.641 42.576
    C -72.164 35.939 -72.014 31.545 -73.291 27.615
    C -74.568 23.685 -77.272 20.218 -83.177 16.304
    C -89.082 12.39 -98.188 8.028 -103.895 -0.316
    C -109.603 -8.66 -111.912 -20.986 -108.51 -31.456
    C -105.108 -41.926 -95.995 -50.541 -86.473 -53.937
    C -76.951 -57.332 -67.02 -55.508 -59.942 -55.204
    C -52.865 -54.9 -48.64 -56.115 -45.296 -58.544
    C -41.953 -60.973 -39.492 -64.616 -37.594 -71.441
    C -35.696 -78.267 -34.362 -88.275 -28.19 -96.282
    C -22.018 -104.288 -11.009 -110.293 0 -110.293
    Z`};var fo="circle";function Z(t,e,o=0,n=re){let r;function s(){if(!r)r=Rn(Pn[t],t==="circle"),Object.freeze(r.radii),Object.freeze(r.safeRadii);return r}return Object.freeze({id:t,color:e,faceY:o,travel:Object.freeze(n),zoom:1,shiftY:0,get radii(){return s().radii},get safeRadii(){return s().safeRadii}})}var fe=[Z("circle",oe),Z("triangle","orange",.09,[.51,.51]),Z("diamond","green",0,[.64,.57]),Z("squircle","purple"),Z("capsule","pink",0,[.74,.52]),Z("hexagon","turquoise"),Z("pebble","brown"),Z("cloud","blue",0,[.67,.61]),Z("droplet","turquoise",.06,[.57,.53]),Z("ghost","purple",-.05,[.67,.64]),Z("spark","red",0,[.45,.41]),Z("pentagon","pink",.04,[.69,.63]),Z("octopus","orange",-.06,[.61,.62]),Z("flower","amber",.01,[.4,.35])],xi=ut(fe);function Dn(t){let e=typeof t==="string"?xi(t):t;if(!e||typeof e!=="object")throw TypeError("Invalid shape");return{shape:wn(e),color:e.color??oe}}z();z();B();var vi=80,yi=2.2,Ri=.185,gi=.4,Li=.24,Ni=.24,bi=.5,wi=.25,Oi=.04,Pi=.38,Di=.6;function tt(t,e,o=0,n=0,r=0,s=0){return{width:t,height:e,tilt:o,bend:n,dy:r,oval:s,open:1}}function st(t,e,o=0,n=0,r=0,s=0){return[tt(t,e,o,n,r,s),tt(t,e,-o,n,r,s)]}function ft([t,e,o],n,r){return{gaze:{yaw:t,pitch:e,roll:o},gap:n,eyes:r}}function de(t,e,o){return{width:y(t.width,e.width,o),height:y(t.height,e.height,o),tilt:y(t.tilt,e.tilt,o),open:y(t.open,e.open,o),bend:y(t.bend??0,e.bend??0,o),oval:y(t.oval??0,e.oval??0,o),dy:y(t.dy??0,e.dy??0,o)}}function po(t,e,o){return{yaw:y(t.yaw,e.yaw,o),pitch:y(t.pitch,e.pitch,o),roll:y(t.roll,e.roll,o)}}function Fn(t,e,o){return{gaze:po(t.gaze,e.gaze,o),gap:y(t.gap,e.gap,o),eyes:[de(t.eyes[0],e.eyes[0],o),de(t.eyes[1],e.eyes[1],o)]}}function Eo(t,e){let o=ae(e,vi,yi),n=o*Li;function r(f){let{width:i,height:l,bend:u=0}=f,d=Math.min(i,l),p=d*o*Ni*(1-F(d,Ri,gi)),E=1-F(i-l,0,bi),h=1+n*E,A=i*h+p*E,T=F(i-l,0,wi)*F(Math.abs(u),0,Oi),m=l*(1+n)+p*(1-Pi*T),C=Math.max(0,i-l),I=y(A,m+C,T);return{...f,width:I,height:m,bend:u*y(h,1,T)}}let s=r(t.eyes[0]),a=r(t.eyes[1]),c=s.width+a.width-t.eyes[0].width-t.eyes[1].width;return{...t,gaze:t.gaze,eyes:[s,a],gap:Math.min(se,t.gap+Di*c/2)}}var Mi=["width","height","tilt","open","bend","dy","oval"],Fi=[{id:"natural",...ft([12,8,-4],.535,st(.216,.453))},{id:"focus",...ft([0,-5,0],.45,st(.245,.218,0,0,.005,.84))},{id:"curious",...ft([11,11,-7],.605,[tt(.366,.51,0,0,0,.66),tt(.195,.245,0,0,-.055,.78)])},{id:"unsure",...ft([-5,0,3],.584,[tt(.397,.142,-18,0,-.109),tt(.244,.382,0,0,.058,.25)])},{id:"smile",...ft([0,3,0],.674,st(.478,.134,0,.108,-.072))},{id:"surprise",...ft([0,3,0],.762,st(.422,.422,0,0,.04,1))},{id:"concern",...ft([0,-12,0],.588,st(.42,.15,-34,-.022,.06))},{id:"firm",...ft([0,1,0],.732,st(.422,.16,33,0,.03))},{id:"drowsy",...ft([-5,-10,5],.644,st(.42,.144,0,-.05,.115))}],Gn={center:Object.freeze({yaw:0,pitch:0,roll:0}),up:Object.freeze({yaw:28.49,pitch:28.62,roll:-13}),side:Object.freeze({yaw:-30,pitch:3,roll:4})},Gi=Object.freeze(Fi.map(Hi)),ho="natural",Un=ut(Gi),Hn=Symbol("expression");function Hi(t){return Object.freeze(t.gaze),Object.freeze(t.eyes[0]),Object.freeze(t.eyes[1]),Object.freeze(t.eyes),Object.freeze(t)}function pe(t){return Hn in t?t[Hn]:void 0}function Ee(t){return("id"in t&&typeof t.id==="string"?Un(t.id):void 0)?.id??ho}function me(t,e){return t===e||t.yaw===e.yaw&&t.pitch===e.pitch&&t.roll===e.roll}function kn(t,e){return t===e||Mi.every((o)=>t[o]===e[o])}function Ae(t,e){if(t===e)return!0;let o=pe(t),n=pe(e);return t.gap===e.gap&&kn(t.eyes[0],e.eyes[0])&&kn(t.eyes[1],e.eyes[1])&&(o?.preset??Ee(t))===(n?.preset??Ee(e))&&o?.blink===n?.blink&&o?.amplitude===n?.amplitude&&o?.durationScale===n?.durationScale}function he(t){return!!t&&Number.isFinite(t.width)&&t.width>0&&Number.isFinite(t.height)&&t.height>0&&Number.isFinite(t.open)&&t.open>=0&&t.open<=1&&Number.isFinite(t.tilt)&&(t.bend===void 0||Number.isFinite(t.bend))&&(t.dy===void 0||Number.isFinite(t.dy))&&(t.oval===void 0||Number.isFinite(t.oval)&&t.oval>=0&&t.oval<=1)}function zn(t){return!!t&&Number.isFinite(t.yaw)&&Number.isFinite(t.pitch)&&Number.isFinite(t.roll)}function ki(t,e){J(e,["yaw","pitch","roll"],"gaze");let o={...t,...e};if(!zn(o))throw RangeError("Expected finite gaze angles");return o}function Bn(t){if(typeof t==="string")return Un(t);return t&&Number.isFinite(t.gap)&&t.gap>0&&t.gap<=se&&zn(t.gaze)&&Array.isArray(t.eyes)&&t.eyes.length===2&&he(t.eyes[0])&&he(t.eyes[1])?t:void 0}function Wn(t,e){if(e==="auto")return t;if(typeof e==="string"&&!Object.hasOwn(Gn,e))throw TypeError("Invalid view");let o=typeof e==="string"?Gn[e]:ki(t.gaze,e);return{...t,gaze:o,gap:t.gap,eyes:t.eyes}}B();var Ui=21,zi=15,Bi=.07,Te={yaw:0,pitch:0,mix:0,spin:0,wander:1,blink:1};function qn(t,e,o){if(o===0)return Te;return{...Te,yaw:t/o*Ui,pitch:e/o*-zi,mix:o,wander:y(1,Bi,o)}}function Vn({yaw:t,pitch:e,roll:o},n){return{yaw:y(t,n.yaw,n.mix)-n.spin,pitch:y(e,n.pitch,n.mix),roll:o}}var Wi={natural:{time:1,energy:1,soft:[]},focus:{time:.81,energy:.84,soft:["startle","hop"]},curious:{time:1.08,energy:1.11,soft:["hop"]},unsure:{time:1.09,energy:.88,soft:["work","startle","stretch"]},smile:{time:.96,energy:.96,soft:["think","shake","startle","wink","stretch"]},surprise:{time:.9,energy:.9,soft:["idle","think","speak","nod","shake","laugh"]},concern:{time:1.18,energy:.78,soft:["work","startle","laugh"]},firm:{time:.94,energy:.91,soft:[]},drowsy:{time:1.24,energy:.76,soft:["nod","tilt"]}},qi=.68,Vi=1.08;function mo(t,e,o,n=!0){let r=pe(t),s=r?.preset??Ee(t),a=Wi[s],c=a.soft.some((f)=>f===e);return{expression:s,blink:r?.blink,gain:!n?1:(o?1:r?.amplitude??a.energy)*(c?qi:1),time:o||!n?1:(r?.durationScale??a.time)*(c?Vi:1)}}z();B();var To=.36,Xi=.09,Xn=1-To,Yi=.23,Ki=.64,It={smileBend:.08,smileWidth:.06,round:.14,height:.22,gap:.035},Ce={minWidth:.283,height:.092,widthScale:.98,tiltScale:.22},Ao={scale:.94,bend:.89},Yn=tt(.417,.108,0,-.08,.019),ji=st(.404,.1,8,.071,.044),Zi=st(.29,.086,5,.012,.052),$i={x:0,y:0,turn:0,squash:0,scale:1,ground:0},Qi=.582,Ji=st(.433,.106,0,-.097,.018),tc={reach:tt(.405,.105,0,-.028,.021),grin:tt(.411,.11,0,.083,.007),peek:tt(.336,.096,0,-.026,.04)};function Kn(t,e,o){let{look:n}=t,{expression:r,gain:s}=e,{progress:a,duration:c,elapsed:f,takeover:i}=o,l=(S,b,R,w)=>ht(a,S,b,R,w),u=(S=0,b=1)=>(1-Math.cos(Y*(b*a+S)))/2,d=t.stance??$i,p=t.stance?l(0,Yi,Ki,1):1,E=i*p,h=1-E;function A({x:S=0,y:b=0,turn:R=0,squash:w=0,scale:M=1,ground:P=d.ground},X=t.stance?i:1){let W=P==="plant";if(W&&a===0)return;let _=W?t.footOffset?.()??0:d.y*h;L.stance={x:S*s+d.x*h,y:b*s+_,turn:R*s+d.turn*h,squash:w*s+d.squash*h,scale:y(1,M,s)*y(d.scale,1,E),ground:W?1:y(d.ground,P,X*p)}}function T(S,b,R=1,w=L.gaze.roll){let{gaze:M}=L;L.gaze={yaw:y(M.yaw,S,R),pitch:y(M.pitch,b,R),roll:y(M.roll,w,R)}}function m(S){let{eyes:b}=L;L.eyes=[S(b[0],0),S(b[1],1)]}function C(S,b=0){m((R)=>{if(r==="smile")return{...R,bend:(R.bend??0)*(1+It.smileBend*S),width:R.width*(1+It.smileWidth*S)};let w=r==="surprise";return{...R,width:R.width*(1+(w?It.round:b)*S),height:R.height*(1+(w?It.round:It.height)*S)}}),L.gap+=It.gap*S}function I(S,b,R){if(R==="wink"){if(r==="smile"||r==="drowsy"||r==="unsure"){let w=Zi[b];return{...w,dy:(S.dy??0)+(w.dy??0)}}return ji[b]}if(R!=="blink")return tc[R];if(e.blink){let w=e.blink(S,b===0?"left":"right");if(!he(w))throw RangeError("Invalid blink target");return w}if(r==="smile")return{...S,width:S.width*Ao.scale,height:S.height*Ao.scale,bend:(S.bend??0)*Ao.bend};if(r==="drowsy")return{...Yn,dy:(S.dy??0)+(Yn.dy??0)};return tt(Math.max(Ce.minWidth,S.width*Ce.widthScale),Ce.height,S.tilt*Ce.tiltScale,0,S.dy)}function g(S,b=-1,R="blink"){if(S>0)m((w,M)=>b===-1||M===b?de(w,I(w,M,R),S):w)}function v(S,b,R=c){let w=f%R,M=S-To*b;if(t.suppressBlink?.(M-w))return 0;return ht(w,M,S,S+Xi*b,S+Xn*b)*n.blink}let L={gaze:t.gaze,eyes:t.eyes,gap:t.gap,stance:d,look:n,expression:r,get direction(){if(t.direction===void 0)throw TypeError("Only actions have a direction");return t.direction},level:t.level,input:t.input??0,idleOffset:t.idleOffset??0,gain:s,bump:l,wave:u,move:A,aim:T,changeEyes:m,liftEyes:C,shut:g,blink:v,scheduleBlink(S){J(S,["at","duration"],"blink");let b=lt(S.duration,"blink duration",Number.MIN_VALUE,c),R=lt(S.at,"blink peak",b*To,c-b*Xn);g(v(R,b))},rest(){L.eyes=Ji,L.gap=Qi}};return L}var ec=.41;function H(t){let{id:e,duration:o,poster:n,loop:r=!0,follow:s=!1,takeover:a=0,adapt:c=!0}=t;function f(l,u){let d=Math.max(0,l),p=(r?d%o:Math.min(d,o))/o,E=mo(u.character,e,r,c),h=Kn(u,E,{progress:p,duration:o,elapsed:d,takeover:a});if(s)h.gaze=Vn(h.gaze,u.look);t.pose(p,h);let{gaze:A,gap:T,eyes:m,stance:C}=h;return{gaze:A,gap:T,eyes:m,stance:C}}function i(l){return o*mo(l,e,r,c).time}return{id:e,duration:o,durationFor:i,follow:s,pose:f,posterFor:(l)=>n*(l?i(l):o),morph:t.morph,handoffLimit:t.handoffLimit??ec,allowActions:t.allowActions??!0,direction:t.direction,protectBlink:t.protectBlink}}var oc=Symbol("clip");function Co(t,e){return t?.kind===e?t[oc]:void 0}var _e={yaw:29,pitch:6,roll:2,retainPitch:.53},Ie={x:.069,y:-.017,turn:3.5,squash:-.015},jn=H({id:"glance",duration:.74,morph:.305,poster:.4,loop:!1,takeover:.33,direction:"opposite",pose(t,e){let o=e.direction,n=e.bump(0,.271,.498,.868),r=e.bump(.1,.318,.523,.963)-.073*e.bump(.75,.889,.889,1);if(e.aim(_e.yaw*o,e.gaze.pitch*_e.retainPitch+_e.pitch,n,_e.roll*o),e.move({x:Ie.x*r*o,y:Ie.y*r,turn:Ie.turn*r*o,squash:Ie.squash*r,ground:0}),e.expression==="curious")e.liftEyes(.66*e.bump(.03,.16,.26,.49))}});B();var nc=.232,rc=.468,_o=.08,Zn={x:.041,y:-.218},sc=.015,Io={coil:-1.6,flight:4.8,land:-1.9},$n={rise:9,land:-3.5},Dt={coil:.119,push:-.039,stretch:-.034,land:.101,rebound:-.019},Qn=H({id:"hop",duration:.86,morph:.21,poster:.47,loop:!1,takeover:.82,pose(t,e){let o=e.bump(0,.141,.146,.305),n=e.bump(.158,.322,.322,.452),r=e.bump(.626,.769,.769,.903),s=e.bump(.811,.909,.909,1),a=V((t-nc)/rc),c=Math.min(a,1-a),f=c<_o?c**2*(2-c/_o)/_o:c,i=4*f*(1-f),l=e.bump(.05,.25,.355,.716),u=e.bump(.514,.621,.63,.767);if(e.aim(e.gaze.yaw,e.gaze.pitch+$n.rise*l+$n.land*r),e.move({x:Zn.x*i,y:Zn.y*i,turn:Io.coil*o+Io.flight*i+Io.land*r,squash:Dt.coil*o+Dt.push*n+Dt.stretch*u+Dt.land*r+Dt.rebound*s,ground:1-i}),e.expression==="smile"){let d=sc*e.bump(.161,.355,.55,.715);e.changeEyes((p)=>({...p,bend:(p.bend??0)+d}))}}});var ic=.157,cc=.205,xo={x:.012,turn:.93,yaw:4.5},Jn={squash:.019,pitch:1.7},tr=H({id:"idle",duration:7.6,morph:.3,poster:0,follow:!0,pose(t,e){let o=.62*e.wave(0,2)+.38*e.wave(0,3),n=e.bump(.12,.19,.337,.43)-e.bump(.635,.68,.81,.93);e.move({x:xo.x*n,turn:xo.turn*n,squash:-Jn.squash*o,ground:1}),e.aim(e.gaze.yaw+xo.yaw*n*e.look.wander,e.gaze.pitch+Jn.pitch*o*e.look.wander),e.shut(e.blink(1.86+e.idleOffset,ic)+e.blink(5.93-e.idleOffset,cc))}});B();var Mt={width:.092,height:.017,bend:.048,bounce:.018,gap:.702},er={rest:9,lift:5},or={first:-3.8,second:3},nr={beat:.075,grin:-.032},rr=H({id:"laugh",duration:1.05,morph:.24,poster:.23,loop:!1,takeover:.51,protectBlink:{until:.8},pose(t,e){let o=e.bump(0,.169,.636,.991),n=e.bump(.054,.222,.236,.379),r=.67*e.bump(.339,.501,.523,.713),s=n+r,c=(e.expression==="concern"?.36:e.expression==="firm"?.67:.92)*o;e.shut(c,-1,"grin"),e.changeEyes((f)=>({...f,width:f.width+Mt.width*c,height:f.height+Mt.height*c,bend:(f.bend??0)+Mt.bend*c+Mt.bounce*s})),e.gap=y(e.gap,Mt.gap,c),e.aim(0,er.rest+er.lift*s,c,0),e.move({turn:or.first*n+or.second*r,squash:nr.beat*s+nr.grin*o,ground:"plant"})}});B();var ac=.148,So={x:-.043,turn:-5.1,scale:1.054},Ft={x:-.037,y:.009,turn:-3.6,squash:.024,scale:.032},sr={rest:.42,extra:.31},lc=.013,Gt={yaw:-4.5,lean:-3.5,pitch:1,breath:.95,roll:1.5},ir=H({id:"listen",duration:4.8,morph:.26,poster:.55,pose(t,e){let o=.74*e.bump(.04,.142,.22,.38)+e.bump(.43,.48,.65,.78)+.61*e.bump(.79,.836,.86,.98),n=y(o,e.level??0,e.input),r=e.wave(0,2);e.aim(Gt.yaw+Gt.lean*n,Gt.pitch+Gt.breath*r,.96,Gt.roll),e.liftEyes(sr.rest+sr.extra*n),e.move({x:So.x+Ft.x*n,y:Ft.y*n,turn:So.turn+Ft.turn*n,squash:Ft.squash*n-lc*r,scale:So.scale+Ft.scale*n}),e.shut(e.blink(1.94,ac)*(1-n))}});var vo={anticipation:4,dip:-22,settle:3},fc=2.1,xe={dip:.114,focus:.013,anticipation:-.013,settle:-.019},cr=H({id:"nod",duration:.62,morph:.235,handoffLimit:.48,poster:.38,loop:!1,takeover:.12,pose(t,e){let o=e.bump(.083,.351,.412,.79),n=e.bump(.016,.32,.37,.74),r=e.bump(0,.105,.105,.21),s=e.bump(.611,.786,.786,1);e.aim(e.gaze.yaw,e.gaze.pitch+vo.anticipation*r+vo.dip*n+vo.settle*s);let a=e.expression==="focus"?xe.focus*e.bump(.11,.33,.4,.58):0,c=e.expression==="smile"?fc*e.bump(.06,.32,.5,.91):0;if(e.expression==="drowsy")e.shut(.76*e.bump(.08,.36,.45,.73));let f=xe.dip*o+a+xe.anticipation*r+xe.settle*s;e.move({turn:c,squash:f,ground:"plant"})}});var Se={yaw:25,curiousYaw:28,pitch:16,roll:-3},Ht={x:-.065,y:.112,turn:-3,squash:.102,shrink:.05},ve={x:.179,y:-.053,turn:9.4,squash:-.019},uc=.49,ar=H({id:"peek",duration:1.46,morph:.24,poster:.48,loop:!1,direction:"same",takeover:.66,protectBlink:{until:.55},pose(t,e){let o=e.bump(0,.19,.25,.6),n=e.bump(.235,.501,.659,.98),r=e.bump(.303,.551,.697,1),s=e.bump(.044,.154,.2,.297),a=e.bump(.061,.171,.34,.477),c=e.bump(.169,.335,.692,.916),f=e.direction,i=e.expression==="curious",l=i?0:e.expression==="unsure"?1:Number(f>0);e.shut(s,l,"peek"),e.shut(a,1-l,"peek"),e.aim((i?Se.curiousYaw:Se.yaw)*f,Se.pitch,c,Se.roll*f),e.move({x:(Ht.x*o+ve.x*n)*f,y:Ht.y*o+ve.y*n,turn:(Ht.turn*o+ve.turn*r)*f,squash:Ht.squash*o+ve.squash*n,scale:1-Ht.shrink*o,ground:uc})}});B();var dc=.023,ye={yaw:19,pitch:-3,concern:-6,centering:.72},yo={x:.082,turn:5.25,squash:.024};function lr(t){return ht(t,0,.154,.154,.3)-.87*ht(t,.195,.37,.37,.508)+.51*ht(t,.366,.553,.553,.715)-.26*ht(t,.563,.748,.748,.95)}var fr=H({id:"shake",duration:.96,morph:.27,poster:.155,loop:!1,direction:"same",takeover:.46,pose(t,e){let o=e.direction*lr(t),n=dc*Math.sin(Math.PI*t),r=e.direction*lr(t+n),s=e.bump(0,.14,.77,1);e.aim(e.gaze.yaw*(1-ye.centering*s)+ye.yaw*r*e.gain,e.gaze.pitch+ye.pitch*s+(e.expression==="concern"?ye.concern*s:0),1,e.gaze.roll*(e.expression==="firm"?1-s:1)),e.move({x:yo.x*o,turn:yo.turn*o,squash:yo.squash*s,ground:"plant"})}});z();B();var ur=.415,Ro={yaw:-4,pitch:-13,roll:1},go={x:-.044,turn:-9.5,squash:.142},Lo={pitch:1.5,turn:1.4,squash:.059},dr=H({id:"sleep",duration:4.4,morph:.46,poster:.2,allowActions:!1,pose(t,e){let o=F(t,0,ur)-F(t,ur,1),n=Math.sin(Y*t);e.rest(),e.aim(Ro.yaw,Ro.pitch+Lo.pitch*o,1,Ro.roll),e.move({x:go.x,turn:go.turn+Lo.turn*n,squash:go.squash-Lo.squash*o,ground:1})}});B();var pc=.196,Ec=.18,hc=6.4,mc=2,No={yaw:2.2,pitch:4,lift:.21},bo={yaw:-1.5,pitch:-2.6,lift:.09},pr={turn:.46,scale:.009},Re={x:.032,turn:1.55,squash:-.009,scale:.017},ge={x:.008,turn:.42,squash:-.005,scale:.012},Er=H({id:"speak",duration:5.2,morph:.32,poster:.18,pose(t,e){let o=e.level??0,n=y(e.bump(0,.138,.188,.417),o,e.input),r=(1-e.input)*e.bump(.456,.612,.708,.963);e.aim(No.yaw*n+bo.yaw*r,mc+No.pitch*n+bo.pitch*r,.94,0),e.liftEyes(No.lift*n+bo.lift*r);let s=e.blink(2.28,pc),a=(1-o)*e.blink(4.02,Ec,hc);e.shut(y(s,a,e.input));let c=y(e.bump(0,.13,.81,1),o,e.input),f=y(e.bump(.016,.166,.21,.455),o,e.input),i=(1-e.input)*e.bump(.472,.648,.721,.974);e.move({x:Re.x*f+ge.x*i,turn:pr.turn*c+Re.turn*f+ge.turn*i,squash:Re.squash*f+ge.squash*i,scale:1+pr.scale*c+Re.scale*f+ge.scale*i,ground:1})}});B();var wo={yaw:8,pitch:6,roll:1},Le={narrow:.27,height:.204,widen:.28,gap:.028},hr={y:.014,squash:.02},kt={x:-.148,y:-.153,turn:-7.8,squash:-.049,shrink:.077},Ne={x:.015,y:.027,turn:1.1,squash:.024},mr=H({id:"startle",duration:.7,morph:.29,poster:.29,loop:!1,takeover:.76,protectBlink:{until:.62},pose(t,e){let o=e.bump(0,.077,.077,.163),n=e.bump(.048,.232,.406,.877),r=e.bump(.012,.158,.507,.961),s=e.bump(.64,.81,.81,1);if(e.aim(wo.yaw,wo.pitch,.63*r,wo.roll),e.expression==="smile")e.changeEyes((a)=>({...a,bend:(a.bend??0)*(1-r),width:a.width*(1-Le.narrow*r),height:a.height+Le.height*r,oval:y(a.oval??0,1,r)}));else e.liftEyes(.99*r,Le.widen);if(e.move({x:kt.x*n+Ne.x*s,y:kt.y*n+hr.y*o+Ne.y*s,turn:kt.turn*n+Ne.turn*s,squash:hr.squash*o+kt.squash*n+Ne.squash*s,scale:1-kt.shrink*n,ground:0}),e.expression==="surprise")e.gap+=Le.gap*e.bump(.087,.18,.42,.75)}});var Ar={lift:11,dip:-7},Ac=-.084,Oo={coil:2.3,bend:-8.6,sigh:1.8},Po={coil:.071,reach:-.124,sigh:.043},Tr=H({id:"stretch",duration:1.96,morph:.28,poster:.53,loop:!1,takeover:.86,protectBlink:{until:.83},pose(t,e){let o=e.bump(0,.135,.135,.311),n=e.bump(.148,.442,.572,.827),r=e.bump(.307,.583,.616,.88),s=e.bump(.677,.814,.82,1),a=e.bump(.037,.213,.627,.825);if(e.shut(a,-1,"reach"),e.aim(0,Ar.lift,a,0),e.expression==="drowsy")e.aim(e.gaze.yaw,e.gaze.pitch+Ar.dip*e.bump(.71,.806,.832,1));e.move({x:Ac*r,turn:Oo.coil*o+Oo.bend*r+Oo.sigh*s,squash:Po.coil*o+Po.reach*n+Po.sigh*s,ground:"plant"})}});var Tc=.172,Cc=.163,Tt={yaw:-21,sweep:40,pitch:24,rise:3,dip:6,roll:-3,twist:6},xt={x:-.05,travel:.094,y:-.036,turn:-6.2,sweep:13.4,squash:-.012},Cr=H({id:"think",duration:5.6,morph:.32,poster:.57,pose(t,e){let o=e.bump(.31,.394,.675,.797),n=e.bump(.325,.459,.691,.867),r=e.bump(.47,.61,.69,.755),s=e.wave(.05,2);e.aim(Tt.yaw+Tt.sweep*o,Tt.pitch+Tt.rise*s-Tt.dip*r,.94,Tt.roll+Tt.twist*o),e.move({x:xt.x+xt.travel*n,y:xt.y*s,turn:xt.turn+xt.sweep*n,squash:xt.squash*s}),e.shut(e.blink(1.69,Tc)+e.blink(4.34,Cc))}});var Ut={yaw:-3,pitch:4.8,curiousPitch:9.2,roll:-3.2,lift:.054},zt={x:.104,y:.018,turn:13,squash:.021,ground:.28},_r=H({id:"tilt",duration:1.08,morph:.27,poster:.47,loop:!1,takeover:.2,pose(t,e){let o=e.bump(.1,.338,.638,.965)-.107*e.bump(0,.104,.104,.212)-.05*e.bump(.771,.889,.889,1),n=e.bump(0,.187,.731,1),r=e.expression==="curious"?Ut.curiousPitch:Ut.pitch;if(e.aim(e.gaze.yaw+Ut.yaw*n,e.gaze.pitch+r*n,1,e.gaze.roll+Ut.roll*o),e.move({x:zt.x*o,y:zt.y*o,turn:zt.turn*o,squash:zt.squash*o,ground:zt.ground}),e.expression==="unsure"){let s=Ut.lift*e.bump(.08,.27,.56,.94);e.changeEyes((a,c)=>c===0?{...a,dy:(a.dy??0)-s}:a)}}});var Bt={x:.018,y:-.017,turn:3.6,rebound:.52,squash:.012},Ir=H({id:"wink",duration:.48,morph:.18,poster:.35,loop:!1,takeover:0,protectBlink:{until:1,tail:.12},pose(t,e){let o=e.bump(.063,.263,.45,.76),n=e.bump(.008,.339,.466,.973),r=e.bump(.7,.837,.837,1),s=e.expression==="unsure"?-1:1;e.shut(o,Number(s>0),"wink"),e.move({x:s*Bt.x*n,y:Bt.y*n,turn:s*(Bt.turn*n-Bt.rebound*r),squash:Bt.squash*o})}});B();var _c=.145,be={yaw:-18,sweep:36,pitch:-13,drop:8},Do={x:-.032,turn:-1.8,squash:.047},we={x:.075,y:.011,turn:3.9,squash:.022},xr=H({id:"work",duration:3.2,morph:.36,poster:.315,pose(t,e){let o=.54*F(t,.085,.165)+.46*F(t,.241,.321)-F(t,.376,.444),n=.63*F(t,.524,.594)+.29*F(t,.684,.747)-.92*F(t,.809,.886),r=e.bump(.38,.457,.783,.864),s=e.bump(.109,.35,.36,.526)+e.bump(.53,.756,.8,.967);e.aim(be.yaw+be.sweep*(o+n),be.pitch-be.drop*r,.96,0),e.move({x:Do.x+we.x*s,y:we.y*r,turn:Do.turn+we.turn*s,squash:Do.squash+we.squash*r,ground:1}),e.shut(e.blink(2.96,_c))}});var Sr=[tr,ir,Cr,xr,Er,dr],vr=[cr,fr,_r,jn,mr,Qn,rr,Ir,ar,Tr],Kl=Object.freeze(Sr.map(({id:t,duration:e,posterFor:o,follow:n})=>Object.freeze({id:t,duration:e,poster:o(),follow:n}))),jl=Object.freeze(vr.map(({id:t,duration:e,posterFor:o,durationFor:n})=>Object.freeze({id:t,duration:e,posterFor:o,durationFor:n}))),yr="idle",Ic=ut(vr),xc=ut(Sr);function Rr(t){let e=typeof t==="string"?xc(t):Co(t,"state");if(!e)throw TypeError("Expected a behavior or built-in state ID");return e}function St(t,e){if(e!==void 0&&e!=="left"&&e!=="right")throw TypeError("Expected left or right");let o=typeof t==="string"?Ic(t):Co(t,"action");if(!o)throw TypeError("Expected a gesture or built-in action ID");return o}var Sc="({ DEV: false })"?.DEV,gr=new Set;function Mo(t){if(Sc&&!gr.has(t))gr.add(t),console.warn(`[Bloub] ${t}`)}function Oe(t,e,o){if(t.width===e&&t.height===o)return!1;return t.width=e,t.height=o,!0}z();z();vt();Pe();yt();function br(t){let e=t.createVertexArray();if(!e)throw Error("Unable to allocate a vertex array");let o=new Float32Array(rt*2),n;try{n=it(t,ct,Nr)}catch(i){throw t.deleteVertexArray(e),i}function r(){t.useProgram(null),t.deleteVertexArray(e),n.dispose()}function s(){t.bindVertexArray(e),t.enable(t.BLEND),t.blendEquation(t.FUNC_ADD),t.blendFunc(t.ONE,t.ONE_MINUS_SRC_ALPHA)}function a(i,{scaleX:l,scaleY:u,x:d,y:p,roll:E},h){let A=Math.cos(E),T=Math.sin(E);i.use(),i.set("model",A*l,T*l,-T*u,A*u),i.set("view",d,p,2/(h*t.drawingBufferWidth),-2/(h*t.drawingBufferHeight))}function c(i,l,u){let d=1/0,p=-1/0,E=1/0,h=-1/0;for(let T=0;T<l.length;T++){let{x:m,y:C}=l[T];o[T*2]=m,o[T*2+1]=C,d=Math.min(d,m),p=Math.max(p,m),E=Math.min(E,C),h=Math.max(h,C)}i.use(),i.set("bounds",(d+p)/2,(E+h)/2,(p-d)/2+u,(h-E)/2+u);let A=l.length===rt?o:o.subarray(0,l.length*2);i.setArray("points",A,2),i.set("count",l.length)}function f(i,l,u){c(n,i,u),n.set("tint",...l),t.drawArrays(t.TRIANGLE_STRIP,0,4)}return{bind:s,dispose:r,place:a,drawPath:f,uploadPath:c,path:n}}class qt extends Error{constructor(t){super("Material initialization failed",{cause:t})}}function yc(t){if(t.body.radii.length!==U)throw RangeError("Expected "+U+" radii");for(let e of t.eyes)if(e.points.length===0||e.points.length>rt)throw RangeError("Expected 1 to "+rt+" eye points")}function wr(t){let e=br(t),o=new Map;function n(c){let{create:f,owner:i,onCleanupError:l}=c,u=o.get(f);if(!u){try{u={surface:f(t,e),owners:new Map,releaseDepth:0}}catch(d){throw new qt(d)}o.set(f,u)}return u.owners.set(i,l),u.surface}function r({create:c,owner:f}){let i=o.get(c),l=i?.owners.get(f);if(!i||!l)return;if(i.owners.delete(f),i.owners.size===0)o.delete(c);i.releaseDepth++;try{i.surface.release?.(f)}catch(u){l("release",u)}finally{if(i.releaseDepth--,i.releaseDepth===0&&i.owners.size===0)try{i.surface.dispose()}catch(u){l("dispose",u)}}}function s(){for(let[c,f]of o)for(let i of f.owners.keys())r({create:c,owner:i});e.dispose()}function a(c,f,i){yc(c);let l=n(i),{drawingBufferWidth:u,drawingBufferHeight:d}=t,p=nt/Math.min(u,d);e.bind(),t.viewport(0,0,u,d),t.clear(t.COLOR_BUFFER_BIT),l.drawBody(c,f,p,i)}return{draw:a,dispose:s,release:r}}var Or={alpha:!0,premultipliedAlpha:!0,depth:!1,stencil:!1,antialias:!1},Fo=new WeakMap;function Pr(t,e){let o=t.canvas,n=new Map,r,s=!1;function a(h){let A=Array.from(n.keys());for(let T of A){if(!n.has(T))continue;try{T[h]()}catch(m){reportError(m)}}}function c(){for(let h of n.values())h?.transferFromImageBitmap(null)}function f(){if(s)return;s=!0,queueMicrotask(()=>{if(s=!1,t.isContextLost())c()})}function i(h){h.preventDefault();let A=r;r=void 0,A?.dispose(),c(),a("onLost")}function l(){a("onRestored")}function u(h){let A=o.transferToImageBitmap();try{h.transferFromImageBitmap(A),f()}catch(T){throw A.close(),T}}function d({width:h,height:A},T,m,C,I){if(t.isContextLost())return!1;try{if(Oe(o,h,A),r??=wr(t),r.draw(m,C,I),t.isContextLost())return!1;if(T)u(T);return!0}catch(g){if(t.isContextLost())return!1;throw g}}function p(){if(n.size>0)return;o.removeEventListener("webglcontextlost",i),o.removeEventListener("webglcontextrestored",l),r?.dispose(),e?.()}function E(h,A,T){let m,C=!1,I={onLost(){m=void 0,T.onLost()},onRestored:T.onRestored};n.set(I,A);function g(){let L=m;if(m=void 0,L)r?.release(L)}function v(){if(n.has(I))try{g(),A?.transferFromImageBitmap(null)}finally{n.delete(I),p()}}return{renew(){C=!0},draw(L,S,b){if(!n.has(I))return!1;let{create:R}=b;if(!C&&m?.create===R)return d(h,A,L,S,{...b,owner:m.owner});let w={},M=!1;try{return M=d(h,A,L,S,{...b,owner:w}),M}finally{if(M)g(),m={create:R,owner:w},C=!1;else r?.release({create:R,owner:w})}},release:g,disconnect:v}}return o.addEventListener("webglcontextlost",i),o.addEventListener("webglcontextrestored",l),{connect:E,releaseIfIdle:p}}function Rc(t){let e=t.createElement("canvas").getContext("bitmaprenderer");return window.OffscreenCanvas?.prototype.transferToImageBitmap!==void 0&&e?.transferFromImageBitmap!==void 0}function gc(t){let e=Fo.get(t);if(e)return e;if(!Rc(t))return;let o=new OffscreenCanvas(1,1).getContext("webgl2",Or);if(!o)return;let n=Pr(o,()=>{Fo.delete(t),o.getExtension("WEBGL_lose_context")?.loseContext()});return Fo.set(t,n),n}function Lc(t,e){let o=gc(t.ownerDocument);if(!o)return;try{let n=t.getContext("bitmaprenderer");return n?o.connect(t,n,e):void 0}finally{o.releaseIfIdle()}}function Nc(t,e){let o=t.getContext("webgl2",{...Or,preserveDrawingBuffer:!0});return o?Pr(o).connect(t,null,e):void 0}function Dr(t,e){let o;try{o=Lc(t,e)}catch{}return o??Nc(t,e)}z();vt();z();var Mr=`#version 300 es
precision highp float;

const int RADIAL_SAMPLES = ${U};
const float TAU = ${Y};
const float ANTIALIAS_HALF_WIDTH = 0.69;
const float MIN_PIXEL_WIDTH = 1e-6;
const float ANGLE_EPSILON = 1e-8;

in vec2 p;
uniform vec4 radii[RADIAL_SAMPLES / 4];
uniform vec3 ink;
out vec4 result;

float coverage(float distanceToEdge) {
  vec2 gradient = vec2(dFdx(distanceToEdge), dFdy(distanceToEdge));
  float w = ANTIALIAS_HALF_WIDTH * max(length(gradient), MIN_PIXEL_WIDTH);
  return 1.0 - smoothstep(-w, w, distanceToEdge);
}

float sampleAt(int index) {
  int wrapped = index & (RADIAL_SAMPLES - 1);
  return radii[wrapped >> 2][wrapped & 3];
}

float radiusAt(vec2 v) {
  float sampleIndex = atan(v.y, v.x + ANGLE_EPSILON) * (float(RADIAL_SAMPLES) / TAU);
  int i = int(floor(sampleIndex));
  float t = fract(sampleIndex);
  float a = sampleAt(i - 1);
  float b = sampleAt(i);
  float c = sampleAt(i + 1);
  float d = sampleAt(i + 2);

  float m0 = 0.5 * (c - a);
  float m1 = 0.5 * (d - b);
  float quadratic = 3.0 * (c - b) - 2.0 * m0 - m1;
  float cubic = 2.0 * (b - c) + m0 + m1;
  return b + t * (m0 + t * (quadratic + t * cubic));
}

void main() {
  float mask = coverage(length(p) - radiusAt(p));
  result = vec4(ink, 1.0) * mask;
}
`;yt();var bc=1.125;function Fr(t,e){let o,{place:n,path:r,drawPath:s}=e;function a(c,f,i){let{transform:l,eyes:u,body:{radii:d}}=c,p=_t*f/Math.min(l.scaleX,l.scaleY);function E(){if(i)t.bindVertexArray(null)}return{body(h){i?.(),o??=it(t,ct,Mr);let A=o,T=Math.max(...d)*bc+p;n(A,l,f),A.set("bounds",0,0,T,T),A.setArray("radii",d,4),A.set("ink",...h),t.drawArrays(t.TRIANGLE_STRIP,0,4),E()},eyes(h){if(u.length){i?.(),n(r,l,f);for(let A of u)s(A.points,h,p);E()}}}}return{prepare:a,dispose:()=>o?.dispose()}}var wc=Symbol("material");function Vt(t){return t[wc]}function Gr(t,e){let o=Fr(t,e);return{drawBody(n,r,s){let a=o.prepare(n,s);a.body(r.body),a.eyes(r.eyes)},dispose:o.dispose}}var on="flat",$e={type:on},en={flat:$e,plush:{type:"plush",brush:!1},sticker:{type:"sticker"},matrix:{type:"matrix"}},t0={type:"plush",brush:!0},e0={plush:()=>Promise.resolve().then(() => (vs(),{})).then((t)=>va),sticker:()=>Promise.resolve().then(() => (Os(),{})).then((t)=>Da),matrix:()=>Promise.resolve().then(() => (ks(),{})).then((t)=>Ja)},Us=new Map;function zs(t){if(typeof t==="string")return Object.hasOwn(en,t)?en[t]:void 0;if(t?.type==="custom"&&typeof Vt(t)==="function")return t;if(t?.type==="plush"){if(J(t,["type","brush"],"plush"),t.brush!==void 0&&typeof t.brush!=="boolean")throw TypeError("Expected a boolean for plush.brush");return t.brush?t0:en.plush}return}function nn(t){if(t.type==="custom")return t.contact;return t.type==="plush"&&t.brush}function Bs(t){if(t.type==="custom")return Vt(t);let{type:e}=t;if(e==="flat")return Gr;return Us.get(e)??e0[e]().then((o)=>(Us.set(e,o),o))}function Ws(t,e){if(t===e)return!0;if(t.type!=="custom"||e.type!=="custom"||Vt(t)!==Vt(e))return!1;let o=t.options,n=e.options;return Object.keys(o).every((r)=>Object.is(Reflect.get(o,r),Reflect.get(n,r)))}var o0=St("nod"),n0=.03333333333333333;function qs(t,e){J(t,["time","accents","ended"],"speech");let{time:o,accents:n,ended:r=!1}=t;if(lt(o,"speech time",0),typeof r!=="boolean")throw TypeError("Expected a boolean speech end flag");if(!Array.isArray(n))throw TypeError("Expected an array of accent times");if(n!==e?.accents){let s=0;for(let a of n)s=lt(a,"accent time",s)}return{time:o,accents:n,ended:r}}function Vs(t,e,o){if(!t||t.ended)return;let{accents:n}=t,r=o&&t.time>=o.time-n0,s=r?Math.max(o.time,t.time):t.time,a=r?o.consumed:-1,c=o0.posterFor(e),f=0,i=n.length;while(f<i){let u=Math.floor((f+i)/2),d=n[u];if(d<s||d<=a)f=u+1;else i=u}let l=n[f];if(l!==void 0&&l-c<=s){let u=l-c,d=o&&o.time<=u?u:s;return{time:s,consumed:l,start:d}}return{time:s,consumed:a,start:void 0}}var r0=Object.keys({state:!0,shape:!0,expression:!0,view:!0,theme:!0,color:!0,material:!0,size:!0,paused:!0,follow:!0,level:!0,speech:!0,onMaterialError:!0,onRenderStatus:!0}),s0=320;function i0(t,e){let{state:o=yr,shape:n=fo,expression:r=ho,material:s=on,theme:a="light",color:c,size:f=s0,paused:i=!1,follow:l=!1,view:u="auto"}=t;if(a!=="light"&&a!=="dark")throw TypeError("Expected a light or dark theme");if(typeof i!=="boolean"||typeof l!=="boolean")throw TypeError("Expected boolean paused and follow options");lt(f,"size",Number.MIN_VALUE);let d=Dn(n),p=Bn(r),E=zs(s);if(!p)throw TypeError("Invalid expression");if(!E)throw TypeError("Invalid material");let h=ao(c===void 0?d.color:c,a);if(!h)throw TypeError("Invalid color");let A=Wn(p,u),T=e&&me(e.face.gaze,A.gaze)&&Ae(e.face,A);return{state:Rr(o),shape:d.shape,face:T?e.face:A,material:e&&Ws(e.material,E)?e.material:E,colors:e&&_n(e.colors,h)?e.colors:h,size:f,paused:i,follow:l}}function Qe(t,e){J(t,r0,"avatar");let{level:o,speech:n,onRenderStatus:r,onMaterialError:s}=t;if(r!==void 0&&typeof r!=="function")throw TypeError("Expected an onRenderStatus function");if(s!==void 0&&typeof s!=="function")throw TypeError("Expected an onMaterialError function");if(o!==void 0)lt(o,"level",0,1);return{scene:i0(t,e?.scene),level:o,speech:n===void 0?void 0:qs(n,e?.speech),onRenderStatus:r,onMaterialError:s}}function Xs(t,e){return t.paused&&e.paused&&t.state===e.state&&t.face===e.face&&t.shape===e.shape&&t.colors===e.colors&&t.material===e.material&&t.size===e.size}z();var Ys=1.7;function Ks(t){let e,o=!1,n=null,r=null,s=null;function a(u){let{clientX:d,clientY:p}=u,E=u.pointerType==="touch";if(!E&&(u.type==="pointerenter"||u.type==="pointermove"))n={x:d,y:p};if(!o||!u.isPrimary)return;let h=(u.buttons&1)!==0;if(r=E&&!h?null:{x:d,y:p,pressed:h},u.type==="pointerdown")s=r}function c(u){if(u.pointerType!=="touch")n=null;if(u.isPrimary){if(r=null,u.type==="pointercancel")s=null}}function f(u){if(o=u,!u)r=null,s=null;if(e)return;e=new AbortController;let{signal:d}=e;for(let p of["pointerenter","pointermove","pointerdown","pointerup"])t.addEventListener(p,a,{signal:d});t.addEventListener("pointerleave",c,{signal:d}),t.addEventListener("pointercancel",c,{signal:d})}function i(){e?.abort(),e=void 0,r=null,s=null,n=null}function l(u){let d=u?n:null,p=r?.pressed?r:s??r;if(s=null,!d&&!p)return null;let{left:E,top:h,right:A,bottom:T,width:m,height:C}=t.getBoundingClientRect();function I({x:v,y:L}){return v>=E&&v<A&&L>=h&&L<T}let g=nt/Math.min(m,C);return{gaze:d&&I(d)?{x:((d.x-E)/m-.5)*Ys,y:((d.y-h)/C-.5)*Ys}:null,contact:p&&I(p)?{x:(p.x-E-m/2)*g,y:(p.y-h-C/2)*g,pressed:p.pressed}:null}}return{start:f,stop:i,read:l}}z();z();B();var mt=nt/2-.065,c0=10,js=dt.map((t)=>[Math.cos(t),Math.sin(t)]);function Zs(t,e,o){let{radii:n,zoom:r,shiftY:s}=t,{turn:a,squash:c,scale:f,ground:i}=e;if(c<=-1||f<=0||!Object.values(e).every(Number.isFinite))throw RangeError("Expected a finite pose with positive body dimensions");let l=e.x+(o?.x??0),u=j(a)+(o?.roll??0),d=Math.cos(u),p=Math.sin(u),E=f*r,h=e.y+s+(o?.y??0);function A(I){let g=E*I,v=E/I,L=0,S=0,b=0,R=0,w=0;for(let P=0;P<n.length;P++){let X=n[P],W=X*js[P][0]*g,_=X*js[P][1],x=_*v,D=W*d-x*p,G=W*p+x*d;L=Math.min(L,D),S=Math.max(S,D),b=Math.min(b,G),R=Math.max(R,G),w=Math.max(w,_)}w*=r;let M=h+(w-R)*i;return{left:L,right:S,low:b,high:R,lift:M,scaleX:g,scaleY:v,foot:w}}function T(I){return c<0?Math.max(I.high+I.lift,-I.low-I.lift)>mt:Math.max(I.right+l,-I.left-l)>mt}let m=A(1+c);if(c!==0&&T(m)){let I=1,g=1+c;for(let v=0;v<c0;v++){let L=(I+g)/2;if(T(A(L)))g=L;else I=L}m=A(I)}let C=Math.max(m.right-m.left,m.high-m.low);if(C>2*mt){let I=2*mt/C;m.left*=I,m.right*=I,m.low*=I,m.high*=I,m.scaleX*=I,m.scaleY*=I,m.lift=h+(m.foot-m.high)*i}return{...m,roll:u,x:V(l,-mt-m.left,mt-m.right),y:V(m.lift,-mt-m.low,mt-m.high)}}function $s(t,e,o){let n=Zs(t,e,o);return n.y-t.shiftY-(o?.y??0)+(n.high-n.foot)}function Qs(t,e,o){let{x:n,y:r,scaleX:s,scaleY:a,roll:c}=Zs(t,e,o);return{x:n,y:r,scaleX:s,scaleY:a,roll:c}}B();B();var a0=26,l0=11,f0=.75;function Js(t,e,o){let n=e?a0:l0,r=o===void 0?void 0:t,s=o,a=t,c=0,f=0,i=0;function l(p){let E=s??0,h=n*Math.max(0,p-a);if(h===0)return[c,f,i];let A=Math.exp(-h);if(A===0)return[E,E,E];let T=c-E,m=f-E;return[E+T*A,E+(m+T*h)*A,E+(i-E+(m+T*h/2)*h)*A]}function u(p,E){if(p===s)return;if(p!==void 0)r??=E;if([c,f,i]=l(E),p===void 0)c=i,f=i;s=p,a=E}function d(p){if(r===void 0)return{};let E=Math.min(f0,r-t),h=E<=0?1:F(p-r,0,E);return h===0?{}:{level:l(p)[2],input:h}}return{at:d,set:u}}var ti=1e-9;function rn(t,e,o,n){let r=e+t.morph,s=Js(e,t.id==="speak",n),a=[];function c(l,u=l){a=a.filter((p)=>p.until+t.duration>=l);let d=a.at(-1);if(d&&d.until>=l)d.until=u;else if(u>l)a.push({from:l,until:u})}function f(l,u,d=s.at(l)){return t.pose(l-e,{...u,idleOffset:o,...d,suppressBlink(p){let E=l+p;return a.some(({from:h,until:A})=>E>=h-ti&&E<=A+ti)}})}function i(l){c(l);let u=s.at(l);return{pose:(d,p)=>f(d,p,u),protect:c}}return{state:t,startedAt:e,morphEnd:r,voiceAt:s.at,setLevel:s.set,pose:f,protect:c,leave:i}}B();B();var u0=2,Je=[],d0=1e-5,p0=1e-6,E0=1e-8,h0=.999,m0=.91,A0=2.15,T0=10,C0=1.3333333333333333*Math.tan(Math.PI/8),ei=1.3333333333333333*Math.tan(Math.PI/16);function _0(t,e){function o(r,s){return{x:t*(Math.sin(r)+s*ei*Math.cos(r)),y:e*(-Math.cos(r)+s*ei*Math.sin(r))}}let n=[o(0,0)];for(let r=0;r<8;r++){let s=r*Math.PI/4,a=s+Math.PI/4;n.push(o(s,1),o(a,-1),o(a,0))}return n}function I0({width:t,height:e,bend:o=0,oval:n=0}){if(Math.abs(t-e)<d0||n>h0)return _0(t/2,e/2);let r=e>t,s=Math.max(t,e),a=Math.min(t,e)/2,c=Math.max(p0,(s/2-a)*(1-n)),f=s/(2*(c+a)),i=r?0:Math.min(c*m0,c**2/(A0*a)),l=V(o,-i,i),u=2*Math.atan(l/c),d=Math.sin(u),p=Math.cos(u),E=1.3333333333333333*Math.tan(u/4),h=Math.abs(l)<E0?c/3:E*(c**2+l**2)/(2*l),A=h+E*a,T=h-E*a;function m(v,L){return{x:c+v*p+L*d,y:l/2+v*d-L*p}}let C=a*C0,I=[{x:0,y:-l/2-a},{x:A,y:-l/2-a},m(-A,a),m(0,a),m(C,a),m(a,C),m(a,0),m(a,-C),m(C,-a),m(0,-a),m(-T,-a),{x:T,y:-l/2+a},{x:0,y:-l/2+a}],g=I.slice(0,-1).reverse().map(({x:v,y:L})=>({x:-v,y:L}));return[...I,...g].map(({x:v,y:L})=>r?{x:-L,y:v*f}:{x:v*f,y:L})}function oi(t){let{width:e,height:o,bend:n=0,oval:r=0}=t;for(let a of Je)if(a.width===e&&a.height===o&&a.bend===n&&a.oval===r)return a.points;let s=ie(I0(t),T0);if(Je.length===u0)Je.shift();return Je.push({width:e,height:o,bend:n,oval:r,points:s}),s}var Jt=.68,ni=1-Jt,sn=.964,ri=.265,x0=.18,S0=.9999999999;function v0(t,e){let{yaw:o,pitch:n,roll:r}=t.gaze,s=Math.sin(j(o)),a=Math.cos(j(o)),c=Math.sin(j(n)),f=Math.cos(j(n)),i=Math.sin(j(r)),l=Math.cos(j(r)),u=a*l+s*c*i,d=f*i,p=(s*c*l-a*i)*Jt,E=Jt*f*l+ni,{gap:h}=t;function A(g,v){let L=Jt*(u*sn-v*s*f*ri)+ni*sn,S=Jt*(d*sn+v*c*ri),b=Math.cos(j(g.tilt)),R=Math.sin(j(g.tilt)),w=L*b+p*R,M=S*b+E*R,P=(p*b-L*R)*g.open,X=(E*b-S*R)*g.open,W=-1/0;if(!Number.isFinite(w+M+P+X))throw RangeError("Eye transform must be finite");let _=oi(g).map(({x,y:D})=>{let G=w*x+P*D;return W=Math.max(W,-v*G),{x:G,y:M*x+X*D}});return{width:g.width,height:g.height,matrix:[w,M,P,X],points:_,inner:W,y:(g.dy??0)+v*h*d/2}}let T=A(t.eyes[0],-1),m=A(t.eyes[1],1),C=Math.max(u*h,T.inner+m.inner+x0)/2;return{eyes:[{...T,x:-C},{...m,x:C}],dx:s*f*e.travel[0],dy:-c*e.travel[1]}}function si(t,e){let{eyes:o,dx:n,dy:r}=v0(t,e),{faceY:s,safeRadii:a}=e,c=1;for(let f of o)for(let i of f.points){let l=n+f.x+i.x,u=s+r+f.y+i.y;if(!Number.isFinite(l)||!Number.isFinite(u))throw RangeError("Eye coordinates must be finite");let d=Math.atan2(u,l),p=Math.min(Pt(a,d),Pt(e.radii,d));if(p<=0)return[];let E=Math.hypot(l,u);if(E>0)c=Math.min(c,p*S0/E)}if(!(c>0))return[];return o.map((f)=>{let i=(n+f.x)*c,l=(s+r+f.y)*c,[u,d,p,E]=f.matrix;return{x:i,y:l,width:f.width,height:f.height,matrix:[u*c,d*c,p*c,E*c],points:f.points.map((h)=>({x:i+c*h.x,y:l+c*h.y}))}})}B();function to(t,e){let{gaze:o}=t;return(n)=>({...t,gaze:{yaw:o.yaw+(n.yaw-e.yaw),pitch:o.pitch+(n.pitch-e.pitch),roll:o.roll+(n.roll-e.roll)}})}function eo(t,e,o){if(o===0)return t;if(o===1)return e;let n=t.stance,r=e.stance;return{...Fn(t,e,o),stance:{x:y(n.x,r.x,o),y:y(n.y,r.y,o),turn:y(n.turn,r.turn,o),squash:y(n.squash,r.squash,o),scale:y(n.scale,r.scale,o),ground:y(n.ground,r.ground,o)}}}function ii(t,e,o,n){let r=Qs(e,t.stance,n);if(!Object.values(r).every(Number.isFinite))throw RangeError("Body transform must be finite");let s=o===void 0?t:Eo(t,o*Math.sqrt(r.scaleX*r.scaleY));return{transform:r,body:{radii:bn(e)},eyes:si(s,e)}}z();B();function cn(t,e,o){let n=e+wt;return o?1-(1-Ot(t,e,n))**3:F(t,e,n)}function an(t,e){let o=t,n=t,r,s=!1;function a(i){return r!==void 0&&i<r+wt}function c(i){if(r===void 0||!a(i))return n;return e(o,n,cn(i,r,s))}function f(i,l){if(i===n)return;o=l===void 0?i:c(l),s=l!==void 0&&a(l),n=i,r=l}return{at:c,redirect:f}}function ln(t){let{shape:e,face:o,idleOffset:n=0}=t,r=an(e,On),s=an(o.gaze,po),a=o,c,f=Te,i=0,l,u=rn(t.state,t.now??0,n),d,p;function E(_){return _<u.morphEnd?d:void 0}function h(_){return!!_&&"snapshot"in _&&_.hasGesture}function A(_){return p&&(p.audioTime??_)<p.startedAt+p.duration?p:void 0}function T(_){return c&&_<c.start+wt?c:void 0}function m(_,x=a){return{character:x,eyes:x.eyes,gap:x.gap,gaze:s.at(_),look:f}}function C(_,x,D,G=u.voiceAt(_)){let N=m(_,x),O=u.pose(_,N,G);if(!D)return O;let q="snapshot"in D?D.snapshot(O.gaze):D.pose(_,N);return eo(q,O,F(_,u.startedAt,u.morphEnd))}function I(_,x,D=u.voiceAt(_)){let G=C(_,a,x,D),N=T(_);if(!N)return G;let{from:O}=N,q=typeof O==="function",K=q?O(G.gaze):C(_,O,x,D);return eo(K,G,cn(_,N.start,q))}function g(_){let x=u.voiceAt(_);return{base:I(_,E(_),x),voice:x,silhouette:r.at(_)}}function v(_,{base:x,voice:D,silhouette:G}=g(_)){let N=A(_);if(!N)return x;let{clip:O,duration:q,interrupted:K,direction:Ct}=N,et=(N.audioTime??_)-N.startedAt,ot=et/q,Nt=O.pose(ot*O.duration,{...x,footOffset:()=>$s(G,x.stance,l),look:f,direction:Ct,character:N.character,...D});if(K&&et<K.duration){let At=Ot(et,0,K.duration);return eo(K.pose(x.gaze),Nt,At*At*(3-2*At))}return Nt}function L(_,x){if(!_.direction)return 1;if(x)return x==="left"?-1:1;if(u.state.follow&&i!==0)return i<0?-1:1}function S(_,x,D,G){if(!u.state.allowActions)return;let N=A(x);if(u.state.id==="speak"&&_.id==="nod"&&N?.clip===_)return;let O=_.durationFor(a);if(!Number.isFinite(O)||O<=0)throw RangeError("Invalid action duration");let q=E(x),K=h(q),Ct=_.morph>0&&(K||!!N),et=L(_,D),ot,Nt;if(!et||Ct){ot=g(x);let hn=v(x,ot),mn=hn.gaze.yaw<0,pi=_.direction==="opposite"?!mn:mn;if(et??=pi?-1:1,K)ot.base=I(x,void 0,ot.voice);if(Ct){let Ei=K?u.morphEnd-x:0;Nt={pose:to(hn,ot.base.gaze),duration:Math.min(Math.max(_.morph,Ei),O*_.handoffLimit)}}}if(K)d=void 0;let At=_.protectBlink,En=At?x+O*At.until+(At.tail??0):x;if(u.protect(x,En),q&&"protect"in q)q.protect(x,En);return p={clip:_,duration:O,direction:et,character:a,interrupted:Nt,startedAt:G?.start??x,audioTime:G?.time},ot}function b(_,x,D){if(p?.audioTime!==void 0)if(x===void 0){let G=p.audioTime-p.startedAt;p={...p,startedAt:_-G,audioTime:void 0}}else if(x<p.audioTime)p=void 0;else p.audioTime=x;if(x!==void 0&&D!==void 0&&!A(_))S(St("nod"),_,void 0,{start:D,time:x})}function R(_,x,D){let G=rn(_,x,n,D),N=E(x),O=A(x);if(O||N||typeof T(x)?.from==="function"){let q=_.morph>0?v(x):void 0;d=q&&{snapshot:to(q,G.pose(x,m(x)).gaze),hasGesture:!!O||h(N)},c=void 0}else d=_.morph>0?u.leave(x):void 0;p=void 0,u=G}function w(_,x=_.mix>0?_.yaw:0,D){f=_,i=x,l=D}function M(_,x){if(_===a)return;if(!Ae(a,_))c=x===void 0?void 0:{start:x,from:P(_,x)};if(!me(a.gaze,_.gaze))s.redirect(_.gaze,x);a=_}function P(_,x){if(!T(x))return a;let D=E(x);return to(I(x,D),C(x,_,D).gaze)}function X(_,x){u.setLevel(_,x)}function W(_,x,D,G){let N=(D&&S(D,_,G))??g(_);return ii(v(_,N),N.silhouette,x,l)}return{syncAccent:b,setState:R,play:S,setShape:r.redirect,setFace:M,setLook:w,setLevel:X,sample:W}}B();var ci={x:0,y:0,strength:0},y0=11,R0=.001,g0=.021,L0=.016,N0=.079;function b0(t,e,o){if(!e&&t.strength<R0)return ci;let n=1-Math.exp(-y0*o);return{x:y(t.x,e?.x??0,n),y:y(t.y,e?.y??0,n),strength:y(t.strength,e?1:0,n)}}function ai(t=0){let e=0,o,n;function r(){o=void 0}function s(c,f,i,l){let{scene:u}=c,{state:d,shape:p,face:E,paused:h,size:A}=u,T=o??f;o=h?void 0:Math.max(T,f);let m=o===void 0?0:(o-T)/1e3;e+=m;let C=n;n=void 0;let I=C?.scene.state!==d,g=C?.scene.shape!==p||C.scene.face!==E;if(h&&I)return ln({state:d,shape:p,face:E}).sample(d.posterFor(),A);let v=C?.engine??ln({state:d,shape:p,face:E,now:e,idleOffset:t}),L=d.id==="speak"?c.speech:void 0,S=L?.ended?0:c.level;if(C&&I)v.setState(d,e,S);if(C&&g){let W=h?void 0:e;v.setShape(p,W),v.setFace(E,W)}let b=b0(C?.attention??ci,i,m),{x:R,y:w,strength:M}=b;v.setLook(qn(R,w,M),i?.x??0,{x:g0*R,y:L0*w,roll:N0*R});let P=C?.speech;if(!h){if(v.setLevel(S,e),P=Vs(L,E,P),P||C?.speech)v.syncAccent(e,P?.time,l?void 0:P?.start)}let X=v.sample(e,A,l?.action,l?.direction);return n={engine:v,scene:u,attention:b,speech:P},X}function a(){r(),e=0,n=void 0}return{get clock(){return e},sample:s,rewind:a,suspend:r}}var fn;function w0(){let t=new Set,e=requestAnimationFrame(o);function o(n){if(!t.size)return;e=requestAnimationFrame(o);for(let r of Array.from(t))try{if(t.has(r))r(n)}catch(s){reportError(s)}}return{listeners:t,cancel:()=>cancelAnimationFrame(e)}}function li(t){fn??=w0();let{listeners:e,cancel:o}=fn;return e.add(t),()=>{if(e.delete(t)&&e.size===0)fn=void 0,o()}}function fi(t,e){let o,n,r;function s(){return r&&"create"in r?r:n}function a(l,u,d){let p=l.type==="custom"||l.type==="plush"?l:l.type;e.report({material:p,phase:u,cause:d})}function c(l,u=!1){if(u)t.renew();else if(o===l&&(n||r))return;o=l,f(l)}function f(l){if(r?.settings===l)return;if(n?.settings===l){r=void 0;return}function u(E){r={create:E,settings:l,onCleanupError:(h,A)=>a(l,h,A)}}let d=Bs(l);if(typeof d==="function"){u(d);return}let p={settings:l};r=p,d.then((E)=>{if(r===p&&!e.destroyed)u(E),e.refresh()},(E)=>{if(r!==p||e.destroyed)return;if(r=void 0,a(l,"load",E),!n)f($e),e.refresh()})}function i(l,u,d,p){while(!e.destroyed){let E=s();if(!E)return"loading";let{settings:h}=E;try{if(!t.draw(l,u.colors,{...E,clock:d,size:u.size,still:u.paused,contact:nn(h)?p:null}))return"lost";if(E===r)n=E,r=void 0;return"ready"}catch(A){if(A instanceof qt)a(h,"create",A.cause);else a(h,"draw",A);if(E===r)r=void 0;else n=void 0,t.release();if(!n&&!r&&!e.destroyed){if(h.type==="flat")throw A;f($e)}}}}return{get drawable(){return s()!==void 0},get contact(){let l=s();return l!==void 0&&nn(l.settings)},select:c,draw:i}}var O0=4096;function un(t,e){let o=t.getBoundingClientRect(),n=o.width||e,r=o.height||e,s=t.ownerDocument.defaultView.devicePixelRatio,a=Math.min(s,O0/Math.max(n,r));return Oe(t,Math.max(1,Math.round(n*a)),Math.max(1,Math.round(r*a)))}function ui(t,e){let o=t.ownerDocument,n=o.defaultView,r=new AbortController,{signal:s}=r,a;function c(){let u=n.matchMedia(`(resolution: ${n.devicePixelRatio}dppx)`);function d(){c(),e.onResize()}u.addEventListener("change",d,{signal:s,once:!0})}let f=new n.ResizeObserver(e.onResize),i=new n.IntersectionObserver((u)=>{let d=u.at(-1).isIntersecting;if(d!==a)a=d,e.onVisibilityChange()});f.observe(t),i.observe(t),o.addEventListener("visibilitychange",e.onVisibilityChange,{signal:s}),c();function l(){r.abort(),f.disconnect(),i.disconnect()}return{get visible(){return o.hidden?!1:a},disconnect:l}}var P0=1400,D0=537,dn=0;function di(t,e,o){let n=e;return queueMicrotask(()=>n?.onRenderStatus?.("unavailable",o)),{canvas:t,update(r){if(n)n=Qe(r,n)},play(){},replay(){},destroy(){n=void 0}}}function pn(t,e={}){let o=Qe(e),n=o,r=!1,s=!1,a,c=!1,f;P();try{f=Dr(t,{onLost:L,onRestored:S})}catch(N){return di(t,o,N)}if(!f)return di(t,o);let{disconnect:i}=f,l=ai(dn/1e3);dn=(dn+D0)%P0;let u=Ks(t),d=fi(f,{get destroyed(){return c},refresh:R,report:v}),p,E,h,A=!1;function T(){return c||A||p?.visible===!1}function m(){let{paused:N,state:O}=n.scene;return!N&&O.allowActions}function C(){E?.(),E=void 0,l.suspend(),u.stop()}function I(){a=void 0,C()}function g(N,O){if(c||N===h)return;if(h=N,O!==void 0)Mo(String(O));o.onRenderStatus?.(N,O)}function v(N){let O=o.onMaterialError;if(O)queueMicrotask(()=>{if(!c)O(N)});else Mo(String(N.cause))}function L(){A=!0,I(),g("lost")}function S(){A=!1,d.select(o.scene.material),R()}function b(){let{paused:N,follow:O}=o.scene;if(!N&&(O||d.contact))u.start(d.contact);else u.stop()}function R(){if(T())return I();if(!p?.visible||!d.drawable)return C();if(o.scene.paused)l.suspend();b(),E??=li(w)}function w(N){if(!t.isConnected||!p?.visible)return I();r=!0;try{M(N)}finally{if(r=!1,c)i();else if(s||n!==o)W()}}function M(N){let{scene:O}=o;if(O.paused)C();let q=u.read(O.follow&&O.state.follow),K=d.contact,Ct=a;a=void 0;let et;try{let ot=l.sample(o,N,q?.gaze??null,Ct);et=d.draw(ot,O,l.clock,q?.contact??null)}catch(ot){C(),g("error",ot);return}if(et==="lost")L();else if(et==="loading")C();else if(et==="ready"&&!c){if(K!==d.contact)b();g("ready")}}function P(){let{size:N}=o.scene;t.style.width=`${N}px`,t.style.height=`${N}px`,un(t,N)}function X(N,O=!1){if(n=N,O||!m())a=void 0;if(s||=O,!r)W()}function W(){let N=o.scene,O=s;o=n,s=!1;let{scene:q}=o;if(!O&&h!=="error"&&Xs(N,q))return;if(O)l.rewind();if(q.size!==N.size)P();d.select(q.material,O),R()}function _(N){if(!c)X(Qe(N,n))}function x(){if(!c)X(n,!0)}function D(N,O){if(!T()&&m())a={action:St(N,O),direction:O}}function G(){if(c)return;if(c=!0,I(),p?.disconnect(),!r)i()}try{p=ui(t,{onResize(){if(un(t,o.scene.size))R()},onVisibilityChange:R}),d.select(o.scene.material),R()}catch(N){throw G(),N}return{canvas:t,update:_,replay:x,play:D,destroy:G}}window.GitinBloub={COLORS:ee,SHAPES:fe,defineColor:co,mountAvatar:pn};})();
