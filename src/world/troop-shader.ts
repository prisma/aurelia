import { REST } from '../game/frames'
import { haze } from './common'

// The same indexed rig runs in three levels of detail. All animation uses the shared simulation clock.
// A fighter changes pose without any per-figure skeleton, animation mixer or CPU matrix palette.
export const troopVertex = `
attribute vec4 base;
attribute vec2 rig;
attribute vec4 placement;
attribute vec4 pose;
attribute vec4 gesture;
attribute float stride;
attribute vec3 cloth;
uniform float clock;
varying vec3 wp;
varying vec3 worldNormal;
varying vec3 dye;
varying vec4 pigment;
varying vec4 sampleInfo;
varying float occlusion;
mat2 turn(float a) {float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
void main() {
  vec3 p=position, n=normal;
  float now=clock-gesture.w;
  float part=rig.x,tile=rig.y;
  float seed=pose.x,walk=pose.y,fight=pose.z,horse=pose.w;
  // Signed guard pose. The salute and the combat brace are mutually exclusive.
  float brace=max(gesture.z,0.),salute=max(-gesture.z,0.);
  float pace=stride*(8.01+horse*2.12)+seed*1.41;
  float sway=sin(now*2.13+seed*15.);
  float cycle=now*4.08+seed*8.;
  float strikeWindow=1.-smoothstep(.01,.304,abs(gesture.x-.092-seed*.18));
  float recoil=1.-smoothstep(.02,.251,abs(gesture.y-.146-seed*.18));
  recoil*=.56+.44*cos(seed*33.8);
  float strike=max(strikeWindow*1.17,pow(max(0.,sin(cycle)),2.)*.71)*fight;
  float phase=sin(pace);
  float stance=fract(seed*37.27)-.5;
  float tilt=0.;
  float lift=horse*.818;
  bool swordArm=part==2.||part==11.||part>=17.;
  float human=part<5.|| (part>=10.&&part<15.)||swordArm?1.:0.;
  float height=p.y-lift;
  if(abs(part)==1.) {
    // Thigh swing, lifting the heel and flexing the knee on the return step.
    float support=smoothstep(-.17,.79,part*cos(pace))*walk;
    float heel=1.-smoothstep(.05,.56,p.y);
    tilt=phase*part*.442*walk+part*(.098*fight+(.083+stance*.17)*(1.-walk));
    float knee=support*.563;
    if(p.y<.51){
      p.yz=turn(-knee)*(p.yz-vec2(.51,.057))+vec2(.51,.057);
      n.yz=turn(-knee)*n.yz;
    }
    p.yz=turn(tilt)*(p.yz-vec2(.89,0.))+vec2(.89,0.);
    p.y+=heel*(support*.079-.87*(1.-cos(tilt))-.016);
    p.x+=heel*part*(.022+abs(stance)*.093);
  } else if(swordArm) {
    // Rotate each segment rigidly. The forearm starts at the moving elbow,
    // and the hand and blade rotate about the resulting wrist position.
    bool spear=part==11.||part==19.||part==20.||part==22.;
    vec2 shoulder=vec2(1.426+lift,.005);
    vec2 elbow=vec2(1.112+lift,.05);
    vec2 grip=vec2((spear?1.238:1.122)+lift,.327+.109*horse);
    float forward=clamp(strike*.89,0.,1.);
    float raise=salute*(1.82+.19*stance);
    float stepSwing=-phase*.114*walk+.032*sway;
    float upper=stepSwing+raise+forward*1.073+.071*fight;
    float lower=stepSwing+raise+(spear?-.345:.161)*forward+.128*fight;
    vec2 hinge=shoulder+turn(upper)*(elbow-shoulder);
    if(part==17.||part==19.) {
      tilt=upper;
      p.yz=shoulder+turn(upper)*(p.yz-shoulder);
    } else if(part==18.||part==20.) {
      tilt=lower;
      p.yz=hinge+turn(lower)*(p.yz-elbow);
    } else {
      vec2 wrist=hinge+turn(lower)*(grip-elbow);
      if(part>=21.){
        // Distant models use just one cylinder from shoulder to hand.
        p.yz+=smoothstep(.03,grip.y-.04,p.z)*(wrist-grip);
      } else {
        float attack=spear?fight*(1.06+.26*strike):1.18*strike-.235*fight*cos(cycle);
        tilt=stepSwing-attack+.135*salute+(spear?.161:.47)*stance+.076*sin(now*.92+seed*36.);
        p.yz=wrist+turn(tilt)*(p.yz-grip);
      }
    }
  } else if(part==3.) {
    float arm=smoothstep(.095,.365,distance(p.yz,vec2(1.42+lift,0.)));
    tilt=arm*(phase*.114*walk+.032*sway-.135*strike+.073*stance+.042*sin(now*.92+seed*36.));
    vec2 grip=vec2(1.122+lift,.327);
    p.y+=arm*(stance*.118-.027);
    p.x+=arm*(stance*.094+.028);
    p.yz=turn(tilt)*(p.yz-grip)+grip;
    p.y+=.066*fight+.094*brace+.079*salute;
    p.z+=.076*arm*strike+.048*brace-.091*recoil+.05*salute;
  } else if(part==4.) {
    float fall=clamp(1.48-height,0.,1.);
    p.z-=fall*(.09+.082*sin(now*4.+p.x*8.+seed*14.+height*5.)+.163*walk+horse*.52);
    p.x+=fall*.046*sway;
    p.y+=fall*.041*sin(now*3.2+p.x*6.+seed*12.);
  } else if(part>=5.&&part<=8.) {
    float stride=pace+((part==5.||part==8.)?0.:3.141593);
    float swing=smoothstep(.0,.8,cos(stride))*walk;
    float hoof=1.-smoothstep(.09,.79,p.y);
    tilt=sin(stride)*walk*.455;
    vec2 hip=vec2(1.24,part<7.?-.62:.52);
    p.yz=turn(tilt)*(p.yz-hip)+hip;
    p.y+=hoof*(.237*swing-1.216*(1.-cos(tilt)));
    p.z-=hoof*.23*swing;
  } else if(part==9.) {
    float tip=1.-smoothstep(.32,1.49,p.y);
    p.x+=tip*.184*sway;
    p.z-=tip*(.072*sway+walk*.239);
  } else if(part==10.) {
    float spring=smoothstep(1.874,2.086,height);
    p.z-=spring*(.032*sway+walk*.038);
    p.x+=spring*.018*sin(now*4.+seed*18.);
  } else if(part>=12. && part<=14.) {
    float draw=fight*(gesture.x>4. ? .46+.54*sin(now*1.698+seed*.63) :
      smoothstep(.24,2.8,gesture.x)*(1.-smoothstep(3.53,3.72,gesture.x)));
    float extend=part==13.?smoothstep(-.03,.229,p.z):part==14.?1.-smoothstep(.23,.394,p.z):0.;
    p.z-=extend*draw*.233;
    p.x-=extend*draw*.11;
    p.y+=draw*(.176+(p.z-.17)*.23);
    tilt=-.21*draw;
    p.yz=turn(tilt)*(p.yz-vec2(1.32,.3))+vec2(1.32,.3);
  } else if(part==16.) {
    tilt=.066*sway+.11*walk*phase;
    p.yz=turn(tilt)*(p.yz-vec2(2.202,.91))+vec2(2.202,.91);
  }
  n.yz=turn(tilt)*n.yz;
  float bob=abs(phase)*walk*(.055+horse*.057);
  p.y+=(.011*sway+bob-.079*strike*human)*smoothstep(.0,1.,p.y);
  p.z+=(strike*.214+.032*walk)*smoothstep(.24,1.56,height)*human;
  float twist=(.064*phase*walk+.21*strike-.044*sway)*(swordArm?1.:smoothstep(.89,1.39,height))*human;
  if((part==0.||part==10.)&&height>1.532)twist+=(.11*sway+.23*stance)*smoothstep(1.532,1.598,height);
  p.z-=recoil*human*.147*smoothstep(.53,1.71,height);
  p.y-=brace*.071*smoothstep(.12,.97,height);
  if(gesture.w>0.) {
    float age=gesture.w;
    float fall=smoothstep(.02,.54+seed*.29,age);
    float fold=smoothstep(.0,.34,age);
    float spin=fract(seed*121.43);
    float angle=fall*1.58 * (seed>.5?1.:-1.);
    p.y-=fold*.28*smoothstep(.26,.92,height);
    p.z-=fold*.21*smoothstep(1.,1.75,height);
    p.xz=turn(fold*(spin-.5)*1.84)*p.xz;
    p.xy=turn(angle)*p.xy;
    n.xy=turn(angle)*n.xy;
    p.y+=fall*(.169+horse*.211)-1.26*smoothstep(${REST - 6}.,${REST - 1}.,age);
    p.z-=fall*(.42+spin*.53);
    p.y=mix(p.y,p.y*.64+.015,fall);
  }
  p*=.95+.103*seed;
  p.x*=1.+stance*.116;
  mat2 yaw=turn(placement.w+twist);
  wp=placement.xyz+p;
  wp.xz=placement.xz+yaw*p.xz;
  worldNormal=vec3(n.x,n.y,n.z);
  worldNormal.xz=yaw*n.xz;
  pigment=base;
  dye=cloth;
  vec2 tc=mix(vec2(.014),vec2(.986),uv);
  if(tile>=0.) {
    float cell=tile;
    if(cell==6.)cell+=min(2.,floor(seed*3.));
    float rows=cell<6.?2.:3.;
    cell=cell<6.?cell:cell-6.;
    tc=(vec2(mod(cell,3.),rows-1.-floor(cell/3.))+tc)/vec2(3.,rows);
  }
  sampleInfo=vec4(tc,tile,seed);
  occlusion=(.63+.37*smoothstep(0.,1.32,p.y))*(.91+.179*seed)*(1.-.51*smoothstep(.47,2.8,gesture.w));
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`

export const troopFragment = `
uniform sampler2D armament;
uniform sampler2D materials;
varying vec3 wp;
varying vec3 worldNormal;
varying vec3 dye;
varying vec4 pigment;
varying vec4 sampleInfo;
varying float occlusion;
${haze}
void main(){
  float tile=floor(sampleInfo.z+.5),seed=sampleInfo.w;
  vec3 n=normalize(worldNormal)*(gl_FrontFacing?1.:-1.);
  vec3 base=pigment.rgb;
  float metal=pigment.w;
  if(tile>=0.){
    vec3 texel=tile<6.?texture2D(armament,sampleInfo.xy).rgb:texture2D(materials,sampleInfo.xy).rgb;
    if(tile<3. || tile==12. || tile==13.) {
      // Re-dye the crimson field of the scutum and cloak, leaving the gilt inlay intact.
      float red=smoothstep(.04,.34,(texel.r-texel.g*1.63)/(texel.r+.04));
      vec3 coat=dye*texel.r*1.53+texel.g*.23;
      texel=mix(texel,coat,red);
      if(tile<3.) metal+=.45*(1.-red);
    }
    if(tile==14.) {
      texel=mix(texel,vec3(.434,.256,.167),.464);
      texel*=mix(vec3(.296,.32,.372),vec3(1.44,1.57,1.51),seed);
    }
    base*=texel;
  } else if(tile< -1.5)base*=dye;
  vec3 sun=normalize(vec3(.43,.46,-.87)),view=normalize(cameraPosition-wp);
  float facing=dot(n,sun), up=max(0.,n.y);
  vec3 reflected=reflect(-view,n);
  float fill=max(0.,dot(n,normalize(vec3(-.44,.54,.77))));
  float sky=smoothstep(-.18,.71,reflected.y);
  float gloss=max(0.,dot(n,normalize(sun+view)));
  float fres=pow(1.-clamp(dot(n,view),0.,1.),3.);
  float edge=pow(max(0.,dot(sun,-view)),4.)*fres;
  vec3 light=vec3(.516,.496,.495)+vec3(.363,.369,.411)*fill+
    vec3(.224,.216,.233)*up+vec3(.795,.621,.391)*max(0.,facing);
  vec3 rgb=base*light;
  vec3 warm=vec3(1.,.806,.518);
  rgb+=warm*(edge*.556+pow(gloss,27.)*.106);
  vec3 alloy=mix(vec3(1.),min(base*1.36+.12,vec3(1.)),.62);
  rgb+=metal*alloy*(vec3(.27,.299,.343)*sky + warm*(pow(gloss,61.)*1.4+pow(gloss,11.)*.38+fres*.29));
  rgb+=metal*alloy*vec3(.36,.38,.425)*pow(max(0.,dot(reflected,normalize(vec3(-.64,.33,.68)))),26.);
  rgb*=occlusion;
  // Soft shoulder for the glints of polished armour.
  vec3 hot=max(vec3(0.),rgb-.76);
  rgb=min(rgb,vec3(.76))+hot/(1.+hot*3.32);
  gl_FragColor=vec4(haze(rgb,wp),1.);
}`
