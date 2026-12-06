import {meterControlOption} from './meter-controls.js?v=2.12.1-beta.3';
import {surfaceControlAttributes,surfaceItemArtworkControl,surfaceItemExtents} from './meter-face.js?v=2.12.1-beta.3';

const shapes=['circle','rectangle','diamond'];
export const meterSymbolSides={left:'左侧',right:'右侧',top:'上侧',bottom:'下侧'};
export const symbolItemKinds={line:'直线',rect:'矩形',ellipse:'椭圆',text:'文字',jack:'接线柱',control:'操作控件'};
export const symbolItemLimit=160;
export const symbolStrokeLimit=512;
const directions={left:{dx:-1,dy:0},right:{dx:1,dy:0},top:{dx:0,dy:-1},bottom:{dx:0,dy:1}};
const range=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const strokePaint=value=>value==='auto'||typeof value==='string'&&/^#[\da-f]{6}$/i.test(value);
const fillPaint=value=>value==='none'||strokePaint(value);
const point=({x,y}={})=>range(x,-1e7,1e7)&&range(y,-1e7,1e7);
const ink=value=>value==='auto'?'var(--diagram-stroke)':value;
const fill=value=>value==='auto'?'var(--diagram-fill)':value;
const shortText=(value,max)=>typeof value==='string'&&value.length<=max;

export function defaultMeterSymbol(type){
  return {shape:'circle',label:type==='ammeter'?'A':'V',width:52,height:52,showPostLabels:true,sides:{}};
}

export function normalizeMeterSymbol(input,posts,parts=[]){
  if(Array.isArray(input?.items)){
    if(input.items.length>symbolItemLimit)return null;
    const ids=new Set(),targets=new Set(),items=[];
    for(const item of input.items){
      const normalized=normalizeSymbolItem(item,posts,parts);
      if(!normalized||ids.has(normalized.id))return null;
      if(normalized.kind==='jack'&&normalized.target){
        if(targets.has(normalized.target))return null;
        targets.add(normalized.target);
      }
      ids.add(normalized.id);items.push(normalized);
    }
    return {items};
  }
  if(!input||!shapes.includes(input.shape)||typeof input.label!=='string'||input.label.length>10||
    !range(input.width,40,180)||!range(input.height,30,160)||typeof input.showPostLabels!=='boolean'||
    !input.sides||typeof input.sides!=='object'||Array.isArray(input.sides))return null;
  const {shape,label,width,height,showPostLabels}=input,sides={};
  for(const {id} of posts){
    const side=input.sides[id];
    if(side===undefined)continue;
    if(typeof side!=='string'||!Object.hasOwn(meterSymbolSides,side))return null;
    sides[id]=side;
  }
  return {shape,label:label.trim(),width,height,showPostLabels,sides};
}

export function newSymbolItem(kind,id,x,y){
  const base={kind,id,x,y,angle:0};
  if(kind==='jack')return {...base,target:null,direction:'right',radius:4.5,label:'',showLabel:true,stroke:'auto'};
  if(kind==='control')return {...base,target:null,label:'',detentLabels:'',width:72,height:32,style:'widget',color:'#3d4e68'};
  if(kind==='text')return {...base,text:'文字',size:18,stroke:'auto',weight:'normal',align:'middle'};
  return {...base,width:kind==='line'?76:60,height:40,stroke:'auto',strokeWidth:2.5,fill:'none',dash:'solid'};
}

function normalizeSymbolItem(item,posts,parts){
  if(!item||typeof item.id!=='string'||!/^s\d{1,6}$/.test(item.id)||!point(item)||!range(item.angle,-360,360))return null;
  const {id,kind,x,y,angle}=item,base={id,kind,x,y,angle};
  if(kind==='jack'){
    const {target,direction,radius,label,showLabel,stroke}=item;
    if((target!==null&&!posts.some(post=>post.id===target))||typeof direction!=='string'||!Object.hasOwn(directions,direction)||
      !range(radius,2,40)||!shortText(label,32)||typeof showLabel!=='boolean'||!strokePaint(stroke))return null;
    return {...base,target,direction,radius,label,showLabel,stroke};
  }
  if(kind==='control'){
    const {target,field,width,height,style,label,detentLabels,color}=item;
    if(!range(width,18,480)||!range(height,10,480)||!['widget','region'].includes(style)||!shortText(label,32)||!shortText(detentLabels,180)||
      !strokePaint(color)||color==='auto'||(target!==null&&!meterControlOption(parts.find(part=>part.id===target),field)))return null;
    return {...base,target,...(target&&field?{field}:{}),width,height,style,label,detentLabels,color};
  }
  const {stroke,strokeWidth,dash}=item;
  if(!strokePaint(stroke))return null;
  if(kind==='text'){
    const {text,size,weight,align}=item;
    if(!shortText(text,100)||!range(size,5,180)||!['normal','bold'].includes(weight)||!['start','middle','end'].includes(align))return null;
    return {...base,text,size,weight,align,stroke};
  }
  if(!range(strokeWidth,.5,32)||!['solid','dashed','dotted'].includes(dash))return null;
  const common={...base,stroke,strokeWidth,dash};
  if(kind==='line')return range(item.width,2,4000)?{...common,width:item.width}:null;
  if(!fillPaint(item.fill))return null;
  if(kind==='path'){
    if(!Array.isArray(item.points)||item.points.length<2||item.points.length>symbolStrokeLimit||!item.points.every(p=>p&&point(p))||typeof item.closed!=='boolean')return null;
    return {...common,fill:item.fill,closed:item.closed,points:item.points.map(({x,y})=>({x,y}))};
  }
  if(!['rect','ellipse'].includes(kind)||!range(item.width,2,4000)||!range(item.height,2,4000))return null;
  return {...common,width:item.width,height:item.height,fill:item.fill};
}

export function symbolItemExtents(item){
  const {kind,width:w,height:h,strokeWidth=0}=item,pad=strokeWidth/2;
  if(kind==='jack'){
    const {radius:r,showLabel,label}=item,half=showLabel?Math.max(r+2,5.5*(label.length||6)):r+2;
    return [-half,showLabel?-r-17:-r-2,half,r+2];
  }
  if(kind==='control')return item.style==='region'?[-w/2,-h/2,w/2,h/2]:surfaceItemExtents(item);
  if(kind==='text'){
    const width=Math.max(item.size,item.text.length*item.size*.64);
    const left=item.align==='start'?0:item.align==='end'?-width:-width/2;
    return [left,-item.size*.72,left+width,item.size*.62];
  }
  if(kind==='path'){
    const xs=item.points.map(p=>p.x),ys=item.points.map(p=>p.y);
    return [Math.min(...xs)-pad,Math.min(...ys)-pad,Math.max(...xs)+pad,Math.max(...ys)+pad];
  }
  return [-w/2-pad,kind==='line'?-pad:-h/2-pad,w/2+pad,kind==='line'?pad:h/2+pad];
}

export function symbolItemArt(item,{post,part,interactive=false,editor=false,angle=0,markers=false}={}){
  const {kind,stroke:color,width:w,height:h}=item;
  if(kind==='jack'){
    const {radius:r,label,showLabel}=item;
    const circle=editor||markers?`<circle r="${r}" fill="var(--diagram-fill)" stroke="${ink(color)}" stroke-width="2"/>`:'';
    const caption=showLabel?(label||post?.label||(editor?'未绑定':'')):'';
    return circle+`<text x="0" y="${-r-5}" transform="rotate(${-angle} 0 ${-r-5})" class="switch-port-label">${escapeText(caption)}</text>`;
  }
  if(kind==='control'){
    if(item.style==='widget')return surfaceItemArtworkControl(item,{part,interactive});
    const data=interactive&&part?surfaceControlAttributes(item,part):'';
    const name=item.label||part?.name||'控件区域';
    const ink=editor?'var(--diagram-stroke)':'none';
    return `<g${data}><rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="transparent" stroke="${ink}" stroke-dasharray="4 3"/>${editor?`<text class="switch-port-label" y="3">${escapeText(name)}</text>`:''}</g>`;
  }
  if(kind==='text')return `<text x="0" y="${item.size*.34}" fill="${ink(color)}" stroke="none" text-anchor="${item.align}" font-size="${item.size}" font-weight="${item.weight}">${escapeText(item.text)}</text>`;
  const dash=item.dash==='dashed'?' stroke-dasharray="8 5"':item.dash==='dotted'?' stroke-dasharray="1 5"':'';
  const attrs=`stroke="${ink(color)}" stroke-width="${item.strokeWidth}"${dash} fill="${kind==='line'||kind==='path'&&!item.closed?'none':fill(item.fill)}"${editor?' class="symbol-art-shape"':''}`;
  if(kind==='line')return `<path d="M${-w/2} 0H${w/2}" ${attrs}/>`;
  if(kind==='rect')return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" ${attrs}/>`;
  if(kind==='ellipse')return `<ellipse rx="${w/2}" ry="${h/2}" ${attrs}/>`;
  return `<path d="M${item.points.map(({x,y})=>`${x} ${y}`).join('L')}${item.closed?'Z':''}" ${attrs}/>`;
}

const artworkCache=new WeakMap();
function artworkBounds(settings){
  if(artworkCache.has(settings))return artworkCache.get(settings);
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const item of settings.items){
    const [x0,y0,x1,y1]=symbolItemExtents(item),r=item.angle*Math.PI/180,cos=Math.cos(r),sin=Math.sin(r);
    for(const x of [x0,x1])for(const y of [y0,y1]){
      const a=item.x+x*cos-y*sin,b=item.y+x*sin+y*cos;
      left=Math.min(left,a);right=Math.max(right,a);top=Math.min(top,b);bottom=Math.max(bottom,b);
    }
  }
  const x=settings.items.length?(left+right)/2:0,y=settings.items.length?(top+bottom)/2:0;
  const w=settings.items.length?Math.max(18,(right-left)/2):18,h=settings.items.length?Math.max(18,(bottom-top)/2):18;
  const geometry={x,y,extents:[-w,-h,w,h]};
  artworkCache.set(settings,geometry);return geometry;
}

export function meterSymbolGeometry(settings,posts,indices,common){
  if(settings.items){
    const geometry=artworkBounds(settings),pins=new Map(),mapped=new Map(settings.items.filter(item=>item.kind==='jack').map(item=>[item.target,item]));
    for(const index of indices){
      const item=mapped.get(posts[index].id);
      if(item)pins.set(index,{x:item.x-geometry.x,y:item.y-geometry.y,...directions[item.direction],radius:item.radius,stroke:ink(item.stroke)});
    }
    return {...geometry,pins};
  }
  const groups={left:[],right:[],top:[],bottom:[]},pins=new Map(),lead=20;
  for(const index of indices){
    const post=posts[index],side=settings.sides[post.id]??(index===common?'left':'right');
    groups[side].push(index);
  }
  const halfWidth=Math.max(settings.width,18*(1+Math.max(groups.top.length,groups.bottom.length)))/2;
  const halfHeight=Math.max(settings.height,18*(1+Math.max(groups.left.length,groups.right.length)))/2;
  for(const [side,indices] of Object.entries(groups)){
    const horizontal=side==='left'||side==='right',sign=side==='left'||side==='top'?-1:1,span=horizontal?halfHeight:halfWidth;
    for(const [slot,index] of indices.entries()){
      const offset=span*(2*(slot+1)/(indices.length+1)-1);
      const x=horizontal?sign*(halfWidth+lead):offset,y=horizontal?offset:sign*(halfHeight+lead);
      pins.set(index,{x,y,dx:horizontal?sign:0,dy:horizontal?0:sign});
    }
  }
  const extents=[-halfWidth-(groups.left.length?lead:0),-halfHeight-(groups.top.length?lead:0),
    halfWidth+(groups.right.length?lead:0),halfHeight+(groups.bottom.length?lead:0)];
  return {halfWidth,halfHeight,pins,extents};
}

export function meterSymbolArt(settings,geometry,posts,angle=0,{control=()=>null,layer='all',markers=false}={}){
  if(settings.items){
    const {x,y}=geometry;
    return `<g transform="translate(${-x} ${-y})">${settings.items.map(item=>{
      const part=item.kind==='control'?control(item):null;
      if(layer==='controls'&&!part||layer==='body'&&part)return '';
      if(item.kind==='jack'&&!item.target)return '';
      const post=item.kind==='jack'?posts.find(post=>post.id===item.target):null;
      return `<g transform="translate(${item.x} ${item.y}) rotate(${item.angle})">${symbolItemArt(item,{post,part,interactive:layer==='controls',angle:angle+item.angle,markers})}</g>`;
    }).join('')}</g>`;
  }
  const {halfWidth:w,halfHeight:h,pins}=geometry;
  const body=settings.shape==='circle'?`<ellipse rx="${w}" ry="${h}"/>`:
    settings.shape==='diamond'?`<path d="M${-w} 0 0 ${-h} ${w} 0 0 ${h}Z"/>`:
    `<rect x="${-w}" y="${-h}" width="${w*2}" height="${h*2}" rx="4"/>`;
  const leads=[...pins.values()].map(({x,y,dx})=>dx?`M0 ${y}H${x}`:`M${x} 0V${y}`).join('');
  const size=Math.min(21,Math.max(8,1.55*Math.min(w,h)/Math.max(1,settings.label.length*.67)));
  const labels=settings.showPostLabels?[...pins].map(([index,{x,y,dx,dy}])=>{
    const tx=x-7*dx+9*dy,ty=y-7*dy-7*Math.abs(dx);
    return `<text class="switch-port-label" x="${tx}" y="${ty}" transform="rotate(${-angle} ${tx} ${ty})">${escapeText(posts[index].label)}</text>`;
  }).join(''):'';
  return `<path d="${leads}" fill="none"/>${body}<text class="meter-letter" style="font-size:${size}px" y="${size*.35}" transform="rotate(${-angle})">${escapeText(settings.label)}</text>${labels}`;
}

export function editableMeterSymbol(settings,posts,indices,common){
  if(settings.items)return structuredClone(settings);
  const {halfWidth,halfHeight,pins}=meterSymbolGeometry(settings,posts,indices,common);
  const items=[],add=(kind,x=0,y=0,fields={})=>items.push({...newSymbolItem(kind,'s'+(items.length+1),x,y),...fields});
  for(const [index,{x,y,dx,dy}] of pins){
    const distance=Math.hypot(dx?x:y),lead=dx?{angle:0,x:x/2,y}:{angle:90,x,y:y/2};
    add('line',lead.x,lead.y,{angle:lead.angle,width:distance});
  }
  const dimensions={width:halfWidth*2,height:halfHeight*2,fill:'auto'};
  if(settings.shape==='diamond')add('path',0,0,{...dimensions,closed:true,points:[{x:-halfWidth,y:0},{x:0,y:-halfHeight},{x:halfWidth,y:0},{x:0,y:halfHeight}]});
  else add(settings.shape==='circle'?'ellipse':'rect',0,0,dimensions);
  if(settings.label)add('text',0,0,{text:settings.label,size:Math.min(21,Math.max(8,1.55*Math.min(halfWidth,halfHeight)/Math.max(1,settings.label.length*.67)))});
  for(const [index,{x,y,dx,dy}] of pins)add('jack',x,y,{
    target:posts[index].id,direction:dx<0?'left':dx>0?'right':dy<0?'top':'bottom',showLabel:settings.showPostLabels
  });
  return {items};
}
