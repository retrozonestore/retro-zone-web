// Catálogo visual y sonoro: efectos, transiciones, animaciones, letras, stickers y sonidos.
// Todo se genera aquí mismo; no hay material de terceros salvo las letras (ver f/LICENCIAS.txt).
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);

// ── Sombreadores ─────────────────────────────────────────────────────────
const LIB = `float L(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float R(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(R(i),R(i+vec2(1,0)),f.x),mix(R(i+vec2(0,1)),R(i+vec2(1,1)),f.x),f.y);}
float heart(vec2 p){p.y=-p.y;p*=1.25;p.y+=.28;p.x=abs(p.x);if(p.y+p.x>1.)return sqrt(dot(p-vec2(.25,.75),p-vec2(.25,.75)))-.3535;vec2 a=p-vec2(0.,1.);float m=.5*max(p.x+p.y,0.);vec2 b=p-m;return sqrt(min(dot(a,a),dot(b,b)))*sign(p.x-p.y);}
`;
export const VERT = `#version 300 es
in vec2 p;uniform mat3 m;uniform vec2 res;out vec2 uv;out vec2 at;void main(){uv=p;vec2 q=(m*vec3(p-.5,1.)).xy;at=q/res;gl_Position=vec4(q.x/res.x*2.-1.,1.-q.y/res.y*2.,0,1);}`;
export const FULL = `#version 300 es
in vec2 p;out vec2 uv;void main(){uv=p;gl_Position=vec4(p*2.-1.,0,1);}`;
export const CLIP = `#version 300 es
precision highp float;precision highp sampler3D;in vec2 uv;in vec2 at;out vec4 o;uniform sampler2D tex;uniform sampler3D lut;uniform int useLut,raw,mask,minv,key,edge;uniform float alpha,flash,vig,grain,sharp,clar,seed,msize,msoft,ktol,ksoft,asp;uniform vec2 px,mpos;uniform vec3 kcol;
${LIB}
float cover(){vec2 q=(uv-.5-mpos)*vec2(asp,1.);float s=msize*.5,d;if(mask==1)d=length(q)-s;else if(mask==2){vec2 b=abs(q)-vec2(s*asp,s)*.9+.04;d=length(max(b,0.))+min(max(b.x,b.y),0.)-.04;}else if(mask==3)d=q.y-(s-.25);else if(mask==4)d=heart(q/(s*1.9)+vec2(0.,.02))*s*1.9;else if(mask==5)d=abs(q.y)-s*.6;else{float a=atan(q.x,-q.y),r=length(q),k=6.2831853/5.;a=mod(a+k*.5,k)-k*.5;vec2 e=vec2(abs(sin(a)),cos(a))*r;vec2 A=vec2(0.,s*1.15),B=vec2(sin(k*.5),cos(k*.5))*s*.5;vec2 ab=B-A,n=normalize(vec2(-ab.y,ab.x));d=dot(e-A,n);}
float f=max(msoft*.25,.002);float v=1.-smoothstep(-f,f,d);return minv==1?1.-v:v;}
void main(){vec4 t=texture(tex,uv);float a=t.a;vec3 c=a>.001?t.rgb/a:t.rgb;
if(raw==0){
if(sharp>0.||clar!=0.){vec3 n=(texture(tex,uv+vec2(px.x,0)).rgb+texture(tex,uv-vec2(px.x,0)).rgb+texture(tex,uv+vec2(0,px.y)).rgb+texture(tex,uv-vec2(0,px.y)).rgb)*.25;c+=(c-n)*sharp*2.2;if(clar!=0.){vec3 w=vec3(0.);for(int i=0;i<12;i++){float g=float(i)*2.39996,r=sqrt(float(i)+.5)*3.2;w+=texture(tex,uv+vec2(cos(g),sin(g))*r*px*3.).rgb;}c+=(L(c)-L(w/12.))*clar*.9;}}
if(key==1){vec2 cc=vec2(c.r-L(c),c.b-L(c)),kc=vec2(kcol.r-L(kcol),kcol.b-L(kcol));float d=distance(cc,kc);float m=smoothstep(ktol*.42,ktol*.42+.02+ksoft*.25,d);a*=m;float spill=kcol.g>max(kcol.r,kcol.b)?max(0.,c.g-max(c.r,c.b)):kcol.b>max(kcol.r,kcol.g)?max(0.,c.b-max(c.r,c.g)):0.;if(kcol.g>max(kcol.r,kcol.b))c.g-=spill*.85;else c.b-=spill*.85;}
c=clamp(c,0.,1.);if(useLut==1)c=texture(lut,c*(32./33.)+.5/33.).rgb;
c*=1.-vig*.9*smoothstep(.3,.78,distance(at,vec2(.5)));if(grain>0.)c+=(R(floor(at*vec2(540.,960.))+seed)-.5)*grain*.3;c=mix(clamp(c,0.,1.),vec3(1.),flash);}
if(mask>0)a*=cover();if(edge==1){vec2 w=fwidth(uv),e=smoothstep(vec2(0.),w*1.4,uv)*smoothstep(vec2(0.),w*1.4,1.-uv);a*=e.x*e.y;}
a*=alpha;o=vec4(c*a,a);}`;

/** Transiciones: clave → [nombre, segundos, grupo]. */
export const CUTS = {
  corte: ['Corte', 0, 'Básicas'], disolver: ['Disolver', .5, 'Básicas'], negro: ['Fundido a negro', .5, 'Básicas'], blanco: ['Destello', .25, 'Básicas'], barrido: ['Barrido', .35, 'Básicas'], iris: ['Iris', .45, 'Básicas'], reloj: ['Reloj', .5, 'Básicas'],
  deslizar: ['Deslizar', .35, 'Cámara'], subir: ['Subir', .35, 'Cámara'], zoom: ['Zoom', .35, 'Cámara'], latigazo: ['Latigazo', .35, 'Cámara'], giro: ['Giro', .45, 'Cámara'], empuje: ['Empuje', .4, 'Cámara'], enfoque: ['Enfoque', .5, 'Cámara'],
  luz: ['Fuga de luz', .6, 'Con estilo'], quemado: ['Película quemada', .6, 'Con estilo'], glitch: ['Glitch', .35, 'Con estilo'], rgb: ['Colores partidos', .35, 'Con estilo'], pixel: ['Píxeles', .45, 'Con estilo'], onda: ['Onda', .55, 'Con estilo'], persiana: ['Persiana', .45, 'Con estilo'], corazon: ['Corazón', .55, 'Con estilo'],
};
const CUT_ID = Object.fromEntries(Object.keys(CUTS).map((k, i) => [k, i])); export const cutId = k => CUT_ID[k] ?? 0;
const cs = k => `case ${CUT_ID[k]}:`;
export const CUT = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform sampler2D A,B;uniform float k,t,asp;uniform int kind;
${LIB}
vec3 a(vec2 u){return texture(A,clamp(u,0.,1.)).rgb;}vec3 b(vec2 u){return texture(B,clamp(u,0.,1.)).rgb;}
vec2 mir(vec2 u){return 1.-abs(1.-mod(u,2.));}
vec3 blur(bool second,vec2 u,vec2 d){vec3 s=vec3(0.);for(int i=0;i<14;i++){vec2 v=mir(u+d*(float(i)/13.-.5));s+=second?b(v):a(v);}return s/14.;}
vec3 disk(bool second,vec2 u,float r){vec3 s=vec3(0.);for(int i=0;i<22;i++){float g=float(i)*2.39996,q=sqrt((float(i)+.5)/22.)*r;vec2 v=mir(u+vec2(cos(g)/asp,sin(g))*q);s+=second?b(v):a(v);}return s/22.;}
void main(){vec2 u=uv,c=uv-.5;float e=k<.5?4.*k*k*k:1.-pow(-2.*k+2.,3.)/2.;vec3 r;bool s=k>=.5;float h=1.-abs(2.*k-1.);
switch(kind){
${cs('disolver')}r=mix(a(u),b(u),k);break;
${cs('negro')}r=(s?b(u):a(u))*(1.-h);break;
${cs('blanco')}r=k<.35?mix(a(u),vec3(1.),k/.35):mix(b(u),vec3(1.),(1.-k)/.65);break;
${cs('barrido')}r=u.x<e?b(u):a(u);break;
${cs('iris')}{float d=length(c*vec2(asp,1.)),q=e*length(vec2(asp,1.))*.52;r=mix(b(u),a(u),smoothstep(q-.01,q+.01,d));break;}
${cs('reloj')}{float g=fract(atan(c.x*asp,c.y)/6.2831853+1.);r=g<k?b(u):a(u);break;}
${cs('deslizar')}r=u.x<1.-e?a(u+vec2(e,0.)):b(u-vec2(1.-e,0.));break;
${cs('subir')}r=u.y>e?a(u-vec2(0.,e)):b(u+vec2(0.,1.-e));break;
${cs('zoom')}r=mix(a(.5+c/(1.+e*.9)),b(.5+c/(1.35-.35*e)),clamp((k-.3)/.4,0.,1.));break;
${cs('latigazo')}{float x=e*2.;vec2 d=vec2(.42*h,0.);r=e<.5?blur(false,u+vec2(x,0.),d):blur(true,u+vec2(x-2.,0.),d);break;}
${cs('giro')}{float g=s?(1.-e)*-2.4:e*2.4,z=1.+h*.7;vec2 q=c*vec2(asp,1.);q=mat2(cos(g),-sin(g),sin(g),cos(g))*q/z/vec2(asp,1.);vec2 d=vec2(-q.y,q.x)*.28*h;r=blur(s,.5+q,d);break;}
${cs('empuje')}{float z=s?1.+(1.-e)*.8:1.+e*1.6;vec2 q=c/z;r=blur(s,.5+q,c*.35*h);break;}
${cs('enfoque')}r=mix(disk(false,u,.09*h),disk(true,u,.09*h),smoothstep(.3,.7,k));break;
${cs('luz')}{r=mix(a(u),b(u),smoothstep(.35,.65,k));float x=u.x+.35*N(u*2.+t)-(k*2.2-.6);float g=exp(-x*x*7.)*h*1.7;r=1.-(1.-r)*(1.-clamp(vec3(1.,.52,.2)*g,0.,1.))*(1.-clamp(vec3(1.,.2,.45)*exp(-pow(x-.3,2.)*14.)*h,0.,1.));break;}
${cs('quemado')}{float n=N(u*vec2(asp,1.)*5.)*.65+N(u*vec2(asp,1.)*16.)*.35,q=k*1.25-.12;float d=n-q;r=d>0.?a(u):b(u);float g=smoothstep(.1,0.,d)*step(0.,d);r=mix(r,vec3(1.,.55,.15)*(1.2-d*6.),g);r+=vec3(1.,.4,.1)*exp(-abs(d)*22.)*.5*step(.02,h);break;}
${cs('glitch')}{float y=floor(u.y*18.),z=R(vec2(y,floor(k*9.)));float x=(z-.5)*.28*h*step(.45,z);bool w=k+(z-.5)*.4>.5;vec2 v=mir(u+vec2(x,0.)),d=vec2(.02*h,0.);r=w?vec3(b(v+d).r,b(v).g,b(v-d).b):vec3(a(v+d).r,a(v).g,a(v-d).b);break;}
${cs('rgb')}{vec2 d=c*.22*h;vec3 x=vec3(a(u+d).r,a(u).g,a(u-d).b),y=vec3(b(u-d).r,b(u).g,b(u+d).b);r=mix(x,y,smoothstep(.3,.7,k));break;}
${cs('pixel')}{float n=mix(160.,9.,sqrt(h));vec2 g=vec2(n,floor(n/asp));vec2 v=(floor(u*g)+.5)/g;r=s?b(v):a(v);break;}
${cs('onda')}{float d=length(c*vec2(asp,1.));vec2 v=normalize(c+1e-4)*sin(d*34.-k*22.)*.03*h;r=mix(a(u+v),b(u+v),smoothstep(.25,.75,k));break;}
${cs('persiana')}{float g=fract(u.y*9.);r=g<e?b(u):a(u);break;}
${cs('corazon')}{float q=e*2.6+.001,d=heart(c*vec2(asp,1.)*1.6/q+vec2(0.,.02));r=mix(b(u),a(u),smoothstep(-.02,.02,d));break;}
default:r=s?b(u):a(u);}
o=vec4(r,1.);}`;

/** Efectos: clave → [nombre, grupo, intensidad inicial]. */
export const EFFECTS = {
  digicam: ['Digicam con fecha', 'Retro', .7], vhs: ['Cinta VHS', 'Retro', .7], super8: ['Súper 8', 'Retro', .7], grano: ['Grano de película', 'Retro', .6], tv: ['Tele vieja', 'Retro', .7], polvo: ['Polvo y pelusa', 'Retro', .6],
  brillo: ['Brillo suave', 'Luz', .6], sueno: ['Sueño', 'Luz', .6], fuga: ['Fuga de luz', 'Luz', .7], destellos: ['Destellos', 'Luz', .7], bokeh: ['Luces de fondo', 'Luz', .6], flash: ['Flash al ritmo', 'Luz', .5],
  pulso: ['Pulso', 'Movimiento', .6], sacudida: ['Sacudida', 'Movimiento', .5], zoomrapido: ['Zoom con estela', 'Movimiento', .5], camara: ['Cámara en mano', 'Movimiento', .5],
  glitch: ['Glitch', 'Distorsión', .6], rgb: ['Colores partidos', 'Distorsión', .5], pixel: ['Píxeles', 'Distorsión', .4], desenfoque: ['Desenfoque', 'Distorsión', .4], pez: ['Ojo de pez', 'Distorsión', .6], prisma: ['Prisma', 'Distorsión', .6],
  espejo: ['Espejo', 'Composición', 1], caleido: ['Caleidoscopio', 'Composición', .6], triple: ['Pantalla triple', 'Composición', 1], barras: ['Barras de cine', 'Composición', .6], marco: ['Marco de foto', 'Composición', .6],
  neon: ['Bordes neón', 'Arte', .7], comic: ['Cómic', 'Arte', .7], duotono: ['Dos tintas', 'Arte', .9], negativo: ['Negativo', 'Arte', 1], termica: ['Cámara térmica', 'Arte', 1],
  lluvia: ['Lluvia', 'Ambiente', .6], nieve: ['Nieve', 'Ambiente', .7], corazones: ['Corazones', 'Ambiente', .8], confeti: ['Confeti', 'Ambiente', .8],
};
const FX_ID = Object.fromEntries(Object.keys(EFFECTS).map((k, i) => [k, i + 1])); export const fxId = k => FX_ID[k] || 0;
const fs = k => `case ${FX_ID[k]}:`;
export const POST = `#version 300 es
precision highp float;precision highp sampler3D;in vec2 uv;out vec4 o;uniform sampler2D tex;uniform sampler3D lut;uniform int kind,useLut;uniform float t,l,amt,vig,grain,sharp,clar;uniform vec2 res;
${LIB}
vec3 T(vec2 u){return texture(tex,clamp(u,0.,1.)).rgb;}vec2 mir(vec2 u){return 1.-abs(1.-mod(u,2.));}
vec3 disk(vec2 u,float r,float lo){vec3 s=vec3(0.);float a=res.x/res.y;for(int i=0;i<30;i++){float g=float(i)*2.39996,q=sqrt((float(i)+.5)/30.)*r;vec3 v=T(mir(u+vec2(cos(g)/a,sin(g))*q));s+=max(v-lo,0.);}return s/30.;}
vec3 scr(vec3 a,vec3 b){return 1.-(1.-clamp(a,0.,1.))*(1.-clamp(b,0.,1.));}
mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
void main(){float asp=res.x/res.y,a=amt,f=floor(t*24.);vec2 u=uv,q=vec2(uv.x,1.-uv.y),c=uv-.5;vec2 g=c*vec2(asp,1.);vec3 r=T(u);
switch(kind){
${fs('digicam')}{vec2 p=1./res;vec3 n=(T(u+vec2(p.x*1.5,0.))+T(u-vec2(p.x*1.5,0.))+T(u+vec2(0.,p.y*1.5))+T(u-vec2(0.,p.y*1.5)))*.25;r+=(r-n)*1.4*a;r=1.-pow(1.-clamp(r,0.,1.),vec3(1.+.22*a));float y=L(r);r=mix(vec3(y),r,1.+.16*a)*mix(vec3(1.),vec3(.98,1.,1.06),a);r+=(R(floor(q*vec2(420.,420./asp))+f)-.5)*.09*a*(1.2-y);r*=1.-.28*a*smoothstep(.35,.8,length(c));break;}
${fs('vhs')}{float y=floor(q.y*240.),b=smoothstep(.06,0.,abs(fract(q.y-t*.13)-.5)),j=(R(vec2(y,f))-.5)*.005+b*(R(vec2(y,f+9.))-.3)*.05;u.x+=j*a*1.4;float d=.006*a;r=vec3(T(u+vec2(d,0.)).r,T(u).g,T(u-vec2(d*1.3,0.)).b);vec3 s=vec3(0.);for(int i=0;i<6;i++)s+=T(u-vec2(float(i)*.004*a,0.));float l0=L(r);r=mix(r,vec3(l0)+(s/6.-L(s/6.))*1.15,.7*a);r=mix(r,r*.86+.07,a);r*=1.-.12*a*step(.5,fract(q.y*240.));r+=(R(vec2(floor(q.x*300.),y)+f)-.5)*.13*a+b*.08*a*R(vec2(floor(q.x*90.),y+f));break;}
${fs('super8')}{float s=floor(t*16.);u+=(vec2(R(vec2(s,1.)),R(vec2(s,2.)))-.5)*.008*a;r=T(u);float y=L(r);r=mix(r,vec3(y)*.25+r*.75,a);r=mix(r,vec3(r.r*1.13+.03,r.g*1.01+.015,r.b*.76+.02),a);r*=1.+(R(vec2(s,3.))-.5)*.16*a;float x=R(vec2(floor(s*.5),7.));r+=smoothstep(.0016,0.,abs(q.x-x-sin(q.y*3.)*.004))*.28*a*step(.55,R(vec2(floor(s*.5),8.)));r+=(R(floor(q*vec2(360.,360./asp))+s)-.5)*.15*a;float n=N(q*vec2(asp,1.)*26.+s*17.);r=mix(r,vec3(.06),smoothstep(.93,.95,n)*a*.8);vec2 w=abs(c)-(.5-.035*a)+.05;float d=length(max(w,0.))-.05;r*=1.-smoothstep(-.004,.006,d)*step(.01,a);r*=1.-.5*a*smoothstep(.35,.8,length(c));break;}
${fs('grano')}{float y=L(r),n=R(floor(q*vec2(540.,540./asp))+f)-.5+(N(q*vec2(300.,300./asp)+f*3.)-.5)*.8;r+=n*.24*a*(1.15-abs(y-.45)*1.4);break;}
${fs('tv')}{vec2 p=c*2.;p*=1.+dot(p.yx,p.yx)*.05*a;u=p*.5+.5;float d=.0025*a;r=vec3(T(u+vec2(d,0.)).r,T(u).g,T(u-vec2(d,0.)).b);r*=mix(1.,.72+.42*sin(u.y*res.y*1.2566),a*.55);float m=mod(floor(uv.x*res.x),3.);r*=mix(vec3(1.),vec3(m==0.?1.25:.85,m==1.?1.25:.85,m==2.?1.25:.85),.4*a);r*=1.+.05*a*sin(t*50.);vec2 e=step(0.,u)*step(u,vec2(1.));r*=e.x*e.y*(1.+.12*a);r*=1.-.45*a*smoothstep(.4,.85,length(c));break;}
${fs('polvo')}{float s=floor(t*12.);for(int i=0;i<7;i++){float k=float(i);vec2 p=vec2(R(vec2(s,k)),R(vec2(k,s+3.)));vec2 d=(q-p)*vec2(asp,1.);d=rot(k*2.+s)*d;d.x+=sin(d.y*40.)*.01;float z=.0012+.0025*R(vec2(k,5.));r+=smoothstep(z,0.,length(d*vec2(1.,.12)))*.7*a*step(R(vec2(s,k+20.)),.6);}r+=(R(floor(q*vec2(500.,500./asp))+s)-.5)*.1*a;break;}
${fs('brillo')}{vec3 b=disk(u,.055,.45)*1.7+disk(u,.13,.6)*1.6;r=scr(r,b*a*1.25);break;}
${fs('sueno')}{vec3 b=disk(u,.05,0.);r=mix(r,scr(r,b*.62),a);r=mix(r,b,.32*a);r=r*(1.-.06*a)+vec3(.05,.03,.06)*a;r=mix(r,vec3(1.,.93,.97)*max(r,0.),.2*a);break;}
${fs('fuga')}{float x=N(vec2(q.y*1.4+t*.25,t*.3)),d=1.-q.x+x*.35-.32+.16*sin(t*.7);float m=exp(-d*d*9.)*a,z=exp(-pow(q.x+.05+.2*N(vec2(q.y*2.,t*.4+9.)),2.)*22.)*a*(.5+.5*sin(t*.9+1.));r=scr(r,vec3(1.,.42,.14)*m*.85+vec3(1.,.8,.4)*m*m*.45);r=scr(r,vec3(.95,.2,.45)*z*.8);break;}
${fs('destellos')}{vec3 s=vec3(0.);for(int i=0;i<16;i++){float k=float(i),v=floor(t*1.3+R(vec2(k,1.))),w=fract(t*1.3+R(vec2(k,1.)));vec2 p=vec2(R(vec2(k,v)),R(vec2(v+4.,k)));vec2 d=(q-p)*vec2(asp,1.);float z=(.025+.05*R(vec2(k,v+7.)))*sin(w*3.14159);float x=max(0.,1.-abs(d.x)/z)*max(0.,1.-abs(d.y)/(z*.07))+max(0.,1.-abs(d.y)/z)*max(0.,1.-abs(d.x)/(z*.07));s+=vec3(1.,.96,.88)*(x*1.2+smoothstep(z*.35,0.,length(d))*.7);}r=scr(r,s*a);break;}
${fs('bokeh')}{vec3 s=vec3(0.);for(int i=0;i<14;i++){float k=float(i);vec2 p=vec2(fract(R(vec2(k,1.))+t*.02*(R(vec2(k,4.))-.5)),fract(R(vec2(k,2.))-t*.03*(.4+R(vec2(k,3.)))));vec2 d=(q-p)*vec2(asp,1.);float z=.04+.09*R(vec2(k,6.)),m=smoothstep(z,z*.88,length(d));m*=.45+.55*smoothstep(z*.4,z,length(d));s+=mix(vec3(1.,.62,.3),mix(vec3(1.,.45,.65),vec3(.55,.6,1.),R(vec2(k,9.))),R(vec2(k,8.)))*m*(.25+.2*sin(t*1.5+k));}r=scr(r,s*a);break;}
${fs('flash')}{float x=fract(l*2.);r=mix(r,vec3(1.),exp(-x*9.)*.85*a);break;}
${fs('pulso')}{float x=fract(l*2.);r=T(.5+c/(1.+.13*a*exp(-x*6.)));break;}
${fs('sacudida')}{vec2 d=vec2(N(vec2(t*17.,1.)),N(vec2(2.,t*19.)))-.5;float w=(N(vec2(t*13.,5.))-.5)*.05*a;r=T(.5+(rot(w)*g/vec2(asp,1.))/(1.+.09*a)+d*.06*a);break;}
${fs('camara')}{vec2 d=vec2(N(vec2(t*1.3,1.)),N(vec2(2.,t*1.1)))-.5;float w=(N(vec2(t*.9,5.))-.5)*.05*a;r=T(.5+(rot(w)*g/vec2(asp,1.))/(1.+.08*a)+d*.06*a);break;}
${fs('zoomrapido')}{vec3 s=vec3(0.);for(int i=0;i<18;i++)s+=T(.5+c*(1.-float(i)/18.*.32*a));r=mix(r,s/18.,smoothstep(.02,.4,length(c)));break;}
${fs('glitch')}{float s=floor(t*9.),on=step(.42,R(vec2(s,1.)));float y=floor(q.y*(6.+18.*R(vec2(s,2.)))),z=R(vec2(y,s));u.x+=(z-.5)*.24*a*on*step(.6,z);float d=.014*a*(on*.8+.2);r=vec3(T(u+vec2(d,0.)).r,T(u).g,T(u-vec2(d,0.)).b);if(on>.5&&R(vec2(floor(q.y*30.),s+4.))>1.-.07*a)r=mix(r,vec3(R(vec2(s,8.)),R(vec2(s,9.)),1.)*.9,.5);break;}
${fs('rgb')}{vec2 d=c*.07*a;r=vec3(T(u+d).r,T(u).g,T(u-d).b);break;}
${fs('pixel')}{float n=mix(170.,18.,sqrt(a));vec2 k=vec2(n,floor(n/asp));r=T((floor(u*k)+.5)/k);break;}
${fs('desenfoque')}r=disk(u,.075*a,0.);break;
${fs('pez')}{float d=length(g),R0=.5*max(asp,1.);vec2 k=g*(1.+a*1.1*d*d/(R0*R0)*.55)/(1.+a*.28);r=T(.5+k/vec2(asp,1.));r*=1.-smoothstep(.75,1.15,d/R0)*.7*a;break;}
${fs('prisma')}{vec3 s=vec3(0.);for(int i=0;i<3;i++){float k=float(i)*2.0944+t*.35;vec2 d=vec2(cos(k)/asp,sin(k))*.09*a;s=max(s,T(mir(u+d))*mix(vec3(1.),vec3(i==0?1.2:.75,i==1?1.2:.75,i==2?1.2:.75),.75)*.9);}r=mix(r,max(s,r*.8),.75*smoothstep(.02,.5,length(c)+.15));break;}
${fs('espejo')}r=mix(r,T(vec2(.5-abs(c.x),u.y)),step(.01,a));break;
${fs('caleido')}{float n=6.2831853/6.,k=atan(g.y,g.x)+t*.15,d=length(g);k=abs(mod(k,n)-n*.5);r=mix(r,T(mir(.5+vec2(cos(k)/asp,sin(k))*d*1.05)),smoothstep(0.,.25,a));break;}
${fs('triple')}{float k=floor(q.y*3.),y=fract(q.y*3.);r=T(vec2(u.x,1.-(.5+(y-.5)/3.)));if(k!=1.)r=vec3(L(r))*.85;break;}
${fs('barras')}{float h=.06+.12*a;h=asp<1.?h*.9:h;r*=smoothstep(h-.0015,h+.0015,q.y)*smoothstep(h-.0015,h+.0015,1.-q.y);break;}
${fs('marco')}{float m=.035+.03*a;vec2 k=q*vec2(1.,1./asp);float w=min(min(k.x,1.-k.x),k.y),z=1./asp-k.y;vec2 lo=vec2(m,m),hi=vec2(1.-m,1./asp-m*3.6);vec2 s=(k-lo)/(hi-lo);if(s.x<0.||s.y<0.||s.x>1.||s.y>1.){r=vec3(.965,.955,.935)-(R(floor(q*vec2(600.,600./asp)))-.5)*.02;}else{float A=(hi.x-lo.x)/(hi.y-lo.y);vec2 v=s-.5;if(A>asp)v.y*=asp/A;else v.x*=A/asp;r=T(vec2(.5+v.x,.5-v.y));r*=1.-.25*smoothstep(.45,.5,max(abs(s.x-.5),abs(s.y-.5)));}break;}
${fs('neon')}{vec2 p=max(1.6/vec2(720.,720./asp),1./res);vec3 x=T(u+vec2(p.x,0.))-T(u-vec2(p.x,0.)),y=T(u+vec2(0.,p.y))-T(u-vec2(0.,p.y));float e=smoothstep(.06,.5,length(x)+length(y));vec3 k=.55+.45*cos(6.2831853*(vec3(0.,.33,.67)+q.y*.7+t*.15));r=mix(r,r*.18+k*e*1.7,a);break;}
${fs('comic')}{float n=90.;vec2 k=rot(.5)*g*n;float d=length(fract(k)-.5),y=L(r);float z4=floor(y*5.+.5)/5.;vec3 p=r*(z4+.04)/max(y,.04);p=clamp(mix(vec3(L(p)),p,1.45),0.,1.);float w=sqrt(clamp(1.-y,0.,1.))*.62;p=mix(p*.55,p*1.08,smoothstep(w-.08,w+.08,d));vec2 z=max(1.3/vec2(720.,720./asp),1./res);float e=length(T(u+vec2(z.x,0.))-T(u-vec2(z.x,0.)))+length(T(u+vec2(0.,z.y))-T(u-vec2(0.,z.y)));p*=1.-smoothstep(.22,.55,e);r=mix(r,p,a);break;}
${fs('duotono')}{float y=smoothstep(.02,.95,L(r));r=mix(r,mix(vec3(.18,.07,.36),vec3(1.,.83,.76),y),a);break;}
${fs('negativo')}r=mix(r,1.-r,a);break;
${fs('termica')}{float y=L(r);vec3 k=y<.25?mix(vec3(.02,0.,.2),vec3(.35,0.,.6),y*4.):y<.5?mix(vec3(.35,0.,.6),vec3(.95,.2,.25),y*4.-1.):y<.75?mix(vec3(.95,.2,.25),vec3(1.,.75,.1),y*4.-2.):mix(vec3(1.,.75,.1),vec3(1.,1.,.85),y*4.-3.);r=mix(r,k,a);break;}
${fs('lluvia')}{float s=0.;for(int i=0;i<3;i++){float k=float(i),z=28.+k*22.;vec2 p=vec2(q.x*asp+q.y*.12,q.y)*vec2(z,2.2+k);p.y-=t*(5.+k*1.5)+R(vec2(floor(p.x),k))*9.;float h=R(floor(p)+k*31.);vec2 w=fract(p);s+=smoothstep(.09,0.,abs(w.x-.5))*smoothstep(0.,.3,w.y)*smoothstep(.75,.3,w.y)*step(.72,h)*(.55-k*.12);}r=mix(r,r*vec3(.86,.92,1.)*.95,a);r+=s*.5*a;break;}
${fs('nieve')}{float s=0.;for(int i=0;i<5;i++){float k=float(i),z=5.+k*3.5;vec2 p=vec2(q.x*asp,q.y)*z;p.y-=t*(.9+.15*k);p.x+=sin(t*.6+k*2.+p.y*.6)*.35;vec2 w=fract(p)-.5,h=floor(p);w+=(vec2(R(h+k),R(h+k+9.))-.5)*.6;s+=smoothstep(.13,.02,length(w))*step(.45,R(h+k*7.))*(.95-k*.12);}r=scr(r,vec3(s)*a);break;}
${fs('corazones')}{for(int i=0;i<12;i++){float k=float(i),v=.12+.1*R(vec2(k,1.)),y=fract(R(vec2(k,2.))+t*v);vec2 p=vec2(R(vec2(k,3.))+.04*sin(t*1.6+k),1.12-y*1.25);float z=.03+.045*R(vec2(k,4.));vec2 d=rot(.35*sin(t+k))*((q-p)*vec2(asp,1.))/z*.55;float m=smoothstep(.03,-.03,heart(d))*(1.-smoothstep(.75,1.,y));vec3 h=mix(vec3(1.,.32,.48),vec3(1.,.68,.78),R(vec2(k,5.)));h+=smoothstep(.2,0.,length(d-vec2(-.16,-.2)))*.35;r=mix(r,h,m*a);}break;}
${fs('confeti')}{for(int i=0;i<34;i++){float k=float(i),v=.22+.22*R(vec2(k,1.)),y=fract(R(vec2(k,2.))+t*v);vec2 p=vec2(R(vec2(k,3.))+.05*sin(t*2.+k*3.),y*1.15-.07);vec2 d=rot(t*2.*(R(vec2(k,6.))-.5)+k)*((q-p)*vec2(asp,1.));d.y/=max(.15,abs(cos(t*3.+k*2.)));vec2 z=vec2(.011,.018);float m=step(abs(d.x),z.x)*step(abs(d.y),z.y);float h=R(vec2(k,7.));vec3 w=h<.25?vec3(.98,.74,.32):h<.5?vec3(.93,.42,.56):h<.75?vec3(.56,.46,.9):vec3(.36,.76,.72);r=mix(r,w,m*a);}break;}
}
if(sharp>0.||clar!=0.){vec2 p=1./res;vec3 n=(T(u+vec2(p.x,0.))+T(u-vec2(p.x,0.))+T(u+vec2(0.,p.y))+T(u-vec2(0.,p.y)))*.25;r+=(r-n)*sharp*2.2;if(clar!=0.)r+=(L(r)-L(disk(u,.05,0.)))*clar*.6;}
r=clamp(r,0.,1.);if(useLut==1)r=texture(lut,r*(32./33.)+.5/33.).rgb;r*=1.-vig*.9*smoothstep(.3,.78,length(c));if(grain>0.)r+=(R(floor(q*vec2(540.,540./asp))+f)-.5)*grain*.3;o=vec4(clamp(r,0.,1.),1.);}`;

// ── Movimiento de clips, capas y textos ──────────────────────────────────
export const ENTER = { no: 'Ninguna', aparecer: 'Aparecer', zoom: 'Acercarse', alejarse: 'Alejarse', izq: 'Desde la izquierda', der: 'Desde la derecha', arriba: 'Desde arriba', abajo: 'Desde abajo', giro: 'Girar', rebote: 'Rebote', caer: 'Caer', voltear: 'Voltear' };
export const TEXTIN = { ...ENTER, maquina: 'Máquina de escribir', palabra: 'Palabra por palabra', karaoke: 'Karaoke' };
export const LOOP = { no: 'Ninguno', latido: 'Latido', balanceo: 'Balanceo', flotar: 'Flotar', temblor: 'Temblor', parpadeo: 'Parpadeo neón', girar: 'Girar sin parar' };
/** Desplazamiento de una entrada (o una salida al revés) en el avance a, de 0 a 1. */
export function enter(kind, a) {
  const e = 1 - (1 - a) ** 3, q = Math.min(1, a * 2.5), o = { x: 0, y: 0, z: 1, r: 0, a: 1, sx: 1 };
  switch (kind) {
    case 'aparecer': o.a = e; break; case 'zoom': o.z = .55 + .45 * e; o.a = q; break; case 'alejarse': o.z = 1.6 - .6 * e; o.a = q; break;
    case 'izq': o.x = -(1 - e) * .7; o.a = q; break; case 'der': o.x = (1 - e) * .7; o.a = q; break; case 'arriba': o.y = -(1 - e) * .5; o.a = q; break; case 'abajo': case 'subir': o.y = (1 - e) * (kind === 'subir' ? .05 : .5); o.a = kind === 'subir' ? e : q; break;
    case 'giro': o.r = -(1 - e) * 1.6; o.z = .4 + .6 * e; o.a = q; break; case 'rebote': o.z = a >= 1 ? 1 : 1 - Math.exp(-6 * a) * Math.cos(13 * a); o.a = q; break; case 'pop': o.z = a < 1 ? 1 - .35 * (1 - a) ** 2 * Math.cos(a * 9) : 1; o.a = Math.min(1, a * 4); break;
    case 'caer': { const n = 7.5625, d = 2.75; let v = a; v = v < 1 / d ? n * v * v : v < 2 / d ? n * (v -= 1.5 / d) * v + .75 : v < 2.5 / d ? n * (v -= 2.25 / d) * v + .9375 : n * (v -= 2.625 / d) * v + .984375; o.y = -(1 - v) * .6; o.a = q; break; }
    case 'voltear': o.sx = Math.cos((1 - e) * Math.PI / 2) || .001; break;
  } return o;
}
export function loop(kind, t) {
  const o = { x: 0, y: 0, z: 1, r: 0, a: 1, sx: 1 };
  switch (kind) { case 'latido': o.z = 1 + .07 * Math.max(0, Math.sin(t * 6.283)) ** 3; break; case 'balanceo': o.r = .08 * Math.sin(t * 3); break; case 'flotar': o.y = .012 * Math.sin(t * 2.4); break; case 'temblor': o.x = .004 * Math.sin(t * 71); o.y = .003 * Math.cos(t * 83); break; case 'parpadeo': o.a = Math.sin(t * 2.7) > .92 || Math.sin(t * 17 + Math.sin(t * 3)) > .97 ? .35 : 1; break; case 'girar': o.r = t * 1.2; break; } return o;
}

// ── Letras ───────────────────────────────────────────────────────────────
export const FONTS = { poppins: ['Poppins', 'Poppins', 700], bebas: ['Bebas', 'Bebas Neue', 400], anton: ['Anton', 'Anton', 400], archivo: ['Archivo', 'Archivo Black', 400], playfair: ['Playfair', 'Playfair Display', 700], playfairi: ['Playfair cursiva', 'Playfair Italic', 700], abril: ['Abril', 'Abril Fatface', 400], pacifico: ['Pacifico', 'Pacifico', 400], vibes: ['Caligrafía', 'Great Vibes', 400], caveat: ['A mano', 'Caveat', 700], marcador: ['Marcador', 'Permanent Marker', 400], vt: ['Digital', 'VT323', 400], monoton: ['Letrero', 'Monoton', 400], sistema: ['Sistema', 'Helvetica Neue", "Arial', 700] };
const FILE = { poppins: 'poppins', bebas: 'bebas-neue', anton: 'anton', archivo: 'archivo-black', playfair: 'playfair-display', playfairi: 'playfair-italic', abril: 'abril-fatface', pacifico: 'pacifico', vibes: 'great-vibes', caveat: 'caveat', marcador: 'permanent-marker', vt: 'vt323', monoton: 'monoton' }, ready = new Set(['sistema']), loading = new Map();
export const fontReady = k => ready.has(k) || !FILE[k];
export function loadFont(k) {
  if (fontReady(k)) return Promise.resolve(); if (loading.has(k)) return loading.get(k);
  const f = new FontFace(FONTS[k][1], `url(${new URL(`f/${FILE[k]}.woff2`, import.meta.url)})`, { weight: String(FONTS[k][2]) });
  const j = f.load().then(() => { document.fonts.add(f); ready.add(k); }).catch(() => { ready.add(k); }); loading.set(k, j); return j;
}
const tx = (name, font, size, o) => [name, { font, size, color: '#fff', in: 'aparecer', ...o }];
export const TEXTS = {
  limpio: tx('Limpio', 'poppins', .08, { shadow: 1 }), impacto: tx('Impacto', 'anton', .13, { shadow: 1, upper: 1, in: 'pop' }), contorno: tx('Contorno', 'archivo', .085, { stroke: '#000', in: 'subir' }), resaltado: tx('Resaltado', 'poppins', .066, { color: '#1a1320', box: '#ffdc54', in: 'pop' }), lujo: tx('Lujo', 'playfair', .075, { upper: 1, space: .1 }), retro: tx('Fecha digital', 'vt', .1, { color: '#ff9a3c', glow: '#ff6a00' }),
  editorial: tx('Editorial', 'playfairi', .11, { shadow: 1 }), titular: tx('Titular', 'bebas', .17, { upper: 1, space: .02 }), revista: tx('Revista', 'abril', .12, { color: '#fff4e6', shadow: 1 }), firma: tx('Firma', 'vibes', .15, { shadow: 1 }), nota: tx('Nota', 'caveat', .115, { shadow: 1 }), marcador: tx('Marcador', 'marcador', .1, { color: '#fff', stroke: '#1a1320', in: 'rebote' }), letrero: tx('Letrero neón', 'monoton', .1, { color: '#ffe3f1', glow: '#ff3f97', loop: 'parpadeo' }), azulneon: tx('Neón azul', 'poppins', .085, { color: '#e9f6ff', glow: '#2f8dff' }), dulce: tx('Dulce', 'pacifico', .1, { color: '#fff', stroke: '#e0618f', in: 'rebote' }), etiqueta: tx('Etiqueta', 'poppins', .055, { color: '#241536', box: '#fff', in: 'izq' }), cinta: tx('Cinta', 'archivo', .065, { box: '#6b3fc0', upper: 1, in: 'izq' }), subtitulo: tx('Subtítulo', 'poppins', .058, { stroke: '#000', hl: '#ffdc54', in: 'karaoke' }), atardecer: tx('Atardecer', 'archivo', .11, { grad: ['#ffe29a', '#ff7ea6'], shadow: 1, in: 'subir' }), cromo: tx('Cromo', 'anton', .13, { grad: ['#ffffff', '#8c93b5', '#f4f6ff'], stroke: '#2b2740', upper: 1, in: 'zoom' }),
};
export const styleOf = t => { const s = (TEXTS[t.tpl] || TEXTS.limpio)[1]; return { ...s, ...(t.st || {}) }; };

// ── Stickers ─────────────────────────────────────────────────────────────
const sello = (txt, bg, fg = '#fff', shape = 'pill') => (x, c) => { const F = shape === 'pill' ? 78 : 66; x.font = `400 ${F}px "Archivo Black"`; let f = F; while (x.measureText(txt).width > 330) x.font = `400 ${f -= 4}px "Archivo Black"`; const w = x.measureText(txt).width; x.fillStyle = c || bg; if (shape === 'pill') { rr(x, 200 - w / 2 - 34, 140, w + 68, 120, 60); x.fill(); } else { x.beginPath(); for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, r = i % 2 ? 176 : 196; x.lineTo(200 + Math.cos(a) * r, 200 + Math.sin(a) * r); } x.closePath(); x.fill(); } x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 200, 204); };
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
const path = (d, fill = '#fff', stroke, sw = 14) => (x, c) => { const p = new Path2D(d); x.lineJoin = x.lineCap = 'round'; if (fill) { x.fillStyle = fill === '#fff' ? c || fill : fill; x.fill(p); } if (stroke) { x.strokeStyle = !fill || stroke === '*' ? c || '#fff' : stroke; x.lineWidth = sw; x.stroke(p); } };
export const STICKERS = {
  nuevo: ['Nuevo', sello('NUEVO', '#6b3fc0')], oferta: ['Oferta', sello('OFERTA', '#e0486b', '#fff', 'sol')], disponible: ['Disponible', sello('DISPONIBLE', '#2f8f7f')], vendido: ['Vendido', sello('VENDIDO', '#1d1630')], envio: ['Envío gratis', sello('ENVÍO GRATIS', '#ffdc54', '#241536')], ultima: ['Última', sello('ÚLTIMA', '#ff8b4a', '#fff', 'sol')],
  corazon: ['Corazón', path('M200 345C70 250 50 190 50 145c0-50 38-85 82-85 30 0 55 16 68 42 13-26 38-42 68-42 44 0 82 35 82 85 0 45-20 105-150 200z', '#ff5c83', '#fff', 16)], estrella: ['Estrella', path('M200 45l46 98 107 14-78 74 20 106-95-52-95 52 20-106-78-74 107-14z', '#ffd45c', '#fff', 16)], brillo: ['Brillo', path('M200 40c10 110 50 150 160 160-110 10-150 50-160 160-10-110-50-150-160-160 110-10 150-50 160-160z')], flecha: ['Flecha', path('M60 130c90-60 190-40 225 95M285 225l-75-28M285 225l42-68', null, '*', 26)], circulo: ['Círculo a mano', path('M330 175C300 80 120 60 70 170s60 180 160 160 150-140 60-210', null, '*', 16)], subrayado: ['Subrayado', path('M40 190c110-22 220-24 320-10M80 232c90-14 170-14 240-6', null, '*', 20)], rayo: ['Rayo', path('M235 30L90 225h95l-25 145 150-205h-98z', '#ffd45c', '#241536', 14)], burbuja: ['Globo de texto', path('M70 80h260a30 30 0 0130 30v130a30 30 0 01-30 30H190l-70 70v-70H70a30 30 0 01-30-30V110a30 30 0 0130-30z')], luna: ['Luna', path('M250 50a155 155 0 10100 210A125 125 0 01250 50z', '#ffe7a8')], flor: ['Flor', (x, c) => { x.fillStyle = c || '#ff9fbd'; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; x.beginPath(); x.arc(200 + Math.cos(a) * 82, 200 + Math.sin(a) * 82, 66, 0, 7); x.fill(); } x.fillStyle = '#ffdc54'; x.beginPath(); x.arc(200, 200, 52, 0, 7); x.fill(); }],
  camara: ['Cámara', (x, c) => { x.fillStyle = c || '#d9d4e6'; rr(x, 50, 110, 300, 200, 26); x.fill(); x.fillStyle = '#b8b0cc'; rr(x, 85, 84, 80, 34, 10); x.fill(); x.fillStyle = '#3a3050'; x.beginPath(); x.arc(215, 212, 76, 0, 7); x.fill(); x.fillStyle = '#6f63a0'; x.beginPath(); x.arc(215, 212, 52, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(196, 192, 14, 0, 7); x.fill(); rr(x, 72, 134, 52, 26, 8); x.fill(); }],
  visor: ['Visor', (x, c) => { x.strokeStyle = c || '#fff'; x.lineWidth = 7; x.lineCap = 'round'; for (const [a, b, u, v] of [[30, 70, 1, 1], [370, 70, -1, 1], [30, 330, 1, -1], [370, 330, -1, -1]]) { x.beginPath(); x.moveTo(a + 50 * u, b); x.lineTo(a, b); x.lineTo(a, b + 50 * v); x.stroke(); } x.beginPath(); x.moveTo(185, 200); x.lineTo(215, 200); x.moveTo(200, 185); x.lineTo(200, 215); x.stroke(); x.fillStyle = '#ff4a4a'; x.beginPath(); x.arc(62, 104, 11, 0, 7); x.fill(); x.fillStyle = c || '#fff'; x.font = '400 38px VT323'; x.textBaseline = 'middle'; x.fillText('REC', 82, 105); }],
  cinta: ['Cinta adhesiva', (x, c) => { x.save(); x.translate(200, 200); x.rotate(-.08); x.globalAlpha = .82; x.fillStyle = c || '#f3e3b8'; x.beginPath(); x.moveTo(-150, -34); for (let i = 0; i <= 8; i++) x.lineTo(-150 + (i % 2) * 8, -34 + i * 8.5); x.lineTo(150, 34); for (let i = 8; i >= 0; i--) x.lineTo(150 - (i % 2) * 8, -34 + i * 8.5); x.closePath(); x.fill(); x.restore(); }],
};
export const stickerFonts = k => ['archivo', 'vt'];

// ── Velocidad ────────────────────────────────────────────────────────────
const RAMPS = { montaje: [1, 1.1, 3, 3, .45, .45, 3, 3, 1.1, 1], heroe: [2.6, 2.6, 2.2, .45, .4, .4, .45, 2.2, 2.6, 2.6], bala: [3.4, 3.4, 3.2, .3, .25, .3, 3.2, 3.4, 3.4], entrada: [3.6, 3.2, 2, 1, .7, .7, .7, .7], salida: [.7, .7, .7, .7, 1, 2, 3.2, 3.6], salto: [.6, .6, .6, 4, 4, .6, .6, .6] };
export const SPEEDS = { no: 'Sin curva', montaje: 'Montaje', heroe: 'Héroe', bala: 'Bala', entrada: 'Entrada rápida', salida: 'Salida rápida', salto: 'Salto' };
const maps = {}; function ramp(k) { return maps[k] ||= (() => { const s = RAMPS[k], n = 120, v = Array.from({ length: n + 1 }, (_, i) => { const x = i / n * (s.length - 1), j = Math.min(x | 0, s.length - 2), f = x - j, e = f * f * (3 - 2 * f); return s[j] + (s[j + 1] - s[j]) * e; }), g = [0]; for (let i = 0; i < n; i++) g.push(g[i] + (v[i] + v[i + 1]) / 2 / n); const T = g[n]; return { v: v.map(q => q / T), g: g.map(q => q / T), n }; })(); }
const read = (a, n, r) => { const x = clamp(r) * n, i = Math.min(x | 0, n - 1); return a[i] + (a[i + 1] - a[i]) * (x - i); };
/** Parte del clip que ya se vio cuando va por r (0 a 1) y velocidad en ese punto. */
export const seen = (k, r) => RAMPS[k] ? read(ramp(k).g, 120, r) : clamp(r); export const speedAt = (k, r) => RAMPS[k] ? read(ramp(k).v, 120, r) : 1;

// ── Sonidos ──────────────────────────────────────────────────────────────
const snd = (secs, f, rate = 44100) => { const n = secs * rate | 0, o = new Float32Array(n); let z = 987654321, lp = 0, bp = 0; const noise = () => { z ^= z << 13; z ^= z >>> 17; z ^= z << 5; return (z >>> 0) / 2147483648 - 1; }; const st = { noise, low: (v, k) => lp += (v - lp) * k, band: (v, f0, q) => { const w = 2 * Math.sin(Math.PI * Math.min(f0, 9000) / rate); lp += w * bp; const h = v - lp - q * bp; bp += w * h; return bp; } }; for (let i = 0; i < n; i++) o[i] = f(i / rate, st); let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) o[i] *= .85 / (m || 1) * Math.min(1, (n - i) / 400); return o; }, S2 = 2 * Math.PI, exp = Math.exp;
export const SOUNDS = {
  obturador: ['Obturador', () => snd(.28, (t, s) => s.noise() * (exp(-t * 220) + .8 * (t > .09 ? exp(-(t - .09) * 160) : 0)) + Math.sin(S2 * 2100 * t) * exp(-t * 180) * .3)], barrido: ['Barrido', () => snd(.55, (t, s) => s.band(s.noise(), 300 + 3800 * Math.sin(Math.PI * t / .55) ** 2, .5) * Math.sin(Math.PI * t / .55) ** 1.6)], golpe: ['Golpe grave', () => snd(1.1, t => Math.sin(S2 * (38 * t + 9 * (1 - exp(-t * 18)))) * exp(-t * 3.6))], pop: ['Pop', () => snd(.14, t => Math.sin(S2 * (380 * t + 2600 * t * t)) * exp(-t * 34))], clic: ['Clic', () => snd(.06, (t, s) => (s.noise() * .5 + Math.sin(S2 * 1500 * t)) * exp(-t * 190))], campana: ['Campana', () => snd(1.5, t => (Math.sin(S2 * 1046 * t) + .5 * Math.sin(S2 * 2093 * t) * exp(-t * 3) + .25 * Math.sin(S2 * 3140 * t) * exp(-t * 6)) * exp(-t * 3.2))],
  subida: ['Subida', () => snd(1.8, (t, s) => { const k = t / 1.8; return (s.band(s.noise(), 200 + 5200 * k * k, .4) * .7 + Math.sin(S2 * (160 * t + 170 * t * t)) * .25) * k ** 1.7; })], bip: ['Bip de cámara', () => snd(.32, t => Math.sin(S2 * 2350 * t) * (t < .07 || t > .13 && t < .2 ? 1 : 0))], magia: ['Magia', () => snd(1.3, t => [0, 1, 2, 3, 4, 5].reduce((a, i) => { const q = t - i * .07; return a + (q > 0 ? Math.sin(S2 * 1200 * 2 ** (i / 6) * q) * exp(-q * 6) : 0); }, 0))], estatica: ['Estática', () => snd(.6, (t, s) => s.noise() * (.5 + .5 * Math.sin(t * 90)) * (.6 + .4 * Math.sin(t * 17)))], rebobinar: ['Rebobinar', () => snd(.9, t => Math.sin(S2 * (500 * t + 900 * t * t) + 3 * Math.sin(S2 * 26 * t)) * (.6 + .4 * Math.sin(S2 * 19 * t)) * Math.sin(Math.PI * t / .9) ** .4)], latido: ['Latido', () => snd(.9, t => [0, .26].reduce((a, q) => a + (t > q ? Math.sin(S2 * (52 * (t - q))) * exp(-(t - q) * 13) : 0), 0))],
};
export const VOICES = { no: 'Normal', voz: 'Voz clara', radio: 'Radio', eco: 'Eco', grave: 'Graves', telefono: 'Teléfono' };
