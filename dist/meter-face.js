import {meterControlOption,meterControlOptions,meterScaleParameters} from './meter-controls.js?v=2.12.1-beta.2';
import {compileScale,formatScaleValue,makeDialScale,validScaleVariable} from './meter-scale.js?v=2.12.1-beta.2';

export const surfaceKinds={case:'外壳',dial:'指针表盘',text:'文字标签',control:'操作控件',indicator:'实物元件',jack:'接线柱'};
export const faceLimit=80;
export const surfaceIndicators=new Set(['lamp','householdLamp','led','bell','motor']);
const finite=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
const color=value=>typeof value==='string'&&/^#[\da-f]{6}$/i.test(value);
const safe=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export const isControl=part=>meterControlOptions(part).length>0;
export const dialLabelCount=item=>item.labelCount??Math.ceil(item.divisions/item.major)+1;
export const rangeDetentLabel=(item,index)=>item.detentLabels?.split('|')[index-1]?.trim()||`档位 ${index}`;
export const dialProfileLimit=16;
export const scaleRuleOperators={eq:'等于',ne:'不等于',gt:'大于',gte:'大于或等于',lt:'小于',lte:'小于或等于'};
export function dialProfile(item,id='s1',name='刻度 1'){
  const {divisions,significantDigits=3,marks,scale}=item;
  return {id,name,unit:'',ink:'',divisions,labelCount:dialLabelCount(item),significantDigits,marks,match:'all',rules:[],
    ...(scale?{scale:structuredClone(scale)}:{})};
}

export function newSurfaceItem(kind,id,x,y){
  const base={id,kind,x,y,angle:0};
  switch(kind){
    case 'case':return {...base,width:230,height:154,corner:12,color:'#405167'};
    case 'dial':return {...base,target:null,radius:55,start:-65,end:65,divisions:30,major:10,labelCount:4,label:'',marks:'',color:'#f6f2e8',ink:'#354452',needle:'#c65f51'};
    case 'text':return {...base,text:'电表',size:14,color:'#ffffff'};
    case 'control':return {...base,target:null,label:'',width:58,color:'#314255'};
    case 'indicator':return {...base,target:null,size:75,color:'#405167'};
    case 'jack':return {...base,target:null,radius:8,color:'#c96357'};
  }
}

function normalizeScale(settings,parts){
  if(!settings||typeof settings.expression!=='string'||settings.expression.length>240||!['angle','value'].includes(settings.spacing)||
    !Array.isArray(settings.variables)||settings.variables.length>12)return null;
  const {expression,spacing,minX,maxX,showExtrema}=settings;
  if((minX!==null&&!Number.isFinite(minX))||(maxX!==null&&!Number.isFinite(maxX))||(minX!==null&&maxX!==null&&maxX<=minX))return null;
  if(showExtrema!==undefined&&typeof showExtrema!=='boolean')return null;
  const names=new Set(),variables=[];
  for(const binding of settings.variables){
    if(!binding||!validScaleVariable(binding.name)||names.has(binding.name))return null;
    const {name,target,field}=binding;
    if(!meterScaleParameters(parts.find(part=>part.id===target)).some(parameter=>parameter.key===field))return null;
    names.add(name);variables.push({name,target,field});
  }
  if(expression.trim())try{compileScale(expression,[...names]);}catch{return null;}
  return {expression:expression.trim(),spacing,minX,maxX,variables,...(showExtrema===undefined?{}:{showExtrema})};
}

function normalizeDialProfiles(profiles,posts,parts){
  if(!Array.isArray(profiles)||!profiles.length||profiles.length>dialProfileLimit)return null;
  const ids=new Set(),result=[];
  for(const profile of profiles){
    if(!profile)return null;
    const {id,name,unit,ink,divisions,labelCount,significantDigits,marks,match,rules,scale}=profile;
    if(typeof id!=='string'||!/^s\d{1,4}$/.test(id)||ids.has(id)||typeof name!=='string'||!name.trim()||name.length>28||
      typeof unit!=='string'||unit.length>16||ink!==''&&!color(ink)||!Number.isInteger(divisions)||!finite(divisions,2,100)||
      !Number.isInteger(labelCount)||!finite(labelCount,0,101)||!Number.isInteger(significantDigits)||!finite(significantDigits,1,12)||
      typeof marks!=='string'||marks.length>280||!['all','any'].includes(match)||!Array.isArray(rules)||rules.length>12)return null;
    const normalizedRules=[];
    for(const rule of rules){
      if(!rule)return null;
      const {source,target,field,operator,value}=rule;
      if(!Object.hasOwn(scaleRuleOperators,operator)||!Number.isFinite(value))return null;
      if(source==='part'){
        if(!meterScaleParameters(parts.find(part=>part.id===target)).some(option=>option.key===field))return null;
      }else if(source!=='post'||field!=='connected'||!posts.some(post=>post.id===target)||![0,1].includes(value)||!['eq','ne'].includes(operator))return null;
      normalizedRules.push({source,target,field,operator,value});
    }
    const normalized=scale===undefined||(typeof scale?.expression==='string'&&!scale.expression.trim())?undefined:normalizeScale(scale,parts);
    if(normalized===null)return null;
    ids.add(id);
    result.push({id,name:name.trim(),unit:unit.trim(),ink,divisions,labelCount,significantDigits,marks,match,rules:normalizedRules,
      ...(normalized?.expression?{scale:normalized}:{})});
  }
  return result;
}
export function defaultMeterFace(posts,appearance,parts=[]){
  const movements=parts.filter(part=>part.type==='movement'),count=Math.max(1,movements.length);
  const items=[{...newSurfaceItem('case','f1',420,255),width:Math.min(1200,Math.max(230,126*count))}];
  for(let i=0;i<count;i++)items.push({...newSurfaceItem('dial',`f${i+2}`,420+110*(i-(count-1)/2),237),target:movements[i]?.id??null});
  if(appearance){
    items[0].color=appearance.color;
    for(const dial of items.slice(1))Object.assign(dial,{divisions:appearance.divisions,major:appearance.divisions/(appearance.divisions===30?3:5),
      labelCount:appearance.divisions===30?4:6,label:appearance.label});
  }
  const common=posts.findIndex(post=>post.common??(post.id==='-'));
  const order=[...(common>=0?[common]:[]),...posts.map((_,i)=>i).filter(i=>i!==common&&i!==0),...(common===0||!posts.length?[]:[0])];
  const firstJack=items.length+1;
  for(const [index,post] of posts.entries()){
    const x=420+(posts.length>1?Math.max(134,24*(posts.length-1))*(order.indexOf(index)/(posts.length-1)-.5):0);
    items.push({...newSurfaceItem('jack',`f${index+firstJack}`,x,306),target:post.id,color:index===common?'#222b39':'#c96357'});
  }
  return {items};
}

export function normalizeMeterFace(face,posts,parts){
  if(!face||!Array.isArray(face.items)||face.items.length>faceLimit)return null;
  const ids=new Set(),jacks=new Set(),items=[];
  for(const item of face.items){
    if(!item||typeof item.id!=='string'||!/^f\d{1,6}$/.test(item.id)||ids.has(item.id)||!Object.hasOwn(surfaceKinds,item.kind)||
      !finite(item.x,-Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER)||!finite(item.y,-Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER)||
      ![0,90,180,270].includes(item.angle)||!color(item.color))return null;
    const {kind,id,x,y,angle,color:fill}=item,base={kind,id,x,y,angle,color:fill};
    if(kind==='case'){
      const {width,height,corner}=item;
      if(!finite(width,30,1200)||!finite(height,30,1200)||!finite(corner,0,100))return null;
      items.push({...base,width,height,corner});
    }else if(kind==='dial'){
      const {radius,start,end,divisions,major,label,marks,ink,needle,target,scale,labelCount,significantDigits,showReading,profiles,visibleProfiles}=item;
      if(!finite(radius,12,400)||!finite(start,-170,160)||!finite(end,-160,170)||end-start<10||
        !Number.isInteger(divisions)||!finite(divisions,2,100)||!Number.isInteger(major)||!finite(major,1,100)||
        typeof label!=='string'||label.length>28||typeof marks!=='string'||marks.length>280||!color(ink)||!color(needle)||
        (target!=null&&!parts.some(part=>part.id===target&&part.type==='movement'))||
        (labelCount!==undefined&&(!Number.isInteger(labelCount)||!finite(labelCount,0,101)))||
        (significantDigits!==undefined&&(!Number.isInteger(significantDigits)||!finite(significantDigits,1,12)))||
        (showReading!==undefined&&typeof showReading!=='boolean')||(visibleProfiles!==undefined&&![1,2].includes(visibleProfiles)))return null;
      const normalized=scale===undefined?undefined:normalizeScale(scale,parts);
      const normalizedProfiles=profiles===undefined?undefined:normalizeDialProfiles(profiles,posts,parts);
      if(normalized===null||normalizedProfiles===null)return null;
      items.push({...base,radius,start,end,divisions,major,label,marks,ink,needle,...(target===undefined?{}:{target}),...(normalized?{scale:normalized}:{}),
        ...(labelCount===undefined?{}:{labelCount}),...(significantDigits===undefined?{}:{significantDigits}),...(showReading===undefined?{}:{showReading}),
        ...(normalizedProfiles?{profiles:normalizedProfiles,visibleProfiles:visibleProfiles??1}:{})});
    }else if(kind==='text'){
      const {text,size}=item;
      if(typeof text!=='string'||text.length>60||!finite(size,5,100))return null;
      items.push({...base,text,size});
    }else if(kind==='control'){
      const {target,label,width,field,detentLabels}=item,part=parts.find(part=>part.id===target);
      if((target!==null&&!meterControlOption(part,field))||typeof label!=='string'||label.length>20||!finite(width,30,300)||
        (detentLabels!==undefined&&(typeof detentLabels!=='string'||detentLabels.length>180)))return null;
      items.push({...base,target,label,width,...(target!==null&&field!==undefined?{field}:{}),...(detentLabels?{detentLabels}:{})});
    }else if(kind==='indicator'){
      const {target,size}=item;
      if(!finite(size,12,400)||(target!==null&&!parts.some(part=>part.id===target&&surfaceIndicators.has(part.type))))return null;
      items.push({...base,target,size});
    }else{
      const {target,radius}=item;
      if((target!==null&&(!posts.some(post=>post.id===target)||jacks.has(target)))||!finite(radius,4,40))return null;
      if(target!==null)jacks.add(target);
      items.push({...base,target,radius});
    }
    ids.add(id);
  }
  return {items};
}

export function surfaceItemExtents(item){
  if(item.kind==='case')return [-item.width/2,-item.height/2,item.width/2,item.height/2];
  if(item.kind==='dial')return [-item.radius,-item.radius,item.radius,item.radius];
  if(item.kind==='jack')return [-item.radius*1.25,-item.radius*2.7,item.radius*1.25,item.radius*1.35];
  if(item.kind==='control')return [-item.width/2,-item.width*.48,item.width/2,item.width*.25];
  if(item.kind==='indicator')return [-item.size/2,-item.size/2,item.size/2,item.size/2];
  const half=Math.max(10,item.text.length*item.size*.52);
  return [-half,-item.size,half,item.size*.35];
}

const geometryCache=new WeakMap();
export function faceGeometry(face){
  if(geometryCache.has(face))return geometryCache.get(face);
  if(!face.items.length)return {x:0,y:0,scale:1,posts:new Map(),extents:[-18,-18,18,18]};
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const item of face.items){
    const [x0,y0,x1,y1]=surfaceItemExtents(item),r=item.angle*Math.PI/180;
    for(const x of [x0,x1])for(const y of [y0,y1]){
      const px=item.x+x*Math.cos(r)-y*Math.sin(r),py=item.y+x*Math.sin(r)+y*Math.cos(r);
      left=Math.min(left,px);right=Math.max(right,px);top=Math.min(top,py);bottom=Math.max(bottom,py);
    }
  }
  const width=right-left,height=bottom-top,scale=Math.min(1,154/Math.max(width,height,1));
  const x=left+width/2,y=top+height/2;
  const posts=new Map(face.items.filter(item=>item.kind==='jack'&&item.target!==null).map(item=>[item.target,{x:(item.x-x)*scale,y:(item.y-y)*scale}]));
  const geometry={x,y,scale,posts,extents:[-width*scale/2,-height*scale/2,width*scale/2,height*scale/2]};
  geometryCache.set(face,geometry);return geometry;
}

const coords=(angle,r)=>[Math.sin(angle*Math.PI/180)*r,-Math.cos(angle*Math.PI/180)*r];
const print=(x,y,value,size,fill,extra='')=>`<text x="${x}" y="${y}" fill="${fill}" stroke="none" text-anchor="middle" font-family="Arial, Microsoft YaHei, sans-serif" font-size="${size}" ${extra}>${safe(value)}</text>`;
function dialMarks(ticks,count){
  const labels=new Set(ticks.filter(tick=>tick.extreme)),regular=ticks.filter(tick=>!tick.extreme)
    .filter((tick,i,points)=>!i||tick.fraction-points[i-1].fraction>1e-12);
  if(regular.length){
    const first=regular[0].fraction,last=regular.at(-1).fraction;
    let nearest=0;
    for(let i=0;i<count;i++){
      const point=first+(last-first)*(count===1?.5:i/(count-1));
      while(nearest+1<regular.length&&
        Math.abs(regular[nearest+1].fraction-point)+1e-12<Math.abs(regular[nearest].fraction-point))nearest++;
      labels.add(regular[nearest]);
    }
  }
  return labels;
}

function dialTickArt({style,range,dialScale},radius,start,sweep,ring){
  const {divisions,ink,significantDigits=3}=style,r=radius*(ring===0?.84:.45);
  const marks=style.marks.split('|');
  const tickList=dialScale?dialScale.ticks:Array.from({length:divisions+1},(_,index)=>({fraction:index/divisions,value:range*index/divisions}));
  const labels=dialMarks(tickList,dialLabelCount(style));
  let markIndex=0;
  const ticks=tickList.map((tick,i)=>{
    const {fraction,value,extreme}=tick,angle=start+sweep*fraction,long=labels.has(tick);
    const [x,y]=coords(angle,r),[a,b]=coords(angle,r*(long?.86:.92));
    const [tx,ty]=coords(angle,r*(extreme?1.095:.69));
    const neighborGap=Math.min(fraction-(tickList[i-1]?.fraction??-Infinity),(tickList[i+1]?.fraction??Infinity)-fraction);
    const stroke=Math.min(radius*(long?.021:.011),r*.55*Math.PI/180*sweep*(neighborGap||Infinity));
    const label=long?(!dialScale&&marks[markIndex++]?.trim())||formatScaleValue(value,significantDigits):'';
    const title=long?`<title>${safe(label)}</title>`:'';
    const caption=long?print(tx,ty+radius*.035,label,radius*(ring?.085:.115),ink,extreme?'class="meter-extreme-label"':'class="meter-scale-label"'):'';
    return `<path class="meter-tick${extreme?' meter-extreme-tick':''}"${extreme?` data-extreme="${extreme}"`:''} data-tick-angle="${angle}" d="M${x} ${y}L${a} ${b}" fill="none" stroke="${ink}" stroke-width="${stroke}">${title}</path>${caption}`;
  }).join('');
  return `<g class="meter-scale-ring"${style.name?` data-scale-profile="${safe(style.id)}"`:''}>${dialScale?.error?`<title>${safe(dialScale.error)}</title>`:''}${ticks}</g>`;
}

export function surfaceControlAttributes(item,part){
  const {control}=part,key=control.key,caption=item.label||part.name||part.id.toUpperCase();
  const range=part.throws&&key==='position';
  const slider=control.kind==='slider',fraction=slider?Math.max(0,Math.min(1,(part[key]-control.min)/(control.max-control.min))):0;
  const aria=slider?` role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(fraction*100)}"`:' role="button"';
  const label=range?`${caption}，${rangeDetentLabel(item,part.position)}。双击切换下一档`:caption;
  return `${aria} tabindex="0" data-meter-control-item="${item.id}" data-meter-control="${item.target}" data-meter-field="${key}" data-control-width="${item.width}"${range?' data-range-surface="true"':''} aria-label="${safe(label)}"`;
}

export function surfaceItemArtworkControl(item,{part,interactive=false}){
  const {color,width}=item,height=width*.34;
  const data=interactive&&part?surfaceControlAttributes(item,part):'';
  const caption=item.label||part?.name||part?.id?.toUpperCase()||'绑定控件';
  if(part?.throws){
    const active=rangeDetentLabel(item,part.position);
    return `<g${data}><title>双击循环换档。单击后可在元件属性直达各档。</title><rect x="${-width/2}" y="${-height*1.18}" width="${width}" height="${height*1.68}" fill="transparent" stroke="none"/>${print(0,-height*.68,caption,Math.max(8,width*.13),'#bdcbe0')}<rect x="${-width/2}" y="${-height/2}" width="${width}" height="${height}" rx="${height*.25}" fill="${color}" stroke="#27364a"/>${print(0,height*.12,active,Math.max(8,width*.15),'#f4eddf')}</g>`;
  }
  const control=part?.control,slider=control?.kind==='slider',value=part?.[control?.key];
  const fraction=slider?Math.max(0,Math.min(1,(value-control.min)/(control.max-control.min))):0;
  const marks=slider?`<path d="M${-width*.33} 0H${width*.33}" stroke="#c3d0df"/><circle cx="${(fraction-.5)*width*.66}" r="${height*.32}" fill="#f4eddf"/>`:
    `<rect x="${value===true||value===2||typeof value==='string'?0:-width*.36}" y="${-height*.3}" width="${width*.36}" height="${height*.6}" rx="3" fill="#f4eddf"/>`;
  return `<g${data}>${print(0,-height*.7,caption,Math.max(9,width*.16),'#aebdd0')}<rect x="${-width/2}" y="${-height/2}" width="${width}" height="${height}" rx="${height*.27}" fill="${color}" stroke="#27364a"/>${marks}</g>`;
}

export function surfaceItemArt(item,{type='voltmeter',range=1,ratio=0,part=null,post=null,interactive=false,indicatorMarkup='',scaleValues={},coilCurrent=0,coilFullScale=1000,dialTracks}={}){
  const {color}=item;
  if(item.kind==='case')return `<rect x="${-item.width/2}" y="${-item.height/2}" width="${item.width}" height="${item.height}" rx="${item.corner}" fill="${color}" stroke="#283547" stroke-width="2"/>`;
  if(item.kind==='text')return print(0,item.size*.33,item.text,item.size,color);
  if(item.kind==='jack')return `<circle r="${item.radius}" fill="${color}" stroke="#253040" stroke-width="1.5"/>${post?print(0,-item.radius*1.5,post.label,Math.max(9,item.radius), '#74859c','paint-order="stroke"'):''}`;
  if(item.kind==='indicator')return indicatorMarkup?`<g transform="scale(${item.size/120})">${indicatorMarkup}</g>`:`<rect x="${-item.size/2}" y="${-item.size*.36}" width="${item.size}" height="${item.size*.72}" rx="6" fill="${color}" stroke="#8392a7" stroke-dasharray="4 3"/>${print(0,3,'实物元件',Math.max(8,item.size*.13),'#dce4ef')}`;
  if(item.kind==='control')return surfaceItemArtworkControl(item,{part,interactive});
  const {radius,start,end,needle}=item,sweep=end-start;
  const unit=type==='coil'?'μA':type==='ammeter'?'A':'V';
  const scale=!dialTracks&&item.scale?.expression?makeDialScale(item.scale,scaleValues,coilFullScale,coilCurrent,item.divisions):null;
  const tracks=dialTracks??[{style:item,range,dialScale:scale,value:scale?.reading,unit:item.label||unit}];
  const paired=tracks.length===2;
  const ticks=tracks.map((track,i)=>dialTickArt(track,radius,start,sweep,i)).join('');
  const fraction=tracks.find(track=>track.dialScale)?.dialScale.fraction??ratio;
  const angle=start+sweep*Math.max(-.08,Math.min(1.06,fraction));
  const showReading=item.showReading!==false&&(item.profiles||tracks.some(track=>track.dialScale));
  const caption=print(0,radius*(showReading?.29:.39),item.label||(!item.profiles&&!tracks[0]?.dialScale?unit:''),radius*.14,item.ink);
  const readings=showReading?tracks.map(({style,value,unit},i)=>print(0,radius*(paired?.53+i*.18:.58),
    formatScaleValue(value,style.significantDigits)+(item.profiles&&unit&&unit!==item.label?` ${unit}`:''),
    radius*(paired?.145:.22),style.ink,'class="meter-formula-reading"')).join(''):'';
  return `<circle r="${radius}" fill="${color}" stroke="${item.ink}" stroke-width="${radius*.032}"/>${ticks}${caption}${readings}<path class="meter-needle" data-range="${range}" data-angle="${angle}" d="M0 ${radius*.10}V${-radius*.7392}" transform="rotate(${angle})" stroke="${needle}" stroke-width="${radius*.032}"/><circle r="${radius*.05}" fill="${item.ink}"/>`;
}
