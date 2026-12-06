import {dialProfile,dialProfileLimit,normalizeMeterFace,scaleRuleOperators,surfaceItemArt} from './meter-face.js?v=2.12.1-beta.2';
import {meterPartLabel,meterPartTypes} from './meter-design.js?v=2.12.1-beta.2';
import {meterScaleParameters} from './meter-controls.js?v=2.12.1-beta.2';
import {compileScale,defaultScale,validScaleVariable} from './meter-scale.js?v=2.12.1-beta.2';
import {meterDialState} from './meters.js?v=2.12.1-beta.2';

const $=id=>document.getElementById(id);
const unbound=['','请选择'];
const choices=parts=>parts.map(part=>[part.id,`${meterPartTypes[part.type]} ${meterPartLabel(part)}`]);
const parameters=(parts,id)=>meterScaleParameters(parts.find(part=>part.id===id));

export function scaleIssue(scale,design){
  if(!scale?.expression?.trim())return '';
  const names=[];
  for(const {name,target,field} of scale.variables){
    if(!validScaleVariable(name)||names.includes(name))return `变量名无效或重复：${name}`;
    if(!parameters(design.parts,target).some(option=>option.key===field))return `变量 ${name} 需要绑定内部元件参数`;
    names.push(name);
  }
  if(scale.minX!==null&&scale.maxX!==null&&scale.maxX<=scale.minX)return '函数定义域的上限须大于下限';
  try{compileScale(scale.expression,names);}catch(error){return error.message;}
  return '';
}

export function dialIssue(item,design){
  if(item.kind!=='dial')return '';
  if(!item.profiles)return scaleIssue(item.scale,design);
  for(const profile of item.profiles){
    const issue=scaleIssue(profile.scale,design);
    if(issue)return `${profile.name} · ${issue}`;
    for(const {source,target,field} of profile.rules){
      if(source==='post'?!design.posts?.some(post=>post.id===target):!parameters(design.parts,target).some(option=>option.key===field))
        return `${profile.name} 的显示条件需要有效的接线柱或元件参数`;
    }
  }
  return '';
}

function button(parent,text,action){
  const element=document.createElement('button');
  element.type='button';element.className='button secondary';element.textContent=text;element.onclick=action;
  parent.append(element);return element;
}
function section(parent,title){
  const group=document.createElement('fieldset');group.className='meter-fields meter-scale-fields';
  const legend=document.createElement('legend');legend.textContent=title;
  group.append(legend);parent.append(group);return group;
}
function check(parent,label,checked,change){
  const row=document.createElement('label'),input=document.createElement('input');
  row.className='meter-field-wide meter-scale-toggle';input.type='checkbox';input.checked=checked;
  input.onchange=()=>change(input.checked);row.append(input,label);parent.append(row);
}

export function openDialEditor({item,design,makeField,openDialog,apply}){
  let draft=structuredClone(item);
  draft.profiles??=[dialProfile(draft)];
  draft.visibleProfiles??=1;
  delete draft.scale;
  const modal=$('dialSettingsDialog'),content=$('dialSettingsContent'),warning=$('dialSettingsError');
  content.innerHTML='<div class="dial-editor-grid"><aside class="meter-dialog-section"><h3>预览</h3><svg id="dialPreview" role="img" aria-label="表盘预览"></svg><label for="dialPreviewCurrent">表头电流 <output id="dialPreviewValue"></output></label><input type="range" id="dialPreviewCurrent" min="0" step="any" value="0"></aside><div id="dialEditorFields"></div></div>';
  const fields=$('dialEditorFields'),preview=$('dialPreview'),slider=$('dialPreviewCurrent');
  const heads=design.parts.filter(part=>part.type==='movement'),targets=design.parts.filter(part=>meterScaleParameters(part).length);
  const posts=design.posts??[],meter={meterDesign:design};
  let index=0;
  const current=()=>draft.profiles[index];
  function issue(){
    if(draft.end-draft.start<10)return '表盘结束角度须比起始角度至少大 10°';
    if(draft.profiles.some(profile=>!profile.name.trim()))return '请为每套刻度填写名称';
    return dialIssue(draft,design);
  }
  function refreshPreview(){
    const head=heads.find(part=>part.id===draft.target)??heads[0],fullScale=head?.fullScaleMicroamps??1000;
    slider.max=String(fullScale);
    $('dialPreviewValue').textContent=`${Number(slider.valueAsNumber.toPrecision(3))} μA`;
    const status=issue();
    warning.textContent=status;warning.hidden=!status;
    const others=draft.profiles.filter(profile=>profile!==current());
    const visible=[current(),...others].slice(0,draft.visibleProfiles);
    const coils=head?{[head.id]:{current:slider.valueAsNumber*1e-6,fullScaleMicroamps:fullScale}}:{};
    const options=meterDialState(meter,draft,{coils,type:design.type,range:fullScale,ratio:0,uncalibrated:true,previewProfiles:visible});
    const radius=draft.radius*1.15;
    preview.setAttribute('viewBox',`${-radius} ${-radius} ${radius*2} ${radius*2}`);
    preview.innerHTML=surfaceItemArt(draft,options);
  }
  slider.oninput=refreshPreview;
  const assign=(container,label,object,key,options={},convert=value=>value,after=refreshPreview)=>
    makeField(container,label,object,key,options,value=>{object[key]=convert(value);after();});
  const common=section(fields,'整体外观与指针');
  assign(common,'盘面颜色',draft,'color',{color:true});
  assign(common,'表盘半径',draft,'radius',{min:12,max:400});
  assign(common,'表盘字样',draft,'label',{maxLength:28});
  assign(common,'默认刻度颜色',draft,'ink',{color:true});
  assign(common,'指针颜色',draft,'needle',{color:true});
  assign(common,'绑定表头',draft,'target',{choices:[['','默认表头'],...choices(heads)]},value=>value||null);
  assign(common,'起始角度',draft,'start',{min:-170,max:160});
  assign(common,'结束角度',draft,'end',{min:-160,max:170});
  assign(common,'同时显示几套刻度',draft,'visibleProfiles',{choices:[[1,'1 套'],[2,'2 套']]},Number);
  check(common,'显示中央实时示数',draft.showReading!==false,value=>{draft.showReading=value;refreshPreview();});
  const schemes=document.createElement('section');schemes.className='meter-dialog-section dial-schemes';
  schemes.innerHTML='<h3>刻度方案</h3><div class="dial-profile-tabs"></div><div class="dial-profile-fields"></div>';
  fields.append(schemes);
  const tabs=schemes.querySelector('.dial-profile-tabs'),details=schemes.querySelector('.dial-profile-fields');
  function renderTabs(){
    tabs.replaceChildren();
    draft.profiles.forEach((profile,i)=>{
      const tab=button(tabs,profile.name||`刻度 ${i+1}`,()=>{index=i;renderProfile();});
      tab.setAttribute('aria-pressed',String(i===index));
    });
    if(draft.profiles.length<dialProfileLimit)button(tabs,'新增刻度',()=>{
      let n=1;while(draft.profiles.some(profile=>profile.id===`s${n}`))n++;
      draft.profiles.push(dialProfile(draft,`s${n}`,`刻度 ${n}`));index=draft.profiles.length-1;renderProfile();
    });
  }
  function renderProfile(){
    const profile=current();
    renderTabs();details.replaceChildren();
    const setup=section(details,'标注与精度');
    assign(setup,'刻度名称',profile,'name',{maxLength:28},value=>value,()=>{renderTabs();refreshPreview();});
    assign(setup,'示数单位',profile,'unit',{maxLength:16,placeholder:'跟随表盘字样'});
    assign(setup,'刻度分格',profile,'divisions',{min:2,max:100,integer:true});
    assign(setup,'标注数值个数',profile,'labelCount',{min:0,max:101,integer:true});
    assign(setup,'有效数字位数',profile,'significantDigits',{min:1,max:12,integer:true});
    check(setup,'使用独立刻度颜色',!!profile.ink,value=>{profile.ink=value?draft.ink:'';renderProfile();});
    if(profile.ink)assign(setup,'刻度颜色',profile,'ink',{color:true});
    formulaFields(profile);
    ruleFields(profile);
    const ordering=document.createElement('div');ordering.className='dial-profile-tabs';details.append(ordering);
    const move=offset=>{
      const next=index+offset;
      [draft.profiles[index],draft.profiles[next]]=[draft.profiles[next],draft.profiles[index]];
      index=next;renderProfile();
    };
    button(ordering,'前移',()=>move(-1)).disabled=index===0;
    button(ordering,'后移',()=>move(1)).disabled=index===draft.profiles.length-1;
    button(ordering,'删除这套刻度',()=>{
      draft.profiles.splice(index,1);index=Math.min(index,draft.profiles.length-1);renderProfile();
    }).disabled=draft.profiles.length===1;
    refreshPreview();
  }
  function formulaFields(profile){
    const box=section(details,'示数换算'),scale=profile.scale??=defaultScale();
    const help=document.createElement('p');help.textContent='x 是表头电流（μA）。示数函数留空时显示常规刻度。';
    box.append(help);
    assign(box,'显示函数 y =',scale,'expression',{maxLength:240,placeholder:'例如 6000/x − 6',wide:true},value=>value.trim(),renderProfile);
    if(!scale.expression){
      assign(box,'刻度标注（用 | 分隔）',profile,'marks',{maxLength:280,wide:true});
      return;
    }
    assign(box,'刻度分布',scale,'spacing',{choices:[['angle','角度等分'],['value','数值等分']],wide:true});
    assign(box,'定义域下限（μA）',scale,'minX',{min:-1e12,max:1e12,optional:true,placeholder:'0'});
    assign(box,'定义域上限（μA）',scale,'maxX',{min:-1e12,max:1e12,optional:true,placeholder:'表头满偏电流'});
    check(box,'标注量程内的域外极值（含 ∞）',scale.showExtrema!==false,value=>{scale.showExtrema=value;refreshPreview();});
    for(const [i,binding] of scale.variables.entries()){
      assign(box,`变量名 ${i+1}`,binding,'name',{maxLength:16},value=>value.trim());
      assign(box,`变量 ${i+1} 的元件`,binding,'target',{choices:[unbound,...choices(targets)]},value=>value,()=>{
        binding.field=parameters(targets,binding.target)[0]?.key??'';renderProfile();
      });
      assign(box,`变量 ${i+1} 的参数`,binding,'field',{choices:[unbound,...parameters(targets,binding.target).map(option=>[option.key,option.label])]});
      button(box,`移除变量 ${i+1}`,()=>{scale.variables.splice(i,1);renderProfile();});
    }
    if(targets.length&&scale.variables.length<12)button(box,'添加元件参数',()=>{
      let n=1;while(scale.variables.some(binding=>binding.name===`p${n}`))n++;
      const part=targets[0],field=parameters(targets,part.id)[0].key;
      scale.variables.push({name:`p${n}`,target:part.id,field});renderProfile();
    });
  }
  function ruleFields(profile){
    const box=section(details,'显示条件'),help=document.createElement('p');
    help.textContent='有条件的方案优先。多套命中时按列表顺序显示，无条件的方案用于补足。';
    box.append(help);
    if(profile.rules.length>1)assign(box,'条件关系',profile,'match',{choices:[['all','全部满足'],['any','满足任一项']],wide:true});
    const defaultRule=source=>source==='post'
      ?{source,target:posts[0]?.id??'',field:'connected',operator:'eq',value:1}
      :{source,target:targets[0]?.id??'',field:parameters(targets,targets[0]?.id)[0]?.key??'',operator:'eq',value:1};
    for(const [i,rule] of profile.rules.entries()){
      const row=document.createElement('div');row.className='meter-fields dial-rule';box.append(row);
      const isPost=rule.source==='post';
      assign(row,`条件 ${i+1} 的来源`,rule,'source',{choices:[...(targets.length?[['part','元件参数']]:[]),...(posts.length?[['post','接线柱状态']]:[])]},
        value=>value,()=>{Object.assign(rule,defaultRule(rule.source));renderProfile();});
      assign(row,`条件 ${i+1} 的对象`,rule,'target',{choices:[unbound,...(isPost?posts.map(post=>[post.id,post.label]):choices(targets))]},
        value=>value,()=>{if(!isPost)rule.field=parameters(targets,rule.target)[0]?.key??'';renderProfile();});
      if(!isPost){
        assign(row,`条件 ${i+1} 的参数`,rule,'field',{choices:[unbound,...parameters(targets,rule.target).map(option=>[option.key,option.label])]});
        assign(row,`条件 ${i+1} 的比较`,rule,'operator',{choices:Object.entries(scaleRuleOperators)});
      }
      assign(row,`条件 ${i+1} 的值`,rule,'value',isPost?{choices:[[1,'已接线'],[0,'未接线']]}:{min:-1e12,max:1e12},Number);
      button(row,`删除条件 ${i+1}`,()=>{profile.rules.splice(i,1);renderProfile();});
    }
    if((targets.length||posts.length)&&profile.rules.length<12)button(box,'添加显示条件',()=>{
      profile.rules.push(defaultRule(targets.length?'part':'post'));renderProfile();
    });
  }
  $('applyDialSettings').onclick=()=>{
    const status=issue();
    const normalized=!status&&normalizeMeterFace({items:[draft]},posts,design.parts);
    if(!normalized){warning.textContent=status||'请检查刻度参数及显示条件';warning.hidden=false;return;}
    apply(normalized.items[0]);modal.close();
  };
  renderProfile();openDialog('dialSettingsDialog');
}
