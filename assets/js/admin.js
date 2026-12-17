(()=>{
'use strict';
const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state=$('#admin-state'),app=$('#admin-app'),feedback=$('#admin-feedback'),perPage=10,messagePageSize=20;let sb,userPage=0,messagePage=0,userQuery='',settingsRow=null,loaded=new Set(),searchTimer;
const say=(message,error=false)=>{feedback.textContent=message||'';feedback.classList.toggle('error',!!error)};
const dateText=value=>value?new Date(value).toLocaleString(): '—';
const fail=(error,context)=>{say(`${context}: ${error?.message||'Please try again.'}`,true)};
const gate=async()=>{
 try{
  const C=window.TG_CONFIG||{};if(!window.supabase||!C.url||!C.key){state.textContent='Admin access could not be checked. Verify the Supabase URL, publishable key, and SDK.';state.classList.add('error');return}
  sb=supabase.createClient(C.url,C.key,{auth:{storage:(()=>{try{return localStorage.getItem('tg_rm')==='0'?sessionStorage:localStorage}catch(e){return localStorage}})(),persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});
  const{data:{session},error:sessionError}=await sb.auth.getSession();if(sessionError)throw sessionError;if(!session){location.replace('admin-login.html');return}
  const{data:{user},error:userError}=await sb.auth.getUser();if(userError)throw userError;if(!user){location.replace('admin-login.html');return}
  const{data:profile,error:profileError}=await sb.from('profiles').select('role,blocked').eq('id',user.id).maybeSingle();
  if(profileError)throw profileError;if(!profile||profile.blocked||profile.role!=='admin'){await sb.auth.signOut();location.replace('admin-login.html?denied=1');return}
  app.hidden=false;state.hidden=true;loaded.add('overview');await loadOverview();
 }catch(e){state.textContent=`Admin access could not be checked: ${e?.message||'Please try again.'}`;state.classList.add('error')}
};
const rpc=async(name,args)=>{const{data,error}=await sb.rpc(name,args);if(error)throw error;return data};
const drawChart=points=>{
 const canvas=$('#usage-chart'),rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1,w=Math.max(320,rect.width),h=Math.max(180,rect.height);canvas.width=w*dpr;canvas.height=h*dpr;
 const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const pad={l:36,r:12,t:12,b:30},cw=w-pad.l-pad.r,ch=h-pad.t-pad.b,max=Math.max(1,...points.map(p=>Number(p.uses)||0));
 ctx.font='12px system-ui';ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--bd');ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--mut');ctx.lineWidth=1;
 for(let i=0;i<=4;i++){const y=pad.t+ch*i/4;ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(w-pad.r,y);ctx.stroke();ctx.fillText(String(Math.round(max*(4-i)/4)),2,y+4)}
 ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--ac');ctx.lineWidth=2.5;ctx.beginPath();points.forEach((p,i)=>{const x=pad.l+(points.length<2?cw/2:cw*i/(points.length-1)),y=pad.t+ch-ch*(Number(p.uses)||0)/max;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke();
 ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--mut');[0,Math.floor((points.length-1)/2),points.length-1].forEach(i=>{if(i>=0&&points[i])ctx.fillText(String(points[i].day).slice(5),pad.l+cw*(points.length<2?.5:i/(points.length-1))-17,h-6)});
 $('#chart-summary').textContent=`${points.length?points.reduce((n,p)=>n+(Number(p.uses)||0),0):0} recorded uses in the displayed 30-day period.`;
};
async function loadOverview(){
 try{const d=await rpc('admin_overview',{});$('#total-users').textContent=Number(d.total_users||0).toLocaleString();$('#signups-today').textContent=Number(d.signups_today||0).toLocaleString();$('#signups-week').textContent=Number(d.signups_7d||0).toLocaleString();$('#total-uses').textContent=Number(d.total_tool_uses||0).toLocaleString();
  const top=d.top_tools||[];$('#top-tools').innerHTML=top.length?`<ol>${top.map(x=>`<li>${esc(window.TG_TOOLS?.[x.tool_slug]?.[0]||x.tool_slug)} <strong>${Number(x.uses)||0}</strong></li>`).join('')}</ol>`:'<p>No tool usage recorded yet.</p>';drawChart(d.daily||[])
 }catch(e){fail(e,'Could not load overview')}
}
async function loadUsers(){
 const target=$('#users-list');target.textContent='Loading users…';
 try{const[offset,query]=[userPage*perPage,userQuery], [rows,total]=await Promise.all([rpc('admin_find_users',{p_query:query,p_offset:offset,p_limit:perPage}),rpc('admin_users_count',{p_query:query})]);
  if(!rows?.length){target.innerHTML='<p class="muted">No users found.</p>'}else{target.innerHTML=`<div class="table-wrap"><table class="admin-table"><thead><tr><th>Name</th><th>Email</th><th>Joined</th><th>Last active</th><th>Tool uses</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows.map(u=>`<tr><td>${esc(u.full_name||'—')}</td><td>${esc(u.email||'—')}</td><td>${esc(dateText(u.created_at))}</td><td>${esc(dateText(u.last_active_at))}</td><td>${Number(u.tool_uses)||0}</td><td>${u.blocked?'Blocked':'Active'}</td><td><div class="admin-actions"><button class="ic" data-action="block" data-id="${esc(u.id)}" data-blocked="${!!u.blocked}">${u.blocked?'Unblock':'Block'}</button><button class="btn" data-action="delete-user" data-id="${esc(u.id)}">Delete user data</button></div></td></tr>`).join('')}</tbody></table></div>`}
  const pages=Math.max(1,Math.ceil(Number(total||0)/perPage));$('#users-page').textContent=`Page ${userPage+1} of ${pages} · ${Number(total||0)} users`;$('#users-prev').disabled=userPage===0;$('#users-next').disabled=userPage+1>=pages;
 }catch(e){target.textContent='';fail(e,'Could not load users')}
}
async function changeUser(action,id,blocked){
 if(action==='delete-user'&&!confirm('Permanently delete this account and its ToolGhor profile, tool history, saved tools, usage events, and messages? This cannot be undone.'))return;
 if(action==='block'&&!confirm(`${blocked?'Unblock':'Block'} this user?`))return;
 try{if(action==='delete-user')await rpc('admin_delete_user',{target_user_id:id});else await rpc('admin_set_user_blocked',{target_user_id:id,new_blocked:!blocked});say(action==='delete-user'?'User account and associated data deleted.':`User ${blocked?'unblocked':'blocked'}.`);await loadUsers();await loadOverview()}
 catch(e){fail(e,action==='delete-user'?'Could not delete user':'Could not update user')}
}
async function loadTools(){
 const target=$('#tools-list');target.textContent='Loading analytics…';
 try{const days=Number($('#tools-range').value)||30,since=new Date(Date.now()-days*864e5).toISOString(),rows=await rpc('admin_tool_analytics',{p_since:since}),counts={};
  for(const slug of Object.keys(window.TG_TOOLS||{}))counts[slug]={use:0,error:0,save:0};
  for(const r of rows||[]){if(!counts[r.tool_slug])counts[r.tool_slug]={use:0,error:0,save:0};counts[r.tool_slug][r.event_type]=Number(r.event_count)||0}
  const slugs=Object.keys(counts);target.innerHTML=slugs.length?`<div class="table-wrap"><table class="admin-table"><thead><tr><th>Tool</th><th>Uses</th><th>Errors</th><th>Saved</th></tr></thead><tbody>${slugs.map(slug=>`<tr><td>${esc(window.TG_TOOLS?.[slug]?.[0]||slug)}</td><td>${counts[slug].use||0}</td><td>${counts[slug].error||0}</td><td>${counts[slug].save||0}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">No tools are configured in TG_TOOLS.</p>';
 }catch(e){target.textContent='';fail(e,'Could not load tool analytics')}
}
async function loadMessages(){
 const target=$('#messages-list');target.textContent='Loading messages…';
 try{const from=messagePage*messagePageSize,to=from+messagePageSize-1,{data:rows,error,count}=await sb.from('contact_messages').select('id,name,email,message,status,created_at',{count:'exact'}).order('created_at',{ascending:false}).range(from,to);if(error)throw error;
  target.innerHTML=rows?.length?`<div class="table-wrap"><table class="admin-table"><thead><tr><th>Received</th><th>From</th><th>Message</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows.map(m=>`<tr><td>${esc(dateText(m.created_at))}</td><td>${esc(m.name)}<br>${esc(m.email)}</td><td><div class="message-body">${esc(m.message)}</div></td><td><span class="status-pill">${esc(m.status)}</span></td><td><div class="admin-actions"><select data-status-id="${esc(m.id)}" aria-label="Message status for ${esc(m.name)}"><option value="new"${m.status==='new'?' selected':''}>New</option><option value="read"${m.status==='read'?' selected':''}>Read</option><option value="replied"${m.status==='replied'?' selected':''}>Replied</option></select>${m.status==='new'?`<button class="ic" data-action="mark-read" data-id="${esc(m.id)}">Mark read</button>`:''}<button class="btn" data-action="delete-message" data-id="${esc(m.id)}">Delete</button></div></td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">No messages yet.</p>';
  const pages=Math.max(1,Math.ceil(Number(count||0)/messagePageSize));$('#messages-page').textContent=`Page ${messagePage+1} of ${pages} · ${Number(count||0)} messages`;$('#messages-prev').disabled=messagePage===0;$('#messages-next').disabled=messagePage+1>=pages;
 }catch(e){target.textContent='';fail(e,'Could not load messages')}
}
async function loadSettings(){
 try{const{data,error}=await sb.from('site_settings').select('maintenance_enabled,announcement_text,tool_toggles').eq('id',true).single();if(error)throw error;settingsRow=data;$('#maintenance').checked=!!data.maintenance_enabled;$('#announcement').value=data.announcement_text||'';
  const box=$('#tool-toggles');box.replaceChildren();for(const[slug,meta]of Object.entries(window.TG_TOOLS||{})){const row=document.createElement('div'),label=document.createElement('label'),input=document.createElement('input');row.className='settings-row';input.type='checkbox';input.checked=data.tool_toggles?.[slug]!==false;input.dataset.tool=slug;input.id=`toggle-${slug}`;label.htmlFor=input.id;label.textContent=meta[0];row.append(label,input);box.append(row)}
 }catch(e){fail(e,'Could not load site settings')}
}
async function saveSettings(event){
 event.preventDefault();const announcement=$('#announcement').value.trim();if(announcement.length>500)return say('Announcement text must be 500 characters or fewer.',true);
 const toggles={...(settingsRow?.tool_toggles||{})};document.querySelectorAll('#tool-toggles input[data-tool]').forEach(i=>{toggles[i.dataset.tool]=i.checked});
 try{settingsRow=await rpc('admin_update_site_settings',{p_maintenance:$('#maintenance').checked,p_announcement:announcement,p_tool_toggles:toggles});say('Site settings saved. Public pages may need a refresh to apply them.')}
 catch(e){fail(e,'Could not save site settings')}
}
const SEO_PAGES=['index.html','about.html','all-tools.html','image-tools.html','pdf-tools.html','calculator-tools.html','text-tools.html','other-tools.html','contact.html','age-calculator.html','bmi-calculator.html','date-calculator.html','discount-calculator.html','emi-calculator.html','percentage-calculator.html','unit-converter.html','time-zone-converter.html','image-compressor.html','image-resizer.html','image-cropper.html','image-converter.html','image-to-base64.html','jpg-to-pdf.html','jpg-to-png.html','merge-pdf.html','pdf-compressor.html','pdf-page-counter.html','pdf-to-jpg.html','png-to-jpg.html','split-pdf.html','passport-photo-maker.html','qr-code-generator.html','password-generator.html','typing-speed-test.html','word-counter.html','character-counter.html','text-case-converter.html','remove-extra-spaces.html','stylish-text-generator.html','bulk-image-compressor.html','compress-image-to-20kb.html','compress-image-to-50kb.html','compress-image-to-200kb.html','compress-jpeg-to-100kb.html','compress-image-without-quality-loss.html','reduce-image-size-in-kb.html','reduce-image-size-mb-to-kb.html','photo-size-reducer.html','photo-size-kam-karne-wala-app.html'];
async function loadSeo(){
 const target=$('#seo-list');target.textContent='Loading page metadata…';let flags={};try{flags=JSON.parse(localStorage.getItem('tg_seo_more_content')||'{}')}catch(e){}
 const items=await Promise.all(SEO_PAGES.map(async page=>{try{const response=await fetch(page,{cache:'no-store'});if(!response.ok)throw Error('not found');const doc=new DOMParser().parseFromString(await response.text(),'text/html'),desc=doc.querySelector('meta[name="description"]')?.content||'';return{page,title:doc.title||'',descriptionLength:desc.length}}catch(e){return{page,title:'Page could not be read',descriptionLength:0}}}));
 const table=document.createElement('div');table.className='table-wrap';const t=document.createElement('table');t.className='admin-table';t.innerHTML='<thead><tr><th>Page</th><th>Title</th><th>Meta description length</th><th>Needs more content</th></tr></thead>';const body=document.createElement('tbody');
 for(const item of items){const tr=document.createElement('tr'),page=document.createElement('td'),title=document.createElement('td'),length=document.createElement('td'),flag=document.createElement('td'),label=document.createElement('label'),check=document.createElement('input');page.textContent=item.page;title.textContent=item.title;length.textContent=String(item.descriptionLength);check.type='checkbox';check.checked=!!flags[item.page];check.setAttribute('aria-label',`Mark ${item.page} as needing more content`);label.append(check,document.createTextNode(' Needs more content'));check.onchange=()=>{flags[item.page]=check.checked;try{localStorage.setItem('tg_seo_more_content',JSON.stringify(flags))}catch(e){say('Could not save the SEO checklist in this browser.',true)}};flag.append(label);tr.append(page,title,length,flag);body.append(tr)}
 t.append(body);table.append(t);target.replaceChildren(table);
}
const loaders={overview:loadOverview,users:loadUsers,tools:loadTools,messages:loadMessages,settings:loadSettings,seo:loadSeo},titles={overview:'Overview',users:'Users',tools:'Tools analytics',messages:'Messages',settings:'Site settings',seo:'SEO checklist'};
const activate=name=>{document.querySelectorAll('[role=tab][data-tab]').forEach(b=>{const active=b.dataset.tab===name;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1});document.querySelectorAll('[role=tabpanel]').forEach(p=>{p.hidden=p.id!==`panel-${name}`});$('#section-title').textContent=titles[name]||'Admin';if(!loaded.has(name)){loaded.add(name);loaders[name]?.()}};
document.querySelectorAll('[role=tab][data-tab]').forEach((button,index,all)=>{
 button.addEventListener('click',()=>activate(button.dataset.tab));button.addEventListener('keydown',e=>{let next=null;if(e.key==='ArrowRight'||e.key==='ArrowDown')next=all[(index+1)%all.length];if(e.key==='ArrowLeft'||e.key==='ArrowUp')next=all[(index+all.length-1)%all.length];if(e.key==='Home')next=all[0];if(e.key==='End')next=all[all.length-1];if(next){e.preventDefault();next.focus();activate(next.dataset.tab)}})
});
$('#sign-out').addEventListener('click',async()=>{await sb?.auth.signOut();location.replace('admin-login.html')});
$('#user-search').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{userQuery=$('#user-search').value.trim();userPage=0;loadUsers()},250)});
$('#users-prev').addEventListener('click',()=>{if(userPage){userPage--;loadUsers()}});$('#users-next').addEventListener('click',()=>{userPage++;loadUsers()});
$('#users-list').addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b)changeUser(b.dataset.action,b.dataset.id,b.dataset.blocked==='true')});
$('#tools-range').addEventListener('change',loadTools);
$('#messages-prev').addEventListener('click',()=>{if(messagePage){messagePage--;loadMessages()}});$('#messages-next').addEventListener('click',()=>{messagePage++;loadMessages()});
$('#messages-list').addEventListener('click',async e=>{const b=e.target.closest('[data-action]');if(!b)return;try{if(b.dataset.action==='delete-message'){if(!confirm('Delete this contact message permanently?'))return;await rpc('admin_delete_message',{target_message_id:b.dataset.id});say('Message deleted.')}else{await rpc('admin_set_message_status',{target_message_id:b.dataset.id,new_status:'read'});say('Message marked as read.')}await loadMessages()}catch(x){fail(x,'Could not update message')}});
$('#messages-list').addEventListener('change',async e=>{const select=e.target.closest('[data-status-id]');if(!select)return;try{await rpc('admin_set_message_status',{target_message_id:select.dataset.statusId,new_status:select.value});say('Message status updated.');await loadMessages()}catch(x){fail(x,'Could not update message status')}});
$('#settings-form').addEventListener('submit',saveSettings);
gate();
})();
