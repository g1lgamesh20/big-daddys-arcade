(() => {
  const open = document.getElementById('guy-night-rankings-open');
  const dialog = document.getElementById('guy-night-rankings-dialog');
  const list = document.getElementById('guy-night-rankings-list');
  const status = document.getElementById('guy-night-rankings-status');
  if (!open || !dialog || !list || !status) return;
  const close = dialog.querySelector('button');
  const dateLabel = date => new Intl.DateTimeFormat('en-US', {
    month:'short',day:'numeric',year:'numeric',timeZone:'UTC'
  }).format(new Date(date+'T12:00:00Z'));
  const levelColors = new Set(['red','orange','black','green','blue','purple','pink','grey','brown','white']);
  const pointsLabel = new Intl.NumberFormat('en-US');
  let request = 0;
  async function load() {
    const token = ++request;
    status.textContent = 'Loading rankings…';
    try {
      const response = await fetch('./guy-night-rankings.json', {cache:'reload'});
      if (!response.ok) throw new Error('Rankings unavailable');
      const data = await response.json();
      if (!Array.isArray(data.rows) || !data.rows.length || !/^\d{4}-\d{2}-\d{2}$/.test(data.updated)) throw new Error('Invalid rankings');
      const colors = new Map((Array.isArray(data.levels)?data.levels:[]).filter(l=>Number.isInteger(l.level)&&levelColors.has(l.color)).map(l=>[l.level,l.color]));
      const fragment = document.createDocumentFragment();
      const players = new Set();
      data.rows.forEach((entry,i) => {
        if (entry.rank !== i+1 || !/^[A-Z]{2,4}$/.test(entry.player) || players.has(entry.player) || !['','up','down'].includes(entry.movement)) throw new Error('Invalid row');
        players.add(entry.player);
        const li = document.createElement('li');
        li.className = 'gn-rank gn-rank-' + entry.rank;
        const rank = document.createElement('span');
        rank.className='gn-place';
        rank.textContent=entry.rank;
        const player=document.createElement('strong');
        player.textContent=entry.player;
        const movement=document.createElement('span');
        movement.className='gn-movement'+(entry.movement?' gn-'+entry.movement:'');
        movement.textContent=entry.movement==='up'?'↑':entry.movement==='down'?'↓':'';
        movement.setAttribute('aria-label',entry.movement==='up'?'Moved up':entry.movement==='down'?'Moved down':'No movement indicated');
        const identity=document.createElement('div');identity.className='gn-player';identity.append(player);
        const validPoints=Number.isSafeInteger(entry.points);
        const validLevel=Number.isSafeInteger(entry.level)&&entry.level>=1;
        if(validPoints){
          const points=document.createElement('span');points.className='gn-points';
          points.textContent=pointsLabel.format(entry.points)+' PTS';
          identity.append(points);
        }
        const color=validLevel?(entry.level>=20?'white':colors.get(entry.level)||'neutral'):'neutral';
        const level=document.createElement('span');level.className='gn-level gn-level-'+color;
        if(validLevel){
          const number=document.createElement('span');number.className='gn-level-number';number.textContent='LV '+entry.level;
          const name=document.createElement('span');name.className='gn-level-color';name.textContent=color==='neutral'?'':color.toUpperCase();
          level.append(number,name);level.setAttribute('aria-label','Level '+entry.level+(color==='neutral'?'':' — '+color));
        }else{level.hidden=true;}
        li.classList.toggle('gn-rank-with-level',validLevel);
        const reward=document.createElement('span');reward.className='gn-reward-pending';
        if(entry.rewardPending===true){reward.textContent='!';reward.title='Recently leveled up — reward pending';reward.setAttribute('aria-label','Recently leveled up — reward pending');}
        else reward.setAttribute('aria-hidden','true');
        li.append(rank,identity,level,reward,movement);
        fragment.append(li);
      });
      if (token !== request) return;
      list.replaceChildren(fragment);
      status.textContent='Spreadsheet snapshot · '+dateLabel(data.updated);
    } catch (_) {
      if (token !== request) return;
      status.textContent=list.children.length?'Refresh unavailable · Last loaded rankings shown':'Rankings unavailable. Please try again.';
    }
  }
  open.addEventListener('click', () => { if (!dialog.open) dialog.showModal(); load(); });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target===dialog && (event.clientX<dialog.getBoundingClientRect().left || event.clientX>dialog.getBoundingClientRect().right || event.clientY<dialog.getBoundingClientRect().top || event.clientY>dialog.getBoundingClientRect().bottom)) dialog.close(); });
})();
