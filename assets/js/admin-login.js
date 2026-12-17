(()=>{
'use strict';
const $=id=>document.getElementById(id),status=$('admin-login-status'),form=$('admin-login-form'),button=$('admin-login-submit');
const C=window.TG_CONFIG||{};
const message=(text,error=true)=>{status.textContent=text;status.className=`msg ${error?'err':'ok'}`};
const isUnsafe=key=>{if(/^sb_secret_/.test(key))return true;try{return JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='service_role'}catch(e){return false}};
const client=()=>{
 if(!window.supabase||!C.url||!C.key)throw Error('Supabase is not configured.');
 if(isUnsafe(C.key))throw Error('A secret or service-role key must not be used in the browser.');
 return supabase.createClient(C.url,C.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});
};
let sb;
const verifyAdmin=async user=>{
 const{data:profile,error}=await sb.from('profiles').select('role,blocked').eq('id',user.id).maybeSingle();
 if(error)throw error;
 return !!profile&&profile.role==='admin'&&!profile.blocked;
};
const checkExistingSession=async()=>{
 try{
  sb=client();
  const{data:{session},error}=await sb.auth.getSession();
  if(error)throw error;
  if(!session)return;
  const{data:{user},error:userError}=await sb.auth.getUser();
  if(userError)throw userError;
  if(!user)return;
  if(await verifyAdmin(user)){location.replace('admin.html');return}
  await sb.auth.signOut();
  message('Previous non-admin session cleared. Sign in with an administrator account.',false);
 }catch(error){message(error.message||'Could not verify administrator access.')}
 finally{button.disabled=false}
};
button.disabled=true;
form.addEventListener('submit',async event=>{
 event.preventDefault();
 const email=$('admin-email').value.trim(),password=$('admin-password').value;
 if(!email||!password){message('Enter your admin email and password.');return}
 button.disabled=true;button.textContent='Checking…';status.textContent='';
 try{
  if(!sb)sb=client();
  const{data,error}=await sb.auth.signInWithPassword({email,password});
  if(error)throw error;
  if(!data.user||!(await verifyAdmin(data.user))){
   await sb.auth.signOut();
   message('This account does not have administrator access.');
   return;
  }
  location.replace('admin.html');
 }catch(error){
  const text=(error.message||'').toLowerCase();
  message(text.includes('not confirmed')?'Verify this admin email before signing in.':error.message||'Could not sign in.');
 }finally{button.disabled=false;button.textContent='Sign in'}
});
if(new URLSearchParams(location.search).get('denied')==='1')message('This account does not have administrator access.');
checkExistingSession();
})();
