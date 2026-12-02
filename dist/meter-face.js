import {meterControlOption,meterControlOptions} from './meter-controls.js';

export const surfaceKinds={case:'外壳',dial:'指针表盘',text:'文字标签',control:'操作控件',jack:'接线柱'};
export const faceLimit=80;
const finite=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
const color=value=>typeof value==='string'&&/^#[\da-f]{6}$/i.test(value);
const safe=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export const isControl=part=>meterControlOptions(part).length>0;

export function newSurfaceItem(kind,id,x,y){
  const base={id,kind,x,y,angle:0};
  switch(kind){
    case 'case':return {...base,width:230,height:154,corner:12,color:'#405167'};
    case 'dial':return {...base,target:null,radius:55,start:-65,end:65,divisions:30,major:10,label:'',marks:'',color:'#f6f2e8',ink:'#354452',needle:'#c65f51'};
    case 'text':return {...base,text:'电表',size:14,color:'#ffffff'};
    case 'control':return {...base,target:null,label:'',width:58,color:'#314255'};
    case 'jack':return {...base,target:null,radius:8,color:'#c96357'};
  }
}
export function defaultMeterFace(posts,appearance,parts=[]){
  const movements=parts.filter(part=>part.type==='movement'),count=Math.max(1,movements.length);
  const items=[{...newSurfaceItem('case','f1',420,255),width:Math.min(1200,Math.max(230,126*count))}];
  for(let i=0;i<count;i++)items.push({...newSurfaceItem('dial',`f${i+2}`,420+110*(i-(count-1)/2),237),target:movements[i]?.id??null});
  if(appearance){
    items[0].color=appearance.color;
    for(const dial of items.slice(1))Object.assign(dial,{divisions:appearance.divisions,major:appearance.divisions/(appearance.divisions===30?3:5),label:appearance.label});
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
      const {radius,start,end,divisions,major,label,marks,ink,needle,target}=item;
      if(!finite(radius,12,400)||!finite(start,-170,160)||!finite(end,-160,170)||end-start<10||
        !Number.isInteger(divisions)||!finite(divisions,2,100)||!Number.isInteger(major)||!finite(major,1,100)||
        typeof label!=='string'||label.length>28||typeof marks!=='string'||marks.length>280||!color(ink)||!color(needle)||
        (target!=null&&!parts.some(part=>part.id===target&&part.type==='movement')))return null;
      items.push({...base,radius,start,end,divisions,major,label,marks,ink,needle,...(target===undefined?{}:{target})});
    }else if(kind==='text'){
      const {text,size}=item;
      if(typeof text!=='string'||text.length>60||!finite(size,5,100))return null;
      items.push({...base,text,size});
    }else if(kind==='control'){
      const {target,label,width,field}=item,part=parts.find(part=>part.id===target);
      if((target!==null&&!meterControlOption(part,field))||typeof label!=='string'||label.length>20||!finite(width,30,300))return null;
      items.push({...base,target,label,width,...(target!==null&&field!==undefined?{field}:{})});
    }else{
      const {target,radius}=item;
      if(!posts.some(post=>post.id===target)||jacks.has(target)||!finite(radius,4,40))return null;
      jacks.add(target);items.push({...base,target,radius});
    }
    ids.add(id);
  }
  return jacks.size===posts.length?{items}:null;
}

export function surfaceItemExtents(item){
  if(item.kind==='case')return [-item.width/2,-item.height/2,item.width/2,item.height/2];
  if(item.kind==='dial')return [-item.radius,-item.radius,item.radius,item.radius];
  if(item.kind==='jack')return [-item.radius*1.25,-item.radius*2.7,item.radius*1.25,item.radius*1.35];
  if(item.kind==='control')return [-item.width/2,-item.width*.48,item.width/2,item.width*.25];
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
  const posts=new Map(face.items.filter(item=>item.kind==='jack').map(item=>[item.target,{x:(item.x-x)*scale,y:(item.y-y)*scale}]));
  const geometry={x,y,scale,posts,extents:[-width*scale/2,-height*scale/2,width*scale/2,height*scale/2]};
  geometryCache.set(face,geometry);return geometry;
}

const coords=(angle,r)=>[Math.sin(angle*Math.PI/180)*r,-Math.cos(angle*Math.PI/180)*r];
const print=(x,y,value,size,fill,extra='')=>`<text x="${x}" y="${y}" fill="${fill}" stroke="none" text-anchor="middle" font-family="Arial, Microsoft YaHei, sans-serif" font-size="${size}" ${extra}>${safe(value)}</text>`;
export function surfaceItemArt(item,{type='voltmeter',range=1,ratio=0,part=null,post=null,interactive=false}={}){
  const {color}=item;
  if(item.kind==='case')return `<rect x="${-item.width/2}" y="${-item.height/2}" width="${item.width}" height="${item.height}" rx="${item.corner}" fill="${color}" stroke="#283547" stroke-width="2"/>`;
  if(item.kind==='text')return print(0,item.size*.33,item.text,item.size,color);
  if(item.kind==='jack')return `<circle r="${item.radius}" fill="${color}" stroke="#253040" stroke-width="1.5"/>${print(0,-item.radius*1.5,post?.label??'−',Math.max(9,item.radius), '#74859c','paint-order="stroke"')}`;
  if(item.kind==='control'){
    const width=item.width,height=width*.34;
    const caption=item.label||part?.name||part?.id?.toUpperCase()||'绑定控件';
    const control=part?.control,slider=control?.kind==='slider',value=part?.[control?.key];
    const fraction=slider?Math.max(0,Math.min(1,(value-control.min)/(control.max-control.min))):0;
    const marks=slider?`<path d="M${-width*.33} 0H${width*.33}" stroke="#c3d0df"/><circle cx="${(fraction-.5)*width*.66}" r="${height*.32}" fill="#f4eddf"/>`:
      `<rect x="${value===true||value===2||typeof value==='string'?0:-width*.36}" y="${-height*.3}" width="${width*.36}" height="${height*.6}" rx="3" fill="#f4eddf"/>`;
    const role=interactive&&control?(slider?` role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(fraction*100)}"`:' role="button"'):'';
    return `<g${role}${interactive&&control?` tabindex="0" data-meter-control="${item.target}" data-meter-field="${control.key}" data-control-width="${width}" aria-label="${safe(caption)}"`:''}>${print(0,-height*.7,caption,Math.max(9,width*.16),'#aebdd0')}<rect x="${-width/2}" y="${-height/2}" width="${width}" height="${height}" rx="${height*.27}" fill="${color}" stroke="#27364a"/>${marks}</g>`;
  }
  const {radius,start,end,divisions,major,ink,needle}=item,sweep=end-start,r=radius*.84,marks=item.marks.split('|'),unit=type==='coil'?'μA':type==='ammeter'?'A':'V';
  let markIndex=0;
  const ticks=Array.from({length:divisions+1},(_,i)=>{
    const angle=start+sweep*i/divisions,long=i===divisions||i%major===0;
    const [x,y]=coords(angle,r),[a,b]=coords(angle,r*(long?.86:.92)),[tx,ty]=coords(angle,r*.69);
    const label=long?(marks[markIndex++]?.trim()||Number((range*i/divisions).toPrecision(3))):'';
    return `<path d="M${x} ${y}L${a} ${b}" fill="none" stroke="${ink}" stroke-width="${radius*(long?.021:.011)}"/>${long?print(tx,ty+radius*.035,label,radius*.115,ink):''}`;
  }).join('');
  const angle=start+sweep*Math.max(-.08,Math.min(1.06,ratio));
  return `<circle r="${radius}" fill="${color}" stroke="${ink}" stroke-width="${radius*.032}"/>${ticks}${print(0,radius*.39,item.label||unit,radius*.16,ink)}<path class="meter-needle" data-range="${range}" data-angle="${angle}" d="M0 ${radius*.10}V${-r*.88}" transform="rotate(${angle})" stroke="${needle}" stroke-width="${radius*.032}"/><circle r="${radius*.05}" fill="${ink}"/>`;
}
