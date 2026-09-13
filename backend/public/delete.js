const form=document.getElementById("delete-form"), result=document.getElementById("result");
form.addEventListener("submit",async event=>{event.preventDefault();if(!form.reportValidity())return;
const button=form.querySelector("button"),data=new FormData(form);button.disabled=true;result.textContent="Deleting account…";
try{const call=async(path,body,token,method="POST")=>{const response=await fetch("/api"+path,{method,headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});const value=await response.json();if(!response.ok)throw Error(typeof value.detail==="string"?value.detail:"Request failed. Try again.");return value;};
const password=data.get("password"),session=await call("/auth/login",{phone:data.get("phone"),password});
try{await call("/users/"+encodeURIComponent(session.user.id),{password},session.access_token,"DELETE");}finally{await call("/auth/logout",{},session.access_token).catch(()=>{});}
form.reset();form.hidden=true;result.textContent="Your KaamWala account and associated data have been deleted.";
}catch(error){result.textContent=error.message;}finally{button.disabled=false;form.elements.password.value="";}});