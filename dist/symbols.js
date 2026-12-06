import {customMeterOffset,lampAppearance,heaterAppearance,meterSymbolLayout,rangeSwitchHalfHeight,rangeSwitchTerminal,schematicTerminalOffset,terminalDrawingOffset} from './visuals.js?v=2.12.1-beta.2';
import {rangeSwitchThrows} from './models.js?v=2.12.1-beta.2';
import {componentTerminalIndices} from './terminals.js?v=2.12.1-beta.2';
import {ledLevel} from './led.js';
import {bellResponse} from './audio.js?v=2.6';
import {meterControlPart,meterPosts} from './meter-design.js?v=2.12.1-beta.2';
import {meterSymbolArt,symbolItemArt} from './meter-symbol.js?v=2.12.1-beta.2';
import {kettleAppearance} from './thermal.js?v=2.12.1-beta.2';
const customArtwork=(c,layer,markers=false)=>meterSymbolArt(c.meterDesign.symbol,meterSymbolLayout(c),meterPosts(c.meterDesign),c.angle??0,{
  control:item=>meterControlPart(c,item.target,item.field),layer,markers
});
export const schematicMeterControls=c=>customArtwork(c,'controls');
export function schematicTerminalLeads(c,ports){
  const displayed=c.type==='rheostat'?[0,...(ports.includes(1)?[1]:[]),2]:ports;
  const paths=displayed.map(index=>{
    const start=terminalDrawingOffset(c,index),end=schematicTerminalOffset(c,index);
    if(start.x===end.x&&start.y===end.y)return '';
    const line=start.x===end.x||start.y===end.y
      ?`L${end.x} ${end.y}`
      :Math.abs(end.x-start.x)>=Math.abs(end.y-start.y)
        ?`V${end.y}H${end.x}`:`H${end.x}V${end.y}`;
    return `M${start.x} ${start.y}${line}`;
  }).join('');
  return paths?`<path d="${paths}" fill="none"/>`:'';
}

export function symbol(c, {thumbnail=false,power=0,current=0,motion=true,time=0,plugged=false,ports=[0,1,2],detachControls=false,symbolPreview}={}) {
  const reading={power,current};
  if(c.symbolItem)return symbolItemArt(c.symbolItem,{...symbolPreview,editor:true,angle:c.angle});
  if(c.meterDesign?.symbol)return customArtwork(c,detachControls?'body':'all',thumbnail);
  if(c.meterPost)return '<circle r="8"/>';
  if(c.meterPart==='movement')return '<path d="M-54 0H-26M26 0H54"/><circle r="26"/><text class="meter-letter" y="8">G</text>';
  if(c.type==='rangeSwitch'){
    const count=c.throws??rangeSwitchThrows.default,upright=thumbnail?0:-(c.angle??0),target=rangeSwitchTerminal(count,c.position??1,'schematic');
    const marker=(value,x,y)=>`<text class="switch-port-label" x="${x}" y="${y}" transform="rotate(${upright} ${x} ${y})">${value}</text>`;
    const contacts=Array.from({length:count},(_,index)=>{
      const port=index+1,{x,y}=rangeSwitchTerminal(count,port,'schematic');
      return `<path d="M28 ${y}H${x}"/><circle cx="25" cy="${y}" r="3"/>`+marker(port,42,y-6);
    }).join('');
    return `<path d="M-54 0h26M-22 0 22 ${target.y}"/><circle cx="-25" r="3"/>`+marker('C',-43,-9)+contacts;
  }
  const active=!thumbnail && Math.abs(current)>1e-8;
  if(c.type==='junction') return '<path d="M-48 0H48M0-25v50"/><circle r="8" fill="#8c70b2"/>';
  if(c.type==='energyMeter')return '<rect x="-35" y="-35" width="70" height="70" rx="4"/><path d="M-54-20H54M-54 20H54" fill="none"/><text class="meter-digits" y="5">kWh</text><text class="battery-polarity" x="-48" y="-27">L</text><text class="battery-polarity" x="-48" y="35">N</text>';
  if(c.type==='socket'){
    const two=c.pluggedTwo?'<rect data-socket-plug="2" x="-21" y="-32" width="42" height="18" rx="5"/>':'<path d="M-13-28v11M13-28v11" fill="none"/>';
    const three=c.pluggedThree?'<path data-socket-plug="3" d="M-10-8H10L21 11v16l-4 5h-34l-4-5V11Z"/>':'<path d="M0-4v9M-17 13l6 10M17 13l-6 10" fill="none"/>';
    return `<path d="M-54 10h23m62 0h23M0-54v20"/><rect x="-31" y="-34" width="62" height="72" rx="6"/>${two}${three}<text class="battery-polarity" x="7" y="-40">PE</text><text class="battery-polarity" x="-49" y="28">N</text><text class="battery-polarity" x="42" y="21">L</text>`;
  }
  if(c.type==='ground')return '<path d="M0-38V0M-20 0h40M-13 8h26M-6 16h12" fill="none"/>';
  if (c.type === 'battery') return '<path d="M-54 0h46M8 0h46M-8-13v26M8-24v48"/><text class="battery-polarity" x="-28" y="-12">−</text><text class="battery-polarity" x="24" y="-12">+</text>';
  if(c.type==='acSource'||c.type==='mains'){
    const contacts=c.type==='mains'?'<text class="battery-polarity" x="-44" y="-9">N</text><text class="battery-polarity" x="35" y="-9">L</text>':'';
    return '<path d="M-54 0h28m52 0h28"/><circle r="26"/><path d="M-17 0c6 0 6-10 10-10S-4 0 0 0s3 10 7 10S11 0 17 0"/>'+contacts;
  }
  if(c.type==='breaker'){
    const contact=c.closed?'M-23 0h46':'M-23 0l44-20';
    return `<path d="M-54 0h29M25 0h29${contact}M-8-14v-12h16v12" stroke="${c.tripped?'#bf6243':'var(--diagram-stroke, #8c78ac)'}"/><circle cx="-25" r="3"/><circle cx="25" r="3"/>`;
  }
  if(c.type==='householdKettle'){
    const thermal=kettleAppearance(c,power,thumbnail);
    const coil=thermal.heating?'#e75036':thermal.warmth>.1?'#ac7852':'var(--diagram-stroke,#8c78ac)';
    const steam=thermal.steam>0?`<path class="kettle-steam ${motion?'kettle-steam-moving':''}" d="M17-25q-4-5 2-9m8 9q-4-5 2-9" fill="none" opacity="${.3+.6*thermal.steam}"/>`:'';
    const contacts=plugged?'':'<path d="M-54 0h26m56 0h26M0-50v30"/><text class="battery-polarity" x="8" y="-35">PE</text>';
    return `<g data-kettle-state="${thermal.state}">${contacts}<rect x="-28" y="-20" width="56" height="40" rx="3"/><path d="M-19 4l6-8 7 8 6-8 7 8 6-8 6 8" fill="none" stroke="${coil}" stroke-width="${thermal.heating?3:2}"/><circle class="kettle-indicator" cx="19" cy="12" r="3" fill="${thermal.heating?'#ff4734':'#9d95a7'}" stroke="none"/>${steam}</g>`;
  }
  if(c.type==='spdt'){const upright=thumbnail?0:-(c.angle??0);return `<path d="M-54 0h27M26-20h28M26 20h28M-23 0 23 ${c.position===2?20:-20}"/><circle cx="-25" r="3"/><circle cx="25" cy="-20" r="3"/><circle cx="25" cy="20" r="3"/><text class="switch-port-label" x="-43" y="-12" transform="rotate(${upright} -43 -12)">C</text><text class="switch-port-label" x="42" y="-35" transform="rotate(${upright} 42 -35)">1</text><text class="switch-port-label" x="42" y="39" transform="rotate(${upright} 42 39)">2</text>`;}
  if (c.type === 'resistor') return '<path d="M-54 0h26m56 0h26"/><rect x="-28" y="-13" width="56" height="26" rx="2"/><path d="M-21-6h42" opacity=".16"/>';
  if(c.type==='rheostat'){
    const slider=thumbnail?0:-28+56*(c.slider??1);
    const leads='M-54 20H-28M28 20H54';
    const wiper=ports.includes(1)?`M0-54V-18H${slider}V6`:`M${slider}-12V6`;
    const marker=(name,x,y)=>`<text class="rheostat-port-label" x="${x}" y="${y}" transform="rotate(${thumbnail?0:-(c.angle??0)} ${x} ${y})">${name}</text>`;
    return `<path d="${leads}" fill="none"/><rect x="-28" y="6" width="56" height="24" rx="2"/><path class="rheostat-slider" d="${wiper}m-5-8 5 8 5-8" fill="none"/>${marker('A',-44,13)}${marker('B',44,13)}${marker('P',ports.includes(1)?12:slider+10,ports.includes(1)?-42:-8)}`;
  }
  if(c.type==='led'){const level=thumbnail?0:ledLevel(current);return `<path d="M-54 0h36m36 0h36"/><path class="led-body" d="M-18-16 13 0-18 16Z" fill="${level?`rgba(255,94,77,${level})`:'var(--diagram-fill, #fdfcff)'}"/><path d="M14-16v32m-9-38 15-13m-7 0h7v7m3 7 15-13m-7 0h7v7"/>${level?`<circle class="led-glow" r="${18+20*level}" fill="#ff6958" stroke="none" opacity="${level*.42}"/>`:''}`;}
  if(c.type==='capacitor') return '<path d="M-54 0h46M8 0h46M-8-23v46M8-23v46"/>';
  if(c.type==='inductor') return '<path d="M-54 0h20C-34-25-12-25-12 0C-12-25 10-25 10 0C10-25 32-25 32 0h22"/>';
  if(c.type==='heater'||c.type==='householdHeater'){const h=heaterAppearance(thumbnail?0:power/(c.type==='householdHeater'?180:1)),shape='M-33 0-26-15-13 15 0-15 13 15 26-15 33 0';const contacts=plugged?'':'<path d="M-54 0h21m66 0h21"/>';return `${contacts}<path class="heater-glow" d="${shape}" stroke="${h.color}" stroke-width="8" opacity="${h.opacity}"/><path class="heater-coil" d="${shape}" stroke="${h.color}" stroke-width="${h.width}"/><path d="M-23-23q-5-6 0-12m23 12q-5-6 0-12m23 12q-5-6 0-12" stroke="${h.color}" opacity="${h.level*.8}"/>`;}
  if(c.type==='motor') return `<path d="M-54 0h28m52 0h28"/><circle r="26"/>${thumbnail?'<text class="motor-letter" y="8">M</text>':''}`;
  if(c.type==='bell'){const response=bellResponse(Math.abs(power));return `<path class="bell-body" d="M-25 0a25 25 0 0 1 50 0Z" fill="${active?'var(--purple-soft, #f0e8fa)':'var(--diagram-fill, #fdfcff)'}"/><path d="M-10 0v54M10 0v54"/>${active?`<path class="bell-hammer ${motion?'bell-vibrating':''}" style="--bell-period:${response.period}s;--bell-amplitude:${response.amplitude}px;animation-delay:-${time%response.period}s" d="M26 9h9m-4-4v8"/>`:''}`;}
  if(c.type==='fuse') return `<path d="M-54 0h27m54 0h27"/><rect x="-27" y="-12" width="54" height="24" rx="3"/><path d="${c.blown?'M-22 0h10m24 0h10m-15-7 14 14m-14 0 14-14':'M-22 0h44'}" stroke="${c.blown?'#d97882':'#8c78ac'}"/>`;
  if (c.type === 'lamp'||c.type==='householdLamp') {
    const lampPower=Math.abs(power)/(c.type==='householdLamp'?22:1);
    const appearance=lampAppearance(thumbnail?0:lampPower);
    return `${appearance.opacity>.001?`<circle class="lamp-glow" r="${appearance.radius}" fill="url(#lampGlow)" stroke="none" opacity="${appearance.opacity}"/>`:''}${plugged?'':'<path d="M-54 0h28m52 0h28"/>'}<circle class="lamp-body" r="26" fill="color-mix(in srgb, var(--diagram-fill, #fdfcff), ${appearance.fill} ${appearance.level*100}%)" stroke="color-mix(in srgb, var(--diagram-stroke, #8c78ac), ${appearance.ring} ${appearance.level*100}%)"/><path class="lamp-filament" d="m-17-17 34 34m-34 0 34-34" stroke="color-mix(in srgb, var(--diagram-stroke, #8c78ac), ${appearance.filament} ${appearance.level*100}%)"/>`;
  }
  if (c.type === 'switch') return `<path d="M-54 0h29M25 0h29M-23 0 23 ${c.closed ? 0 : -24}"/><circle cx="-25" cy="0" r="3"/><circle cx="25" cy="0" r="3"/>`;
  const leads=!c.meterDesign?'M-54 0h28m52 0h28':componentTerminalIndices(c).map(i=>{
    const {x,y}=customMeterOffset(c,i,'schematic');
    return `M${Math.sign(x)*Math.sqrt(26**2-(y/2)**2)} ${y/2}L${Math.sign(x)*43} ${y}H${x}`;
  }).join('');
  return `<path d="${leads}"/><circle r="26"/>${thumbnail ? `<text class="meter-letter" y="8">${c.type === 'ammeter' ? 'A' : 'V'}</text>` : ''}`;
}
export function thumbnail(type,meterDesign) {
  if(meterDesign?.symbol){
    const c={type,meterDesign,angle:0},geometry=meterSymbolLayout(c),[left,top,right,bottom]=geometry.extents;
    const handles=meterDesign.symbol.items?'':[...geometry.pins.values()].map(({x,y})=>`<circle cx="${x}" cy="${y}" r="3"/>`).join('');
    return `<svg viewBox="${left-10} ${top-10} ${right-left+20} ${bottom-top+20}" aria-hidden="true"><g class="component-symbol">${symbol(c,{thumbnail:true})}${handles}</g></svg>`;
  }
  const half=rangeSwitchHalfHeight(rangeSwitchThrows.default),view=type==='rangeSwitch'?`-62 ${-half} 124 ${2*half}`:type==='rheostat'?'-65 -62 130 93':type==='bell'?'-52 -35 104 97':type==='spdt'?'-62 -44 124 88':['energyMeter','socket','ground','householdKettle'].includes(type)?'-62 -59 124 106':'-62 -32 124 64';return `<svg viewBox="${view}" aria-hidden="true"><g class="component-symbol">${symbol({ type, closed: false }, {thumbnail:true})}</g></svg>`; }
