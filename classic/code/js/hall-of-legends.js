
(()=>{'use strict';const $=id=>document.getElementById(id),arena=document.querySelector('main.arena'),scene=$('scene'),hall=$('hall92'),veil=$('hall92Veil'),detail=$('hall92Detail'),back=$('hall92Back'),grit=$('hall92Grit'),temis=$('hall92Temis'),lectern=$('hall92Lectern');
if(!arena||!scene)return;
const entry=document.createElement('button');entry.id='hall92Entry';entry.type='button';entry.setAttribute('aria-label','Войти в Зал легенд через портрет победителя');scene.append(entry);
const entrances=[entry,$('hall92EntryTemis')];let currentEntrance=entry;let currentPortrait=grit;
const delay=ms=>new Promise(r=>setTimeout(r,ms));let mode='game',busy=false;function zoom(frames,options) {
  let animation;
  arena.classList.add('hall-moving');
  try { animation = arena.animate(frames,options); } catch {}
  return { cancel() { animation?.cancel(); arena.classList.remove('hall-moving'); } };
}
function safe(){const phase=window.BobrsNewDraft?.phase?.();return (phase==='idle'||phase==='choose')&&!arena.inert&&!$('intro-stage')&&!$('dlPhase')?.classList.contains('active')&&!$('finish')?.classList.contains('visible')&&!$('compare')?.classList.contains('visible')}
for(const [x,y] of [[18,55],[81,55],[21,41],[77,41],[27,64],[72,64],[50,59]]){const e=document.createElement('div');e.className='h92light';e.style.left=(x-7.5)+'%';e.style.top=(y-11)+'%';e.style.animationDelay=(-x/13)+'s';$('hall92World').append(e)}
for(let j=0;j<34;j++){const e=document.createElement('i');e.style.cssText=`--x:${Math.random()*96}%;--y:${22+Math.random()*72}%;--s:${1+Math.random()*1.8}px;--d:${6+Math.random()*9}s;--delay:${-Math.random()*15}s;--dx:${(Math.random()-.5)*80}px`;$('hall92Dust').append(e)}
async function open(event){if(busy||mode!=='game'||!safe())return;busy=true;mode='opening';currentEntrance=event.currentTarget;arena.inert=true;currentEntrance.blur();const anim=zoom([{transform:'scale(1)',transformOrigin:'50% 23%'},{transform:'scale(2.65)',transformOrigin:'50% 23%'}],{duration:1450,easing:'cubic-bezier(.45,.02,.2,1)',fill:'forwards'});await delay(690);veil.classList.add('active');await delay(880);anim.cancel();hall.classList.add('active');hall.inert=false;hall.setAttribute('aria-hidden','false');await delay(200);veil.classList.remove('active');await delay(900);mode='hall';busy=false;back.focus({preventScroll:true})}
async function close(){if(busy||mode!=='hall')return;busy=true;mode='closing';veil.classList.add('active');await delay(880);hall.inert=true;hall.setAttribute('aria-hidden','true');hall.classList.remove('active');const anim=zoom([{transform:'scale(2.65)',transformOrigin:'50% 23%'},{transform:'scale(1)',transformOrigin:'50% 23%'}],{duration:1450,easing:'cubic-bezier(.2,.65,.2,1)',fill:'forwards'});await delay(100);veil.classList.remove('active');await delay(1450);anim.cancel();arena.inert=false;mode='game';busy=false;currentEntrance.focus({preventScroll:true})}
function inspect(event) {
  if (busy || mode !== 'hall') return;
  currentPortrait = event.currentTarget;
  const second = currentPortrait === temis;
  const card = $('hall92Card');
  card.src = second ? 'media/cards/artemon.png' : 'media/cards/grit.png';
  card.alt = second ? 'Карточка Темиса' : 'Карточка Грита';
  mode = 'card';
  detail.inert = false;
  detail.setAttribute('aria-hidden','false');
  detail.classList.add('active');
  for (const control of [back, grit, temis, lectern]) control.inert = true;
  $('hall92CloseCard').focus({preventScroll:true});
}
function uninspect() {
  if (mode !== 'card') return;
  detail.classList.remove('active');
  detail.inert = true;
  detail.setAttribute('aria-hidden','true');
  for (const control of [back, grit, temis, lectern]) control.inert = false;
  mode = 'hall';
  currentPortrait.focus({preventScroll:true});
}
for (const entrance of entrances) entrance.addEventListener('click',open);
for (const portrait of [grit,temis]) portrait.addEventListener('click',inspect);
back.addEventListener('click',close);
$('hall92CloseCard').addEventListener('click',uninspect);
lectern.addEventListener('click', () => $('seasonChronicle')?.showModal());
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || $('seasonChronicle')?.open) return;
  if (mode === 'card') uninspect();
  else if (mode === 'hall') close();
});
// Hide access during resolving, cinematics and every other non-interactive phase.
function updateEntry(){const disabled=!safe();for(const entrance of entrances){if(entrance.disabled!==disabled)entrance.disabled=disabled;const tab=disabled?-1:0;if(entrance.tabIndex!==tab)entrance.tabIndex=tab}}updateEntry();const hallObserver=new MutationObserver(updateEntry);hallObserver.observe(scene,{subtree:true,childList:true,attributes:true,attributeFilter:['class','disabled','data-palette-side']});hallObserver.observe(arena,{attributes:true,attributeFilter:['inert']});hallObserver.observe(document.body,{childList:true});
})();
