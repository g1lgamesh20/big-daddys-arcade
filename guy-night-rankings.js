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
  let request = 0;
  async function load() {
    const token = ++request;
    status.textContent = 'Loading rankings…';
    try {
      const response = await fetch('./guy-night-rankings.json', {cache:'reload'});
      if (!response.ok) throw new Error('Rankings unavailable');
      const data = await response.json();
      if (!Array.isArray(data.rows) || !data.rows.length || !/^\d{4}-\d{2}-\d{2}$/.test(data.updated)) throw new Error('Invalid rankings');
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
        li.append(rank,player,movement);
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
