import {symbolItemExtents} from './meter-symbol.js?v=2.12.1-beta.2';

export const symbolShapeTools=['line','rect','ellipse'];
export const symbolPlaceTools=['text','jack','control'];
export const symbolTools=['hand','pen',...symbolShapeTools,...symbolPlaceTools];
export const symbolShortcuts={h:'hand',p:'pen',l:'line',r:'rect',o:'ellipse',t:'text'};
export const symbolHints={
  select:'拖动手柄调整图形 · 按住空格平移',
  hand:'拖动画布平移',
  pen:'按住并拖动，自由绘制线条',
  line:'拖动绘制直线 · Shift 锁定 45° 方向',
  rect:'拖动绘制矩形 · Shift 绘制正方形',
  ellipse:'拖动绘制椭圆 · Shift 绘制正圆',
  text:'点击放置文字 · 双击编辑已有文字',
  jack:'点击放置接线柱，然后绑定内部端子',
  control:'点击放置操作控件，然后选择绑定的操作',
  erase:'点击删除图形'
};
const limit=(value,min,max)=>Math.min(max,Math.max(min,value));
const round=value=>Math.round(value*10)/10;
const middle=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const degrees=(x,y)=>Math.atan2(y,x)*180/Math.PI;
const pivotAngles=(a,b)=>degrees(b.x-a.x,b.y-a.y);
const delta=(a,b)=>({x:b.x-a.x,y:b.y-a.y});
export const canvasPoint=(point,snap)=>Object.fromEntries(['x','y'].map(axis=>{
  const step=snap?10:.5;
  return [axis,Math.round(point[axis]/step)*step];
}));
function rotate({x,y},angle){
  const radians=angle*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
  return {x:x*cos-y*sin,y:x*sin+y*cos};
}
export function worldPoint(pose,p){
  const offset=rotate(p,pose.angle);
  return {x:pose.x+offset.x,y:pose.y+offset.y};
}

function segmentDistance(point,a,b){
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=limit(((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
  return Math.hypot(point.x-a.x-t*dx,point.y-a.y-t*dy);
}
function boxDistance({x,y},[left,top,right,bottom]){
  const dx=Math.max(left-x,x-right),dy=Math.max(top-y,y-bottom);
  return dx<=0&&dy<=0?Math.max(dx,dy):Math.hypot(Math.max(0,dx),Math.max(0,dy));
}
function ellipseDistance(point,rx,ry){
  const major=Math.max(rx,ry),minor=Math.min(rx,ry);
  const u=Math.abs(rx>=ry?point.x:point.y),v=Math.abs(rx>=ry?point.y:point.x);
  const difference=major*major-minor*minor;
  if(v<1e-8){
    if(major*u>=difference)return Math.abs(major-u);
    const x=major*major*u/difference;
    return Math.hypot(x-u,minor*Math.sqrt(1-(x/major)**2));
  }
  // The closest point's ellipse constraint is monotone in the multiplier.
  let low=minor*v,high=Math.hypot(major*u,low);
  for(let i=0;i<48;i++){
    const mid=(low+high)/2;
    if((major*u/(difference+mid))**2+(minor*v/mid)**2>1)low=mid;
    else high=mid;
  }
  const x=major*major*u/(difference+high),y=minor*minor*v/high;
  return Math.hypot(x-u,y-v);
}
function pathDistance(point,points,closed){
  let distance=Infinity,winding=0;
  const edges=points.length-(closed?0:1);
  for(let i=0;i<edges;i++){
    const a=points[i],b=points[(i+1)%points.length];
    distance=Math.min(distance,segmentDistance(point,a,b));
    if(!closed||(a.y>point.y)===(b.y>point.y))continue;
    const x=a.x+(b.x-a.x)*(point.y-a.y)/(b.y-a.y);
    if(x>point.x)winding+=b.y>a.y?1:-1;
  }
  return winding?-distance:distance;
}
function symbolHitDistance(item,point,textBounds){
  const {width,height,radius,kind}=item;
  let signed;
  switch(kind){
    case 'line':signed=segmentDistance(point,{x:-width/2,y:0},{x:width/2,y:0});break;
    case 'path':signed=pathDistance(point,item.points,item.closed);break;
    case 'rect':signed=boxDistance(point,[-width/2,-height/2,width/2,height/2]);break;
    case 'ellipse':{
      const rx=width/2,ry=height/2,inside=(point.x/rx)**2+(point.y/ry)**2<=1;
      signed=(inside?-1:1)*ellipseDistance(point,rx,ry);
      break;
    }
    case 'jack':{
      const circle=Math.hypot(point.x,point.y)-radius;
      if(!item.showLabel)return {outside:Math.max(0,circle-1),distance:Math.max(0,Math.abs(circle)-1)};
      const half=Math.max(6,(item.label.length||3)*5.5);
      const label=Math.max(0,boxDistance(point,[-half,-radius-16,half,-radius-4]));
      return {outside:Math.max(0,Math.min(circle-1,label)),distance:Math.min(Math.max(0,Math.abs(circle)-1),label)};
    }
    default:{
      const distance=Math.max(0,boxDistance(point,textBounds??symbolItemExtents(item)));
      return {outside:distance,distance};
    }
  }
  const halfStroke=item.strokeWidth/2;
  const filled=item.kind!=='line'&&(item.kind!=='path'||item.closed)&&item.fill!=='none';
  return {outside:Math.max(0,signed-halfStroke),distance:Math.max(0,(filled&&signed<0?0:Math.abs(signed))-halfStroke)};
}

/** Pick by distance to the artwork. For equal distances the upper layer wins. */
export function hitSymbolItem(items,point,tolerance,boundsFor=()=>undefined){
  let hit=null,best=Infinity;
  for(let i=items.length-1;i>=0;i--){
    const component=items[i],local=rotate(delta(component,point),-component.angle);
    const item=component.symbolItem;
    const {outside,distance}=symbolHitDistance(item,local,item.kind==='text'?boundsFor(component):undefined);
    if(outside<=tolerance&&distance<best-1e-6){hit=component;best=distance;}
  }
  return hit;
}

function lineBetween(a,b,shift=false){
  const d=delta(a,b),length=Math.hypot(d.x,d.y),original=degrees(d.x,d.y);
  const angle=shift?Math.round(original/45)*45:round(original);
  const width=round(limit(length,2,4000));
  const end=worldPoint({...a,angle},{x:width,y:0});
  return {...middle(a,end),width,angle};
}
export function drawnSymbolShape(kind,start,end,{shift=false,alt=false}={}){
  if(kind==='line'){
    const line=lineBetween(start,end,shift);
    return alt?{...line,...start,width:limit(line.width*2,2,4000)}:line;
  }
  const dx=end.x-start.x,dy=end.y-start.y,half=alt?2:1;
  const uniform=Math.max(Math.abs(dx),Math.abs(dy)),w=shift?uniform:Math.abs(dx),h=shift?uniform:Math.abs(dy);
  const width=limit(w*half,2,4000),height=limit(h*half,2,4000);
  return {x:alt?start.x:start.x+(dx<0?-1:1)*width/2,
    y:alt?start.y:start.y+(dy<0?-1:1)*height/2,width,height,angle:0};
}

export function symbolHandles(item){
  const {width:w,height:h,radius:r}=item;
  if(item.kind==='line')return {bounds:[-w/2,0,w/2,0],corners:{west:{x:-w/2,y:0},east:{x:w/2,y:0}}};
  let bounds;
  if(item.kind==='rect'||item.kind==='ellipse'||item.kind==='control'&&item.style==='region')bounds=[-w/2,-h/2,w/2,h/2];
  else if(item.kind==='jack')bounds=[-r,-r,r,r];
  else bounds=symbolItemExtents(item);
  const [left,top,right,bottom]=bounds;
  return {bounds,corners:{nw:{x:left,y:top},ne:{x:right,y:top},se:{x:right,y:bottom},sw:{x:left,y:bottom}}};
}

export function transformSymbol(original,handle,start,current,{shift=false}={}){
  const item=original.symbolItem,{bounds,corners}=symbolHandles(item);
  const [left,top,right,bottom]=bounds,center={x:(left+right)/2,y:(top+bottom)/2};
  if(handle==='rotate'){
    const pivot=worldPoint(original,center);
    if(Math.hypot(current.x-pivot.x,current.y-pivot.y)<.01)return original;
    let angle=original.angle+pivotAngles(pivot,current)-pivotAngles(pivot,start);
    if(shift)angle=Math.round(angle/15)*15;
    angle=round(((angle+180)%360+360)%360-180);
    const offset=rotate(center,angle);
    return {x:pivot.x-offset.x,y:pivot.y-offset.y,angle,symbolItem:item};
  }
  const where=corners[handle];
  if(item.kind==='line'){
    const other={x:-where.x,y:0},anchor=worldPoint(original,other),end=worldPoint(original,where),movement=delta(start,current);
    const moved={x:end.x+movement.x,y:end.y+movement.y};
    const {x,y,width,angle}=lineBetween(anchor,moved,shift);
    const heading=handle==='east'?angle:(angle+180)%360;
    return {x,y,angle:heading,symbolItem:{...item,width}};
  }
  const centered=item.kind==='jack';
  const anchor=centered?{x:0,y:0}:{x:where.x===left?right:left,y:where.y===top?bottom:top};
  const change=rotate(delta(start,current),-original.angle);
  const initial=delta(anchor,where);
  let sx=1+change.x/initial.x,sy=1+change.y/initial.y;
  const next={...item},widget=item.kind==='control'&&item.style==='widget';
  const uniform=shift||centered||widget||item.kind==='text';
  if(uniform){sx=Math.abs(sx-1)>=Math.abs(sy-1)?sx:sy;sy=sx;}
  if(item.kind==='rect'||item.kind==='ellipse'||item.kind==='control'&&!widget){
    const minW=item.kind==='control'?18:2,minH=item.kind==='control'?10:2,max=item.kind==='control'?480:4000;
    if(uniform)sx=sy=limit(sx,Math.max(minW/item.width,minH/item.height),Math.min(max/item.width,max/item.height));
    else{sx=limit(sx,minW/item.width,max/item.width);sy=limit(sy,minH/item.height,max/item.height);}
    next.width=limit(item.width*sx,minW,max);next.height=limit(item.height*sy,minH,max);
  }
  if(widget){sx=sy=limit(sx,18/item.width,480/item.width);next.width=limit(item.width*sx,18,480);}
  if(centered){sx=sy=limit(sx,2/item.radius,40/item.radius);next.radius=limit(item.radius*sx,2,40);}
  if(item.kind==='text'){sx=sy=limit(sx,5/item.size,180/item.size);next.size=limit(item.size*sx,5,180);}
  if(item.kind==='path'){
    sx=limit(sx,.05,20);sy=limit(sy,.05,20);
    next.points=item.points.map(point=>({x:point.x*sx,y:point.y*sy}));
  }
  const origin=worldPoint(original,{x:anchor.x*(1-sx),y:anchor.y*(1-sy)});
  return {...origin,angle:original.angle,symbolItem:next};
}
