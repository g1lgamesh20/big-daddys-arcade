/* Hall of Legends Control Deck: modal destinations preserve existing live content. */
(()=>{'use strict';
const deck=document.getElementById('arcade-control-deck');if(!deck)return;
const tabs=[...deck.querySelectorAll('[data-deck]')],groups=[...deck.querySelectorAll('[data-deck-panel]')],dest=document.getElementById('deck-destinations');
let current='',previousFocus=null;
function openSection(name){current=current===name?'':name;tabs.forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.deck===current)));groups.forEach(g=>g.hidden=g.dataset.deckPanel!==current);dest.hidden=!current;}
tabs.forEach(b=>b.addEventListener('click',()=>openSection(b.dataset.deck)));
const modal=document.createElement('div');modal.className='arcade-deck-dialog';modal.hidden=true;modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-labelledby','arcade-deck-modal-title');
modal.innerHTML='<div class="arcade-deck-dialog-inner"><div class="arcade-deck-dialog-head"><h2 id="arcade-deck-modal-title">ARCADE CHALLENGE</h2><button type="button" class="arcade-deck-close" aria-label="Close challenge window">✕</button></div><div id="arcade-deck-modal-content"></div></div>';
document.body.appendChild(modal);
const content=modal.querySelector('#arcade-deck-modal-content');
const showcase=document.getElementById('arcade-showcase');
const weekly=document.querySelector('.thursday-challenge');
const originalShowcase=showcase?.parentNode,originalWeekly=weekly?.parentNode;
const showcaseNext=showcase?.nextSibling,weeklyNext=weekly?.nextSibling;
function restore(){if(showcase&&originalShowcase&&showcase.parentNode===content)originalShowcase.insertBefore(showcase,showcaseNext);if(weekly&&originalWeekly&&weekly.parentNode===content)originalWeekly.insertBefore(weekly,weeklyNext);}
function close(){if(modal.hidden)return;modal.hidden=true;document.body.classList.remove('arcade-deck-modal-open','deck-showcase-visible','deck-daily','deck-monthly','deck-trophies');restore();previousFocus?.focus?.();}
function openModal(title,element,theme){if(!element)return;previousFocus=document.activeElement;restore();content.appendChild(element);modal.querySelector('h2').textContent=title;modal.dataset.theme=theme;modal.hidden=false;document.body.classList.add('arcade-deck-modal-open');if(element===showcase)document.body.classList.add('deck-showcase-visible');modal.querySelector('.arcade-deck-close').focus();}
modal.querySelector('.arcade-deck-close').addEventListener('click',close);
modal.addEventListener('click',e=>{if(e.target===modal)close();});
document.addEventListener('keydown',e=>{if(modal.hidden)return;if(e.key==='Escape'){e.preventDefault();close();}else if(e.key==='Tab'){const focusable=[...modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled])')].filter(x=>x.getClientRects().length);if(!focusable.length)return;const first=focusable[0],last=focusable[focusable.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
function showPage(page,title,theme){openModal(title,showcase,theme);showcase?.querySelector('[data-showcase-page="'+page+'"]')?.click();}
function click(id){const el=document.getElementById(id);if(el){el.click();return true;}return false;}
deck.addEventListener('click',e=>{const b=e.target.closest('[data-deck-action]');if(!b)return;switch(b.dataset.deckAction){
case 'daily':showPage(0,'BEAT THE CHAMPION!','daily');break;
case 'monthly':showPage(1,'GAME OF THE MONTH!','monthly');break;
case 'weekly':if(weekly){openModal('THURSDAY ARCADE CHALLENGE!',weekly,'weekly');const d=document.getElementById('thursday-challenge-panel');if(d)d.open=true;}break;
case 'hunters':showPage(3,'TROPHY HUNTERS','hunters');break;
case 'achievements':click('achievement-showcase-open');break;
case 'cards':click('player-see-all');break;
case 'leaders':click('leaders-open');break;
}});
})();