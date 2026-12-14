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
uniform sampler2D environment;
uniform float night;
${grain}
// Sunlit tufts high above the HDR horizon. Sample a common horizontal
// cloud layer in world directions so the sky stays put while turning.
float cloud(vec2 p){
 float density=0., weight=.48;
 for(int i=0;i<7;i++){
    density+=weight*noise(p);
    p=mat2(1.64,-1.2,1.2,1.64)*p+vec2(8.81,3.52);
    weight*=.521;
 }
 return density;
}
void main(){
 vec3 d=normalize(wp-cameraPosition);
 float h=clamp(d.y,0.,1.);
 // Lift the scattered cloud bank into the upward-facing lens. Keep the
 // sun behind the west elevation rather than directly above the road.
 float u=fract(.05+atan(d.x,-d.z)*.159155);
 vec2 sampleAt=vec2(u,.511+asin(h)*.098+.17*pow(h,8.));
 vec3 hdr=texture2D(environment,sampleAt).rgb;
 vec3 color=pow(max(vec3(.001),hdr),vec3(1.19))*.284;
 color*=mix(vec3(1.46,1.07,.98),vec3(1.13,.9,1.01),smoothstep(.12,.74,h));
 float glow=pow(max(0.,dot(d,normalize(vec3(.386,.255,-1.)))),12.);
 vec2 p=d.xz/(.13+h)*4.5+vec2(4.7,-13.4);
 float amount=cloud(p);
 float edge=clamp(.5+2.7*(amount-noise(p+vec2(.17,-.14))),0.,1.);
 vec3 shade=mix(vec3(.39,.394,.45),vec3(1.48,1.19,.941),edge);
 color=mix(color,shade,smoothstep(.423,.628,amount)*.81*smoothstep(.12,.29,h));
 color+=vec3(.57,.296,.11)*glow;
 vec3 haze=mix(vec3(1.3,.8,.53),vec3(2.12,1.18,.51),glow);
 color=mix(haze,color,smoothstep(-.015,.17,h));
 vec3 blue=mix(vec3(.056,.083,.17),vec3(.005,.013,.05),smoothstep(.0,.6,h));
 color=mix(color,blue*(.68+.32*min(vec3(1.),hdr)),night);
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
   float paint=0.;
   if(!intersect){
      float division=line(dist-4.16,.078)*step(.54,fract(uv.y*.136));
      float rim=line(dist-7.79,.088);
      float zebra=0.;
      if(!crossRoad){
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
 color=mix(color,vec3(.73,.62,.58)*(1.-night*.87),smoothstep(145.,590.,distance(cameraPosition,wp)));
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`

export const neighbourhood = `
varying vec3 wp;
varying vec3 localNormal;
uniform float night;
${grain}
void main(){
 vec3 N=normalize(localNormal);
 float s=abs(N.x)>.7?wp.z:wp.x;
 vec2 uv=vec2(s/2.68,wp.y/3.68);
 vec2 q=fract(uv);
 float key=hash(floor(uv));
 float shade=max(.29,.74+dot(N,vec3(.46,.13,.38)));
 vec3 stone=vec3(.56,.48,.4)*(.86+.12*key);
 vec3 glass=mix(vec3(.031,.066,.088),vec3(.24,.315,.37),smoothstep(2.,65.,wp.y));
 vec3 col=stone;
 float bay=step(.17,q.y)*step(q.y,.86)*step(.105,q.x)*step(q.x,.9);
 if(abs(N.y)<.8){
   col=mix(stone,glass*(.83+.5*key),bay);
   col=mix(col,vec3(.13,.135,.15),line(q.x-.13,.017)*bay);
   col+=vec3(.19,.17,.13)*line(q.y-.154,.018);
   col*=1.-.18*line(q.x-.89,.067);
   col+=vec3(.66,.4,.16)*bay*step(.76,key)*(.17+.26*line(q.y-.72,.024));
   col=mix(col,stone*.32,line(fract(uv.y+.5)-.5,.041));
   col*=1.-.4*step(.8,q.y);
   col+=vec3(.035,.03,.02)*line(q.x-.5,.029);
   col=mix(col,stone*.58,line(fract(uv.y+.5)-.5,.044));
 }
 col*=shade*(1.-.88*night);
 col+=bay*vec3(.78,.41,.16)*step(.69,key)*night;
 float haze=smoothstep(34.,390.,distance(wp,cameraPosition));
 col=mix(col,vec3(.81,.72,.69)*(1.-.91*night),haze*.88);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
