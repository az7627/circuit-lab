import {meterDialState,meterRanges,meterScale} from './meters.js?v=2.12.1-beta.3';
import {customMeterOffset,feedbackLevel,lampAppearance,rangeSwitchHalfHeight,rangeSwitchTerminal} from './visuals.js?v=2.12.1-beta.3';
import {meterControlPart,meterPartComponent,meterPosts,meterRuntimeFields,meterSpecification,meterUnit} from './meter-design.js?v=2.12.1-beta.3';
import {faceGeometry,surfaceIndicators,surfaceItemArt,surfaceItemExtents} from './meter-face.js?v=2.12.1-beta.3';
import {componentTerminalIndices} from './terminals.js?v=2.12.1-beta.3';
import {componentTerminal} from './visuals.js?v=2.12.1-beta.3';
import {bellResponse} from './audio.js?v=2.6';
import {ledLevel} from './led.js';
import {definitions,rangeSwitchThrows,sourceFrequency} from './models.js?v=2.12.1-beta.3';
import {KETTLE_MODEL,kettleAppearance} from './thermal.js?v=2.12.1-beta.3';

// Terminal identities stay stable; student meters expose three physical binding posts.
const extents={battery:[-58,-32,58,32],acSource:[-58,-32,58,32],mains:[-58,-32,58,32],lamp:[-58,-56,58,29],householdLamp:[-58,-40,58,28],householdKettle:[-58,-50,58,30],householdHeater:[-58,-33,58,33],energyMeter:[-58,-43,58,43],socket:[-58,-54,58,43],ground:[-26,-38,26,21],resistor:[-58,-19,58,19],switch:[-58,-39,58,24],breaker:[-58,-29,58,29],spdt:[-58,-42,58,42],ammeter:[-58,-45,58,49],voltmeter:[-58,-45,58,49],rheostat:[-58,-58,58,31],motor:[-58,-33,58,37],bell:[-37,-36,37,58],heater:[-58,-28,58,28],capacitor:[-58,-29,58,29],led:[-58,-32,58,18],inductor:[-58,-25,58,25],fuse:[-58,-17,58,17]};

/** Routing uses actual solids rather than the selection rectangle's empty corners. */
export function physicalObstacleBoxes(c) {
  if(c.meterDesign?.face||c.surfaceItem||c.type==='rangeSwitch')return [physicalHitBounds(c)];
  const solids={battery:[[-47,-31,47,31]],acSource:[[-47,-31,47,31]],lamp:[[-26,-56,26,-3],[-47,-7,47,29]],resistor:[[-29,-19,29,19]],switch:[[-47,-39,47,24]],spdt:[[-47,-39,47,39]],ammeter:[[-47,-45,47,49]],voltmeter:[[-47,-45,47,49]],rheostat:[[-49,-39,51,31],[-3,-54,3,-35]],motor:[[-34,-33,34,37]],bell:[[-35,-36,35,49],[-17,43,-11,54],[11,43,17,54]],heater:[[-43,-26,43,26]],capacitor:[[-29,-27,29,27]],inductor:[[-40,-25,40,25]],fuse:[[-33,-16,33,16]],energyMeter:[[-43,-42,43,42]],socket:[[-40,-43,40,43]],householdLamp:[[-39,-37,39,17]],ground:[[-25,-23,25,21]],householdKettle:[[-50,-38,45,28]],householdHeater:[[-45,-32,45,32]]}[c.type]??[extents[c.type]];
  const leads=!['ammeter','voltmeter','rheostat','bell','spdt','socket','ground','energyMeter'].includes(c.type)?[[-54,-2,-40,2],[40,-2,54,2]]:c.type==='spdt'?[[-54,-2,-40,2],[40,-26,54,-22],[40,22,54,26]]:[];
  const r=c.angle*Math.PI/180;return [...solids,...leads].map(([left,top,right,bottom])=>{if(c.physicalFlip)[left,right]=[-right,-left];const points=[];for(const x of [left,right])for(const y of [top,bottom])points.push({x:c.x+x*Math.cos(r)-y*Math.sin(r),y:c.y+x*Math.sin(r)+y*Math.cos(r)});const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y));return {x,y,width:Math.max(...points.map(p=>p.x))-x,height:Math.max(...points.map(p=>p.y))-y};});
}
const lead=d=>`<path d="${d}" fill="none" stroke="#929da8" stroke-width="4"/><path d="${d}" fill="none" stroke="#dfe5e9" stroke-width="1.2"/>`;
const text=(c,x,y,value,size=8,color='#52606d')=>`<text x="${x}" y="${y}" transform="translate(${x} ${y}) ${c.physicalFlip?'scale(-1 1) ':''}rotate(${-(c.angle??0)}) translate(${-x} ${-y})" fill="${color}" stroke="none" text-anchor="middle" font-family="Arial,Microsoft YaHei,sans-serif" font-size="${size}">${value}</text>`;

export function mountedIndicatorArt(c,item,options={}){
  if(item.kind!=='indicator')return '';
  const part=c.meterDesign.parts.find(part=>part.id===item.target&&surfaceIndicators.has(part.type));
  if(!part)return '';
  const id=`${c.id}~face~${item.id}`,reading=options.internal?.[part.id];
  const indicator={...meterPartComponent(part),...meterRuntimeFields(c,part),id,x:0,y:0,angle:0};
  return physicalSymbol(indicator,{power:Math.abs(reading?.power??0),current:reading?.current,voltage:reading?.voltage,motion:options.motion,time:options.time})+
    (part.type==='motor'&&options.renderRotor?options.renderRotor(id,reading):'');
}

function meterFaceArt(c,options,layer){
  const {face}=c.meterDesign,{x,y,scale}=faceGeometry(face),posts=meterPosts(c.meterDesign);
  const items=[...face.items].sort((a,b)=>Number(b.kind==='case')-Number(a.kind==='case'));
  return `<g transform="scale(${scale}) translate(${-x} ${-y})">${items.map(item=>{
    const part=item.kind==='control'?meterControlPart(c,item.target,item.field):null,control=!!part;
    if((layer==='controls'&&!control)||(layer==='body'&&control))return '';
    const dial=item.kind==='dial'?meterDialState(c,item,options):null;
    return `<g transform="translate(${item.x} ${item.y}) rotate(${item.angle})">${surfaceItemArt(item,{
      ...options,...dial,post:posts.find(post=>post.id===item.target),part,indicatorMarkup:mountedIndicatorArt(c,item,options)
    })}</g>`;
  }).join('')}</g>`;
}

export function physicalMeterControls(c){return meterFaceArt(c,{interactive:true},'controls');}

export function physicalSymbol(c,{thumbnail=false,power=0,current=0,voltage=0,range=null,meterType=null,meterReading=null,motion=true,time=0,alternating=false,plugged=false,surfacePreview,detachControls=false,interactiveControls=true,coils,internal,renderRotor,uncalibrated=false,wiredPosts}={}) {
  if(c.surfaceItem)return surfaceItemArt(c.surfaceItem,surfacePreview);
  if(c.meterPost)return '<rect x="-17" y="-48" width="34" height="58" rx="7" fill="#3f4d60"/><circle cy="-38" r="7" fill="#c69e62" stroke="#253040"/>';
  if(c.meterPart==='movement')return `${lead('M-54 0h22M32 0h22')}<rect x="-36" y="-24" width="72" height="48" rx="8" fill="#405167"/><path d="M-20 6a21 21 0 0 1 40 0M0 10 10-6" fill="none" stroke="#eee6d7" stroke-width="2"/>${text(c,0,18,'G',10,'#eee6d7')}${text(c,-42,-10,'+',9)}${text(c,42,-10,'−',9)}`;
  if(c.meterDesign?.face){
    const type=meterType??c.type,fullScale=range??meterSpecification(c.meterDesign)?.range??1;
    const ratio=(meterReading??0)/fullScale;
    return meterFaceArt(c,{type,range:fullScale,ratio,coils,internal,renderRotor,motion,time,uncalibrated,wiredPosts,interactive:!thumbnail&&interactiveControls},detachControls?'body':'all');
  }
  const id=`physical-${c.id??c.type}`,metal=`url(#${id}-metal)`,base=`url(#${id}-base)`,copper=`url(#${id}-copper)`,level=thumbnail?0:feedbackLevel(Math.abs(power),2);
  const defs=`<defs><linearGradient id="${id}-metal" x2="0" y2="1"><stop stop-color="#edf2f5"/><stop offset=".45" stop-color="#aab6c0"/><stop offset=".7" stop-color="#e0e7ec"/><stop offset="1" stop-color="#8796a3"/></linearGradient><linearGradient id="${id}-base" x2="0" y2="1"><stop stop-color="#405167"/><stop offset="1" stop-color="#253345"/></linearGradient><linearGradient id="${id}-copper" x2="0" y2="1"><stop stop-color="#e9bb7d"/><stop offset=".5" stop-color="#b97a3b"/><stop offset=".7" stop-color="#e4a96a"/><stop offset="1" stop-color="#98612e"/></linearGradient></defs>`;
  let body='';
  if(c.type==='battery')body=`<g transform="scale(-1 1)"><rect x="-47" y="-31" width="94" height="62" rx="8" fill="${base}" stroke="#1f2d40"/><rect x="-40" y="-24" width="80" height="48" rx="5" fill="#172433"/><rect x="-35" y="-20" width="70" height="40" rx="5" fill="#ddd6c4"/><path d="M-35-15q0-5 5-5H8v40h-38q-5 0-5-5Z" fill="#c77b4e"/><path d="M8-20h21q6 0 6 6v28q0 6-6 6H8Z" fill="#e4dfd0"/><path d="M-33-15H31" stroke="#fff" opacity=".38" stroke-width="4"/><rect x="-40" y="-7" width="5" height="14" rx="1" fill="${metal}"/></g>${lead('M-47 0h-7M47 0h7')}${text(c,-22,5,'−',14)}${text(c,23,5,'+',14,'#fff8ee')}${text(c,0,28,`${c.value??6} V`,7,'#cbd5e1')}`;
  else if(c.type==='energyMeter'){
    const reading=thumbnail?'kWh':(c.energyKWh??0).toFixed(5);
    body=`${lead('M-54-22h13m82 0h13M-54 22h13m82 0h13')}<rect x="-43" y="-42" width="86" height="84" rx="8" fill="${base}" stroke="#233244"/><rect x="-32" y="-33" width="64" height="66" rx="5" fill="#e1e7e8" stroke="#a4b3bc"/><rect x="-27" y="-15" width="54" height="23" rx="3" fill="#344a43" stroke="#a8beb1"/>${text(c,0,1,reading,10,'#bde6c7')}${text(c,0,22,'kWh',8)}${text(c,-38,-19,'L',7,'#eea789')}${text(c,38,-19,'L',7,'#eea789')}${text(c,-38,25,'N',7,'#b9ddff')}${text(c,38,25,'N',7,'#b9ddff')}`;
  }else if(c.type==='socket'){
    const two=c.pluggedTwo?'<rect data-socket-plug="2" x="-21" y="-35" width="42" height="24" rx="7" fill="#3e5161" stroke="#202e3a"/>':'<path d="M-13-30v14m26-14v14" fill="none" stroke="#384753" stroke-width="6"/>';
    const three=c.pluggedThree?'<path data-socket-plug="3" d="M-10-9H10L21 11v15q0 6-6 6h-30q-6 0-6-6V11Z" fill="#3e5161" stroke="#202e3a"/>':'<path d="M0-6v11M-18 13l7 12M18 13l-7 12" fill="none" stroke="#384753" stroke-width="6"/>';
    body=`${lead('M-54 13h15m78 0h15M0-54v11')}<rect x="-40" y="-43" width="80" height="86" rx="10" fill="#d2d9dd" stroke="#8c9ba8"/><rect x="-34" y="-38" width="68" height="76" rx="8" fill="#f0f3f3" stroke="#bbc6cd"/>${text(c,12,-40,'PE',7,'#297056')}${text(c,-29,24,'N',8)}${text(c,29,24,'L',8)}${two}${three}`;
  }else if(c.type==='ground'){
    body=`${lead('M0-38v15')}<rect x="-25" y="-23" width="50" height="44" rx="7" fill="#466b60" stroke="#294b42"/><path d="M0-14V1M-14 1h28M-9 7H9m-4 6H-5" fill="none" stroke="#d4ede0" stroke-width="2.5"/>`;
  }else if(c.type==='mains'){
    body=`${lead('M-54 0h8M46 0h8')}<rect x="-46" y="-30" width="92" height="60" rx="7" fill="${base}" stroke="#243344"/><rect x="-29" y="-18" width="58" height="33" rx="4" fill="#172836" stroke="#64768b"/><path d="M-18 5c6 0 6-8 9-8s5 8 9 8 6 8 9 8 4-8 9-8" fill="none" stroke="#9de1c2" stroke-width="1.5"/>${text(c,0,-6,`${thumbnail?definitions.mains.value:c.value} V`,10,'#e7f5fa')}${text(c,0,24,`${sourceFrequency(c)} Hz`,8,'#d6dfe7')}<circle cx="-37" r="6" fill="#a9c4de"/><circle cx="37" r="6" fill="#cc8767"/>${text(c,-37,3,'N',8,'#142532')}${text(c,37,3,'L',8,'#292028')}`;
  }else if(c.type==='breaker'){
    const status=c.tripped?'TRIP':c.closed?'I':'O',color=c.tripped?'#e99b59':c.closed?'#81d2ad':'#95a0ae';
    body=`${lead('M-54 0h17M37 0h17')}<rect x="-38" y="-27" width="76" height="54" rx="5" fill="#d6dce0" stroke="#83919d"/><rect x="-29" y="-21" width="58" height="42" rx="4" fill="#eef1ef" stroke="#b1bcc4"/><circle cx="-33" r="4" fill="${metal}"/><circle cx="33" r="4" fill="${metal}"/><rect x="-13" y="-15" width="26" height="22" rx="4" fill="#233143"/><rect x="-9" y="${c.closed?-13:-6}" width="18" height="10" rx="2" fill="#586979"/><rect x="-12" y="11" width="24" height="8" rx="2" fill="${color}"/>${text(c,0,17,status,7,'#233143')}`;
  }else if(c.type==='householdLamp'){
    const brightness=thumbnail?0:feedbackLevel(power,25);
    body=`${plugged?'':lead('M-54 0h16M38 0h16')}<rect x="-38" y="-18" width="76" height="35" rx="8" fill="${base}" stroke="#1f2d40"/><path d="M-32-4c0-18 14-33 32-33S32-22 32-4v9h-64Z" fill="color-mix(in srgb, #e6eef0, #ffe6a2 ${brightness*100}%)" stroke="#9eaeb7"/><path d="M-22-11q3-17 18-20" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/><rect x="-39" y="1" width="78" height="14" rx="4" fill="${metal}"/>${brightness>.01?`<ellipse class="lamp-glow" cy="-15" rx="46" ry="29" fill="#ffd66c" opacity="${brightness*.28}"/>`:''}`;
  }else if(c.type==='householdKettle'){
    const thermal=kettleAppearance(c,power,thumbnail);
    const {minLiters,maxLiters,defaultLiters}=KETTLE_MODEL;
    const level=6+17*((c.waterLiters??defaultLiters)-minLiters)/(maxLiters-minLiters);
    const steam=thermal.steam>0?`<path class="kettle-steam ${motion?'kettle-steam-moving':''}" d="M-45-34c-8-5 7-9 0-17m8 14c-2-6 8-8 4-15" fill="none" stroke="var(--diagram-stroke,#8396a5)" stroke-width="2.4" opacity="${.35+.5*thermal.steam}"/>`:'';
    body=`<g data-kettle-state="${thermal.state}">${plugged?'':lead('M-54 0h21M33 0h21M0-50v13')}${steam}<path d="M-25-17q-17-2-24-12l13 28 11 5" fill="${metal}" stroke="#768791"/><path d="M24-29h9c17 0 17 21 3 24h-8" fill="none" stroke="#394858" stroke-width="7"/><path d="M-23-26q-8 20-8 41 0 9 31 9 31 0 31-9 0-21-8-41Z" fill="${metal}" stroke="#768791"/><ellipse cy="-27" rx="24" ry="6" fill="#475767" stroke="#263747"/><rect x="-9" y="-37" width="18" height="7" rx="3" fill="#394858"/><path d="M-17-16q-5 15-5 25" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/><rect x="-10" y="-13" width="20" height="25" rx="3" fill="#344b5c"/><rect class="kettle-water" x="-8" y="${11-level}" width="16" height="${level}" rx="2" fill="color-mix(in srgb,#68bbda,#ffc078 ${thermal.warmth*100}%)"/><path d="M5-8h4M5-2h4M5 4h4" stroke="#dbe9eb" stroke-opacity=".7"/><rect x="-33" y="16" width="66" height="11" rx="4" fill="#3c4b5c"/>${thermal.heating?'<circle cx="17" cy="21.5" r="8" fill="#ff5939" opacity=".33"/>':''}<circle class="kettle-indicator" cx="17" cy="21.5" r="4" fill="${thermal.heating?'#ff4734':'#6d7b87'}"/>${!thumbnail?text(c,-9,24,`${thermal.temperature.toFixed(1)}°C`,8,'#f4f7f8'):''}</g>`;
  }else if(c.type==='householdHeater'){
    const warmth=thumbnail?0:feedbackLevel(power,500);
    body=`${plugged?'':lead('M-54 0h9M45 0h9')}<rect x="-45" y="-32" width="90" height="64" rx="8" fill="${base}" stroke="#263544"/><rect x="-39" y="-25" width="78" height="47" rx="4" fill="#202d38"/><path d="M-29 12v-25h14v25H0v-25h15v25h14v-25" fill="none" stroke="color-mix(in srgb,#788695,#ff6843 ${warmth*100}%)" stroke-width="${3+2*warmth}"/><path d="M-35-17h70m-70 8h70m-70 8h70m-70 8h70m-70 8h70" fill="none" stroke="#8b9aa8" opacity=".6"/><circle cx="28" cy="27" r="2.5" fill="${warmth>.01?'#ff6746':'#75818c'}"/>`;
  }else if(c.type==='acSource'){
    body=`${lead('M-47 0h-7M47 0h7')}<rect x="-47" y="-31" width="94" height="62" rx="8" fill="${base}" stroke="#1f2d40"/><rect x="-30" y="-23" width="60" height="32" rx="4" fill="#152330" stroke="#64788c"/><path d="M-23-7h46m-23-11V4" stroke="#4a6277"/><path d="M-22-7c7 0 7-13 11-13s5 13 11 13 7 13 11 13 4-13 11-13" fill="none" stroke="#94e2bd" stroke-width="2"/><circle cx="-36" cy="0" r="4" fill="#94a5b8"/><circle cx="36" cy="0" r="4" fill="#94a5b8"/>${text(c,0,23,thumbnail?'AC':`${c.frequency} Hz`,9,'#d6dfe7')}`;
  }
  else if(c.type==='lamp'){
    const light=lampAppearance(thumbnail?0:Math.abs(power)),v=light.level**.65,glass=`rgb(${Math.round(233+22*v)},${Math.round(242-17*v)},${Math.round(246-126*v)})`;
    body=`${v>.001?`<ellipse class="lamp-glow" cx="0" cy="-18" rx="${38+15*v}" ry="${40+15*v}" fill="url(#lampGlow)" opacity="${light.opacity*1.2}"/><ellipse cx="0" cy="-22" rx="24" ry="26" fill="#ffe5a0" opacity="${v*.45}"/>`:''}<rect x="-46" y="1" width="92" height="26" rx="7" fill="#e6b96d" stroke="#b28b50"/><path d="M-40 6h80" stroke="#f9dfaa" stroke-width="2"/><ellipse cy="3" rx="19" ry="10" fill="#838a91"/><path d="M-14-1v11q14 9 28 0V-1" fill="${metal}" stroke="#7f8993"/><path d="M-14 2h28m-28 5h28" stroke="#788590" stroke-width="1.5"/><path class="physical-lamp-glass" d="M-13-5c0-7-11-13-11-25a24 24 0 0 1 48 0C24-18 13-12 13-5Z" fill="color-mix(in srgb, var(--physical-glass, #e9f2f6), ${glass} ${v*100}%)" stroke="color-mix(in srgb, var(--diagram-stroke, #8c78ac), ${light.ring} ${v*100}%)" stroke-width="1.5"/><path d="M-8-7v-13m16 13v-13" fill="none" stroke="#8a9294" stroke-width="1.2"/>${v>.001?`<path d="m-8-20 4-5 4 7 4-7 4 5" fill="none" stroke="#ffcf67" stroke-width="${2+5*v}" opacity="${v*.65}"/>`:''}<path class="physical-lamp-filament" d="m-8-20 4-5 4 7 4-7 4 5" fill="none" stroke="${v>.05?'#fff4be':'#7e8a94'}" stroke-width="${1.3+v}"/><path d="M-14-34q-5 5-4 10" fill="none" stroke="#fff" stroke-opacity="${.9-.3*v}" stroke-width="3" stroke-linecap="round"/>${lead('M-54 0h12M42 0h12')}`;
  }
  else if(c.type==='resistor')body=`${lead('M-54 0h28M28 0h26')}<path d="M-28-11q0-7 8-7h8l5 3H7l5-3h8q8 0 8 7v22q0 7-8 7h-8l-5-3H-7l-5 3h-8q-8 0-8-7Z" fill="#dfca9b" stroke="#ad956a"/><path d="M-17-16v32" stroke="#8c5937" stroke-width="6"/><path d="M-5-15v30" stroke="#292c36" stroke-width="6"/><path d="M7-15v30" stroke="#c77c3f" stroke-width="6"/><path d="M21-15v30" stroke="#d3ae4f" stroke-width="4"/><path d="M-24-12h48" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>`;
  else if(c.type==='rangeSwitch'){
    const height=rangeSwitchHalfHeight(c.throws)*2,y=rangeSwitchTerminal(c.throws,c.position).y;
    const contacts=Array.from({length:c.throws},(_,index)=>{
      const port=index+1,{y}=rangeSwitchTerminal(c.throws,port);
      return lead(`M33 ${y}H54`)+`<circle cx="31" cy="${y}" r="4" fill="${copper}"/>`+text(c,17,y+3,port,9,'#251e1a');
    }).join('');
    body=`<rect x="-47" y="${-height/2}" width="94" height="${height}" rx="9" fill="#a36b45" stroke="#704b36"/><rect x="-41" y="${-height/2+5}" width="81" height="${height-10}" rx="6" fill="#d2a072"/>${lead('M-54 0h27')}${contacts}<path d="M-25 0 31 ${y}" stroke="#77582d" stroke-width="7"/><path d="M-25 0 31 ${y}" stroke="#f1d99b" stroke-width="2"/><circle cx="-25" r="5" fill="${metal}"/>${text(c,-35,15,'C',9,'#251e1a')}`;
  }else if(c.type==='switch'||c.type==='spdt'){
    const spdt=c.type==='spdt',target=spdt?(c.position===2?24:-24):(c.closed?0:-29);
    body=`<rect x="-47" y="${spdt?-39:-22}" width="94" height="${spdt?78:44}" rx="6" fill="#b67c4f" stroke="#8e603f"/><rect x="-42" y="${spdt?-34:-17}" width="84" height="${spdt?68:34}" rx="3" fill="#d2a072"/><path d="M-39 ${spdt?-28:-12}h78" stroke="#e5bc94" stroke-width="2"/>${lead(spdt?'M-54 0h28M26-24h28M26 24h28':'M-54 0h28M26 0h28')}<rect x="-31" y="-8" width="14" height="16" rx="2" fill="${copper}"/><rect x="19" y="${spdt?-31:-7}" width="14" height="14" rx="2" fill="${copper}"/>${spdt?`<rect x="19" y="17" width="14" height="14" rx="2" fill="${copper}"/>`:''}<path d="M-24 0 26 ${target}" stroke="#806333" stroke-width="7" stroke-linecap="round"/><path d="M-24-2 26 ${target-2}" stroke="#e8d499" stroke-width="3" stroke-linecap="round"/><circle cx="-24" r="5" fill="${metal}"/><rect x="7" y="${target-6}" width="22" height="12" rx="4" fill="#4a535b" transform="rotate(${spdt?(c.position===2?26:-26):c.closed?0:-30} 18 ${target})"/>${spdt?text(c,-36,17,'C',8)+text(c,39,-15,'1',8)+text(c,39,34,'2',8):''}`;
  }else if(c.type==='ammeter'||c.type==='voltmeter'){
    const custom=c.meterDesign,appearance=custom?.appearance,amp=(meterType??c.type)==='ammeter',ranges=meterRanges(c.type);
    const fullScale=range??(custom?meterSpecification(custom)?.range:null)??ranges[1],value=meterReading??(amp?current:voltage),scale=meterScale(value,fullScale,alternating),angle=scale.angle;
    const divisions=appearance?.divisions??30,majorEvery=divisions/(divisions===30?3:5);
    const ticks=Array.from({length:divisions+1},(_,i)=>{const a=(-60+120*i/divisions)*Math.PI/180,major=i%majorEvery===0,r=31,inner=major?26:28,value=fullScale*i/divisions;return `<path d="M${Math.sin(a)*r} ${5-Math.cos(a)*r}L${Math.sin(a)*inner} ${5-Math.cos(a)*inner}" stroke="#697885" stroke-width="${major?1.2:.7}"/>`+(major?text(c,Math.sin(a)*21,8-Math.cos(a)*21,Number(custom?value.toPrecision(2):value.toFixed(2)),divisions===30?6:5):'');}).join('');
    const safe=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const posts=custom?meterPosts(custom).map(({label},index)=>({x:customMeterOffset(c,index,'physical').x,label:label.slice(0,meterPosts(custom).length>3?3:7),common:index===1})):
      [{x:-32,label:'−',common:true},{x:0,label:'+'+ranges[0]},{x:32,label:'+'+ranges[1]}];
    const jack=posts.map(({x,label,common})=>`${text(c,x,23,safe(label),posts.length>3?6:7,'#f1f5f9')}<circle cx="${x}" cy="34" r="${posts.length>4?5:7}" fill="${common?'#253040':'#c96357'}" stroke="${common?'#151e2b':'#9e4842'}"/>`).join('');
    const dial=appearance?.label?safe(`${appearance.label} ${meterUnit(meterType??c.type)}`):amp?'A':'V';
    body=`<rect x="-45" y="-43" width="90" height="90" rx="10" fill="${appearance?.color??base}" stroke="#263549"/><rect x="-38" y="-36" width="76" height="49" rx="6" fill="#f6f2e8" stroke="#b5bec6"/><path d="M-26.847-10.5A31 31 0 0 1 26.847-10.5" fill="none" stroke="#88939e" stroke-width="1.1"/>${ticks}${text(c,0,-4,dial,appearance?.label?6:11)}<path class="meter-needle" data-reading="${value}" data-range="${fullScale}" data-angle="${angle}" d="M0 5V-24" transform="rotate(${angle} 0 5)" stroke="${scale.overload?'#d3463d':'#c65f51'}" stroke-width="1.5"/><circle cy="5" r="3" fill="#526371"/>${jack}${scale.overload?text(c,0,-48,'超量程',7,'#bf5146'):''}`;
  }else if(c.type==='rheostat'){
    const slider=-29+58*(c.slider??1);
    body=`<rect x="-46" y="17" width="95" height="12" rx="4" fill="#7c6758"/><path d="M-37-9v30m73-30v30" stroke="#b5c0c8" stroke-width="8"/><rect x="-38" y="-12" width="77" height="27" rx="7" fill="#c3bdac" stroke="#999080"/>${Array.from({length:23},(_,i)=>`<path d="M${-33+i*3}-11v25" stroke="#8e7460" stroke-width="1.3"/>`).join('')}<path d="M-41-29h84" stroke="#8e9ca9" stroke-width="5"/><path d="M-41-31h84" stroke="#e2e8ed" stroke-width="1.5"/><rect x="${slider-7}" y="-36" width="14" height="14" rx="3" fill="#3d515e" stroke="#233947"/><path d="M${slider}-24v13" stroke="#d6ad6f" stroke-width="4"/>${lead(`M-54 18h15V6M54 18H39V6M0-54v10H${slider}v10`)}${text(c,-50,6,'A',10,'var(--physical-name)')}${text(c,50,6,'B',10,'var(--physical-name)')}${text(c,12,-44,'P',10,'var(--physical-name)')}`;
  }else if(c.type==='motor')body=`${lead('M-54 0h24M30 0h24')}<path d="M-25 17-33 34h66l-8-17" fill="#64818c" stroke="#48636e"/><rect x="-29" y="-28" width="58" height="55" rx="13" fill="${metal}" stroke="#7c909c"/><circle r="24" fill="#c9d6dd" stroke="#6d8593" stroke-width="2"/><circle r="18" fill="#90a7b4" stroke="#738d9d"/><circle r="4" fill="#dfe7ec"/>`;
  else if(c.type==='bell')body=`<rect x="-33" y="-32" width="66" height="81" rx="7" fill="#b7845e" stroke="#8c6549"/><rect x="-27" y="10" width="23" height="25" rx="4" fill="#4e5e69"/><path d="M-24 15h17m-17 5h17m-17 5h17m-17 5h17" stroke="#ba8552" stroke-width="2"/><path d="M-1 33h22V-1" fill="none" stroke="#74818b" stroke-width="3"/><circle class="physical-bell-hammer" cx="21" cy="-4" r="5" fill="#74818b"/><circle class="physical-bell-dome" cy="-9" r="25" fill="${metal}" stroke="#7a8a97" stroke-width="1.5"/><path d="M-17-20q15-15 31 1" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="2"/>${lead('M-14 43v11M14 43v11')}`;
  else if(c.type==='heater')body=`${lead('M-54 0h12M42 0h12')}<rect x="-42" y="-25" width="84" height="50" rx="7" fill="#e5ddd0" stroke="#b5ada1"/><rect x="-34" y="-17" width="68" height="34" rx="4" fill="#c7bca9"/>${level>.001?`<rect x="-32" y="-15" width="64" height="30" rx="5" fill="#f28c52" opacity="${level*.5}"/>`:''}<path d="M-39 0h9l5-12 10 24 10-24 10 24 10-24 10 24 5-12h9" fill="none" stroke="${level>.01?`rgb(${Math.round(139+110*level)},${Math.round(126-42*level)},${Math.round(111-66*level)})`:'#8b7e6f'}" stroke-width="3.3" stroke-linejoin="round"/>`;
  else if(c.type==='capacitor')body=`${lead('M-54 0h29M25 0h29')}<rect x="-27" y="-25" width="54" height="50" rx="8" fill="#55748f" stroke="#365670"/><ellipse cx="-23" rx="6" ry="25" fill="#809bad" stroke="#456b82"/><path d="M-14-23v46" stroke="#c2d3dd" stroke-width="8"/><path d="M-19-17v7m-3-3h6m-3 13v7m-3-3h6" stroke="#42647b" stroke-width="1.2"/><path d="M-3-20h22" stroke="#97afc0" stroke-opacity=".6" stroke-width="3"/>${text(c,9,4,`${c.value??100}`,9,'#e4eef3')}${text(c,9,16,'μF',7,'#d0dfe9')}`;
  else if(c.type==='inductor')body=`${lead('M-54 0h24M30 0h24')}<rect x="-37" y="-22" width="74" height="44" rx="6" fill="#66717b" stroke="#465460"/><rect x="-30" y="-24" width="60" height="48" rx="6" fill="${copper}"/>${Array.from({length:15},(_,i)=>`<path d="M${-26+i*3.7}-22v44" stroke="#895b35" stroke-width="1.3"/>`).join('')}<path d="M-27-17h54" stroke="#f5cf8f" stroke-opacity=".65" stroke-width="2"/><rect x="-39" y="-24" width="10" height="48" rx="3" fill="${metal}"/><rect x="29" y="-24" width="10" height="48" rx="3" fill="${metal}"/>`;
  else if(c.type==='fuse')body=`${lead('M-54 0h24M24 0h30')}<rect x="-30" y="-14" width="60" height="28" rx="5" fill="${c.blown?'#e4dbd8':'#e7f1f4'}" fill-opacity=".7" stroke="#a6bbc6"/><path d="M-22 0h${c.blown?'12m20 0h12':'44'}" stroke="${c.blown?'#78716c':'#b39360'}" stroke-width="1.8"/>${c.blown?'<path d="m-5-6 10 12m-10 0L5-6" stroke="#b65d50" stroke-width="1.5"/>':''}<rect x="-32" y="-15" width="13" height="30" rx="3" fill="${metal}" stroke="#8799a6"/><rect x="19" y="-15" width="13" height="30" rx="3" fill="${metal}" stroke="#8799a6"/><path d="M-17-9h34" stroke="#fff" stroke-width="2" opacity=".8"/>`;
  if(c.type==='bell'){
    const response=bellResponse(Math.abs(power));body=body.replace('<circle class="physical-bell-hammer" cx="21" cy="-4" r="5" fill="#74818b"/>','');
    body+=`<g class="physical-bell-hammer ${!thumbnail&&motion&&level>.001?'bell-vibrating':''}" style="--bell-period:${response.period}s;--bell-amplitude:${response.amplitude}px;animation-delay:-${time%response.period}s"><path d="M17 33h13V12" fill="none" stroke="#657580" stroke-width="3"/><circle cx="30" cy="10" r="4" fill="#5b6f7d"/></g>`;
  }
  if(c.type==='led'){
    const brightness=thumbnail?0:ledLevel(current);
    body=`${lead('M-54 0h32M22 0h32')}<path d="M-22 0h44" stroke="#647582" stroke-width="3"/><path class="physical-led-body" d="M-18 12V-9a18 18 0 0 1 36 0v21Z" fill="rgb(${Math.round(170+85*brightness)},${Math.round(90+45*brightness)},${Math.round(88+23*brightness)})" stroke="#a45049"/><path d="M-22 12h44v5h-44Z" fill="#c88f88" stroke="#a45049"/><path d="M-11-10q0-8 9-9" fill="none" stroke="#fff" stroke-width="3" opacity=".6"/>${brightness?`<circle class="led-glow" cy="-6" r="${20+22*brightness}" fill="#ff4938" opacity="${brightness*.45}"/>`:''}${text(c,-36,-8,'+',10)}${text(c,35,-8,'−',10)}`;
  }
  return `${defs}<g class="physical-part ${c.type==='bell'&&level>.001?'is-powered':''}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1">${body}</g>`;
}

export function physicalHitBounds(c) {
  const height=c.type==='rangeSwitch'?rangeSwitchHalfHeight(c.throws):0;
  const bounds=c.surfaceItem?surfaceItemExtents(c.surfaceItem):c.meterDesign?.face?faceGeometry(c.meterDesign.face).extents:
    height?[-58,-height,58,height]:extents[c.type]??[-58,-35,58,35];
  const [left,top,right,bottom]=bounds,angle=(c.angle??0)*Math.PI/180,points=[];
  for(const x of [left,right])for(const y of [top,bottom])points.push({x:c.x+x*Math.cos(angle)-y*Math.sin(angle),y:c.y+x*Math.sin(angle)+y*Math.cos(angle)});
  const x=Math.min(...points.map(p=>p.x))-3,y=Math.min(...points.map(p=>p.y))-3;
  return {x,y,width:Math.max(...points.map(p=>p.x))+3-x,height:Math.max(...points.map(p=>p.y))+3-y};
}
export function physicalLabelOffset(c){const box=physicalHitBounds(c);return {x:0,y:['ammeter','voltmeter'].includes(c.type)?box.y-c.y-12:box.y+box.height-c.y+15};}
export function physicalBounds(c){const box=physicalHitBounds(c),label=physicalLabelOffset(c),points=componentTerminalIndices(c).map(i=>componentTerminal(c,i,'physical')),left=Math.min(box.x,...points.map(p=>p.x),c.x-44)-8,top=Math.min(box.y,...points.map(p=>p.y),c.y+label.y-14)-8;return {x:left,y:top,width:Math.max(box.x+box.width,...points.map(p=>p.x),c.x+44)+8-left,height:Math.max(box.y+box.height,...points.map(p=>p.y),c.y+label.y+21)+8-top};}
export function physicalThumbnail(type,scope='library',meterDesign){const half=rangeSwitchHalfHeight(rangeSwitchThrows.default),e=meterDesign?.face?faceGeometry(meterDesign.face).extents:type==='rangeSwitch'?[-58,-half,58,half]:extents[type],view=`${e[0]-5} ${e[1]-5} ${e[2]-e[0]+10} ${e[3]-e[1]+10}`;return `<svg viewBox="${view}" aria-hidden="true">${physicalSymbol({id:`${scope}-${meterDesign?.id??type}`,type,value:20,angle:0,closed:false,position:1,throws:type==='rangeSwitch'?rangeSwitchThrows.default:undefined,meterDesign},{thumbnail:true})}</svg>`;}
