// Broad daylight on the front elevation with cooler light from the marina.
// Both the enamel and the glazing use the same sun and ambient falloff.
const illumination = `
const vec3 sunDir=vec3(-.047,.709,.703);
const vec3 gold=vec3(1.,.947,.862);
float sunOn(vec3 n) {
 return smoothstep(-.08,.83,dot(n,sunDir));
}
vec3 irradiance(vec3 n) {
 return vec3(.382,.445,.514)+sunOn(n)*gold*.73;
}
float lightLevel(float y) {
 return (.73+.27*smoothstep(12.,92.,y))*(1.-.92*dusk);
}
vec3 aerial(vec3 color) {
 float distanceToBuilding=length(cameraPosition-point);
 float veil=smoothstep(38.,680.,distanceToBuilding)*.086;
 return mix(color,vec3(.24,.42,.53)*(1.-.965*dusk),veil);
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
 // Small variations in the baked enamel and a brushed highlight across
 // each panel. Fade the grain as it approaches a pixel in screen space.
 vec2 fleck=floor(vec2(s,point.y)*vec2(28.,74.));
 float grain=fract(52.982*fract(dot(fleck,vec2(.06711,.00584))))-.5;
 float tint=fract(dot(floor(vec2(s/3.,point.y)),vec2(.38197,.75488)))-.5;
 col*=1.+vertical*(.055*tint+.085*grain*(1.-smoothstep(.006,.023,aa)));
 col+=gold*vertical*pow(shine,38.)*(.05+.04*tint);
 // Panel seams and soft reflected daylight on the underside of deep slabs.
 vec2 joints=abs(fract(point.xz/1.5+.5)-.5);
 float width=clamp(fwidth(point.x/1.5)+fwidth(point.z/1.5),.005,.28);
 float seam=1.-smoothstep(.003-width,.003+width,min(joints.x,joints.y));
 col*=1.-seam*min(1.,.009/width)*.31*max(0.,-n.y);
 col+=vec3(.008,.011,.016)*max(0.,-n.y);
 col*=lightLevel(point.y);
 gl_FragColor=vec4(aerial(col),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`

export const upperLevels = `
${illumination}
// Discard only in main. ANGLE's D3D11 compiler inlines a function with
// discard, which can leave its temporary variables unbound on Windows.
vec4 wall(vec3 n, vec3 view, float row) {
 float u=panel.x, material=panel.y;
 float v=fract(row);
 float a=seed(vec2(floor(u)+origin,floor(row)));
 float b=seed(vec2(floor(u*.5),floor(row)+origin));
 float sun=sunOn(n);
 float level=lightLevel(point.y);
 float shade=1.-.47*smoothstep(.54,.795,v);
 float head=1.-smoothstep(.045,.10,v);
 vec3 daylight=irradiance(n)*level;
 vec4 result=vec4(0.);
 if(material>2.5){
   // Thin perforated panels sit 29 cm proud of the windows. At a distance
   // resolve subpixel openings against dark glass instead of aliasing.
   vec2 st=vec2(u,point.y)/1.06;
   // Blend toward the area coverage of one tile when the perforations
   // are too small to sample. Preserve the metal edges on close passes.
   vec2 footprint=fwidth(st);
   float detailWeight=1.-smoothstep(.055,.22,max(footprint.x,footprint.y));
   float coverage=texture2D(screenMap,st,8.).a;
   float cut=mix(coverage,texture2D(screenMap,st).a,detailWeight);
   float reveal=mix(coverage,texture2D(screenMap,st+vec2(.019,.028)).a,detailWeight);
   float rim=max(head,edge(row-.713,.012));
   float mask=max(rim,cut);
   float detail=mix(.5,seed(floor(st*2.)),detailWeight);
   // Catch light on the lip of the cut metal. The offset sample also
   // casts a shadow on the opposite edge of the opening.
   float lip=cut-reveal;
   vec3 enamel=(vec3(.98,.99,.99)*daylight+vec3(.14,.16,.17)*level)*shade;
   enamel+=gold*max(0.,lip)*sun*.36*level;
   vec3 gap=(vec3(.037,.055,.068)+.033*reveal)*level+vec3(.09,.055,.022)*dusk;
   float alpha=mix(mask*.84,smoothstep(.205,1.,mask),detailWeight);
   result=vec4(mix(gap,enamel*(.57+.33*detail),alpha),max(mask,reveal));
 } else if(material>1.5) {
   result=vec4(vec3(.36,.39,.415)*daylight*shade,1.);
 } else if(material>.5) {
   result=vec4(vec3(.075,.091,.111)*daylight*shade,1.);
 } else {
   vec3 tangent=vec3(n.z,0.,-n.x);
   // Slight bow in each insulated unit bends the reflected skyline at
   // the seals. Keep the mullions and the view into the room straight.
   vec2 bow=vec2(fract(u),v)-.5;
   vec3 glassNormal=normalize(n+.032*(tangent*bow.x+vec3(0.,bow.y,0.))*(.55+a));
   vec3 ray=reflect(-view,glassNormal);
   float fres=pow(max(0.,1.-abs(dot(n,view))),4.);
   // Mottled, slightly different reflections in adjacent panes of insulating glass.
   float yaw=atan(ray.x,-ray.z);
   vec2 sampleAt=vec2(fract(.541+yaw*.159155+.004*(a-.5)),
                      .514+asin(clamp(abs(ray.y),0.,1.))*.195+.009*(b-.5));
   vec3 sky=min(3.*texture2D(skyMap,sampleAt).rgb,vec3(5.));
   vec3 env=mix(vec3(.055,.151,.193),min(sky,vec3(1.6))*vec3(.101,.192,.238),.53);
   float neighbour=seed(vec2(floor(yaw*21.),34.));
   float town=1.-smoothstep(.065,.085,ray.y-neighbour*.18);
   env=mix(env,vec3(.036,.079,.095)*(.61+.8*neighbour),town);
   float horizon=1.-smoothstep(.015,.18,abs(ray.y-.095));
   env+=vec3(.105,.135,.16)*horizon*(1.-town)*(.42+.58*b);
   vec2 inside=vec2(fract(u*.5),v)-vec2(dot(view,tangent),view.y)*.33/max(.25,dot(n,view));
   float ceiling=smoothstep(.665,.705,inside.y);
   float blind=step(.61,b)*smoothstep(.23+.35*a,.25+.35*a,v);
   float lamp=step(.71-.31*dusk,b);
   float divider=edge(inside.x,.032);
   float strip=1.-smoothstep(.003,.019,abs(inside.y-.695));
   vec3 back=vec3(.015,.023,.031)*(.74+.3*b);
   back+=vec3(.033,.053,.057)*(.28+.72*a)*sun;
   back+=vec3(.085,.113,.117)*blind*(1.-.33*edge(row*24.,.15));
   back*=1.-.41*ceiling-.25*divider;
   vec3 pane=mix(back,env,.38+.33*fres+.2*a);
   float spec=pow(max(0.,dot(ray,sunDir)),24.);
   pane+=gold*(spec*.089+.011*sun)*(.51+.49*a);
   pane*=level;
   pane+=vec3(1.,.54,.236)*lamp*(.038+dusk*.59)*(.37+.3*blind+.52*strip);
   pane*=shade*(1.-.53*head);
   pane*=1.-.68*edge(u-.038,.077);
   pane=mix(pane,vec3(.037,.049,.063)*daylight,max(edge(u,.021),edge(row-.136,.019)));
   pane=mix(pane,vec3(.26,.32,.34)*daylight,edge(row-.155,.009));
   pane+=vec3(.063,.094,.11)*daylight*edge(row-.56,.007);
   result=vec4(pane,1.);
 }
 return result;
}`
