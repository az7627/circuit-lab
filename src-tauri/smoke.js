(async()=>{
  const invoke=window.__TAURI__.core.invoke,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const check=(value,message)=>{if(!value)throw new Error(message);};
  async function until(test,message){
    for(let n=0;n<100;n++){if(await test())return;await wait(40);}
    throw new Error(message);
  }
  try{
    for(let n=0;n<100&&!document.querySelector('[data-add]');n++)await wait(100);
    check(document.querySelector('[data-add="householdHeater"]')!==null,'家庭电路电暖器未加载');
    if(!sessionStorage.getItem('system-smoke-reload')){
      document.getElementById('emptyCreateButton').click();document.getElementById('experimentNameInput').value='系统 WebView 验证';document.getElementById('nameForm').requestSubmit();
      document.querySelector('[data-add="battery"]').click();await wait(350);
      document.getElementById('settingsButton').click();document.getElementById('themeSetting').value='dark';document.getElementById('themeSetting').dispatchEvent(new Event('change'));
      document.getElementById('uiScaleSetting').value='125';document.getElementById('uiScaleSetting').dispatchEvent(new Event('change'));
      const titleBar=document.getElementById('titleBarSetting');titleBar.checked=true;titleBar.dispatchEvent(new Event('change'));
      await until(()=>document.body.classList.contains('desktop-frameless'),'隐藏标题栏未应用');
      const settings=document.getElementById('settingsDialog');
      if(document.body.classList.contains('windows-frameless')){
        const content=document.getElementById('settingsContent');
        const header=settings.querySelector('.settings-header'),feature=document.getElementById('experimentalMeterEditorSetting');
        await until(()=>getComputedStyle(settings).transform==='none','设置窗口未完成展开');
        content.scrollTop=content.scrollHeight;
        const headerTop=header.getBoundingClientRect().top,scrollTop=content.scrollTop;
        check(scrollTop>0,'未能滚动到电表改装开关');
        for(const enabled of [true,false]){
          feature.focus();feature.click();await wait(50);
          check(feature.checked===enabled&&settings.scrollTop===0&&Math.abs(content.scrollTop-scrollTop)<1&&
            Math.abs(header.getBoundingClientRect().top-headerTop)<1,'切换电表改装时设置标题或滚动位置改变');
        }
      }
      settings.close();await wait(250);
      check(document.documentElement.dataset.theme==='dark','深色主题未应用');
      sessionStorage.setItem('system-smoke-reload','1');location.reload();return;
    }
    await wait(400);
    check(document.getElementById('activeExperimentName').textContent==='系统 WebView 验证','重载后实验丢失');
    check(document.querySelector('[data-component="e1"]'),'元件未保存');
    check(document.documentElement.dataset.theme==='dark','主题未保存');
    check(document.documentElement.style.getPropertyValue('--ui-scale')==='1.25'&&document.getElementById('uiScaleSetting').value==='125','UI 缩放未保存');
    await until(()=>document.body.classList.contains('desktop-frameless'),'标题栏设置未保存');
    const chrome=await invoke('desktop_window_state');
    check(!chrome.decorated,'原生标题栏仍然显示');
    for(const [side,actions] of [['Left',chrome.left],['Right',chrome.right]]){
      const actual=[...document.querySelectorAll(`#windowControls${side} button`)].map(button=>button.dataset.windowAction);
      check(JSON.stringify(actual)===JSON.stringify(actions),'窗口按钮顺序与桌面设置不一致');
    }
    if(chrome.macos)check(chrome.left.join(',')==='close,minimize,maximize'&&!chrome.right.length,'macOS 红绿灯未放在左侧');
    const caption=document.querySelector('.header-panel-content');
    const modalCaptions=[...document.querySelectorAll('dialog :is(.dialog-header,.settings-header)')];
    const modalDragRegions=()=>modalCaptions.every(header=>header.getAttribute('data-tauri-drag-region')==='deep');
    check(modalCaptions.length===document.querySelectorAll('dialog').length&&modalDragRegions(),'对话框标题栏缺少拖动区域');
    const brand=caption.querySelector('.brand');
    check(brand.tagName==='DIV'&&!brand.hasAttribute('tabindex'),'应用标题仍可点击或聚焦');
    check(caption.getAttribute('data-tauri-drag-region')==='deep'&&caption.contains(document.getElementById('layoutControls')),'完整顶栏拖动区域未启用');
    const grips=document.getElementById('windowResizeHandles');
    if(chrome.windows){
      check(!grips.hidden&&grips.children.length===8,'触屏缩放触区缺失');
      const start=await invoke('desktop_window_drag_start',{moving:false});
      await invoke('desktop_window_drag_apply',{
        moving:false,x:start.x+30,y:start.y+20,width:start.width-30,height:start.height-20
      });
      const resized=await invoke('desktop_window_drag_start',{moving:false});
      check(resized.x===start.x+30&&resized.y===start.y+20&&
        resized.width===start.width-30&&resized.height===start.height-20,'窗口左上角缩放未调整边界');
      await invoke('desktop_window_drag_apply',{
        moving:true,x:start.x,y:start.y,width:resized.width,height:resized.height
      });
      const moved=await invoke('desktop_window_drag_start',{moving:false});
      check(moved.x===start.x&&moved.y===start.y&&moved.width===resized.width&&
        moved.height===resized.height,'移动窗口改变了窗口尺寸');
      await invoke('desktop_window_drag_apply',{moving:false,x:moved.x,y:moved.y,width:moved.minWidth,height:moved.height});
      document.getElementById('settingsButton').click();
      const settings=document.getElementById('settingsDialog');
      await until(()=>settings.open&&settings.classList.contains('settings-compact'),'窄窗口未打开全尺寸设置页');
      check(settings.querySelector('.settings-header').getAttribute('data-tauri-drag-region')==='deep','全尺寸设置页无法从顶部拖动');
      settings.close();
      await invoke('desktop_window_drag_apply',{moving:false,x:moved.x,y:moved.y,width:moved.width,height:moved.height});
    }
    const headerToggle=document.getElementById('headerToggle');
    headerToggle.click();
    check(headerToggle.disabled&&!document.body.classList.contains('header-collapsed'),'窗口模式下允许收起顶栏');
    const data=JSON.parse(localStorage.getItem('circuit-lab-experiments-v2'));
    const {serializeExperiment}=await import('./files.js');
    check(await invoke('save_experiment',{content:serializeExperiment(data.experiments[0].state,'系统 WebView 验证'),name:'实验.json'}),'原生导出失败');
    document.querySelector('[data-add="resistor"]').click();document.querySelector('[data-tool="junction"]').click();
    for(const terminal of ['e1:0','r1:0','r1:1','e1:1'])document.querySelector(`[data-terminal="${terminal}"]`).dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    document.querySelector('[data-tool="select"]').click();document.querySelector('[data-component="e1"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    const flow=document.querySelector('.wire-flow');check(flow,'电流动画未显示');
    for(let i=0;i<20;i++){const input=document.getElementById('propertyRange');input.value=String(2+i*.4);input.dispatchEvent(new Event('input',{bubbles:true}));check(flow.isConnected&&document.querySelector('.wire-flow')===flow,'调节电压重建了电流动画');}
    const fullscreen=document.getElementById('fullscreenButton');
    fullscreen.click();
    await until(()=>fullscreen.getAttribute('aria-pressed')==='true','未进入全屏');
    check(grips.hidden,'全屏中仍有窗口缩放触区');
    check(!caption.hasAttribute('data-tauri-drag-region'),'全屏中仍可拖动窗口');
    check(modalCaptions.every(header=>!header.hasAttribute('data-tauri-drag-region')),'系统全屏时对话框仍尝试拖动窗口');
    headerToggle.click();
    check(!headerToggle.disabled&&document.body.classList.contains('header-collapsed'),'全屏时不能收起顶栏');
    fullscreen.click();
    await until(()=>fullscreen.getAttribute('aria-pressed')==='false','未退出全屏');
    check(headerToggle.disabled&&!document.body.classList.contains('header-collapsed'),'退出全屏后没有恢复顶栏');
    check(caption.getAttribute('data-tauri-drag-region')==='deep','退出全屏后没有恢复拖动区域');
    check(modalDragRegions(),'退出全屏后未恢复对话框拖动区域');
    const titleBar=document.getElementById('titleBarSetting');titleBar.checked=false;titleBar.dispatchEvent(new Event('change'));
    await until(async()=>(await invoke('desktop_window_state')).decorated,'原生标题栏未恢复');
    await until(()=>!caption.hasAttribute('data-tauri-drag-region'),'原生标题栏恢复后仍可拖动应用顶栏');
    const board=document.getElementById('board'),meterTab=document.getElementById('meterEditorButton');
    document.querySelector('[data-add="rangeSwitch"]').click();
    const throws=document.getElementById('switchThrowCount');
    check(throws.value==='3'&&board.querySelectorAll('[data-terminal^="o1:"]').length===4,'普通实验没有默认三档多掷开关');
    throws.value='4';throws.dispatchEvent(new Event('change'));
    check(board.querySelectorAll('[data-terminal^="o1:"]').length===5,'更改档位数量后接线柱没有更新');
    document.querySelector('[data-spdt-position="4"]').click();
    check(document.querySelector('[data-spdt-position="4"]').getAttribute('aria-pressed')==='true','普通实验无法直达多掷开关第四档');
    check(meterTab.parentElement.hidden,'电表改装默认应关闭');
    const experimental=document.getElementById('experimentalMeterEditorSetting');
    experimental.click();
    check(!meterTab.parentElement.hidden,'开启实验功能后电表改装入口未显示');
    meterTab.click();
    check(meterTab.getAttribute('aria-selected')==='true'&&board===document.getElementById('board')&&board.dataset.viewMode==='physical','改装没有复用实物画布');
    check(!board.querySelector('[data-component],[data-terminal]'),'空白改装画布含有预设元件');
    check(document.querySelector('[data-add="meter:capacitor"]')&&document.querySelector('[data-add="meter:householdKettle"]'),'改装元件库不完整');
    document.getElementById('meterSettingsButton').click();
    check(document.getElementById('meterSettingsDialog').open,'电表设置没有打开独立窗口');
    const meterSource=document.getElementById('meterSource');
    meterSource.value='stock:voltmeter:dual';document.getElementById('loadMeterSource').click();
    check(document.getElementById('meterEditorResult').textContent.includes('0–15 V'),'未加载双量程设计');
    document.getElementById('meterSettingsDialog').close();
    document.getElementById('schematicTab').click();
    check(board.dataset.viewMode==='schematic'&&meterTab.getAttribute('aria-selected')==='true','改装工作区无法切换电路图');
    check(board.querySelector('[data-component="g1"] .meter-letter')?.textContent==='G','电路图没有表头符号');
    document.getElementById('meterSymbolButton').click();
    check(board.getAttribute('aria-label')==='电路图符号画板'&&!document.querySelector('[data-tool="pen"]').hidden,'未进入符号画板');
    document.querySelector('[data-add="meter:text"]').click();
    check(board.dataset.tool==='text'&&document.querySelector('[data-add="meter:text"]').getAttribute('aria-pressed')==='true','符号画板无法选择文字工具');
    document.querySelector('[data-tool="hand"]').click();
    check(board.dataset.tool==='hand'&&document.querySelector('[data-layer="symbol-selection"]'),'符号画板无法切换平移工具');
    document.getElementById('meterFaceButton').click();
    const jack=board.querySelector('[data-component="f3"]');
    jack.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    document.getElementById('deleteSelected').click();
    check(!board.querySelector('[data-component="f3"]'),'无法删除表面接线柱');
    document.querySelector('[data-add="meter:dial"]').click();
    check(board===document.getElementById('board')&&document.getElementById('dialAdvancedButton'),'表面布局或表盘参数未加载');
    document.getElementById('dialAdvancedButton').click();
    check(document.getElementById('dialSettingsDialog').open&&document.querySelector('[aria-label="绑定表头"]'),'表盘高级设置未加载');
    const formula=document.querySelector('[aria-label="显示函数 y ="]');
    formula.value='6000000/(1001x) - 6000/1001';formula.dispatchEvent(new Event('change'));
    const spacing=document.querySelector('[aria-label="刻度分布"]');
    spacing.value='value';spacing.dispatchEvent(new Event('change'));
    const lower=document.querySelector('[aria-label="定义域下限（μA）"]');
    lower.value='50';lower.dispatchEvent(new Event('change'));
    const upper=document.querySelector('[aria-label="定义域上限（μA）"]');
    upper.value='900';upper.dispatchEvent(new Event('change'));
    const divisions=document.querySelector('[aria-label="刻度分格"]');
    divisions.value='100';divisions.dispatchEvent(new Event('change'));
    check(document.querySelector('[aria-label="标注数值个数"]')?.value==='4'&&document.querySelector('[aria-label="有效数字位数"]')?.value==='3','刻度标注参数未加载');
    document.getElementById('applyDialSettings').click();
    check(board.querySelectorAll('.component-group.selected .meter-tick:not(.meter-extreme-tick)').length===101,'表盘没有绘出 100 个完整分格');
    check(board.querySelector('.meter-formula-reading')?.textContent==='∞'&&
      board.querySelectorAll('.meter-extreme-tick').length===2&&
      document.querySelector('[data-add="meter:indicator"]'),'函数定义域、数值标注、域外极值或表面实物元件未加载');
    document.getElementById('mainExperimentButton').click();
    check(board.dataset.viewMode==='physical'&&board.querySelector('[data-component="e1"]'),'返回主实验后视图或电路丢失');
    await invoke('system_smoke_report',{report:{engine:navigator.userAgent,components:2,theme:'dark',uiScale:1.25,persistence:true,export:true,fullscreen:true,currentFlow:true,titleBar:true,windowGestures:chrome.windows,meterWorkbench:true}});
  }catch(error){await invoke('system_smoke_report',{report:{error:[String(error),error.stack].filter(Boolean).join('\n')}});}
})();
