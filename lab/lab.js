import {mid,weights,widths,instance,move,outline,inspect,runs} from './geometry.js'

const $=id=>document.getElementById(id)
const svg=$('editor'), cuts={}, snap=structuredClone
const proofs=['Raveo  radio  Reason  Praha','nnonnonoo  HHOOHOHO','Praha  ráno  prostor  Říčany','Narrow headlines 1985','Italics  aoes  Raveo','Ra  Rá  Rä  Re  Ro  ra  rá  ro  re  Pr  Ty  Ta']
let cut='roman',o=32,w=620,d=115,char='a',selected=null,zoom=1,pan=[0,0],drag=null,space=false
let ref=null,refSerial=0,logo='',active,shape,stats,scale,origin,busy=false
const current=()=>cuts[cut], id=()=>mid(o,w,d), master=()=>current().data.masters[id()]
const name=()=>current().data.chars[char], base=()=>master()?.glyphs[name()]
const canEdit=()=>!!(base()?.paths.length&&!base().parts.length)
const isDirty=c=>JSON.stringify(c.edits)!==c.saved
const pressed=el=>el.getAttribute('aria-pressed')==='true'
const press=(el,on)=>el.setAttribute('aria-pressed',String(on))
const round=Math.round
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v))
const other=()=>cut==='roman'?'italic':'roman'
function message(text=''){$('message').hidden=!text;$('message').textContent=text}
async function request(path,body){
  const res=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  const obj=await res.json()
  if(!res.ok)throw Error(obj.error||'Request failed')
  return obj
}
function status(){
  const c=current()
  $('state').textContent=busy?'Working…':isDirty(c)?'Unsaved changes':cuts[other()]&&isDirty(cuts[other()])?'Unsaved '+other():'Saved'
  $('undo').disabled=!c.undo.length||busy
  $('redo').disabled=!c.redo.length||busy
  $('save').disabled=!isDirty(c)||busy
  $('build').disabled=busy
  $('lab').inert=busy
}
async function load(face){
  busy=true;$('lab').inert=true
  $('state').textContent='Loading '+face+'…'
  try{
    if(!cuts[face]){
      const [data,state]=await Promise.all([request('/api/data?cut='+face),request('/api/state?cut='+face)])
      cuts[face]={data,...state,saved:JSON.stringify(state.edits),undo:[],redo:[]}
    }
    cut=face
    const list=Object.keys(current().data.chars).filter(c=>c!==' ')
    $('glyph').replaceChildren(...list.map(c=>new Option('Glyph  ·  '+c,c)))
    $('download').href='/api/font?cut='+face
    $('download').download='RaveoLab'+(face==='roman'?'':'-Italic')+'-VF.ttf'
    message();changeView()
  }catch(e){message(e.message)}
  finally{busy=false;if(current())status()}
}
async function persist(build){
  if(busy||!current())return
  const c=current()
  busy=true;status();message()
  try{
    if(isDirty(c)){
      $('state').textContent='Saving…'
      const result=await request('/api/save?cut='+cut,{revision:c.revision,edits:c.edits})
      c.revision=result.revision;c.saved=JSON.stringify(c.edits)
    }
    if(build){
      $('state').textContent='Building '+cut+'…'
      await request('/api/build?cut='+cut,{revision:c.revision})
      sampleVersion++
      if(reading())loadSpecimen()
      $('download').click()
    }
  }catch(e){message(e.message)}
  finally{busy=false;status()}
}
function checkpoint(){
  const c=current()
  c.undo.push({edits:snap(c.edits),o,w,d,char,selected,pair:$('pair').value})
  if(c.undo.length>80)c.undo.shift()
  c.redo=[]
}
function historyStep(direction){
  const c=current(),to=direction==='undo'?'redo':'undo'
  if(busy||!c[direction].length)return
  c[to].push({edits:snap(c.edits),o,w,d,char,selected,pair:$('pair').value})
  const step=c[direction].pop()
  c.edits=step.edits;o=step.o;w=step.w;d=step.d;char=step.char;selected=step.selected
  $('pair').value=step.pair
  changeView(false)
}
function edit(){return current().edits[id()]??={glyphs:{},kern:{}}}
function patch(){
  const m=edit()
  return m.glyphs[name()]??={paths:snap(base().paths),advance:base().advance}
}
function changeView(reset=true){
  if(reset){zoom=1;pan=[0,0];selected=null}
  $('glyph').value=char
  $('weight').value=w;$('width').value=d
  for(const el of $('shortcuts').children)press(el,el.textContent===char)
  for(const el of $('face').children)press(el,el.dataset.face===cut)
  for(const el of $('optical').children)press(el,+el.dataset.o===o)
  $('overlay').querySelector('[value=logo]').disabled=char!=='a'
  if(char!=='a'&&$('overlay').value==='logo')$('overlay').value=''
  ref=null
  render()
  reference()
}
async function reference(){
  const ticket=++refSerial,source=$('overlay').value
  ref=null
  if(source==='inter'||source==='release'){
    try{
      const answer=await request('/api/ref?'+new URLSearchParams({cut,char,w,d,o}))
      if(ticket!==refSerial)return
      ref=answer[source]
      if(!ref){message('Reference unavailable. Inter requires the local Inter 4.1 files.');$('overlay').value=''}
      else message()
    }catch(e){message(e.message)}
  }
  draw()
}
function svgPath(g){return '<path d="'+outline(g.paths)+'"/>'}
function draw(){
  if(reading())return
  const width=svg.clientWidth,height=svg.clientHeight
  const xHeight=o===32?1056:1118
  const top=Math.max(xHeight,round(stats.yMax/100)*100)
  const bottom=Math.min(0,round(stats.yMin/100)*100)
  if(!drag||drag.pan){
    scale=Math.min((height-62)/(top-bottom+80),(width-106)/(shape.advance+170))*zoom
    origin=[width/2-shape.advance*scale/2+pan[0],height/2+(top+bottom)*scale/2+pan[1]]
  }
  const [ox,oy]=origin, loc=(x,y)=>[ox+x*scale,oy-y*scale]
  const group='translate('+ox+' '+oy+') scale('+scale+' '+(-scale)+')'
  let html='<defs><pattern id="grid" width="17" height="17" patternUnits="userSpaceOnUse" x="'+ox+'" y="'+oy+'"><circle r=".85" cx="1" cy="1" fill="#d9dce1"/></pattern></defs><rect width="100%" height="100%" fill="url(#grid)"/>'
  for(const x of [ox,ox+scale*shape.advance]){
    html+='<path d="M'+x+' 0V'+height+'" stroke="#bfc6d1" stroke-dasharray="4 4"/>'
  }
  for(const [y,label] of [[1490,'Cap'],[xHeight,'x-height'],[0,'Baseline'],[-494,'Descender']]){
    const v=oy-y*scale
    if(v<0||v>height)continue
    html+='<path d="M0 '+v+'H'+width+'" stroke="#c7cdd7"/><g fill="#727782" font-family="ui-monospace,monospace" font-size="10"><text x="15" y="'+(v-7)+'">'+label+'</text><text x="'+(width-15)+'" text-anchor="end" y="'+(v-7)+'">'+y+'</text></g>'
  }
  html+='<g transform="'+group+'" fill="#17181a">'+svgPath(shape)
  let ghost=''
  if(ref)ghost='<path d="'+ref.d+'" transform="translate('+((shape.advance-ref.advance)/2)+' 0)"/>'
  if($('overlay').value==='original')ghost=svgPath(instance(current().data,{},o,w,d).glyph(name()))
  if($('overlay').value==='logo'&&char==='a'){
    const k=xHeight/26.6152
    ghost='<path d="'+logo+'" transform="translate('+(shape.advance/2)+' 0) scale('+k+' '+(-k)+') translate(-130.7065 -28.8689)"/>'
  }
  html+='<g stroke="#ff7036" fill="none" stroke-width="'+(1.7/scale)+'">'+ghost+'</g>'
  if(stats.comb)html+='<path d="'+stats.comb+'" fill="none" stroke="#fd7b38" stroke-width="'+(1/scale)+'"/>'
  html+='</g>'
  if(pressed($('points'))&&canEdit()){
    let lines='',dots=''
    shape.paths.forEach((p,j)=>p.forEach(([x,y,type],i)=>{
      const [u,v]=loc(x,y),chosen=selected?.[0]===j&&selected[1]===i
      if(!type){
        const prev=p[(i+p.length-1)%p.length],q=prev[2]?prev:p[(i+1)%p.length]
        lines+='M'+u+' '+v+'L'+loc(q[0],q[1]).join(' ')
      }
      const marker=type===1?'<rect x="-3.6" y="-3.6" width="7.2" height="7.2"/>':'<circle r="'+(type?3.7:2.6)+'"/>'
      dots+='<g data-node="'+j+','+i+'" transform="translate('+u+' '+v+')" stroke="#3265fa" stroke-width="1.45" fill="'+(chosen?'#ffb049':type?'#fff':'#5686ff')+'"><circle r="8" fill="transparent" stroke="none"/>'+(chosen?'<circle r="7" stroke="#ff9e38" fill="none"/>':'')+marker+'</g>'
    }))
    html+='<path d="'+lines+'" fill="none" stroke="#4879ff" stroke-width="1.15"/>'+dots
  }
  svg.innerHTML=html
  $('fit').textContent=round(zoom*100)+'%'
}
function renderMatrix(){
  let idx=0
  for(const wt of weights)for(const wd of widths){
    const button=$('matrix').querySelectorAll('button')[idx++]
    const g=instance(current().data,current().edits,o,wt,wd).glyph(name())
    const end=Math.max(1580,stats.yMax+60),bottom=Math.min(-125,stats.yMin-45)
    const extent=Math.max(1850,g.advance+340)
    button.innerHTML='<svg viewBox="'+((g.advance-extent)/2)+' '+(-end)+' '+extent+' '+(end-bottom)+'"><g transform="scale(1 -1)" fill="currentColor">'+svgPath(g)+'</g></svg>'
    press(button,wt===w&&wd===d)
    button.classList.toggle('changed',!!current().edits[mid(o,wt,wd)]?.glyphs[name()])
  }
}
function proof(el,text,useKern){
  let x=0,paths='',previous='',missing=0
  for(const c of text.normalize('NFC')){
    const n=current().data.chars[c]
    if(!n){missing++;previous='';continue}
    const g=active.glyph(n)
    if(previous&&useKern)x+=active.kern(previous+c)
    paths+='<g transform="translate('+x+' 0)">'+svgPath(g)+'</g>'
    x+=g.advance;previous=c
  }
  el.setAttribute('viewBox','-180 -2030 '+Math.max(400,x+360)+' 2640')
  el.setAttribute('preserveAspectRatio',el===$('line')?'xMinYMid meet':'xMidYMid meet')
  el.setAttribute('aria-label',text)
  el.innerHTML='<g transform="scale(1 -1)" fill="currentColor">'+paths+'</g>'
  return missing
}
function live(){
  const missing=proof($('line'),$('sample').value,$('kern').checked)
  $('proofNote').textContent=missing?missing+' unsupported characters skipped':(o===32?'Display':'Text')+' / '+cut+' / '+w+' / '+d
  const pair=$('pair').value.normalize('NFC')
  const valid=pair.length===2&&[...pair].every(c=>current().data.chars[c])
  $('pairValue').disabled=!valid||!master()
  $('pairValue').value=valid?round(active.kern(pair)):''
  proof($('pairView'),pair,true)
  const delta=current().edits[id()]?.kern[pair]??0
  $('pairNote').textContent=!valid?'Enter two supported letters':!master()?'Interpolated pair':'Base '+(master().kern[pair]??0)+'  /  Adjustment '+(delta>0?'+':'')+delta
}
function render(){
  const c=current()
  active=instance(c.data,c.edits,o,w,d)
  shape=active.glyph(name())
  stats=inspect(shape.paths,pressed($('comb')))
  if(!shape.paths.length){stats={xMin:0,xMax:0,yMin:0,yMax:1000,ink:0,kinks:0}}
  $('mode').textContent=master()?'Master':'Interpolated'
  $('interpolation').hidden=!!master()
  $('weight').nextElementSibling.value=w;$('width').nextElementSibling.value=d
  $('advance').textContent=round(shape.advance)+' units'
  $('lsb').value=round(stats.xMin);$('rsb').value=round(shape.advance-stats.xMax)
  $('lsb').disabled=$('rsb').disabled=!canEdit()
  $('reset').disabled=!c.edits[id()]?.glyphs[name()]
  const node=selected&&canEdit()?shape.paths[selected[0]][selected[1]]:null
  $('pointTitle').textContent=node?['Handle','Corner','Smooth'][node[2]]+' · '+(selected[1]+1):!master()?'Preview':canEdit()?'Select a node':'Composite'
  $('x').disabled=$('y').disabled=!node
  $('x').value=node?.[0]??'';$('y').value=node?.[1]??''
  $('coords').textContent=(!master()?'Preview':!canEdit()?'Components':shape.paths.flat().length+' points')+'  /  '+round(stats.xMax-stats.xMin)+' × '+round(stats.yMax-stats.yMin)
  $('inspect').textContent='Ink '+(100*stats.ink/(Math.max(1,stats.yMax-stats.yMin)*Math.max(1,shape.advance))).toFixed(1)+'%  /  '+stats.kinks+' joins > 2°'
  if(reading())layoutSpecimen()
  draw();renderMatrix();live();status()
}

function movePoint(x,y){
  const [pi,i]=selected
  move(patch().paths[pi],i,clamp(round(x),-4096,6144),clamp(round(y),-4096,6144),$('lock').checked)
  render()
}
svg.onpointerdown=e=>{
  if(pressed($("measure"))&&!space)return
  if(busy||drag)return
  const mark=e.target.closest('[data-node]')
  const panning=space||e.button===1||(!mark&&zoom>1)
  selected=mark&&!panning?mark.dataset.node.split(',').map(Number):panning?selected:null
  if(panning||selected){
    svg.setPointerCapture(e.pointerId)
    drag={pan:panning,start:panning?[...pan]:snap(shape.paths[selected[0]][selected[1]]),x:e.clientX,y:e.clientY,changed:false}
    if(!panning)drag.path=snap(shape.paths[selected[0]])
  }
  svg.focus({preventScroll:true});render()
}
svg.onpointermove=e=>{
  if(!drag&&pressed($("measure")))return probe(e)
  if(!drag)return
  let dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(drag.pan){pan=[drag.start[0]+dx,drag.start[1]+dy];draw();return}
  if(!drag.changed&&Math.hypot(dx,dy)<1)return
  if(!drag.changed){checkpoint();drag.changed=true}
  if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0}
  patch().paths[selected[0]]=snap(drag.path)
  movePoint(drag.start[0]+dx/scale,drag.start[1]-dy/scale)
}
svg.onlostpointercapture=svg.onpointercancel=svg.onpointerup=()=>{drag=null}
function chooseMaster(wt,wd){w=wt;d=wd;changeView()}
$('matrix').innerHTML='<span></span>'+widths.map(v=>'<span>'+v+'</span>').join('')
for(const wt of weights){
  $('matrix').insertAdjacentHTML('beforeend','<span>'+wt+'</span>')
  for(const wd of widths){
    const button=document.createElement('button')
    button.setAttribute('aria-label','Weight '+wt+', width '+wd)
    button.onclick=()=>chooseMaster(wt,wd)
    $('matrix').append(button)
  }
}
for(const c of 'areonRs'){
  const button=document.createElement('button');button.textContent=c
  button.onclick=()=>{char=c;changeView()}
  $('shortcuts').append(button)
}
$('glyph').onchange=e=>{char=e.target.value;changeView()}
for(const el of $('face').children)el.onclick=()=>{if(cut!==el.dataset.face)load(el.dataset.face)}
for(const el of $('optical').children)el.onclick=()=>{o=+el.dataset.o;changeView()}
$('weight').oninput=e=>chooseMaster(+e.target.value,d)
$('width').oninput=e=>chooseMaster(w,+e.target.value)
const nearest=(vs,t)=>vs.reduce((a,b)=>Math.abs(a-t)<Math.abs(b-t)?a:b)
$('nearest').onclick=()=>chooseMaster(nearest(weights,w),nearest(widths,d))
$('overlay').onchange=reference
for(const key of ['comb','points','reverse'])$(key).onclick=()=>{
  press($(key),!pressed($(key)))
  if(key==='reverse')document.querySelector('.proof').classList.toggle('reversed',pressed($('reverse')))
  if(key==='points'&&!pressed($(key)))selected=null
  render()
}
$('plus').onclick=()=>{zoom=Math.min(6,zoom*1.35);draw()}
$('minus').onclick=()=>{zoom=Math.max(.5,zoom/1.35);draw()}
$('fit').onclick=()=>{zoom=1;pan=[0,0];draw()}
$('reset').onclick=()=>{checkpoint();delete edit().glyphs[name()];selected=null;render()}
$('x').onchange=$('y').onchange=()=>{
  if(!selected||!canEdit())return
  if(!$('x').value||!$('y').value){render();return}
  checkpoint();movePoint(+$('x').value,+$('y').value)
}
for(const key of ['lsb','rsb'])$(key).onchange=e=>{
  if(!canEdit()||!e.target.value){render();return}
  const before=key==='lsb'?stats.xMin:shape.advance-stats.xMax
  const delta=clamp(round(e.target.value-before),-shape.advance,6144-shape.advance)
  checkpoint()
  const g=patch()
  g.advance+=delta
  if(key==='lsb')for(const path of g.paths)for(const pt of path)pt[0]+=delta
  render()
}
$('pair').oninput=live
$('pairValue').onchange=e=>{
  const pair=$('pair').value.normalize('NFC')
  if(!master()||!e.target.value||e.target.disabled){live();return}
  checkpoint()
  const delta=clamp(round(+e.target.value)-(master().kern[pair]??0),-512,512)
  if(delta)edit().kern[pair]=delta
  else delete edit().kern[pair]
  render()
}
$('kern').onchange=live
$('presets').onchange=e=>{
  if(proofs[e.target.selectedIndex])$('sample').value=proofs[e.target.selectedIndex]
  else $('sample').focus()
  live()
}
$('sample').oninput=()=>{$('presets').value='Custom';live()}
$('undo').onclick=()=>historyStep('undo')
$('redo').onclick=()=>historyStep('redo')
$('save').onclick=()=>persist(false)
$('build').onclick=()=>persist(true)
window.addEventListener('keydown',e=>{
  if(!current()||busy||drag||$("sheet").open)return
  const key=e.key.toLowerCase(), mod=e.metaKey||e.ctrlKey
  if(mod&&key==='s'){e.preventDefault();document.activeElement?.blur();persist(false);return}
  if(reading()||e.target.isContentEditable||['INPUT','SELECT'].includes(e.target.tagName))return
  if(mod&&key==='z'){e.preventDefault();historyStep(e.shiftKey?'redo':'undo');return}
  if(mod||e.altKey)return
  if(key==='p')$('points').click()
  if(key==='c')$('comb').click()
  if(key===' '&&e.target.tagName!=='BUTTON'){space=true;svg.classList.add('pan');e.preventDefault()}
  if(key==='escape'){selected=null;render()}
  if(key.startsWith('arrow')&&selected&&canEdit()){
    const [x,y]=shape.paths[selected[0]][selected[1]]
    const step=e.shiftKey?10:1
    e.preventDefault();checkpoint()
    movePoint(x+step*((key==='arrowright')-(key==='arrowleft')),y+step*((key==='arrowup')-(key==='arrowdown')))
  }
})
function releaseSpace(){space=false;svg.classList.remove('pan')}
window.addEventListener('keyup',e=>{if(e.key===' ')releaseSpace()})
window.addEventListener('blur',releaseSpace)
window.addEventListener('beforeunload',e=>{
  if(Object.values(cuts).some(isDirty)){e.preventDefault();e.returnValue=''}
})
new ResizeObserver(()=>{if(shape)draw()}).observe(svg)
$('save').disabled=$('build').disabled=$('undo').disabled=$('redo').disabled=true
fetch('/wordmark-a.svg').then(r=>r.text()).then(s=>{
  logo=new DOMParser().parseFromString(s,'image/svg+xml').querySelector('path').getAttribute('d')
  if(shape)draw()
})

function probe(e){
  const box=svg.getBoundingClientRect()
  const x=e.clientX-box.left,y=e.clientY-box.top
  const [ox,oy]=origin
  const vertical=e.shiftKey
  const at=vertical?(x-ox)/scale:(oy-y)/scale
  const spans=runs(shape.paths,vertical?0:1,at)
  draw()
  const baseline=vertical?'M'+x+' 0V'+box.height:'M0 '+y+'H'+box.width
  const lines=spans.map(([a,b])=>vertical?'M'+x+' '+(oy-scale*a)+'V'+(oy-scale*b):'M'+(ox+scale*a)+' '+y+'H'+(ox+scale*b)).join('')
  svg.insertAdjacentHTML('beforeend','<path stroke="#989ca4" stroke-dasharray="3 3" d="'+baseline+'"/><path stroke="#ee5e2a" stroke-width="3" d="'+lines+'"/>')
  $('coords').textContent=(vertical?'X ':'Y ')+round(at)+'  /  Ink '+(spans.map(([a,b])=>round(b-a)).join(' · ')||'—')+' u'
}
$('measure').onclick=()=>{
  press($('measure'),!pressed($('measure')))
  svg.style.cursor=pressed($('measure'))?'crosshair':''
  render()
  if(pressed($('measure')))$('coords').textContent='Hover to measure · Shift for vertical'
}
svg.onpointerleave=()=>{if(pressed($('measure'))&&!drag)render()}

const styles=[
  ['Signature','roman',32,620,115],['Regular','roman',14,400,100],
  ['Compact Black','roman',32,900,85],['Compact Black Italic','italic',32,900,85]
]
const compareFonts=[]
async function compare(){
  if(!current()||busy)return
  $('compare').disabled=true
  try{
    $('compareText').value=$('sample').value
    for(const font of compareFonts)document.fonts.delete(font)
    compareFonts.length=0
    await Promise.all(['roman','italic'].flatMap(face=>['font','release'].map(async source=>{
      const font=new FontFace(source+face,'url(/api/'+source+'?cut='+face+'&v='+Date.now()+')')
      await font.load();document.fonts.add(font);compareFonts.push(font)
    })))
    $('rows').replaceChildren()
    for(const [label,face,size,weight,width] of styles){
      const section=document.createElement('section')
      section.innerHTML='<div class="label"><small>'+label+' · '+weight+' / '+width+' / '+size+'</small><button>Edit master ↗</button></div>'
      for(const source of ['release','font']){
        const line=document.createElement('div')
        line.className='line'
        line.innerHTML='<small>'+(source==='font'?'Lab':'2.0')+'</small><span></span>'
        const span=line.querySelector('span')
        span.style.fontFamily=source+face
        span.style.fontVariationSettings='"opsz" '+size+', "wght" '+weight+', "wdth" '+width
        section.append(line)
      }
      section.querySelector('button').onclick=()=>{
        $('sheet').close();$('sample').value=$('compareText').value;$('presets').value='Custom'
        if(reading())location.hash='editor'
        o=size;w=weight;d=width
        if(face!==cut)load(face)
        else changeView()
      }
      $('rows').append(section)
    }
    $('sheet').showModal()
    typeset()
  }catch(e){message(e.message)}
  finally{$('compare').disabled=false}
}
function typeset(){
  const nodes=[...$('rows').querySelectorAll('span')]
  if(!nodes.length)return
  for(const el of nodes){
    el.textContent=$('compareText').value
    el.style.fontSize='48px';el.style.whiteSpace='pre'
  }
  const ratio=Math.min(1,...nodes.map(el=>el.clientWidth/Math.max(1,el.scrollWidth)))
  for(const el of nodes){
    el.style.fontSize=Math.max(16,Math.floor(ratio*48))+'px'
    el.style.whiteSpace='pre-wrap'
  }
}
$('compare').onclick=compare
$('close').onclick=()=>$('sheet').close()
$('compareText').oninput=typeset
window.addEventListener('resize',()=>{if($('sheet').open)typeset()})

// Browser-shaped samples use the compiled fonts, including real accents and GPOS.
const paper=$('paper'), reading=()=>$('lab').classList.contains('reading')
const copy={
  en:['Field recordings  /  01',
    'Radio Praha',
    'Rain on a tram roof, a rolling suitcase, the rattle of a shutter. What does Prague sound like just before it wakes up?',
    'First tram to the river',
    'At a quarter past five, the city is quiet enough to hear the rails sing. A yellow light slides across the ceiling of a bakery on the corner. The baker opens the door with his elbow, carrying two trays of warm rolls.',
    'We follow the first tram down the hill. By the time we reach the river, the rain has stopped. A woman in a red coat is shaking an umbrella over the water.',
    '“I can tell which bridge we’re on with my eyes closed.”',
    'Back in the studio, we play the morning at half speed. Between the bell and the rush of the doors, someone in the last row is quietly counting in French.',
    'Ra Rá Rä Re Ro  ·  radio Praha  ·  05:15'],
  cs:['Terénní nahrávky  /  01',
    'Ráno v Praze',
    'Déšť na střeše tramvaje, kolečka kufru na dlažbě, rachot rolety. Jak zní Praha těsně před tím, než se probudí?',
    'První tramvaj k řece',
    'Je čtvrt na šest a venku je takové ticho, že slyšíme zpívat koleje. Po stropě pekárny na rohu přeběhne žluté světlo. Pekař otevírá dveře loktem, v rukou drží dva plechy teplých rohlíků.',
    'Jdeme za první tramvají dolů z kopce. Než dojdeme k řece, přestane pršet. Žena v červeném kabátě vyklepává deštník nad hladinou Vltavy.',
    '„I se zavřenýma očima poznám, po kterém mostě jedeme.“',
    'Ve studiu si ranní nahrávku pustíme poloviční rychlostí. Mezi cinknutím zvonku a syčením dveří někdo v poslední řadě potichu počítá francouzsky.',
    'Ra Rá Řá Ře Ří  ·  ráno září  ·  05:15']
}
const drafts=snap(copy)
const blocks=[...paper.querySelectorAll('[contenteditable]')]
function setStory(){
  const lang=$('story').value
  paper.lang=lang
  $('folio').textContent=copy[lang][0]
  blocks.forEach((el,i)=>el.textContent=drafts[lang][i+1])
}
blocks.forEach((el,i)=>el.oninput=()=>{drafts[paper.lang][i+1]=el.innerText})
$('story').onchange=setStory
$('restoreCopy').onclick=()=>{drafts[paper.lang]=snap(copy[paper.lang]);setStory()}
$('night').onclick=()=>press($('night'),paper.classList.toggle('night'))
function layoutSpecimen(){
  const match=$('matchBody').checked,style=paper.style
  const axes=(weight,size)=>'"wght" '+weight+', "wdth" '+d+', "opsz" '+size
  style.setProperty('--face',sampleFamily+cut)
  style.setProperty('--italic',sampleFamily+'italic')
  style.setProperty('--headingAxes',axes(w,o))
  for(const [role,weight,size] of [['body',400,14],['intro',450,21],['sub',620,21],['quote',480,24]]){
    style.setProperty('--'+role+'Axes',match?axes(w,o):axes(weight,size))
  }
  for(const key of ['headlineSize','bodySize','leading']){
    const el=$(key),value=el.value+(key==='leading'?'':'px')
    el.nextElementSibling.value=value
    style.setProperty('--'+(key==='headlineSize'?'headingSize':key),value)
  }
  style.fontKerning=$('useKerning').checked?'normal':'none'
  $('location').textContent=cut+'  /  '+w+'  /  '+d+'  /  '+(o===32?'Display':'Text')
  $('bodyNote').textContent=match?'All sizes use the selected axes.':'Body at 400 / '+d+' / Text. Width follows the heading.'
}
for(const key of ['headlineSize','bodySize','leading','matchBody','useKerning'])$(key).oninput=layoutSpecimen
let sampleVersion=0,sampleFamily='',sampleFaces=[],sampleRequest=0
async function loadSpecimen(){
  const token=++sampleRequest,source=$('edition').value,family='Specimen'+source+sampleVersion
  if(sampleFamily===family){paper.hidden=false;layoutSpecimen();return}
  paper.hidden=true
  try{
    const faces=await Promise.all(['roman','italic'].map(face=>
      new FontFace(family+face,'url(/api/'+source+'?cut='+face+'&v='+sampleVersion+')').load()))
    if(token!==sampleRequest)return
    for(const face of sampleFaces)document.fonts.delete(face)
    for(const face of faces)document.fonts.add(face)
    sampleFaces=faces;sampleFamily=family
    layoutSpecimen()
    paper.hidden=false
  }catch(e){if(token===sampleRequest)message('Could not load sample fonts. '+e.message)}
}
$('edition').onchange=loadSpecimen
function showView(samples){
  $('lab').classList.toggle('reading',samples)
  press($('sampleView'),samples);press($('glyphView'),!samples)
  if(samples)loadSpecimen()
  if(current())render()
  window.scrollTo(0,0)
}
$('sampleView').onclick=()=>{location.hash='samples'}
$('glyphView').onclick=()=>{location.hash='editor'}
window.addEventListener('hashchange',()=>showView(location.hash==='#samples'))
setStory()
showView(location.hash==='#samples')
load('roman')
