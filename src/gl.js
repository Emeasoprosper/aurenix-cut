import { safe } from './glsafe.js'; import { ls, track } from './ui.js'; import { FX2, TR2, FXLIB, JOIN } from './fx.js'; import { FX3, REVEAL } from './fx3.js';
// WebGL2 compositor: every layer, effect, transition and colour tool is drawn here.
const VS = `#version 300 es
layout(location=0) in vec2 q;uniform mat4 M;uniform bool full;out vec2 v;
void main(){v=q*.5+.5;gl_Position=full?vec4(q,0.,1.):M*vec4(q,0.,1.);}`;
const HEAD = `#version 300 es
precision highp float;precision highp sampler3D;in vec2 v;out vec4 o;uniform sampler2D S;uniform float t,a,asp,dd;uniform vec2 px;
#define PI 3.14159265
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return ns(p)*.5+ns(p*2.1)*.27+ns(p*4.3)*.15+ns(p*8.7)*.08;}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
mat2 rt(float r){float s=sin(r),c=cos(r);return mat2(c,-s,s,c);}
vec2 mir(vec2 u){return abs(mod(u+1.,2.)-1.);}
`;
const FXH = HEAD + `
vec4 T(vec2 u){return texture(S,mir(u));}
vec4 disc(vec2 u,float r){vec4 s=vec4(0);float w=0.;for(int i=0;i<36;i++){float f=float(i),d=sqrt(f/36.),g=f*2.39996;vec2 q=vec2(cos(g)/asp,sin(g))*d*r;float k=1.-d*.6;s+=texture(S,clamp(u+q,0.,1.))*k;w+=k;}return s/w;}
float edge(vec2 u,float k){vec2 e=px*k;float x=lum(T(u+vec2(e.x,0)).rgb)-lum(T(u-vec2(e.x,0)).rgb),y=lum(T(u+vec2(0,e.y)).rgb)-lum(T(u-vec2(0,e.y)).rgb);return length(vec2(x,y));}
` + FXLIB;
// id: [label, group, GLSL body]. Inputs: v uv, t seconds, a strength 0..1
export const EFFECTS = {
 blur:['Blur','Lens','o=disc(v,a*.09);'],
 zoomblur:['Zoom blur','Lens','vec4 s=vec4(0);for(int i=0;i<24;i++){s+=T(.5+(v-.5)*(1.-a*.4*float(i)/24.));}o=s/24.;'],
 spinblur:['Spin blur','Lens','vec4 s=vec4(0);vec2 p=(v-.5)*vec2(asp,1);for(int i=0;i<24;i++){vec2 q=rt((float(i)/24.-.5)*a*.6)*p;s+=T(q/vec2(asp,1)+.5);}o=s/24.;'],
 motion:['Motion blur','Lens','vec4 s=vec4(0);for(int i=0;i<24;i++)s+=T(v+vec2((float(i)/24.-.5)*a*.25,0));o=s/24.;'],
 tilt:['Tilt shift','Lens','o=disc(v,smoothstep(.1,.5,abs(v.y-.5))*a*.06);'],
 bulge:['Fisheye','Lens','vec2 p=(v-.5)*vec2(asp,1);float d=length(p);p*=mix(1.,d*1.6+.25,a*.8);o=T(p/vec2(asp,1)+.5);'],
 pinch:['Pinch','Lens','vec2 p=(v-.5)*vec2(asp,1);float d=length(p);p*=1.+a*1.2*smoothstep(.6,0.,d);o=T(p/vec2(asp,1)+.5);'],
 flare:['Lens flare','Light','o=texture(S,v);vec2 c=vec2(.25+.5*fract(t*.08),.78),d=(v-c)*vec2(asp,1);float f=.05/(length(d)+.03)+.012/(abs(d.y)+.008)*smoothstep(.9,0.,abs(d.x));vec2 g=(v-(1.-c))*vec2(asp,1);f+=.25*smoothstep(.09,.08,length(g));o.rgb+=vec3(1.,.8,.55)*f*a*o.a;'],
 glow:['Glow','Light','o=texture(S,v);vec4 b=disc(v,.07);o.rgb+=max(b.rgb-.35,0.)*a*2.2;o.a=max(o.a,b.a*a);'],
 dream:['Dreamy','Light','o=texture(S,v);vec4 b=disc(v,.05);o.rgb=mix(o.rgb,1.-(1.-o.rgb)*(1.-b.rgb*.8),a);'],
 leak:['Light leak','Light','o=texture(S,v);float n=fbm(v*2.+vec2(t*.4,t*.13));vec3 c=mix(vec3(1.,.35,.08),vec3(1.,.8,.3),n);float m=smoothstep(.35,1.,n+abs(v.x-.5)*.9);o.rgb=1.-(1.-o.rgb)*(1.-c*m*a*o.a);'],
 strobe:['Strobe','Light','o=texture(S,v);o.rgb=mix(o.rgb,vec3(o.a),step(.5,fract(t*8.))*a);'],
 flicker:['Flicker','Light','o=texture(S,v);o.rgb*=1.-a*.7*h1(floor(t*14.));'],
 rays:['Light rays','Light','o=texture(S,v);vec3 s=vec3(0);vec2 c=vec2(.5,1.1);for(int i=0;i<30;i++){vec3 q=T(mix(v,c,float(i)/30.*.7)).rgb;s+=max(q-.55,0.)*(1.-float(i)/30.);}o.rgb+=s/8.*a;'],
 glitch:['Glitch','Glitch','float k=floor(t*12.);float b=floor(v.y*18.);float r=step(1.-a*.6,h2(vec2(b,k)));float x=(h2(vec2(b,k+3.))-.5)*r*.3*a;vec2 u=v+vec2(x,0);float s=a*.02*(1.+r*2.);o=T(u);o.r=T(u+vec2(s,0)).r;o.b=T(u-vec2(s,0)).b;'],
 rgb:['RGB split','Glitch','vec2 d=vec2(cos(t*2.),sin(t*2.))*a*.035;o=T(v);o.r=T(v+d).r;o.b=T(v-d).b;'],
 vhs:['VHS','Glitch','vec2 u=v;u.x+=(ns(vec2(v.y*60.,t*9.))-.5)*.012*a+step(.985,ns(vec2(v.y*3.-t*1.5,2.)))*.04*a;float s=.006*a;o=T(u);o.r=T(u+vec2(s,0)).r;o.b=T(u-vec2(s*1.6,0)).b;o.rgb*=1.-a*.18*step(.5,fract(v.y*220.));o.rgb+=(h2(v*900.+t)-.5)*.16*a*o.a;o.rgb=mix(o.rgb,o.rgb*vec3(1.06,.98,1.08)+.03,a);'],
 crt:['CRT screen','Glitch','vec2 p=v-.5;p*=1.+dot(p,p)*a*.5;vec2 u=p+.5;o=T(u);o.rgb*=1.-a*.45*(.5+.5*sin(u.y*700.));o.rgb*=1.+a*.25*sin(u.x*vec3(900.,902.,904.));o*=step(abs(p.x),.5)*step(abs(p.y),.5);'],
 pixel:['Pixelate','Glitch','float n=mix(320.,14.,sqrt(a));vec2 g=vec2(n,n/asp);o=texture(S,(floor(v*g)+.5)/g);'],
 tv:['TV static','Glitch','o=texture(S,v);o.rgb=mix(o.rgb,vec3(h2(floor(v*vec2(asp,1)*260.)+fract(t)*91.))*o.a,a);'],
 scan:['Scan lines','Glitch','o=texture(S,v);o.rgb*=1.-a*.6*step(.5,fract(v.y*140.-t*2.));'],
 shake:['Shake','Move','vec2 d=vec2(ns(vec2(t*16.,1.))-.5,ns(vec2(3.,t*16.))-.5)*a*.16;o=T(.5+(v-.5)*(1.-a*.08)+d);'],
 pulse:['Beat zoom','Move','float b=exp(-fract(t*2.)*5.);o=T(.5+(v-.5)*(1.-b*a*.35));'],
 wave:['Wave','Move','o=T(v+vec2(sin(v.y*14.+t*5.),cos(v.x*12.+t*4.))*a*.03);'],
 ripple:['Ripple','Move','vec2 p=(v-.5)*vec2(asp,1);float d=length(p);o=T(v+normalize(p+1e-4)*sin(d*42.-t*9.)*a*.025);'],
 twirl:['Twirl','Move','vec2 p=(v-.5)*vec2(asp,1);float d=length(p);p=rt(smoothstep(.6,0.,d)*a*5.*sin(t))*p;o=T(p/vec2(asp,1)+.5);'],
 swing:['Swing','Move','vec2 p=(v-vec2(.5,1.))*vec2(asp,1);p=rt(sin(t*3.)*a*.25)*p*(1.-a*.12);o=T(p/vec2(asp,1)+vec2(.5,1.));'],
 mirror:['Mirror','Split','vec2 u=v;if(u.x>.5)u.x=1.-u.x;o=mix(texture(S,v),texture(S,u),step(.01,a));'],
 mirrorv:['Mirror down','Split','vec2 u=v;if(u.y<.5)u.y=1.-u.y;o=mix(texture(S,v),texture(S,u),step(.01,a));'],
 kaleido:['Kaleidoscope','Split','vec2 p=(v-.5)*vec2(asp,1);float n=4.+floor(a*6.),g=atan(p.y,p.x)+t*.2,s=2.*PI/n;g=abs(mod(g,s)-s*.5);p=length(p)*vec2(cos(g),sin(g));o=T(p/vec2(asp,1)+.5);'],
 grid2:['4 screens','Split','o=mix(texture(S,v),texture(S,fract(v*2.)),step(.01,a));'],
 grid3:['9 screens','Split','o=mix(texture(S,v),texture(S,fract(v*3.)),step(.01,a));'],
 three:['3 panels','Split','float f=floor(v.y*3.);vec2 u=vec2(v.x,fract(v.y*3.)/3.+.333);o=texture(S,u);if(f!=1.)o.rgb=mix(o.rgb,vec3(lum(o.rgb)),a);'],
 ghost:['Echo','Split','o=texture(S,v)*.5;for(int i=1;i<5;i++){float f=float(i);o+=T(v+vec2(sin(t*2.+f)*.03,0.)*f*a)*.5/4.*(1.+(1.-a));}o=min(o,1.);'],
 half:['Halftone','Art','vec4 c=texture(S,v);vec2 g=rt(.6)*(v*vec2(asp,1))*mix(160.,60.,a);float d=length(fract(g)-.5);o=vec4(mix(c.rgb,vec3(smoothstep(d-.08,d+.08,sqrt(lum(c.rgb))*.72))*c.a,a),c.a);'],
 neon:['Neon edges','Art','vec4 c=texture(S,v);float e=edge(v,1.5)*4.;vec3 n=.5+.5*cos(t+v.xyx*6.+vec3(0,2,4));o=vec4(mix(c.rgb,n*e*1.6*c.a,a),c.a);'],
 poster:['Poster','Art','o=texture(S,v);float n=mix(16.,3.,a);o.rgb=floor(o.rgb*n+.5)/n;'],
 cartoon:['Cartoon','Art','vec4 c=disc(v,.006);vec3 q=floor(c.rgb*6.+.5)/6.;q=mix(vec3(lum(q)),q,1.4);o=texture(S,v);o.rgb=mix(o.rgb,q*(1.-smoothstep(.12,.3,edge(v,1.5))),a);'],
 sketch:['Pencil','Art','vec4 c=texture(S,v);float e=1.-smoothstep(.02,.22,edge(v,1.2));e*=.9+.1*ns(v*500.);o=vec4(mix(c.rgb,vec3(e)*c.a,a),c.a);'],
 oil:['Oil paint','Art','vec4 b=vec4(0);float m=-1.;for(int i=0;i<8;i++){float g=float(i)*.785;vec2 d=vec2(cos(g)/asp,sin(g))*.012*a;vec4 q=(T(v+d)+T(v+d*.5)+T(v+d*1.5))/3.;float l=1.-abs(lum(q.rgb)-lum(T(v+d).rgb));if(l>m){m=l;b=q;}}o=b;'],
 invert:['Invert','Art','o=texture(S,v);o.rgb=mix(o.rgb,o.a-o.rgb,a);'],
 thermal:['Thermal','Art','o=texture(S,v);float l=lum(o.rgb);vec3 c=l<.5?mix(vec3(.05,0,.5),vec3(1,.1,.3),l*2.):mix(vec3(1,.1,.3),vec3(1,1,.3),l*2.-1.);o.rgb=mix(o.rgb,c*o.a,a);'],
 duo:['Duotone','Art','o=texture(S,v);o.rgb=mix(o.rgb,mix(vec3(.12,.05,.4),vec3(1.,.55,.35),lum(o.rgb))*o.a,a);'],
 film:['Old film','Retro','vec2 u=v+vec2(0.,(h1(floor(t*12.))-.5)*.012*a);o=T(u);float l=lum(o.rgb);o.rgb=mix(o.rgb,vec3(l*1.05,l*.92,l*.72),a);o.rgb+=(h2(v*700.+floor(t*16.))-.5)*.22*a*o.a;float x=h1(floor(t*9.));o.rgb+=smoothstep(.0015,0.,abs(v.x-x))*.5*a*o.a;o.rgb*=1.-a*1.1*dot(v-.5,v-.5);'],
 grainfx:['Heavy grain','Retro','o=texture(S,v);o.rgb+=(h2(v*1200.+fract(t)*50.)-.5)*.6*a*o.a;'],
 night:['Night vision','Retro','o=texture(S,v);float l=lum(o.rgb)*1.6+.05;l+=(h2(v*800.+t)-.5)*.2;float d=length((v-.5)*vec2(asp,1));o.rgb=mix(o.rgb,vec3(.15,1.,.3)*l*smoothstep(.62,.45,d)*o.a,a);'],
 letter:['Cinema bars','Retro','o=texture(S,v);o=mix(o,vec4(0,0,0,1),step(.5-a*.16,abs(v.y-.5)));'],
 rain:['Rain glass','Retro','vec2 g=v*vec2(asp,1)*9.;g.y+=t*.6;vec2 i=floor(g),f=fract(g)-.5;f+=vec2(h2(i)-.5,h2(i+7.)-.5)*.6;float d=smoothstep(.22,.0,length(f));o=T(v+f*d*a*.25);o.rgb+=d*d*.15*a;'],
 ...FX2, ...FX3
};
const TRH = HEAD + `uniform sampler2D B;uniform float p;
vec4 fa(vec2 u){return texture(S,u);}vec4 fb(vec2 u){return texture(B,u);}
vec4 ia(vec2 u){return (u.x<0.||u.x>1.||u.y<0.||u.y>1.)?vec4(0):texture(S,u);}vec4 ib(vec2 u){return (u.x<0.||u.x>1.||u.y<0.||u.y>1.)?vec4(0):texture(B,u);}
vec4 mx(vec2 u,vec2 w,float k){return mix(texture(S,mir(u)),texture(B,mir(w)),k);}
float ez(float x){return x*x*(3.-2.*x);}
`;
const slide = d => `float e=ez(p);vec2 d=${d};o=ib(v-d*(1.-e)*-1.);vec4 A=fa(v);o=o+A*(1.-o.a);`;
const push = d => `float e=ez(p);vec2 d=${d};o=ia(v+d*e)+ib(v+d*(e-1.));`;
const whip = d => `float e=ez(p);vec2 d=${d};vec4 s=vec4(0);float b=sin(p*PI)*.5;for(int i=0;i<18;i++){vec2 u=v+d*(e*2.+b*(float(i)/18.-.5));s+=mix(texture(S,mir(u)),texture(B,mir(u)),step(.5,p));}o=s/18.;`;
export const TRANS = {
 dissolve:['Dissolve','Basic','o=mix(fa(v),fb(v),p);'],
 black:['Fade black','Basic','o=p<.5?mix(fa(v),vec4(0,0,0,1),p*2.):mix(vec4(0,0,0,1),fb(v),p*2.-1.);'],
 white:['Flash white','Basic','o=p<.5?mix(fa(v),vec4(1),p*2.):mix(vec4(1),fb(v),p*2.-1.);'],
 blur:['Blur','Basic','float b=sin(p*PI)*.07;vec4 s=vec4(0);for(int i=0;i<30;i++){float f=float(i),g=f*2.4;vec2 q=v+vec2(cos(g)/asp,sin(g))*sqrt(f/30.)*b;s+=mix(texture(S,q),texture(B,q),p);}o=s/30.;'],
 pushL:['Push left','Slide',push('vec2(1,0)')], pushR:['Push right','Slide',push('vec2(-1,0)')],
 pushU:['Push up','Slide',push('vec2(0,-1)')], pushD:['Push down','Slide',push('vec2(0,1)')],
 coverL:['Cover left','Slide',slide('vec2(-1,0)')], coverU:['Cover up','Slide',slide('vec2(0,1)')],
 whipL:['Whip pan','Camera',whip('vec2(1,0)')], whipU:['Whip up','Camera',whip('vec2(0,-1)')],
 zoomin:['Zoom in','Camera','float e=ez(p);vec4 s=vec4(0);for(int i=0;i<14;i++){float j=1.+float(i)*.02*sin(p*PI);s+=mx(.5+(v-.5)/((1.+e*3.)*j),.5+(v-.5)*(1.+(1.-e)*.8)/j,smoothstep(.35,.65,p));}o=s/14.;'],
 zoomout:['Zoom out','Camera','float e=ez(p);vec4 s=vec4(0);for(int i=0;i<14;i++){float j=1.+float(i)*.02*sin(p*PI);s+=mx(.5+(v-.5)*(1.+e*.9)*j,.5+(v-.5)/(1.+(1.-e)*3.)*j,smoothstep(.35,.65,p));}o=s/14.;'],
 spin:['Spin','Camera','float e=ez(p);vec4 s=vec4(0);for(int i=0;i<16;i++){float g=(e*PI*2.)+sin(p*PI)*float(i)*.03;vec2 q=(rt(g)*((v-.5)*vec2(asp,1)))/vec2(asp,1)*(1.-.35*sin(p*PI))+.5;s+=mx(q,q,step(.5,p));}o=s/16.;'],
 shake:['Shake','Camera','vec2 d=vec2(ns(vec2(p*40.,1.))-.5,ns(vec2(2.,p*40.))-.5)*sin(p*PI)*.25;o=mx(v+d,v+d,step(.5,p));'],
 circle:['Circle open','Shape','float d=length((v-.5)*vec2(asp,1)),r=p*length(vec2(asp,1))*.56;o=mix(fa(v),fb(v),smoothstep(r,r-.02,d));'],
 iris:['Circle close','Shape','float d=length((v-.5)*vec2(asp,1)),r=(1.-p)*length(vec2(asp,1))*.56;o=mix(fb(v),fa(v),smoothstep(r,r-.02,d));'],
 heart:['Heart','Shape','vec2 q=(v-vec2(.5,.52))*vec2(asp,1)/(p*p*3.+.001);q.y-=sqrt(abs(q.x))*.35;o=mix(fa(v),fb(v),step(length(q),.4));'],
 wipeL:['Wipe','Shape','o=mix(fb(v),fa(v),smoothstep(p*1.1-.1,p*1.1,1.-v.x));o=mix(fa(v),fb(v),smoothstep(1.-p*1.1,1.1-p*1.1,v.x));'],
 wipeD:['Diagonal','Shape','float d=(v.x+v.y)*.5;o=mix(fa(v),fb(v),smoothstep(d,d+.06,p*1.06));'],
 clock:['Clock','Shape','vec2 q=(v-.5)*vec2(asp,1);float g=atan(q.x,q.y)/(2.*PI)+.5;o=mix(fa(v),fb(v),step(g,p));'],
 split:['Split open','Shape','float e=ez(p)*.5;o=v.x<.5?ia(v+vec2(e,0)):ia(v-vec2(e,0));if(abs(v.x-.5)<e)o=fb(v);'],
 blinds:['Blinds','Shape','o=mix(fa(v),fb(v),step(fract(v.x*10.),p));'],
 squares:['Squares','Shape','vec2 g=vec2(12.,12./asp);float r=h2(floor(v*g));o=mix(fa(v),fb(v),step(r,p));'],
 ink:['Ink','Art','float n=fbm(v*vec2(asp,1)*4.);o=mix(fa(v),fb(v),smoothstep(n-.06,n+.06,p*1.2-.1));'],
 burn:['Burn','Art','float n=fbm(v*vec2(asp,1)*5.),k=p*1.3-.15;o=mix(fa(v),fb(v),step(n,k));o.rgb+=vec3(1.,.45,.1)*smoothstep(.09,0.,abs(n-k))*1.5;'],
 glitch:['Glitch','Digital','float k=floor(p*14.),b=floor(v.y*16.),r=step(.45,h2(vec2(b,k)));vec2 u=v+vec2((h2(vec2(b,k+2.))-.5)*r*.4*sin(p*PI),0);float s=.03*sin(p*PI);float m=step(.5,p+(h2(vec2(b,k+5.))-.5)*.5);o=mx(u,u,m);o.r=mx(u+vec2(s,0),u+vec2(s,0),m).r;o.b=mx(u-vec2(s,0),u-vec2(s,0),m).b;'],
 pixel:['Pixel','Digital','float n=mix(220.,10.,sin(p*PI));vec2 g=vec2(n,n/asp),u=(floor(v*g)+.5)/g;o=mix(fa(u),fb(u),step(.5,p));'],
 rgb:['RGB pull','Digital','float s=sin(p*PI)*.12;vec4 c=mx(v,v,p),r=mx(v+vec2(s,0),v+vec2(s,0),p),b=mx(v-vec2(s,0),v-vec2(s,0),p);o=vec4(r.r,c.g,b.b,c.a);'],
 wave:['Wave','Art','float s=sin(p*PI);vec2 u=v+vec2(sin(v.y*20.+p*14.),cos(v.x*18.+p*12.))*.06*s;o=mx(u,u,p);'],
 ...TR2
};
const GRADE = `
uniform float A[24];uniform float F[24];uniform float Fs;
vec3 grade(vec3 c,float A[24]){
 c*=exp2(A[3]*1.6);c+=A[0]*.35;c=(c-.5)*(1.+A[1]*(A[1]>0.?1.2:.8))+.5;
 float l=clamp(lum(c),0.,1.);float sh=(1.-l)*(1.-l),hi=l*l;
 c+=A[8]*.35*sh*l*4.*.7+A[7]*.4*hi;
 c+=vec3(A[4]*.13+A[5]*.06,-A[5]*.1,-A[4]*.13+A[5]*.06);
 c+=vec3(A[11],A[12],A[13])*.25*sh+vec3(A[14],A[15],A[16])*.25*hi;
 c+=A[17]*.4*smoothstep(.45,1.,l)+A[18]*.35*(1.-smoothstep(0.,.5,l));c+=vec3(A[21],A[22],A[23])*.3*(1.-abs(l*2.-1.));
 if(A[19]!=0.){float z=A[19]*.16;c=(c-z*smoothstep(1.,.2,l*.6))/(1.-z*.9);}if(A[20]!=0.)c=pow(max(c,0.),vec3(exp2(-A[20]*1.2)));
 l=lum(c);float s=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
 c=mix(vec3(l),c,max(0.,1.+A[2]+A[10]*(1.-clamp(s,0.,1.))));
 if(A[6]!=0.){float g=A[6]*PI,cs=cos(g),sn=sin(g);vec3 k=vec3(.57735);c=c*cs+cross(k,c)*sn+k*dot(k,c)*(1.-cs);}
 c=mix(c,c*.78+.13,A[9]);return clamp(c,0.,1.);}
`;
export const GK = ['bri','con','sat','exp','temp','tint','hue','hi','sh','fade','vib','sr','sg','sb','hr','hg','hb','whi','blk','dhz','gam','gr','gg','gb'];
const f = (label, group, o) => [label, group, o];
export const FILTERS = {
 none:f('None','',{}),
 teal:f('Teal orange','Cinema',{con:18,sat:8,sr:-30,sg:4,sb:34,hr:34,hg:6,hb:-30}), cine:f('Cinema','Cinema',{con:22,sat:-14,fade:18,sb:22,hr:14}),
 noir:f('Noir','Cinema',{sat:-100,con:45,bri:-4}), mood:f('Moody','Cinema',{con:14,sat:-24,exp:-14,sb:14,sg:8}), block:f('Blockbuster','Cinema',{con:30,sat:14,sb:30,hr:20,hb:-14}),
 gold:f('Golden hour','Warm',{temp:42,sat:14,hi:10,exp:6}), sunset:f('Sunset','Warm',{temp:34,tint:22,sat:20,con:8}), honey:f('Honey','Warm',{temp:26,fade:16,bri:4,sat:6}), lagos:f('Lagos sun','Warm',{exp:12,con:16,sat:26,temp:18,sh:18}), harmattan:f('Harmattan','Warm',{temp:24,sat:-26,fade:40,con:-8}),
 cool:f('Cool','Cool',{temp:-32,con:8}), arctic:f('Arctic','Cool',{temp:-44,exp:14,sat:-18}), midnight:f('Midnight','Cool',{exp:-26,temp:-36,con:16,sb:26}), mint:f('Mint','Cool',{sg:20,hg:10,temp:-8,fade:20}),
 clean:f('Clean skin','Portrait',{exp:10,sh:20,vib:14,con:4}), melanin:f('Melanin glow','Portrait',{sh:26,temp:10,vib:24,con:12,hi:-8}), soft:f('Soft','Portrait',{con:-16,bri:7,fade:14}), rosy:f('Rosy','Portrait',{tint:22,exp:8,sat:6}),
 vivid:f('Vivid','Pop',{sat:42,con:18}), pop:f('Pop','Pop',{vib:55,con:12,exp:5}), candy:f('Candy','Pop',{sat:24,tint:34,bri:6}), food:f('Food','Pop',{sat:28,temp:16,exp:10,sh:12}), nature:f('Nature','Pop',{sat:22,sg:14,vib:26}),
 retro:f('Retro','Vintage',{fade:46,temp:18,sat:-18,sb:16}), kodak:f('Warm film','Vintage',{con:12,temp:14,fade:22,hr:16,sb:12}), polar:f('Instant','Vintage',{fade:34,con:10,hb:-22,sb:24,sat:-8}), sepia:f('Sepia','Vintage',{sat:-100,sr:30,hr:34,sb:-22,hb:-26,fade:16}), y2k:f('Y2K','Vintage',{exp:14,con:22,tint:14,temp:-14,sat:10}), bw:f('Black & white','Mono',{sat:-100,con:12}), silver:f('Silver','Mono',{sat:-100,fade:36,bri:4})
};
const SRC = HEAD + GRADE + `
uniform vec4 crop;uniform vec2 flip,ori;vec4 TS(vec2 u){return texture(S,mix(u,1.-u,ori));}
uniform float sharp,vig,grain,cla;
#ifdef KEY
uniform vec3 kc;uniform vec3 kp;uniform vec4 kb;
#endif
#if defined(SEG)||defined(BODY)
uniform sampler2D G;
#endif
#ifdef SEG
uniform vec4 segc;uniform vec4 segl;uniform float segm;uniform vec3 segk;
// Read the mask through the picture: neighbours of the same colour count more, so the cut follows the real edge even when the mask is small
float sgm(vec2 u){vec2 e=1./vec2(textureSize(G,0));vec3 c0=TS(u).rgb;float s=0.,w=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 q=clamp(u+vec2(float(i),float(j))*e*1.1,0.,1.);vec3 d=TS(q).rgb-c0;float k=exp(-dot(d,d)*38.)*(i==0&&j==0?1.6:1.);s+=k*texture(G,q).r;w+=k;}return s/w;}
#endif
#ifdef BODY
// Effects that follow the person. bk = which one, ba = strength, bc = colour
uniform float bk,ba,bh;uniform vec3 bc;
float mk(vec2 p){return smoothstep(bh,1.-bh,texture(G,clamp(p,0.,1.)).r)*step(abs(p.x-.5),.5)*step(abs(p.y-.5),.5);}
float grow(vec2 p,float r){float s=mk(p);for(int i=0;i<20;i++){float g=float(i)*.31416;s=max(s,mk(p+vec2(cos(g)/asp,sin(g))*r));}return s;}
float halo(vec2 p,float r){float s=0.;for(int i=0;i<44;i++){float g=float(i)*2.4+h2(p*517.)*.8,d=sqrt((float(i)+.5)/44.);s+=mk(p+vec2(cos(g)/asp,sin(g))*d*r);}return s/44.;}
vec3 hueC(float x){return .5+.5*cos(6.2832*(x+vec3(0.,.33,.67)));}
vec2 mid(){vec2 c=vec2(0);float w=.001;for(int j=0;j<7;j++)for(int i=0;i<7;i++){vec2 p=(vec2(float(i),float(j))+.5)/7.;float k=texture(G,p).r;c+=p*k;w+=k;}return w>.3?c/w:vec2(.5);}
#endif
#if defined(HSL)||defined(SWAP)
vec3 toH(vec3 c){vec4 K=vec4(0,-1./3.,2./3.,-1),p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)),q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-6)),d/(q.x+1e-6),q.x);}
vec3 toR(vec3 c){return c.z*mix(vec3(1),clamp(abs(fract(c.x+vec3(0,2./3.,1./3.))*6.-3.)-1.,0.,1.),c.y);}
float hd(float a0,float b0){float d=abs(a0-b0);return min(d,1.-d);}
#endif
#ifdef HSL
uniform float HS[24];
#endif
#ifdef SWAP
uniform vec3 w0,w1;uniform vec2 wp;
#endif
#ifdef CURVE
uniform sampler2D C;
#endif
#ifdef LUT
uniform sampler3D L;uniform float la;
#endif
#ifdef FACE
uniform sampler2D K;uniform vec2 P[24];uniform int nf;uniform float bt[12];uniform vec3 lipc,bluc;
vec2 warp(vec2 u){vec2 z=vec2(asp,1);for(int i=0;i<nf;i++){int j=i*8;float r=P[j+7].x;
 for(int e=0;e<2;e++){vec2 q=P[j+e];float d=length((u-q)*z)/(r*.42);u=q+(u-q)*(1.-bt[1]*.32*smoothstep(1.,0.,d));}
 for(int e=2;e<4;e++){vec2 q=P[j+e],n=normalize((P[j+6]-q)*z);float d=length((u-q)*z)/(r*.85);u-=n/z*bt[2]*r*.17*smoothstep(1.,0.,d);}
 {vec2 q=P[j+5],n=normalize((P[j+6]-q)*z);float d=length((u-q)*z)/(r*.7);u-=n/z*bt[3]*r*.18*smoothstep(1.,0.,d);}
 {vec2 q=P[j+4];float d=length((u-q)*z)/(r*.45);u=q+(u-q)*(1.+bt[4]*.35*smoothstep(1.,0.,d));}}return u;}
#endif
void main(){vec2 u=mix(crop.xy,crop.zw,mix(v,1.-v,flip));
#ifdef FACE
 u=warp(u);
#endif
 vec4 c=TS(u);
#ifdef FACE
 {vec4 k=texture(K,vec2(u.x,1.-u.y));float teeth=min(k.r,k.g),skin=k.r-teeth,lip=k.g-teeth;
 if(bt[0]>0.&&skin>.02){vec3 s=c.rgb;float w=1.;float r=P[7].x*.075;for(int i=0;i<24;i++){float g=float(i)*2.4,d=sqrt(float(i+1)/24.);vec3 q=TS(u+vec2(cos(g)/asp,sin(g))*r*d).rgb;vec3 e=q-c.rgb;float z=exp(-dot(e,e)*70.);s+=q*z;w+=z;}s/=w;c.rgb=mix(c.rgb,s+(c.rgb-s)*.18,skin*bt[0]);}
 c.rgb=mix(c.rgb,1.-(1.-c.rgb)*(1.-c.rgb*.55),skin*bt[5]);
 float l=lum(c.rgb);c.rgb=mix(c.rgb,lipc*(l*1.5+.12),lip*bt[6]*.8);c.rgb=mix(c.rgb,mix(c.rgb,bluc*(l+.3),.6),k.b*bt[7]);
 c.rgb=mix(c.rgb,vec3(l*1.12+.05),teeth*bt[8]);}
#endif
 vec3 q=c.a>0.?c.rgb/c.a:c.rgb;
 if(sharp>0.){vec3 n=TS(u+vec2(px.x,0)).rgb+TS(u-vec2(px.x,0)).rgb+TS(u+vec2(0,px.y)).rgb+TS(u-vec2(0,px.y)).rgb;q=clamp(q+(q*4.-n)*sharp*.6,0.,1.);}
 if(cla!=0.){vec3 n=vec3(0);for(int i=0;i<16;i++){float g=float(i)*2.4,d=sqrt(float(i+1)/16.);n+=TS(u+vec2(cos(g)/asp,sin(g))*d*.035).rgb;}q=clamp(q+(q-n/16.)*cla*1.1,0.,1.);}
#ifdef SWAP
 {vec3 h=toH(q),a0=toH(w0),b0=toH(w1);float d=hd(h.x,a0.x)*6.5*step(.08,a0.y)+abs(h.y-a0.y)*.55+abs(h.z-a0.z)*.4;if(h.y<.07&&a0.y>.15)d+=.6;float k=1.-smoothstep(wp.x*.8,wp.x*.8+wp.y*.5+.01,d);vec3 n=toR(vec3(b0.x,clamp(b0.y*(a0.y>.08?h.y/a0.y:1.),0.,1.),clamp(b0.z*h.z/max(a0.z,.12),0.,1.)));q=mix(q,n,k);}
#endif
#ifdef KEY
 {vec2 uv1=vec2(dot(q,vec3(-.169,-.331,.5)),dot(q,vec3(.5,-.419,-.081))),uv2=vec2(dot(kc,vec3(-.169,-.331,.5)),dot(kc,vec3(.5,-.419,-.081)));
 float d=distance(uv1,uv2),m=smoothstep(kp.x*.45,kp.x*.45+kp.y*.3+.005,d);float sp=1.-smoothstep(kp.x*.45,kp.x*.45+kp.z*.5+.01,d);q=mix(q,vec3(lum(q)),sp);c.a*=m;}
#endif
#ifdef LUT
 {float n=float(textureSize(L,0).x);q=mix(q,texture(L,clamp(q,0.,1.)*(n-1.)/n+.5/n).rgb,la);}
#endif
 if(Fs>0.)q=mix(q,grade(q,F),Fs);q=grade(q,A);
#ifdef HSL
 {vec3 h=toH(clamp(q,0.,1.));float cn[8]=float[8](0.,.075,.16,.33,.5,.62,.75,.89),w=0.;vec3 k=vec3(0);for(int i=0;i<8;i++){float x=max(0.,1.-hd(h.x,cn[i])/.11);k+=vec3(HS[i*3],HS[i*3+1],HS[i*3+2])*x;w+=x;}k*=smoothstep(.04,.2,h.y)/max(w,.001);h.x=fract(h.x+k.x*.12);h.y=clamp(h.y*(1.+k.y),0.,1.);h.z=clamp(h.z*(1.+k.z*.7),0.,1.);q=toR(h);}
#endif
#ifdef CURVE
 q=vec3(texture(C,vec2(q.r*.996+.002,.5)).r,texture(C,vec2(q.g*.996+.002,.5)).g,texture(C,vec2(q.b*.996+.002,.5)).b);
#endif
#ifdef SEG
 {float m0=sgm(u),lo=segk.x>.5?.06:.34,hi=segk.x>.5?.94:.66,wd=(hi-lo)*.5*(1.+segk.z*1.5),md=.5-segk.y*.42;float m=smoothstep(md-wd,md+wd,m0);vec4 bg=vec4(0);
 // Take the old background colour out of soft edges by borrowing colour from just inside
 if(m>.01&&m<.985){vec2 e=1.5/vec2(textureSize(G,0));vec2 g=vec2(texture(G,u+vec2(e.x,0)).r-texture(G,u-vec2(e.x,0)).r,texture(G,u+vec2(0,e.y)).r-texture(G,u-vec2(0,e.y)).r);float gl=length(g);if(gl>.02){vec3 in0=TS(clamp(u+g/gl*e*2.4,0.,1.)).rgb,raw=max(TS(u).rgb,vec3(.004));q=mix(q,clamp(q*mix(vec3(1),(in0+.03)/(raw+.03),.8),0.,1.),(1.-m)*.75);}}
 if(segm>2.5&&segm<3.5)bg=vec4(vec3(dot(q,vec3(.3,.59,.11)))*.94,1);if(segm>3.5&&segm<4.5){bg=vec4(q,1);q=segc.rgb;}if(segm>4.5)bg=vec4(q*.2,1);
 if(segm>.5&&segm<1.5){vec3 s=vec3(0);for(int i=0;i<32;i++){float g=float(i)*2.4,d=sqrt(float(i)/32.);s+=TS(clamp(u+vec2(cos(g)/asp,sin(g))*d*.05,0.,1.)).rgb;}bg=vec4(s/32.,1);}
 if(segm>1.5&&segm<2.5)bg=vec4(segc.rgb,1);
 float e=0.;if(segl.a>0.){for(int i=0;i<16;i++){float g=float(i)*.3927;e=max(e,texture(G,u+vec2(cos(g)/asp,sin(g))*segl.a*.03).r);}e=smoothstep(.4,.6,e);}
 vec4 f=vec4(q,c.a*m);bg=mix(bg,vec4(segl.rgb,1),e);float A2=f.a+bg.a*(1.-f.a);q=A2>0.?(f.rgb*f.a+bg.rgb*bg.a*(1.-f.a))/A2:q;c.a=A2;}
#endif
#ifdef BODY
 {float m=mk(u),A=c.a;vec3 C=bc;vec2 z=vec2(1./asp,1.);
 if(bk<2.5){float tt=t*(bk>1.5?.5:1.);if(bk>1.5){vec2 d=(u-mid())/z;C=hueC(atan(d.y,d.x)/6.2832+tt);}float w=.004+.011*ba,l=grow(u,w)*(1.-m),h=halo(u,.05+.12*ba)*(1.-m*.75),k=.88+.12*sin(t*9.)*ns(vec2(t*7.,1.));h*=1.-m*.6;q*=1.-(1.-m)*.62*ba;q=mix(q,C,min(.9,h*1.5*(.35+ba)*k)*(1.-m*.8));q=mix(q,mix(C,vec3(1),.72),l*k);A=max(A,max(l,h));}
 else if(bk<3.5){float w=.005+.03*ba,l=grow(u,w)*(1.-m);q=mix(q,C,l);A=max(A,l);}
 else if(bk<4.5){float f=0.;for(int i=0;i<18;i++){float e=(float(i)+h2(u*911.+t))/18.;vec2 o=vec2((ns(vec2(u.x*11.,u.y*6.-t*3.4))-.5)*.11*e,-e*(.10+.3*ba));f=max(f,mk(u+o*vec2(1./asp,1.))*(1.-e*.8));}f=max(f,grow(u,.012)*.9);float n=fbm(vec2(u.x*asp*8.,u.y*5.-t*2.6)),n2=fbm(vec2(u.x*asp*17.+4.,u.y*9.-t*4.2));f=clamp(f*(n*1.5+n2*1.1-.42),0.,1.);float g=smoothstep(.06,.42,f)*(1.-m*.93);vec3 F=mix(vec3(.62,.05,.0),vec3(1.,.36,.02),smoothstep(.12,.42,f));F=mix(F,vec3(1.,.78,.22),smoothstep(.4,.68,f));F=mix(F,vec3(1.,.97,.75),smoothstep(.68,.95,f));q*=1.-(1.-m)*.5*ba;q=mix(q,F,g);q+=vec3(1.,.34,.05)*halo(u,.24)*.5*(1.-m*.55)*ba;A=max(A,g);}
 else if(bk<5.5){float L=0.;for(int j=0;j<2;j++){float s=float(j)*7.3+floor(t*13.)*1.7;vec2 o=(vec2(fbm(u*9.+s),fbm(u*9.+s+31.))-.5)*(.05+.09*ba);float r=.006+.014*float(j);L=max(L,grow(u+o*z,r+.008)-grow(u+o*z,r));}float k=.6+.4*step(.35,h1(floor(t*17.)));L*=k;float h=halo(u,.1)*(1.-m*.7);q*=1.-(1.-m)*.6*ba;q=mix(q,C,min(.85,h*1.3*(.3+ba)*k)*(1.-m*.7));q=mix(q,mix(C,vec3(1),.8),L);A=max(A,max(L,h));}
 else if(bk<6.5){vec3 B=q;for(int i=5;i>=0;i--){float n=floor(float(i)/2.)+1.,s=mod(float(i),2.)<.5?1.:-1.;vec2 o=vec2(s*n*(.05+.17*ba)*min(1.,.4+.6*abs(sin(t*.9))),0.);vec2 w=u-o;float k=mk(w)*(1.-(n-1.)*.28);B=mix(B,TS(clamp(w,0.,1.)).rgb*(1.-(n-1.)*.12),k);A=max(A,k);}q=mix(B,q,m);}
 else if(bk<7.5){vec3 B=q;for(int i=6;i>0;i--){float e=float(i);vec2 o=vec2(sin(t*2.6-e*.42),cos(t*1.7-e*.42)*.35)*.045*e*(.25+ba);float k=mk(u-o*z);vec3 G2=hueC(e*.13+t*.15);B=mix(B,mix(TS(clamp(u-o*z,0.,1.)).rgb,G2,.7),k*(1.-e*.1));A=max(A,k*(1.-e*.1));}q=mix(B,q,m);}
 else if(bk<8.5){float h=clamp(halo(u,.2)*1.5,0.,1.);q*=mix(1.-.9*ba,1.,max(m,h*.55));q+=C*h*(1.-m)*.35*ba;}
 else if(bk<9.5){vec2 d=(u-mid())/z;float r=length(d),x=fract(r*2.6-t*.55),l=smoothstep(.10,.0,abs(x-.5)*(1.+r))+smoothstep(.5,.0,abs(x-.5))*.28;l*=smoothstep(1.1,.15,r)*(1.-m)*(.35+ba);q=1.-(1.-q)*(1.-clamp(mix(C,vec3(1),l*.35)*l,0.,1.));A=max(A,l);}
 else if(bk<10.5){vec2 d=(u-mid())/z;float g=atan(d.y,d.x),r=length(d),l=pow(ns(vec2(g*5.+20.,t*.5)),1.5)*.8+pow(ns(vec2(g*13.-t*.4+50.,2.)),3.)*.9;l*=smoothstep(1.2,.05,r)*(1.-m)*(.3+1.2*ba);q*=1.-.45*ba*(1.-m);q=1.-(1.-q)*(1.-clamp(C*l+vec3(1)*halo(u,.06)*(1.-m)*.5*ba,0.,1.));A=max(A,l);}
 else if(bk<11.5){vec2 c0=mid(),w=(u-c0)/(1.35+.35*ba)+c0+vec2(.05*sin(t*.8)-.05,-.03);float s=halo(w,.03);q*=1.-(1.-m)*s*(.45+.5*ba);A=max(A,(1.-m)*s*.8);}
 else if(bk<12.5){float n=floor(t*11.),y=floor(u.y*22.),r=step(1.-.55*ba,h2(vec2(y,n)));float x=(h2(vec2(y,n+5.))-.5)*r*.32*ba,s=(.008+.02*r)*ba;vec2 w=u+vec2(x,0);vec3 B=q;float k0=mk(w),kr=mk(w+vec2(s,0)),kb2=mk(w-vec2(s,0));B=mix(B,vec3(TS(clamp(w+vec2(s,0),0.,1.)).r,TS(w).g,TS(clamp(w-vec2(s,0),0.,1.)).b)*(1.+.15*r),k0);B.r=mix(B.r,1.,(kr-k0*kr)*.8);B.gb=mix(B.gb,vec2(.95,1.),(kb2-k0*kb2)*.8);q=B;A=max(A,max(k0,max(kr,kb2)));}
 else{vec2 g=vec2(mk(u+vec2(.012,0))-mk(u-vec2(.012,0)),mk(u+vec2(0,.012))-mk(u-vec2(0,.012)));vec2 w=(vec2(fbm(u*7.+t*.5),fbm(u*7.-t*.4+9.))-.5)*.09-g*.05;vec2 s=u+vec2(.0,0.);vec3 B=vec3(0);float W2=0.;for(int i=0;i<20;i++){float e=float(i)*2.4,d=.05+.4*sqrt(float(i)/20.);vec2 o=clamp(u+w+vec2(cos(e)/asp,sin(e))*d,0.,1.);float k=pow(1.-mk(o),4.)*exp(-d*7.)+.0001;B+=TS(o).rgb*k;W2+=k;}B/=W2;float ri=clamp(length(g),0.,1.);B=B*(.95+.2*fbm(u*12.+t))+vec3(.75,.95,1.)*ri*.55;q=mix(q,B,m*(.35+.65*ba));}
 c.a=min(1.,A);}
#endif
 #ifdef KEY
 if(kb.a>0.){q=mix(kb.rgb,q,c.a);c.a=1.;}
 #endif
 vec2 w=v-.5;q*=1.-vig*2.2*dot(w,w);q+=(h2(v*913.+fract(t)*17.)-.5)*grain*.35;
 o=vec4(clamp(q,0.,1.)*c.a,c.a);}`;
const LAYER = HEAD + `uniform int mt;uniform vec4 mp;uniform vec3 mq;uniform vec2 pt[32];uniform int np;uniform vec2 sz;uniform float rad,dk,mc;
float box(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
float poly(vec2 p){float d=1e9,s=1.;for(int i=0,j=np-1;i<np;j=i,i++){vec2 e=pt[j]-pt[i],w=p-pt[i];vec2 b=w-e*clamp(dot(w,e)/max(dot(e,e),1e-9),0.,1.);d=min(d,dot(b,b));bvec3 c=bvec3(p.y>=pt[i].y,p.y<pt[j].y,e.x*w.y>e.y*w.x);if(all(c)||all(not(c)))s=-s;}return s*sqrt(d);}
float star(vec2 p,float r){float an=.628318,en=.95;vec2 acs=vec2(cos(an),sin(an)),ecs=vec2(cos(en),sin(en));float bn=mod(atan(p.x,p.y),2.*an)-an;p=length(p)*vec2(cos(bn),abs(sin(bn)));p-=r*acs;p+=ecs*clamp(-dot(p,ecs),0.,r*acs.y/ecs.y);return length(p)*sign(p.x);}
void main(){vec4 c=texture(S,v);float m=1.;
 if(rad>0.){float d=box((v-.5)*sz,sz*.5,rad*min(sz.x,sz.y)*.5);m*=smoothstep(1.,-1.,d);}
 if(mt>0){float s=max(min(sz.x,sz.y),1.);vec2 p=(v-.5-mp.xy)*sz/s;p=rt(mq.x)*p;float d=0.,fe=mq.y*.35+.003;vec2 b=mp.zw*sz/s*.5;
  if(mt==1)d=-p.y;else if(mt==2)d=abs(p.y)-b.y;else if(mt==3){float k=length(p/max(b,1e-3));d=(k-1.)*min(b.x,b.y);}else if(mt==4)d=box(p,b,mc*min(b.x,b.y));
  else if(mt==5){vec2 h=p/max(b.x,.01)*1.1;h.y+=.15;h.y-=sqrt(abs(h.x))*.55;d=(length(h)-.95)*b.x*.8;}else if(mt==6)d=star(p,b.x);else if(mt==7&&np>2){d=poly((v-.5)*sz/s);}
  float k=smoothstep(fe,-fe,d);m*=mq.z>.5?1.-k:k;}
 o=c*m*a;o.rgb*=1.-dk;}`;
const COMP = HEAD + `uniform sampler2D B;uniform int bm;uniform sampler2D X;uniform int xm;
vec3 bl(vec3 b,vec3 s){if(bm==1)return b*s;if(bm==2)return 1.-(1.-b)*(1.-s);if(bm==3)return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,b));if(bm==4)return min(b,s);if(bm==5)return max(b,s);if(bm==6)return min(b+s,1.);if(bm==7)return abs(b-s);if(bm==8)return b+s-2.*b*s;if(bm==9)return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,s));if(bm==10)return mix(b-(1.-2.*s)*b*(1.-b),b+(2.*s-1.)*(sqrt(b)-b),step(.5,s));if(bm==11)return min(b/max(1.-s,.001),1.);if(bm==12)return 1.-min((1.-b)/max(s,.001),1.);if(bm==13)return max(b-s,0.);
 if(bm==14){return vec3(lum(b))+s-vec3(lum(s));}return s;}
void main(){vec4 s=texture(S,v),b=texture(B,v);if(xm>0){vec4 x=texture(X,v);float k=xm<3?x.a:lum(x.rgb);if(xm==2||xm==4)k=1.-k;s*=k;}
 vec3 sc=s.a>0.?s.rgb/s.a:vec3(0),bc=b.a>0.?b.rgb/b.a:vec3(0);vec3 r=mix(sc,clamp(bl(bc,sc),0.,1.),b.a);float al=s.a+b.a*(1.-s.a);o=vec4(r*s.a+b.rgb*(1.-s.a),al);}`;
export const BLENDS = ['Normal','Multiply','Screen','Overlay','Darken','Lighten','Add','Difference','Exclusion','Hard light','Soft light','Colour dodge','Colour burn','Subtract','Colour'];
// Effects that follow the person: number in the drawing code, name, starting colour (none = the effect has its own colours)
export const BODY = { neon: [1, 'Neon outline', '#ff2e6e'], rainbow: [2, 'Rainbow glow'], sticker: [3, 'Sticker edge', '#ffffff'], flame: [4, 'On fire'], volt: [5, 'Electric', '#4aa8ff'], clones: [6, 'Clones'], trail: [7, 'Colour trail'], spot: [8, 'Spotlight', '#ffe2b0'], waves: [9, 'Energy waves', '#7a5cff'], rays: [10, 'Hero rays', '#ffd27a'], giant: [11, 'Giant shadow'], bodyglitch: [12, 'Body glitch'], ghosted: [13, 'Invisible'] };
export const MASKS = ['None','Line','Mirror','Circle','Rectangle','Heart','Star','Pen'];
const COPY = HEAD + 'void main(){o=texture(S,v)*a;}';
for (const k in EFFECTS) { const g = JOIN[EFFECTS[k][1]]; if (g) EFFECTS[k] = [EFFECTS[k][0], g, ...EFFECTS[k].slice(2)]; }
const hex = h => { const n = parseInt((h || '#000000').slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
export { hex };
// Some computers refuse the fast graphics chip but allow the ordinary one
let BAD = ls.get('ac-badfx', {}); const get2 = c => { const o = { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }; return c.getContext('webgl2', { ...o, powerPreference: 'high-performance' }) || c.getContext('webgl2', { ...o, powerPreference: 'low-power' }) || c.getContext('webgl2', o); };
let chip; // Is there a graphics chip we can use? Asked again until there is one, because it can come back.
export const hasChip = () => { if (chip) return true; const c = document.createElement('canvas'); c.width = c.height = 2; const g = get2(c); if (!g) return false; g.getExtension('WEBGL_lose_context')?.loseContext(); return chip = true; };
export class Renderer {
 constructor(canvas) {
  this.canvas = canvas;
  const gl = this.gl = get2(canvas);
  if (!gl) throw new Error('No graphics chip');
  this.init();
  // If the graphics chip goes down twice right after the same effect starts, leave that effect out from then on
  canvas.addEventListener('webglcontextlost', () => { if (this.bye || !/^(fx|tr)/.test(this.fresh || '') || performance.now() - this.freshAt > 1500) return; const b = ls.get('ac-badfx', {}); b[this.fresh] = (b[this.fresh] || 0) + 1; ls.set('ac-badfx', b); BAD = b; track.err('Graphics stopped at ' + this.fresh); });
 }
 init() {
  const gl = this.gl; this.progs = {}; this.free = []; this.tex = new Map();
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.DEPTH_TEST); this.blank = this.mk(1, 1); this.inv = this.probe();
 }
 prog(key, src) {
  let p = this.progs[key]; if (p) return p; this.fresh = key; this.freshAt = performance.now();
  const gl = this.gl, mk = (ty, s) => { const x = gl.createShader(ty); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(key, gl.getShaderInfoLog(x)); return x; };
  const g = gl.createProgram(); gl.attachShader(g, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(g, mk(gl.FRAGMENT_SHADER, safe(src))); gl.linkProgram(g);
  return this.progs[key] = { g, u: {} };
 }
 loc(p, n) { return n in p.u ? p.u[n] : (p.u[n] = this.gl.getUniformLocation(p.g, n)); }
 mk(w, h) {
  const gl = this.gl, tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.par();
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fb, w, h };
 }
 par(l) { const gl = this.gl, T = gl.TEXTURE_2D; gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, l || gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, l || gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
 get(w, h) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  const i = this.free.findIndex(f => f.w === w && f.h === h); let r;
  if (i >= 0) r = this.free.splice(i, 1)[0]; else { while (this.free.length > 8) { const d = this.free.shift(); this.gl.deleteTexture(d.tex); this.gl.deleteFramebuffer(d.fb); } r = this.mk(w, h); }
  this.clear(r); return r;
 }
 // On some phones the face tools leave their own small drawing box switched on, so always set ours
 area(r) { const gl = this.gl, w = r ? r.w : this.canvas.width, h = r ? r.h : this.canvas.height; gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h); gl.colorMask(true, true, true, true); }
 put(r) { if (r) this.free.push(r); }
 clear(r, c) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, r ? r.fb : null); this.area(r); gl.clearColor(...(c ? [...c, 1] : [0, 0, 0, 0])); gl.clear(gl.COLOR_BUFFER_BIT); }
 // Upload a video, image, or canvas as a texture. ver lets still layers skip re-upload.
 upload(key, src, w, h, ver) {
  const gl = this.gl; let r = this.tex.get(key);
  if (r && ver !== undefined && r.ver === ver) return r;
  if (!r) { r = { tex: gl.createTexture() }; this.tex.set(key, r); if (this.tex.size > 40) { const [k, d] = this.tex.entries().next().value; gl.deleteTexture(d.tex); this.tex.delete(k); } }
  gl.bindTexture(gl.TEXTURE_2D, r.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); r.kind = src.tagName || 'BITMAP';
  try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); r.w = w; r.h = h; r.ver = ver; } catch (e) { console.warn('upload', e.message); r.w = r.w || 2; r.h = r.h || 2; }
  this.par(); r.up = true; return r;
 }
 data(key, arr, w, h, ch, ver) { // raw bytes: segmentation masks and curves
  const gl = this.gl; let r = this.tex.get(key); if (r && ver !== undefined && r.ver === ver) return r;
  if (!r) { r = { tex: gl.createTexture() }; this.tex.set(key, r); }
  gl.bindTexture(gl.TEXTURE_2D, r.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, ch === 1 ? gl.R8 : gl.RGBA8, w, h, 0, ch === 1 ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, arr); this.par(); r.ver = ver; r.w = w; r.h = h; return r;
 }
 lut(key, cube) {
  const gl = this.gl; let r = this.tex.get(key); if (r) return r; r = { tex: gl.createTexture() }; this.tex.set(key, r);
  gl.bindTexture(gl.TEXTURE_3D, r.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, cube.n, cube.n, cube.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, Uint8Array.from(cube.d));
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
  r.d3 = true; return r;
 }
 // Draw one pass. U: uniforms (numbers, arrays, {tex}). target null = screen.
 pass(key, src, target, U, blend) {
  const gl = this.gl, p = this.prog(key, src); gl.useProgram(p.g);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null); this.area(target);
  if (blend) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, blend === 2 ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
  let unit = 0; gl.uniform1i(this.loc(p, 'full'), U.M ? 0 : 1);
  for (const n in U) {
   const x = U[n], l = this.loc(p, n); if (!l || x == null) continue;
   if (x.tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(x.d3 ? gl.TEXTURE_3D : gl.TEXTURE_2D, x.tex); gl.uniform1i(l, unit++); }
   else if (n === 'M') gl.uniformMatrix4fv(l, false, x);
   else if (INT.has(n)) gl.uniform1i(l, x);
   else if (typeof x === 'number') gl.uniform1f(l, x);
   else if (FA.has(n)) gl.uniform1fv(l, x); else if (V2.has(n)) gl.uniform2fv(l, x);
   else gl['uniform' + x.length + 'fv'](l, x);
  }
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.activeTexture(gl.TEXTURE0);
 }
 source(s, w, h, d, U) { const r = this.get(w, h); this.pass('src' + d.join(), SRC.replace('\n', '\n' + d.map(x => `#define ${x}\n`).join('')), r, { S: s, px: [1 / s.w, 1 / s.h], asp: s.w / s.h, ori: s.up ? s.ori?.[s.kind] || TOPDOWN : NOFLIP, ...U }); return r; }
 effect(id, s, amt, t, dd = 3) { const e = EFFECTS[id] || REVEAL[id]; if (!e || BAD['fx' + id] > 1) return s; const r = this.get(s.w, s.h); this.pass('fx' + id, FXH + `void main(){${e[2]}}`, r, { S: s, t, dd, a: amt, asp: s.w / s.h, px: [1 / s.w, 1 / s.h] }); this.put(s); return r; }
 // Blend an effect back over the picture it started from, and turn its colours. Only what the effect changed is recoloured.
 mixfx(A, B, m, hue) { const r = this.get(B.w, B.h); this.pass('mixfx', HEAD + 'uniform sampler2D B;uniform float m,hu;void main(){vec4 a0=texture(S,v),b=texture(B,v);if(hu!=0.){vec3 y=vec3(dot(b.rgb,vec3(.299,.587,.114)),dot(b.rgb,vec3(.596,-.274,-.322)),dot(b.rgb,vec3(.211,-.523,.312)));float c=cos(hu),s=sin(hu);vec2 q=vec2(y.y*c-y.z*s,y.y*s+y.z*c);vec3 n=vec3(y.x+.956*q.x+.621*q.y,y.x-.272*q.x-.647*q.y,y.x-1.106*q.x+1.703*q.y);b.rgb=mix(b.rgb,clamp(n,0.,b.a),clamp(length(b.rgb-a0.rgb)*3.,0.,1.));}o=mix(a0,b,m);}', r, { S: A, B, m, hu: hue }); this.put(A); this.put(B); return r; }
 trans(id, A, B, p, t) { if (!TRANS[id] || BAD['tr' + id] > 1) id = 'dissolve'; const e = TRANS[id], r = this.get(A.w, A.h); this.pass('tr' + id, TRH + `void main(){${e[2]}}`, r, { S: A, B, p, t, asp: A.w / A.h, px: [1 / A.w, 1 / A.h] }); return r; }
 layer(s, target, U, blend = 1) { this.pass('layer', LAYER, target, { S: s, ...U }, blend); }
 copy(s, target, a = 1, blend) { this.pass('copy', COPY, target, { S: s, a }, blend); }
 comp(s, back, bm, X, xm) { const r = this.get(back.w, back.h); this.pass('comp', COMP, r, { S: s, B: back, bm, X: X || this.blank, xm: xm || 0 }); this.put(back); return r; }
 // Some phones hand the finished picture over upside down. Draw a known picture once and look.
 probe() {
  const c = this.canvas, m = this.data('probe', new Uint8Array([0, 0, 255, 255, 255, 0, 0, 255]), 1, 2, 4); this.clear(null); this.copy(m, null); this.gl.flush();
  const q = document.createElement('canvas'); q.width = q.height = 8; const x = q.getContext('2d'); x.drawImage(c, 0, 0, 8, 8); const d = x.getImageData(4, 1, 1, 1).data; return d[2] > d[0] + 60;
 }
 blit(x, w, h) { this.gl.flush(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); if (this.inv) x.setTransform(1, 0, 0, -1, 0, h); x.drawImage(this.canvas, 0, 0, w, h); x.setTransform(1, 0, 0, 1, 0, 0); }
 // Compare what the graphics chip got with what the browser shows, and remember any flip for this kind of picture.
 check(r, src) {
  r.ori ||= {}; r.tries ||= {}; const k = r.kind; if (r.ori[k] || (r.tries[k] = (r.tries[k] || 0) + 1) > 12) return; const N = 24, q = this.ck ||= Object.assign(document.createElement('canvas'), { width: N, height: N }), x = this.cx ||= q.getContext('2d', { willReadFrequently: true });
  x.clearRect(0, 0, N, N); x.drawImage(src, 0, 0, N, N); const A = x.getImageData(0, 0, N, N).data, o = this.source(r, N, N, [], { crop: [0, 0, 1, 1], flip: NOFLIP, ori: TOPDOWN, A: Z17, F: Z17, Fs: 0, sharp: 0, vig: 0, grain: 0, t: 0 }), B = this.read(o); this.put(o); const L = (d, i) => d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2], sc = [0, 0, 0, 0];
  for (let y = 0; y < N; y++) for (let z = 0; z < N; z++) { const l = L(A, y * N + z); for (let m = 0; m < 4; m++) sc[m] += Math.abs(l - L(B, (m & 1 ? y : N - 1 - y) * N + (m & 2 ? N - 1 - z : z))); }
  const n = N * N * 3, b = sc.indexOf(Math.min(...sc)), rest = Math.min(...sc.filter((_, i) => i !== b)); if (rest / n < 3 || rest < sc[b] * 1.35) return; r.ori[k] = [b & 2 ? 1 : 0, b & 1 ? 0 : 1]; if (b) console.info('Fixed picture direction', k, b);
 }
 read(r) { const gl = this.gl, d = new Uint8Array(r.w * r.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, r.fb); gl.readPixels(0, 0, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; }
}
const TOPDOWN = [0, 1], NOFLIP = [0, 0], Z17 = new Float32Array(24);
const INT = new Set(['mt', 'np', 'bm', 'xm', 'nf']), FA = new Set(['A', 'F', 'bt', 'HS']), V2 = new Set(['P', 'pt']);
