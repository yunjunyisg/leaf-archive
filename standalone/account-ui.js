(()=>{
 const ownApp=()=>Boolean(window.leafApp||window.LeafDownloads||/\bLeafArchiveClient\//.test(navigator.userAgent||'')||
  navigator.standalone===true||(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches));
 const installed=()=>ownApp()||/\bElectron\/|; wv\)/.test(navigator.userAgent||'');
 function updateAppControls(){
  if(ownApp()){
   if(document.body.classList.contains('ui-launcher')){
    location.replace('/collection');
    return;
   }
   document.documentElement.classList.add('leaf-native');
  }
  if(!installed())return;
  document.documentElement.classList.add('leaf-installed-app');
  let style=document.getElementById('leaf-installed-style');
  if(!style){
   style=document.createElement('style');
   style.id='leaf-installed-style';
   style.textContent='html.leaf-installed-app #installApp,html.leaf-installed-app #installDialog{display:none!important}';
   document.head.append(style);
  }
  const dialog=document.getElementById('installDialog');
  if(dialog&&dialog.open)dialog.close();
 }
 updateAppControls();
 window.addEventListener('leaf-app-ready',updateAppControls);
 setTimeout(updateAppControls,500);
 setTimeout(updateAppControls,1500);
 document.addEventListener('click',event=>{const t=event.target;if(installed()&&t&&t.closest&&t.closest('#installApp')){event.preventDefault();event.stopImmediatePropagation();updateAppControls()}},true);
 document.addEventListener('click',event=>{const t=event.target;if(t&&t.closest&&t.closest('a.brand,[data-leaf-refresh]')){event.preventDefault();location.reload()}});
 const sidebar=document.querySelector('.sidebar');if(sidebar&&!sidebar.querySelector('a[href="/account"]')){const link=document.createElement('a');link.className='nav';link.href='/account';link.textContent='◉ 我的';const install=sidebar.querySelector('#installApp');if(install)install.before(link);else sidebar.append(link)}
 for(const id of ['statPrice','statFamilies']){const node=document.getElementById(id);if(node&&node.parentElement)node.parentElement.hidden=true}
 const stats=document.querySelector('.stats');if(stats)stats.style.gridTemplateColumns='repeat(2,minmax(0,1fr))';
 if(!sidebar)return;
 fetch('/api/profile?summary=0',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
  if(!data)return;const name=document.getElementById('accountName');if(name)name.textContent=data.displayName;
  const avatar=sidebar.querySelector('.side-bottom .avatar');if(avatar){avatar.replaceChildren();if(data.hasAvatar){const img=document.createElement('img');img.src='/api/profile/avatar';img.alt='我的头像';img.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:50%';avatar.append(img)}else avatar.textContent=Array.from(data.displayName)[0]||'植'}
  const label=sidebar.querySelector('.side-bottom div');if(label){label.replaceChildren();const title=document.createElement('strong'),small=document.createElement('small');title.textContent=data.displayName;small.textContent='个人资料与账号设置';label.append(title,small)}
 }).catch(()=>{});
})();
