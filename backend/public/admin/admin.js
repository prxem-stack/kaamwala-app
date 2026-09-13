'use strict';
const $ = id => document.getElementById(id);
let token = null, admin = null, tab = 'reports', busy = false;
const blobs = new Set();
function notify(text, error = false) { $('notice').textContent = text; $('notice').classList.toggle('error', error); }
function lock(value) { busy = value; document.querySelectorAll('button').forEach(b => { b.disabled = value; }); }
function clearImages() { blobs.forEach(url => URL.revokeObjectURL(url)); blobs.clear(); }
function clearSession() { token = null; admin = null; clearImages(); $('queue').replaceChildren(); $('password').value = ''; $('identity').textContent = ''; $('desk').hidden = true; $('login').hidden = false; $('logout').hidden = true; }
async function request(path, options = {}) {
  const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch('/api' + path, {...options, signal: controller.signal, cache:'no-store', headers:{'Content-Type':'application/json', ...(token ? {Authorization:'Bearer ' + token} : {}), ...(options.headers || {})}});
    const data = await response.json();
    if (!response.ok) { if (response.status === 401 && token) clearSession(); throw new Error(typeof data.detail === 'string' ? data.detail : 'Request failed. Please try again.'); }
    return data;
  } finally { clearTimeout(timeout); }
}
function node(tag, text, className) { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (className) el.className = className; return el; }
function button(label, handler, className) { const b = node('button', label, className); b.type='button'; b.addEventListener('click', handler); return b; }
async function photo(path, parent) {
  if (typeof path !== 'string' || !path.startsWith('/api/files/') || path.includes('..')) return;
  const capturedToken = token;
  const placeholder = node('p', 'Loading image…', 'muted'); parent.append(placeholder);
  try {
    const response = await fetch(path, {headers:{Authorization:'Bearer '+capturedToken}, cache:'no-store'});
    if (!response.ok) throw new Error('Image unavailable');
    const data = await response.blob();
    if (token !== capturedToken || !parent.isConnected) return;
    const url = URL.createObjectURL(data); blobs.add(url);
    const img = document.createElement('img'); img.src=url; img.alt='Image submitted for review'; parent.replaceChild(img, placeholder);
  } catch { placeholder.textContent='Image unavailable. Refresh to try again.'; }
}
function photos(paths, parent) { const wrap=node('div', undefined, 'photos'); parent.append(wrap); (paths || []).forEach(path => { void photo(path, wrap); }); }
async function act(path, data, question) {
  if (busy || !window.confirm(question)) return;
  lock(true); notify('Saving review…');
  try { await request(path, {method:'POST', ...(data ? {body:JSON.stringify(data)} : {})}); await load(); notify('Review saved.'); }
  catch (e) { notify(e.message, true); }
  finally { lock(false); }
}
function reportCard(row) {
  const card=node('article', undefined, 'review');
  card.append(node('h2', row.account?.name || 'Deleted account'), node('p', 'Reported: '+row.created_at, 'muted small'), node('h3','Report details'), node('p',row.reason));
  if (row.post) { card.append(node('h3','Job content'),node('p',row.post.description)); photos(row.post.photos,card); }
  if (row.account?.portfolio?.length) { card.append(node('h3','Portfolio')); photos(row.account.portfolio,card); }
  if (row.messages?.length) { card.append(node('h3','Relevant conversation'), node('p','Latest 20 messages, newest first.','muted small')); row.messages.forEach(m => { const box=node('div',undefined,'message'); box.append(node('strong',m.from_user_id===row.reported_user_id?'Reported account':'Reporter'),node('p',m.text || 'Photo message'));card.append(box); if(m.image_url) photos([m.image_url],box); }); }
  const label=node('label','Review note'); const note=document.createElement('textarea'); note.maxLength=1000; note.placeholder='Evidence and reason for your decision'; label.append(note); card.append(label);
  const actions=node('div',undefined,'actions');
  [['dismiss','Close without action'],['suspend','Restrict account'],['remove_post','Remove reported job']].forEach(([action,title]) => { if(action==='remove_post'&&!row.post) return; actions.append(button(title, () => { if(note.value.trim().length<5) {notify('Write a review note with at least 5 characters.',true);note.focus();return;} void act('/admin/reports/'+encodeURIComponent(row.id)+'/decision?admin_id='+encodeURIComponent(admin.id),{action,note:note.value.trim()},title+'? This action will be recorded.'); }, action==='dismiss'?'':'danger')); });
  card.append(actions); return card;
}
function certificateCard(user) {
  const card=node('article',undefined,'review');card.append(node('h2',user.name),node('p',[user.city,(user.services||[]).join(', ')].filter(Boolean).join(' · '),'muted'),node('p','Review only the submitted skill certificate. Approval does not verify government identity or guarantee work quality.','small'));
  photos(user.verification_docs,card); const actions=node('div',undefined,'actions');
  [['approve','Approve certificate'],['reject','Reject certificate']].forEach(([action,label]) => actions.append(button(label,()=>void act('/users/'+encodeURIComponent(user.id)+'/verify/'+action+'?admin_id='+encodeURIComponent(admin.id),null,label+' for '+user.name+'?'),action==='approve'?'primary':'danger')));
  card.append(actions);return card;
}
async function load() {
  if(!admin) return;
  lock(true); clearImages(); $('queue').replaceChildren(); notify('Loading queue… The free server may take a moment to wake up.');
  try { const rows=await request(tab==='reports'?'/admin/reports?admin_id='+encodeURIComponent(admin.id):'/admin/verifications?admin_id='+encodeURIComponent(admin.id)+'&status=pending');
    $('queue-meta').textContent=rows.length+' pending '+(tab==='reports'?'reports (oldest first; up to 50)':'certificate reviews');
    rows.forEach(row=>$('queue').append(tab==='reports'?reportCard(row):certificateCard(row)));
    if(!rows.length) $('queue').append(node('div','All clear. No pending reviews.','empty'));
    notify('');
  } catch(e) { notify(e.message,true); } finally {lock(false);}
}
$('login-form').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;lock(true);notify('Signing in…');try{const result=await request('/auth/login',{method:'POST',body:JSON.stringify({phone:$('phone').value.trim(),password:$('password').value})});token=result.access_token;$('password').value='';if(!result.user?.is_admin){try{await request('/auth/logout',{method:'POST'});}finally{clearSession();}throw new Error('This account has no admin access. Contact KaamWala support.');}admin=result.user;$('identity').textContent=admin.name;$('login').hidden=true;$('desk').hidden=false;$('logout').hidden=false;await load();}catch(e){notify(e.message,true);}finally{lock(false);}});
$('logout').addEventListener('click',async()=>{lock(true);try{await request('/auth/logout',{method:'POST'});}catch{}finally{clearSession();notify('Signed out.');lock(false);}});
$('refresh').addEventListener('click',()=>void load());
for(const type of ['reports','certificates']) $(type+'-tab').addEventListener('click',()=>{tab=type;for(const t of ['reports','certificates']){$(t+'-tab').classList.toggle('selected',t===tab);$(t+'-tab').setAttribute('aria-pressed',String(t===tab));}void load();});
window.addEventListener('pagehide',()=>{clearSession();});
