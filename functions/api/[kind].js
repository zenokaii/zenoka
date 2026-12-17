// Cloudflare Pages Function: POST /api/contact and POST /api/report
// Env vars (Pages -> Settings -> Variables): RESEND_API_KEY (secret), TO_EMAIL (optional), FROM_EMAIL (optional), TURNSTILE_SECRET (optional)
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json'}});
const cut=(s,n)=>String(s==null?'':s).slice(0,n);
export async function onRequestPost({request,env,params}){
  const kind=params.kind;
  if(kind!=='contact'&&kind!=='report')return J({ok:false},404);
  if(!env.RESEND_API_KEY)return J({ok:false,error:'not configured'},500);
  let j;try{j=await request.json()}catch(e){return J({ok:false},400)}
  if(j.website||j.hp)return J({ok:true});
  if(Date.now()-Number(j.t||0)<2500)return J({ok:true});
  const email=cut(j.email,120);
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||cut(j.message,3000).trim().length<5)return J({ok:false,error:'invalid'},400);
  if(env.TURNSTILE_SECRET){
    const fd=new FormData();fd.append('secret',env.TURNSTILE_SECRET);fd.append('response',cut(j.cf,2048));
    const v=await(await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:fd})).json();
    if(!v.success)return J({ok:false,error:'captcha'},403);
  }
  const ref=cut(j.ref,40)||('ZNK-'+Date.now().toString(36).toUpperCase());
  const lines=kind==='contact'
    ?[`Ref: ${ref}`,`Name: ${cut(j.name,80)}`,`Email: ${email}`,`Type: ${cut(j.type,30)}`,`Subject: ${cut(j.subject,120)}`,'',cut(j.message,3000)]
    :[`Ref: ${ref}`,`Email: ${email}`,`Type: ${cut(j.type,30)}`,`Page: ${cut(j.url,300)}`,`View: ${cut(j.view,60)}`,`Time: ${cut(j.at,40)}`,`Browser: ${cut(j.ua,300)}`,`Language: ${cut(j.lang,5)}`,'',cut(j.message,3000)];
  const body={from:env.FROM_EMAIL||'Zenoka <onboarding@resend.dev>',to:[env.TO_EMAIL||'zenoka2iir2@gmail.com'],reply_to:email,subject:`[Zenoka ${kind}] ${ref} ${cut(j.subject||j.type,80)}`,text:lines.join('\n')};
  if(kind==='report'&&typeof j.img==='string'&&/^data:image\/jpeg;base64,/.test(j.img)&&j.img.length<3500000)body.attachments=[{filename:ref+'.jpg',content:j.img.split(',')[1]}];
  const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});
  return r.ok?J({ok:true,ref}):J({ok:false},502);
}

