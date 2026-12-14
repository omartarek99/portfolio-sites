// A low, warm key light on the front and cooler skylight on the west side.
// Both the enamel and the glazing use the same sun and ambient falloff.
const illumination = `
const vec3 sunDir=vec3(.507,.495,.705);
const vec3 gold=vec3(1.,.725,.452);
float sunOn(vec3 n) {
 return smoothstep(-.08,.83,dot(n,sunDir));
}
vec3 irradiance(vec3 n) {
 return vec3(.143,.203,.308)+sunOn(n)*gold*1.13;
}
float lightLevel(float y) {
 return (.60+.4*smoothstep(15.,99.,y))*(1.-.92*smoothstep(.16,1.,dusk));
}
`

export const bandVertex = `
#include <clipping_planes_pars_vertex>
varying vec3 point, face, paint;
void main(){
 vec4 p=modelMatrix*vec4(position,1.);
 point=p.xyz;
 face=mat3(modelMatrix)*normal;
 paint=color;
 vec4 mvPosition=viewMatrix*p;
 gl_Position=projectionMatrix*mvPosition;
 #include <clipping_planes_vertex>
}`

export const bandFragment = `
#include <clipping_planes_pars_fragment>
uniform float dusk;
varying vec3 point, face, paint;
${illumination}
void main(){
 #include <clipping_planes_fragment>
 vec3 n=normalize(face), view=normalize(cameraPosition-point);
 float upper=step(.3,n.y);
 float vertical=1.-smoothstep(.4,.96,abs(n.y));
 vec3 light=mix(mix(vec3(.31,.34,.38),vec3(1.,.93,.84),upper),irradiance(n),vertical);
 // Slightly lighter at glancing angles, with a narrow sun glint on the curve.
 float rim=pow(1.-abs(clamp(dot(n,view),-1.,1.)),4.);
 float shine=max(0.,dot(reflect(-view,n),sunDir));
 vec3 soffit=mix(paint,vec3(dot(paint,vec3(.25,.57,.18))),.41);
 vec3 col=mix(soffit,paint,max(vertical,upper))*light;
 col+=vertical*(vec3(.014,.022,.031)*rim+gold*(.052*pow(shine,9.)+.204*pow(shine,84.)));
 // Recessed hairline joints in the long lengths of powder-coated aluminium.
 float s=abs(n.z)>.7?point.x:point.z;
 float aa=clamp(fwidth(s)*.5,.005,.33);
 float joint=1.-smoothstep(.011-aa,.011+aa,abs(mod(s+1.5,3.)-1.5));
 col*=1.-joint*min(1.,.012/aa)*vertical*.45;
 // Panel seams and soft reflected daylight on the underside of deep slabs.
 vec2 joints=abs(fract(point.xz/1.5+.5)-.5);
 float width=clamp(fwidth(point.x/1.5)+fwidth(point.z/1.5),.005,.28);
 float seam=1.-smoothstep(.003-width,.003+width,min(joints.x,joints.y));
 col*=1.-seam*min(1.,.009/width)*.31*max(0.,-n.y);
 col+=vec3(.008,.011,.016)*max(0.,-n.y);
 col*=lightLevel(point.y);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`

export const upperLevels = `
${illumination}
vec3 wall(vec3 n, vec3 view, float row) {
 float u=panel.x, material=panel.y;
 float v=fract(row);
 float a=seed(vec2(floor(u)+origin,floor(row)));
 float b=seed(vec2(floor(u*.5),floor(row)+origin));
 float sun=sunOn(n);
 float level=lightLevel(point.y);
 float shade=.94-.5*smoothstep(.51,.79,v);
 float head=1.-smoothstep(.045,.10,v);
 vec3 daylight=irradiance(n)*level;
 if(material>2.5){
   // Thin perforated panels sit 29 cm proud of the windows. At a distance
   // resolve subpixel openings against dark glass instead of aliasing.
   vec2 st=vec2(u,point.y)/1.24;
   float cut=texture2D(screenMap,st).a;
   float reveal=texture2D(screenMap,st+vec2(.019,.028)).a;
   float rim=max(head,edge(row-.713,.012));
   float mask=max(rim,cut);
   if(max(mask,reveal)<.055) discard;
   float detail=seed(floor(st*2.));
   vec3 enamel=(vec3(.95,.916,.876)*daylight+vec3(.13,.144,.17)*level)*shade;
   vec3 gap=(vec3(.012,.018,.024)+.024*reveal)*level+gold*dusk*.06;
   float alpha=smoothstep(.088,.91,mask);
   return mix(gap,enamel*(.77+.3*detail),alpha);
 }
 if(material>1.5) return vec3(.315,.289,.264)*daylight*shade;
 if(material>.5) return vec3(.095,.081,.062)*daylight*shade;

 vec3 tangent=vec3(n.z,0.,-n.x);
 vec3 ray=reflect(-view,n);
 float fres=pow(max(0.,1.-abs(dot(n,view))),4.);
 // Mottled, slightly different reflections in adjacent panes of insulating glass.
 float yaw=atan(ray.x,-ray.z);
 vec2 sampleAt=vec2(fract(.541+yaw*.159155+.004*(a-.5)),
                    .514+asin(clamp(abs(ray.y),0.,1.))*.195+.009*(b-.5));
 vec3 sky=min(texture2D(skyMap,sampleAt).rgb,vec3(5.));
 vec3 env=sky*mix(vec3(.046,.067,.095),vec3(.095,.083,.074),sun);
 float neighbour=seed(vec2(floor(yaw*21.),34.));
 float town=1.-smoothstep(.065,.085,ray.y-neighbour*.18);
 env=mix(env,vec3(.026,.041,.064)*(.64+.68*neighbour),town);
 vec2 inside=vec2(fract(u*.5),v)-vec2(dot(view,tangent),view.y)*.33/max(.25,dot(n,view));
 float ceiling=smoothstep(.665,.705,inside.y);
 float blind=step(.61,b)*smoothstep(.23+.35*a,.25+.35*a,v);
 float lamp=step(.71-.31*dusk,b);
 float divider=edge(inside.x,.032);
 float strip=1.-smoothstep(.003,.019,abs(inside.y-.695));
 vec3 back=vec3(.015,.023,.031)*(.74+.3*b);
 back+=gold*(.026+.065*lamp)*sun*(.32+.68*a);
 back+=vec3(.124,.105,.084)*blind*(1.-.33*edge(row*24.,.15));
 back*=1.-.41*ceiling-.25*divider;
 vec3 pane=mix(back,env,.23+.33*fres+.13*a);
 float spec=pow(max(0.,dot(ray,sunDir)),24.);
 pane+=gold*(spec*.097+.028*sun)*(.51+.49*a);
 pane*=level;
 pane+=vec3(1.,.54,.236)*lamp*(.018+smoothstep(.29,1.,dusk)*.59)*(.37+.3*blind+.36*strip);
 pane*=shade*(1.-.53*head);
 pane*=1.-.68*edge(u-.038,.077);
 pane=mix(pane,vec3(.04,.039,.038)*daylight,max(edge(u,.027),edge(row-.131,.019)));
 return pane;
}`
