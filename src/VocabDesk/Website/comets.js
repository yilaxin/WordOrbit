/* Life comets are private, opt-in, local-only records; the scene is mounted only here. */
(()=>{
  'use strict';
  const C=CometsCore,S=CometsStore,L=CometLooks,root=document.getElementById('cometsContent');
  const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const $=id=>document.getElementById(id),button=(action,label,extra='')=>`<button type="button" class="secondary-btn" data-comets-action="${action}" ${extra}>${label}</button>`;
  const ranges = {
    week: { days: 7, label: '最近 7 天', list: '本周清单' },
    month: { days: 30, label: '最近 30 天', list: '近 30 天清单' },
    day: { days: 1, label: '单日', list: '当天清单' }
  };
  let active=false,busy=false,epoch=0,scene=null,entries=[],date=C.localDate(),range='week',editing=null,editorInitial='';
  let displayedRange = null;
  let previewRAF=0,previewTime=0,previewLast=0,previewVisible=false,previewDraws=0;
  const previewReduced=matchMedia('(prefers-reduced-motion: reduce)');
  function stopPreview(){if(previewRAF)cancelAnimationFrame(previewRAF);previewRAF=0;previewLast=0;}
  function previewAllowed(){return $('cometsEditor').open&&$('cometsLookOptions')?.open&&previewVisible&&!document.hidden&&!previewReduced.matches&&document.body.dataset.motion!=='off';}
  function drawPreview(now=0){previewRAF=0;if(!$('cometsEditor').open)return;const canvas=$('cometsLookPreview'),w=Math.max(1,canvas.clientWidth),h=140,dpr=Math.min(devicePixelRatio||1,1.25);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);if(!now||now-previewLast>=1000/24){if(previewLast&&now)previewTime+=Math.min((now-previewLast)/1000,.1);previewLast=now;L.preview(ctx,$('cometsField_appearance').value,w,h,previewTime);previewDraws++;}if(previewAllowed())previewRAF=requestAnimationFrame(drawPreview);}
  function refreshPreview(){stopPreview();const canvas=$('cometsLookPreview');if($('cometsEditor').open&&$('cometsLookOptions')?.open)drawPreview();else if(canvas)canvas.width=canvas.height=0;}
  function setAppearance(id){const look=L.get(id);$('cometsField_appearance').value=look.id;$('cometsLookSummary').textContent=look.name;$('cometsLookName').textContent=look.name;$('cometsLookDescription').textContent=look.description;$('cometsLookChoices').querySelectorAll('input').forEach(input=>{input.checked=input.value===look.id;});previewTime=0;refreshPreview();}
  function mountAppearance(){if($('cometsLookChoices'))return;const panel=document.createElement('details');panel.id='cometsLookOptions';panel.className='comets-looks-panel';panel.innerHTML=`<summary><span>彗星外观 · <strong id="cometsLookSummary"></strong></span><small>展开挑选</small></summary><fieldset class="comets-looks"><legend>为这段回忆选个外观</legend><input id="cometsField_appearance" type="hidden"/><div class="comets-look-preview"><canvas id="cometsLookPreview" aria-label="所选彗星外观预览"></canvas><div><strong id="cometsLookName"></strong><span id="cometsLookDescription"></span></div></div><div id="cometsLookChoices">${L.catalog.map(look=>`<label class="comets-look-option"><input type="radio" name="cometLook" value="${look.id}"/><span>${L.icon(look.id,'editor')}<strong>${look.name}</strong><small>${look.description.split(' · ')[0]}</small></span></label>`).join('')}</div><div class="comets-look-help"><small>默认优先选择当前星空中较少的类型，保存后固定。外观不代表记忆熟练度。</small><button type="button" class="secondary-btn" id="cometsLookSuggest">帮我选一个 ↻</button></div></fieldset>`;$('cometsField_title').closest('label').after(panel);panel.addEventListener('toggle',refreshPreview);panel.addEventListener('change',event=>{if(event.target.name==='cometLook')setAppearance(event.target.value);});$('cometsLookSuggest').onclick=()=>setAppearance(L.choose(entries.filter(entry=>entry.id!==editing?.id),Math.random(),$('cometsField_appearance').value));new IntersectionObserver(values=>{previewVisible=values[0].isIntersecting;refreshPreview();}).observe($('cometsLookPreview'));new ResizeObserver(refreshPreview).observe($('cometsLookPreview'));}
  document.addEventListener('visibilitychange',refreshPreview);previewReduced.addEventListener('change',refreshPreview);new MutationObserver(refreshPreview).observe(document.body,{attributes:true,attributeFilter:['data-motion']});
  function notify(text){const toast=$('toast');toast.textContent=text;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),4500);const message=$('cometsMessage');if(message)message.textContent=text;}
  function unmount(){scene?.dispose();scene=null;entries=[];displayedRange=null;}
  function shell(){root.innerHTML=`<div class="section-head"><div><p class="eyebrow">LITTLE MOMENTS, A WIDER UNIVERSE</p><h1 id="cometsHeading">生活彗星</h1><p class="lede">遇见一件小事，留下一句英语。让最近的生活片段在同一片星空里相遇。</p></div><button type="button" class="primary-btn" data-comets-action="new">＋ 记录一颗彗星</button></div><div class="comets-toolbar panel"><div class="comets-date-controls"><label>日期范围 <select id="cometsRange">${Object.entries(ranges).map(([key, view])=>`<option value="${key}" ${range===key?'selected':''}>${view.label}</option>`).join('')}</select></label>${button('previous','←','aria-label="上一个日期范围"')}<label>截至日期<input id="cometsDate" type="date" min="1900-01-01" max="9999-12-31" value="${date}" /></label>${button('next','→','aria-label="下一个日期范围"')}${button('today','回到今天')}</div><div class="comets-backups">${button('export','独立备份 ↓')}${button('import','恢复备份 ↑')}<input id="cometsImport" type="file" accept=".json,application/json" hidden /></div></div><p id="cometsMessage" class="neb-tip" role="status" aria-live="polite"></p><div class="comets-day-info"><strong id="cometsDayCount"></strong><label>有记录的日期 <select id="cometsDates" aria-label="跳转到有记录的日期"><option value="">选择日期</option></select></label></div><div id="cometsScene"></div><p class="neb-tip">只存本机 · 不自动联网翻译 · 与题库、我的星球和星云备份分开。更换电脑前，请先导出独立备份。</p>`;}
  async function loadRange(newId) {
    const token = ++epoch;
    const view = ranges[range], end = date, start = C.shiftDate(end, 1 - view.days);
    unmount();
    $('cometsDayCount').textContent = '';
    $('cometsScene').textContent = '正在打开星空…';
    try {
      const [summaries, dates] = await Promise.all([S.range(start, end), S.dates()]);
      if (!active || token !== epoch) return;
      entries = summaries.sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time)||a.id.localeCompare(b.id));
      displayedRange = { start, end };
      const dateLabel = start === end ? end : start + ' 至 ' + end;
      $('cometsDayCount').textContent = dateLabel + ' · ' + entries.length + ' 颗生活彗星';
      $('cometsDates').innerHTML = '<option value="">选择日期</option>' + dates.reverse().map(day =>
        `<option value="${e(day)}" ${day===end?'selected':''}>${e(day)}</option>`).join('');
      scene = CometScene.mount($('cometsScene'), entries, {
        listLabel: view.list,
        newId,
        read: async id => {
          const record = await S.get(id);
          return record && C.clean(record);
        },
        edit,
        remove: record => run('remove', record)
      });
      if (!entries.length) {
        const empty = document.createElement('div');
        empty.className = 'comets-empty';
        empty.innerHTML = '<strong>这段时间还没有彗星</strong><button type="button" class="primary-btn" data-comets-action="new">＋ 留下第一颗彗星</button>';
        $('cometsScene').querySelector('.cf-space').append(empty);
      }
    } catch (error) {
      if (active && token === epoch) {
        $('cometsScene').innerHTML = button('retry','重新加载');
        notify('星空未加载：' + error.message);
      }
    }
  }
  function clearEditor(){stopPreview();const canvas=$('cometsLookPreview');if(canvas)canvas.width=canvas.height=0;if($('cometsLookOptions'))$('cometsLookOptions').open=false;editing=null;editorInitial='';$('cometsForm').reset();$('cometsError').textContent='';}
  function edit(entry){if(busy)return;mountAppearance();editing=entry||null;const now=new Date();$('cometsEditorTitle').textContent=entry?'编辑生活彗星':'记录生活彗星';for(const key of ['title','context','english','meaning','tag','date','time'])$('cometsField_'+key).value=entry?.[key]??(key==='date'?date:key==='time'?String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0'):'');setAppearance(entry?L.resolve(entry):L.choose(entries));$('cometsError').textContent='';editorInitial=JSON.stringify([...$('cometsForm').elements].filter(n=>n.id.startsWith('cometsField_')).map(n=>n.value));scene?.editor(true);$('cometsEditor').showModal();$('cometsField_title').focus({preventScroll:true});$('cometsEditor').scrollTop=0;refreshPreview();}
  function closeEditor(){if(busy)return;const dirty=JSON.stringify([...$('cometsForm').elements].filter(n=>n.id.startsWith('cometsField_')).map(n=>n.value))!==editorInitial;if(dirty&&!confirm('放弃本次尚未保存的修改？'))return;$('cometsEditor').close();clearEditor();scene?.editor(false);}
  $('cometsEditorCancel').onclick=closeEditor;$('cometsEditorClose').onclick=closeEditor;$('cometsEditor').addEventListener('cancel',event=>{event.preventDefault();closeEditor();});
  $('cometsForm').addEventListener('submit',async event=>{
    event.preventDefault();if(busy)return;busy=true;$('cometsSave').disabled=true;
    try{const now=new Date().toISOString(),value={id:editing?.id||'comet-'+crypto.randomUUID(),createdAt:editing?.createdAt||now,updatedAt:now};for(const key of ['title','context','english','meaning','tag','date','time','appearance'])value[key]=$('cometsField_'+key).value;const record=C.clean(value);if(!editing&&await S.count()>=C.LIMIT)throw Error('最多保存 10,000 颗彗星，请先备份');const isNew=!editing;
      await S.commit({puts:[record]});
      if (!displayedRange || record.date < displayedRange.start || record.date > displayedRange.end) date=record.date;
      $('cometsDate').value=date;$('cometsEditor').close();clearEditor();
      await loadRange(isNew ? record.id : undefined);notify('彗星和外观已保存在本机。点击彗星，先回忆，再展开英文。');}catch(error){$('cometsError').textContent='尚未保存：'+error.message;}finally{busy=false;$('cometsSave').disabled=false;}
  });
  function download(pieces,part){const blob=new Blob(['{"format":"wordorbit-comets","version":1,"entries":[',pieces.join(','),']}'],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`wordorbit-comets-backup-${C.localDate()}-part${String(part).padStart(2,'0')}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
  async function backup(){if(!confirm('备份包含你的私人生活片段、英语记录和彗星外观，仅下载到本机。请妥善保存，不要上传公开仓库。继续？'))return;let pieces=[],bytes=0,offset=0,part=0;const encoder=new TextEncoder();while(true){const values=await S.page(null,offset,128);if(!values.length)break;offset+=values.length;for(const value of values){const json=JSON.stringify(C.clean(value)),size=encoder.encode(json).length;if(pieces.length&&bytes+size>18*1024*1024){download(pieces,++part);pieces=[];bytes=0;}pieces.push(json);bytes+=size+1;}}if(pieces.length||!part)download(pieces,++part);notify(`已导出 ${offset} 条记录，共 ${part} 个备份分卷；恢复时逐个导入。`);}
  async function restore(file){if(!file)return;if(file.size>C.MAX_BYTES)throw Error('每个备份分卷最多 20 MB');const incoming=C.parseBackup(JSON.parse(await file.text())),existing=await S.all(),added=C.merge(existing,incoming);if(!confirm(`恢复 ${added.length} 条新记录，跳过 ${incoming.length-added.length} 条重复记录？不会覆盖已有内容，也不会修改其他板块。`))return;await S.commit({puts:added});await loadRange();notify(`已恢复 ${added.length} 条；跳过 ${incoming.length-added.length} 条重复记录。可在“有记录的日期”中回看。`);}
  async function run(action,entry){if(busy)return;if(action==='new'){edit();return;}if(action==='import'){$('cometsImport').click();return;}busy=true;try{
    if(action==='export')await backup();
    else if(action==='remove'){if(entry&&confirm(`删除“${entry.title}”？删除后只能从你手动导出的彗星备份恢复。`)){await S.commit({removes:[entry.id]});await loadRange();notify('已删除这颗彗星。');}}
    else {
      if (action === 'today') date = C.localDate();
      if (action === 'previous' || action === 'next') date = C.shiftDate(date, ranges[range].days * (action === 'previous' ? -1 : 1));
      $('cometsDate').value = date;
      await loadRange();
    }
  }catch(error){notify('操作未完成：'+error.message);}finally{busy=false;}}
  root.addEventListener('click',event=>{const action=event.target.closest('[data-comets-action]')?.dataset.cometsAction;if(action)run(action);});
  root.addEventListener('change',async event=>{const target=event.target;if(busy)return;if(target.id==='cometsImport'){busy=true;try{await restore(target.files[0]);}catch(error){notify('恢复未完成：'+error.message);}finally{busy=false;target.value='';}}else if (['cometsRange','cometsDate','cometsDates'].includes(target.id)) {
      if (target.id === 'cometsRange') {
        if (!Object.hasOwn(ranges, target.value)) return;
        range = target.value;
      } else {
        if (!C.validDate(target.value)) {
          $('cometsDate').value = date;
          return;
        }
        date = target.value;
      }
      busy = true;
      try {
        $('cometsDate').value = date;
        await loadRange();
      } finally {
        busy = false;
      }
    }});
  const previous=showView;
  showView=function(name){if(active&&name!=='comets'&&(busy||$('cometsEditor').open)){notify('请先保存或关闭当前彗星编辑，再切换页面');return;}previous(name);const actual=document.querySelector('.view.active')?.id;if(actual==='view-comets'&&!active){active=true;shell();loadRange();}else if(actual!=='view-comets'&&active){active=false;++epoch;unmount();root.replaceChildren();clearEditor();}};
  window.WordOrbitComets={snapshot:()=>({active,loadedRecords:entries.length,total:entries.length,range,dates:displayedRange,scene:scene?.snapshot()||null,appearancePreview:{scheduled:!!previewRAF,draws:previewDraws}}),flush:()=>S.flush()};
})();
