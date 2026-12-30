/* PRODUCTION PREPARATION BRANCH ONLY. Not loaded by live index.html. Backend compatibility and security review required before activation. */
/* Stage 12 isolated Test Arcade Player Pass integration. DORMANT — not loaded by index.html.
 * Caller supplies the existing configured Supabase client, approved handles,
 * deployed Edge Function base URL and a real Turnstile token callback.
 * Do not enable until migrations, endpoints, operator bootstrap and tests pass.
 */
import { mountArcadeNewsOperator } from "./arcade-news-operator.js?v=news-touch-fix-20261228";
import { mountTriviaOperator } from "./daily-retro-trivia.js?v=foreground-20261229";
import { mountPlayerPass } from "./player-pass-ui.js?v=trophy-stability-20261229";
import { createPlayerPassTurnstile } from "./player-pass-turnstile.js";
import { mountOperatorGitHubLogin } from "./player-pass-github-operator.js";
import { installAdminControlRoomShortcut } from "./player-pass-admin-shortcut.js?v=rules-reset-room-20261204";
import { mountOperatorReadiness } from "./operator-readiness.js?v=watchdog-app-20261222";
import { mountDuelCutoffReview } from "./duel-cutoff-review.js?v=duel-cutoff-20261204";

// The reset button is mounted only for the existing verified DON operator.
// The database independently enforces DON's active GitHub-linked admin role.
function mountScoreRulesReset({host,supabase}) {
  const button=host?.querySelector("#arcade-reset-score-rules");
  const status=host?.querySelector("#arcade-reset-score-rules-status");
  if(!button||!status)return ()=>{};
  let active=true,busy=false;
  button.disabled=false;
  status.textContent="Requires every device to agree again on its next Hall entry. No push notification is sent.";
  const reset=async()=>{
    if(!active||busy||button.disabled||!host.isConnected)return;
    if(!window.confirm("Require all players to agree to the High Score Rules again on their next Hall entry?"))return;
    busy=true;button.disabled=true;status.textContent="Resetting the shared rules agreement…";
    try {
      // The trigger rotates the revision; RLS independently requires verified DON.
      const {data,error}=await supabase.from("arcade_score_rules_state")
        .update({revision:crypto.randomUUID()}).eq("singleton",true).select("revision").single();
      if(error||!data?.revision)throw Error("Reset not confirmed");
      window.arcadeResetScoreRulesAcceptance?.();
      if(active&&host.isConnected)status.textContent="✅ Reset confirmed. Every device will see the rules again on its next Hall entry.";
    } catch (_) {
      if(active&&host.isConnected)status.textContent="Reset could not be confirmed. Check your verified DON sign-in and try again.";
    } finally {
      busy=false;
      if(active&&host.isConnected)button.disabled=false;
    }
  };
  button.addEventListener("click",reset);
  return ()=>{
    active=false;
    button.removeEventListener("click",reset);
    button.disabled=true;
    status.textContent="Waiting for verified DON operator access.";
  };
}

export async function mountArcadePlayerPass({
  supabase, handles, endpoint, getTurnstileToken, turnstileSiteKey,
  redirectTo = "https://g1lgamesh20.github.io/big-daddys-arcade/",
}) {
  if (!supabase?.auth || !Array.isArray(handles) || !endpoint ||
      (typeof getTurnstileToken !== "function" && !turnstileSiteKey)) {
    throw new Error("Player Pass integration prerequisites missing");
  }
  const panel = document.querySelector("#arcade-settings-panel > .arcade-settings-body");
  if (!panel) throw new Error("Arcade Control Panel missing");
  if (document.getElementById("arcade-player-pass-host")) {
    throw new Error("Player Pass already mounted");
  }

  const host = document.createElement("div");
  host.id = "arcade-player-pass-host";
  panel.append(host);
  // The public panel order is: existing controls, Player Pass,
  // Cloudflare verification, operator GitHub login, DON-only robot.
  // Operator tools are mounted in the guarded Developer Control Room only.
  const loginHost = document.createElement("div");
  loginHost.id = "arcade-operator-login-host";
  const operatorHost = document.createElement("div");

  // Roll back partial UI mounts if the operator shortcut cannot initialize.
  let login, pass, shortcut, authSubscription, turnstileWidget;
  let tokenProvider = getTurnstileToken;
  let operatorGeneration = 0;
  let newsCleanup = null;
  function clearNewsOperator(){newsCleanup?.();newsCleanup=null;}
  async function refreshOperator() {
    const current = ++operatorGeneration;
    clearNewsOperator();
    operatorHost.replaceChildren();
    window.dispatchEvent(new CustomEvent('arcade-verified-admin-changed',{detail:{verified:false}}));
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData?.user || userData.user.is_anonymous ||
          !userData.user.app_metadata?.providers?.includes("github")) return;
      const { data, error } = await supabase.rpc("arcade_my_player_pass_role");
      if (current !== operatorGeneration || error) return;
      const role = Array.isArray(data) ? data[0] : data;
      if (role?.iscored_handle !== "DON" || role?.is_admin !== true) return;
      if (current !== operatorGeneration || !host.isConnected) return;
      window.dispatchEvent(new CustomEvent('arcade-verified-admin-changed',{detail:{verified:true}}));
      // Arcade News is now managed only from its own DON-only button.
      newsCleanup=mountArcadeNewsOperator({supabase});
      // Keep code issuance inside the DON-only Developer Control Room, never in the public panel.
      const developerRoom = document.getElementById("arcade-developer-control");
      if (!developerRoom) return;
      // The operator tools must live INSIDE the existing Developer Control Room
      // details, not beside it where they would appear when the room is opened.
      let inner = developerRoom.querySelector("#arcade-developer-control-inner");
      if (!inner) {
        const template = document.getElementById("arcade-developer-template");
        if (!template) return;
        developerRoom.append(template.content.cloneNode(true));
        inner = developerRoom.querySelector("#arcade-developer-control-inner");
      }
      if (!inner) return;
      inner.querySelector(".arcade-control-room").append(operatorHost);
      function group(title,description){
        const section=document.createElement('details');section.className='arcade-operator-group';
        const summary=document.createElement('summary');summary.textContent=title;
        const note=document.createElement('p');note.textContent=description;
        const contents=document.createElement('div');section.append(summary,note,contents);operatorHost.append(section);return contents;
      }
      const health=group('🩺 SYSTEM HEALTH','Read-only snapshot of scheduled refreshes, notifications and independent recovery.');
      mountOperatorReadiness({host:health,supabase});
      const players=group('👥 PLAYER PASS & DEVICES','Issue or manage player activation codes and registered push devices.');
      mountPlayerPass({
        host: players, supabase, handles, endpoint, getTurnstileToken: tokenProvider,
        operatorHost: players, operatorEnabled: true, operatorOnly: true, operatorSupabase: supabase,
      }).remove(); // Operator controls remain inside the guarded room.
      const extras=group('🎂 TRIVIA & BIRTHDAY PREVIEWS','Check trivia stock and preview the displays without awarding real trophies.');
      mountTriviaOperator({host:extras,supabase});
      window.arcadeBirthdaySpotlight?.mountPreview(extras);
      const duels=group('⚔️ DUEL REVIEW & CORRECTIONS','Review cutoff evidence and correct badges only when a verified mistake or violation occurred.');
      mountDuelCutoffReview({host:duels,supabase});
      const badges=document.createElement('section');
      badges.style.cssText='margin:16px 0;padding:14px;border:1px solid #ff58c9;border-radius:12px';
      const title=document.createElement('h3');title.textContent='⚔️ DUEL BADGE CORRECTIONS';
      const refresh=document.createElement('button');refresh.type='button';refresh.textContent='LOAD ACTIVE BADGES';
      const status=document.createElement('p');status.setAttribute('role','status');
      const list=document.createElement('div');badges.append(title,refresh,status,list);duels.append(badges);
      async function load(){
        refresh.disabled=true;list.replaceChildren();status.textContent='Loading…';
        try{
          const {data,error}=await supabase.rpc('arcade_duel_active_badges');if(error)throw error;
          if(!badges.isConnected)return;
          status.textContent=data.length?data.length+' active badges':'No active badges.';
          for(const b of data){
            const row=document.createElement('p');row.textContent=b.player+' • '+b.badge+' • '+b.game_name+' vs '+b.opponent+' ';
            const revoke=document.createElement('button');revoke.type='button';revoke.textContent='REVOKE';
            revoke.addEventListener('click',async()=>{
              const reason=window.prompt('Reason for revoking '+b.player+'’s '+b.badge+' badge?');
              if(!reason?.trim()||reason.trim().length>500||!badges.isConnected)return;
              revoke.disabled=true;
              try{
                const {data,error}=await supabase.rpc('arcade_duel_revoke_badge',{p_duel_id:b.duel_id,p_player:b.player,p_badge:b.badge,p_reason:reason.trim()});
                if(error||data!==true)throw Error('Revocation not confirmed');
                await load();
              }catch(_){status.textContent='Revocation not confirmed. Check verified DON access.';revoke.disabled=false;}
            });row.append(revoke);list.append(row);
          }
        }catch(_){status.textContent='Badge lookup unavailable.';}
        finally{refresh.disabled=false;}
      }
      refresh.addEventListener('click',load);
      const manualBadges=group('🏅 BADGE MANAGEMENT','Assign or remove Honorless Dog, Scumbag of the Week, Hero of the Week, Have You Seen Me? and Unfashionably Late. Badges remain active until manually removed or, for exclusive weekly titles, reassigned.');
      const dog=document.createElement('section');dog.style.cssText='margin:16px 0;padding:14px;border:1px solid #ff6464;border-radius:12px';
      const dogTitle=document.createElement('h3');dogTitle.textContent='🐕 THE HONORLESS DOG';
      const dogNote=document.createElement('p');dogNote.textContent='Only for confirmed Duel honor-code violations. This badge does not expire. No notification is sent.';
      const dogSelect=document.createElement('select');dogSelect.setAttribute('aria-label','Select player for Honorless Dog');
      const dogLoad=document.createElement('button');dogLoad.type='button';dogLoad.textContent='LOAD PLAYERS';
      const dogIssue=document.createElement('button');dogIssue.type='button';dogIssue.textContent='ISSUE BADGE';dogIssue.disabled=true;
      const dogPardon=document.createElement('button');dogPardon.type='button';dogPardon.textContent='PARDON PLAYER';dogPardon.disabled=true;
      const dogStatus=document.createElement('p');dogStatus.setAttribute('role','status');
      let dogRows=[],dogBusy=false;
      function dogButtons(){const row=dogRows.find(x=>x.player===dogSelect.value);dogIssue.disabled=dogBusy||!row||row.active;dogPardon.disabled=dogBusy||!row||!row.active;}
      async function refreshDog(){
        dogBusy=true;dogButtons();dogLoad.disabled=true;dogStatus.textContent='Loading verified players…';
        try{const {data,error}=await supabase.rpc('arcade_honorless_dog_players');if(error||!Array.isArray(data))throw Error('Unavailable');
          if(!dog.isConnected)return;
          const previous=dogSelect.value;dogRows=data;dogSelect.replaceChildren();
          for(const row of data){const option=document.createElement('option');option.value=row.player;option.textContent=row.player+(row.active?' — 🐕 ACTIVE':'');dogSelect.append(option);}
          if(data.some(row=>row.player===previous))dogSelect.value=previous;
          dogStatus.textContent='Select a player. '+data.filter(row=>row.active).length+' active Dog badge(s).';
        }catch(_){dogRows=[];dogStatus.textContent='Unable to load verified players.';}
        finally{dogBusy=false;dogLoad.disabled=false;dogButtons();}
      }
      async function actDog(action){
        const row=dogRows.find(x=>x.player===dogSelect.value);
        if(dogBusy||!row||!dog.isConnected||row.active!==(action==='pardon'))return;
        const reason=window.prompt((action==='issue'?'Confirmed honor-code violation for ':'Reason for pardoning ')+row.player+'?');
        if(!reason?.trim()||reason.trim().length>500)return;
        if(!window.confirm((action==='issue'?'Issue THE HONORLESS DOG to ':'Pardon ')+row.player+'?'))return;
        dogBusy=true;dogButtons();dogLoad.disabled=true;
        try{const {data,error}=await supabase.rpc('arcade_honorless_dog_action',{p_player:row.player,p_action:action,p_reason:reason.trim()});
          if(error||data!==true)throw Error('Not confirmed');await refreshDog();
          dogStatus.textContent=action==='issue'?'Badge issued to '+row.player+'.':row.player+' has been pardoned.';
        }catch(_){dogStatus.textContent='Action not confirmed. Reload players and verify DON access.';}
        finally{dogBusy=false;dogLoad.disabled=false;dogButtons();}
      }
      dogSelect.addEventListener('change',dogButtons);dogLoad.addEventListener('click',refreshDog);
      dogIssue.addEventListener('click',()=>actDog('issue'));dogPardon.addEventListener('click',()=>actDog('pardon'));
      dog.append(dogTitle,dogNote,dogLoad,dogSelect,dogIssue,dogPardon,dogStatus);manualBadges.append(dog);
      const weeklyPanel=document.createElement('section');
      weeklyPanel.style.cssText='margin:12px 0;padding:12px;border:1px solid #ffbd62;border-radius:12px';
      const weeklyTitle=document.createElement('h3');weeklyTitle.textContent='🕹️ GUY NIGHT BADGES';
      const weeklyNote=document.createElement('p');weeklyNote.textContent='Weekly titles have one holder; Have You Seen Me? and Unfashionably Late allow multiple holders.';
      const weeklyBadge=document.createElement('select');weeklyBadge.setAttribute('aria-label','Guy Night badge');
      const weeklyMeta={scumbag:'🗑️ Scumbag of the Week',hero:'🦸 Hero of the Week',missing:'🥛 Have You Seen Me?',late:'🐌 Unfashionably Late'};
      const weeklyExclusive=new Set(['scumbag','hero']);
      for(const [value,label] of Object.entries(weeklyMeta)){const option=document.createElement('option');option.value=value;option.textContent=label;weeklyBadge.append(option);}
      const weeklyPlayer=document.createElement('select');weeklyPlayer.setAttribute('aria-label','Select player for Guy Night badge');
      const weeklyLoad=document.createElement('button');weeklyLoad.type='button';weeklyLoad.textContent='LOAD PLAYERS';
      const weeklyIssue=document.createElement('button');weeklyIssue.type='button';weeklyIssue.textContent='ASSIGN BADGE';weeklyIssue.disabled=true;
      const weeklyRemove=document.createElement('button');weeklyRemove.type='button';weeklyRemove.textContent='REMOVE BADGE';weeklyRemove.disabled=true;
      const weeklyHolder=document.createElement('p');weeklyHolder.textContent='Load players to see the current holder.';
      const weeklyStatus=document.createElement('p');weeklyStatus.setAttribute('role','status');
      let weeklyRows=[],weeklyBusy=false;
      function weeklySelected(){return weeklyRows.find(r=>r.badge===weeklyBadge.value&&r.player===weeklyPlayer.value);}
      function weeklyButtons(){
        const row=weeklySelected(),holders=weeklyRows.filter(r=>r.badge===weeklyBadge.value&&r.active===true),multi=!weeklyExclusive.has(weeklyBadge.value),holder=holders[0];
        weeklyIssue.disabled=weeklyBusy||!row||row.active===true;weeklyRemove.disabled=weeklyBusy||!row||row.active!==true;
        weeklyIssue.textContent=!multi&&holder&&holder.player!==row?.player?'REASSIGN BADGE':'ASSIGN BADGE';
        weeklyHolder.textContent=weeklyRows.length?(holders.length?(multi?'Current holders: '+holders.map(r=>r.player).join(', '):'Current holder: '+holder.player):'No current holders.'):'Load players to see current holders.';
      }
      function weeklyOptions(){
        const previous=weeklyPlayer.value;weeklyPlayer.replaceChildren();
        for(const row of weeklyRows.filter(r=>r.badge===weeklyBadge.value)){
          const option=document.createElement('option');option.value=row.player;option.textContent=row.player+(row.active?' — ACTIVE':'');weeklyPlayer.append(option);
        }
        if([...weeklyPlayer.options].some(o=>o.value===previous))weeklyPlayer.value=previous;
        weeklyButtons();
      }
      async function refreshWeekly(){
        weeklyBusy=true;weeklyLoad.disabled=true;weeklyButtons();weeklyStatus.textContent='Loading verified players…';
        try{
          const {data,error}=await supabase.rpc('arcade_guy_night_badges');if(error||!Array.isArray(data))throw Error('Unavailable');
          if(!weeklyPanel.isConnected)return;
          weeklyRows=data.filter(r=>Object.hasOwn(weeklyMeta,r.badge)&&typeof r.player==='string');weeklyOptions();weeklyStatus.textContent='Select a badge and player.';
        }catch(_){weeklyRows=[];weeklyOptions();weeklyStatus.textContent='Unable to load verified players.';}
        finally{weeklyBusy=false;weeklyLoad.disabled=false;weeklyButtons();}
      }
      async function actWeekly(action){
        const row=weeklySelected();if(weeklyBusy||!row||!weeklyPanel.isConnected||row.active===(action==='issue'))return;
        const label=weeklyMeta[row.badge],holder=weeklyRows.find(r=>r.badge===row.badge&&r.active===true);
        const reason=window.prompt((action==='issue'?'Reason for assigning ':'Reason for removing ')+label+(action==='issue'?' to ':' from ')+row.player+'? (Private operator record)');
        if(!reason?.trim()||reason.trim().length>500)return;
        const message=action==='issue'?'Assign '+label+' to '+row.player+(weeklyExclusive.has(row.badge)&&holder&&holder.player!==row.player?' and clear it from '+holder.player:'')+'?':'Remove '+label+' from '+row.player+'?';
        if(!window.confirm(message))return;
        weeklyBusy=true;weeklyLoad.disabled=true;weeklyButtons();
        try{
          const {data,error}=await supabase.rpc('arcade_guy_night_badge_action',{p_player:row.player,p_badge:row.badge,p_action:action,p_reason:reason.trim()});
          if(error||data!==true)throw Error('Not confirmed');
          window.dispatchEvent(new CustomEvent('arcade-guy-night-badges-changed'));await refreshWeekly();
          if(weeklyPanel.isConnected)weeklyStatus.textContent=action==='issue'?label+' assigned to '+row.player+'.':label+' removed from '+row.player+'.';
        }catch(_){weeklyStatus.textContent='Action not confirmed. Reload players and verify DON access.';}
        finally{weeklyBusy=false;weeklyLoad.disabled=false;weeklyButtons();}
      }
      weeklyBadge.addEventListener('change',weeklyOptions);weeklyPlayer.addEventListener('change',weeklyButtons);weeklyLoad.addEventListener('click',refreshWeekly);
      weeklyIssue.addEventListener('click',()=>actWeekly('issue'));weeklyRemove.addEventListener('click',()=>actWeekly('remove'));
      weeklyPanel.append(weeklyTitle,weeklyNote,weeklyBadge,weeklyHolder,weeklyLoad,weeklyPlayer,weeklyIssue,weeklyRemove,weeklyStatus);manualBadges.append(weeklyPanel);

    } catch (_) {
      if (current === operatorGeneration) {clearNewsOperator();operatorHost.replaceChildren();}
    }
  }
  try {
    if (!tokenProvider) {
      const challengeHost = document.createElement("div");
      challengeHost.id = "arcade-player-pass-cloudflare";
      challengeHost.style.cssText = "margin:16px 0;padding:16px;border:1px solid #6deeff;border-radius:14px;background:#120d24";
      const title = document.createElement("h3");
      title.textContent = "🛡️ CLOUDFLARE VERIFICATION";
      title.style.cssText = "color:#8cff7b;margin:0 0 12px";
      challengeHost.append(title);
      host.append(challengeHost);
      turnstileWidget = createPlayerPassTurnstile({ host: challengeHost, siteKey: turnstileSiteKey });
      tokenProvider = turnstileWidget.getTurnstileToken;
    }
    pass = mountPlayerPass({
      host, supabase, handles, endpoint, getTurnstileToken: tokenProvider,
    });
    // Cloudflare was previously above the Player Pass. Keep it as a separate
    // box immediately BELOW Player Pass, without changing token handling.
    const challengeHost = host.querySelector("#arcade-player-pass-cloudflare");
    if (challengeHost) host.append(challengeHost);
    host.append(loginHost);
    login = mountOperatorGitHubLogin({
      host: loginHost, operatorSupabase: supabase, redirectTo,
      onVerified: () => { void refreshOperator(); },
    });
    await refreshOperator();
    shortcut = await installAdminControlRoomShortcut({
      supabase, controlPanel: panel,
      onRoomOpened: inner => mountScoreRulesReset({host:inner.querySelector("#arcade-score-rules-reset-slot"),supabase}),
    });
    // Immediately conceal privileged controls on auth changes, then recheck
    // the current server role outside the synchronous Supabase auth callback.
    authSubscription = supabase.auth.onAuthStateChange?.(() => {
      ++operatorGeneration;
      clearNewsOperator();
      operatorHost.replaceChildren();
      window.dispatchEvent(new CustomEvent('arcade-verified-admin-changed',{detail:{verified:false}}));
      queueMicrotask(() => { void refreshOperator(); });
    })?.data?.subscription;
  } catch (error) {
    ++operatorGeneration;
    clearNewsOperator();
    authSubscription?.unsubscribe();
    turnstileWidget?.destroy();
    shortcut?.destroy();
    login?.element.remove();
    pass?.remove();
    host.remove();
    throw error;
  }
  // The existing Test Lab remains accessible via the Space Invader gesture;
  // the old robot unlock must stay disabled in index.html.
  return {
    refresh: async () => {
      await login.verify();
      await shortcut.refresh();
      await refreshOperator();
    },
    destroy: () => {
      ++operatorGeneration;
      clearNewsOperator();
      window.dispatchEvent(new CustomEvent('arcade-verified-admin-changed',{detail:{verified:false}}));
      authSubscription?.unsubscribe();
      turnstileWidget?.destroy();
      operatorHost.replaceChildren();
      shortcut.destroy();
      login.element.remove();
      pass.remove();
      host.remove();
    },
  };
}
