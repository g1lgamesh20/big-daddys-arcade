/* Hall of Legends Control Deck — navigation only; preserves existing live widgets. */
(()=>{'use strict';
const deck=document.getElementById('arcade-control-deck');
if(!deck)return;
const tabs=[...deck.querySelectorAll('[data-deck]')], groups=[...deck.querySelectorAll('[data-deck-panel]')], dest=document.getElementById('deck-destinations');
let current='';
function hideShowcase(){document.body.classList.remove('deck-showcase-visible','deck-daily','deck-monthly','deck-trophies');}
function openSection(name){
 current=current===name?'':name;
 tabs.forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.deck===current)));
 groups.forEach(g=>g.hidden=g.dataset.deckPanel!==current);
 dest.hidden=!current;
 hideShowcase();
}
tabs.forEach(b=>b.addEventListener('click',()=>openSection(b.dataset.deck)));
function reveal(page,theme){
 document.body.classList.remove('deck-daily','deck-monthly','deck-trophies');
 document.body.classList.add('deck-showcase-visible','deck-'+theme);
 const dot=document.querySelector('[data-showcase-page="'+page+'"]');
 dot?.click();
 document.getElementById('arcade-showcase')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
}
function click(id){const el=document.getElementById(id);if(el){el.click();return true;}return false;}
function weekly(){
 hideShowcase();
 const details=document.getElementById('thursday-challenge-panel');
 if(details){details.open=true;details.scrollIntoView({behavior:'smooth',block:'start'});}
}
deck.addEventListener('click',e=>{
 const button=e.target.closest('[data-deck-action]');if(!button)return;
 switch(button.dataset.deckAction){
 case 'daily':reveal(0,'daily');break;
 case 'monthly':reveal(1,'monthly');break;
 case 'weekly':weekly();break;
 case 'hunters':reveal(3,'trophies');break;
 case 'showcase':click('achievement-showcase-open');break;
 case 'achievements':if(!click('achievement-showcase-open'))reveal(3,'trophies');break;
 case 'cards':click('player-see-all');break;
 case 'leaders':click('leaders-open');break;
 }
});
})();