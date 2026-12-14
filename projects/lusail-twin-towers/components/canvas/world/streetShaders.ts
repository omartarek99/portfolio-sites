export const streetVertex = `
varying vec3 wp;
void main(){
 wp=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`

const grain = `
float hash(vec2 p){
 vec3 p3=fract(p.xyx*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float line(float n,float width){
 float a=clamp(fwidth(n)*.54,.002,.46);
 return 1.-smoothstep(width-a,width+a,abs(n));
}
`

export const daylight = `
varying vec3 wp;
uniform float night;
uniform float drift;
${grain}
// The street and every window share the same sun and scattering gradient.
float cloud(vec2 p){
 float density=0., weight=.48;
 for(int i=0;i<5;i++){
    density+=weight*noise(p);
    p=mat2(1.64,-1.2,1.2,1.64)*p+vec2(8.81,3.52);
    weight*=.521;
 }
 return density;
}
void main(){
 vec3 d=normalize(wp-cameraPosition);
 float h=clamp(d.y,0.,1.);
 float sun=max(0.,dot(d,normalize(vec3(-.047,.709,.703))));
 float glow=pow(sun,6.);
 vec2 p=d.xz/(.13+h)*vec2(1.55,3.2)+vec2(4.7,-13.4);
 float mist=cloud(p+vec2(drift,.16*drift));
 vec3 zenith=mix(vec3(.067,.409,.62),vec3(.024,.19,.46),smoothstep(.21,.87,h));
 vec3 haze=vec3(.83,1.08,1.19)+vec3(.18,.125,.09)*glow;
 vec3 color=mix(zenith,haze,exp(-11.*h));
 color+=vec3(.025,.032,.025)*(mist-.46);
 color+=smoothstep(.61,.86,mist)*vec3(.43,.42,.37)*smoothstep(0.,.08,h);
 color+=vec3(1.,.974,.86)*(.41*glow+.83*pow(sun,75.)+5.*pow(sun,2000.));
 vec3 blue=mix(vec3(.056,.083,.17),vec3(.005,.013,.05),smoothstep(.0,.6,h));
 color=mix(color,blue*(.73+.27*mist),night);
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`

export const boulevard = `
varying vec3 wp;
uniform float night;
uniform vec2 origin;
uniform vec2 rotation;
${grain}
void main(){
 vec2 p=wp.xz;
 vec2 l=p-origin;
 vec2 v=vec2(dot(l,rotation),dot(l,vec2(-rotation.y,rotation.x)));
 float front=abs(p.y-48.);
 bool crossRoad=front<8.3;
 bool avenue=abs(v.x)<8.32 && p.y>48.;
 vec2 uv=crossRoad?vec2(p.y-48.,p.x):v;
 float dist=abs(uv.x);
 vec2 joints=p/1.18;
 vec2 tile=fract(joints+.5)-.5;
 float seam=max(line(tile.x,.012),line(tile.y,.012));
 float stone=hash(floor(joints+.5));
 vec3 color=vec3(.43,.386,.33)*(.8+.2*stone-.25*seam);
 float fine=hash(floor(p*123.));
 float streak=noise(vec2(uv.x*1.4,uv.y*.18));
 if(avenue||crossRoad){
   bool intersect=crossRoad ? abs(v.x)<10.9 : v.y<10.;
   float tracks=abs(fract((dist-.45)/3.62)-.5);
   vec3 asphalt=vec3(.084,.081,.082)*(.82+streak*.26);
   asphalt*=.88+.12*smoothstep(.06,.21,abs(tracks-.275));
   float repair=noise(vec2(uv.x*1.7,uv.y*.23));
   asphalt*=.94+.09*repair-.15*line(dist-3.88-.12*repair,.021);
   float drain=line(dist-8.09,.13)*line(fract(uv.y/12.)-.5,.048);
   asphalt=mix(asphalt,vec3(.022+.085*line(fract(uv.y*11.)-.5,.19)),drain);
   float paint=0.;
   if(!intersect){
      float division=line(dist-4.16,.078)*step(.54,fract(uv.y*.136));
      float rim=line(dist-7.79,.088);
      float zebra=0.;
      if(crossRoad){
        zebra=line(abs(p.x)-28.,1.72)*line(fract(p.y*.98)-.5,.26)*step(.53,dist)*step(dist,7.66);
        division*=smoothstep(1.7,2.1,abs(abs(p.x)-28.));
      }else{
        zebra=(1.-step(.52,fract(v.x*1.1)))*line(v.y-12.7,1.44)*step(.55,dist);
        zebra=max(zebra,line(v.y-15.5,.14)*step(.5,dist));
      }
      paint=max(max(rim,division),zebra);
      asphalt=mix(asphalt,vec3(.95,.58,.14),line(dist-.25,.066)*.76);
   }
   color=mix(asphalt,vec3(.77,.71,.58),paint*(.69+.21*fine));
   color+=vec3(.095,.084,.072)*streak*smoothstep(23.,147.,distance(cameraPosition,wp));
 }
 color*=.82+.18*noise(p*.37)+.14*(fine-.5);
 // Shadows of the two blocks and of the continuous podium.
 float foot=1.-smoothstep(24.6,29.2,p.y);
 float shade=foot*(1.-smoothstep(53.,57.,abs(p.x)));
 float longShade=(1.-smoothstep(11.,18.,abs(abs(p.x-p.y*.35)-28.)))*smoothstep(20.,34.,p.y);
 color*=mix(vec3(1.21,1.06,.96),vec3(.48,.565,.67),max(shade,longShade));
 color*=vec3(1.)-night*vec3(.91,.89,.83);
 color=mix(color,vec3(.54,.69,.78)*(1.-night*.87),smoothstep(145.,590.,distance(cameraPosition,wp)));
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`

export const neighbourhood = `
varying vec3 wp;
varying vec3 localNormal;
varying vec2 frontage;
varying float design;
uniform float night;
${grain}
void main(){
 vec3 N=normalize(localNormal);
 vec2 uv=frontage/vec2(mix(2.05,3.32,design),3.86);
 vec2 q=fract(uv);
 float key=hash(floor(uv)+design);
 float shade=max(.36,.72+dot(N,vec3(.47,.18,.41)));
 vec3 stone=mix(vec3(.62,.51,.38),vec3(.41,.46,.48),design);
 vec3 col=stone;
 float bay=0.;
 if(abs(N.y)<.8){
   bool shop=wp.y<3.86;
   float fin=shop?.028:design<.33?.14:design<.65?.062:.023;
   float sill=shop?.02:design<.65?.19:.055;
   bay=step(sill,q.y)*step(q.y,.906)*step(fin,min(q.x,1.-q.x));
   vec3 ray=reflect(normalize(wp-cameraPosition),N);
   float reflection=noise(vec2(atan(ray.x,ray.z)*13.,ray.y*3.));
   float sky=smoothstep(-.08,.24,ray.y+.11*reflection);
   vec3 glass=mix(vec3(.019,.044,.064),vec3(.18,.32,.41),sky);
   glass*=.67+.22*key+.38*reflection;
   glass=mix(glass,vec3(.36,.32,.25),step(.77,key)*step(1.-fract(key*11.)*.76,q.y)*.66);
   glass+=vec3(.39,.23,.11)*step(.83,key)*line(q.y-.79,.018);
   glass*=1.-.49*line(q.x-.5,.014);
   col=mix(stone,glass,bay);
   col*=1.-.24*line(q.x-fin,.048)-.29*smoothstep(.76,.94,q.y);
   if(design>.33) col=mix(col,vec3(.11,.125,.14),line(q.y-.955,.044));
   if(design>.65) col=mix(col,vec3(.079,.097,.12),line(q.x-.5,.022));
   col+=vec3(.136,.119,.095)*line(q.y-sill,.017);
   if(shop) col*=.53;
 }
 col*=shade*(1.-.88*night);
 col+=bay*vec3(.78,.41,.16)*step(.69,key)*night;
 float haze=smoothstep(50.,440.,distance(wp,cameraPosition));
 col=mix(col,vec3(.59,.79,.93)*(1.-.91*night),haze*.69);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
