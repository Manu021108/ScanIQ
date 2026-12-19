import * as Secure from 'expo-secure-store'
const base=process.env.EXPO_PUBLIC_API_URL
const key=process.env.EXPO_PUBLIC_FIREBASE_API_KEY
async function post(url:string,data:object,token?:string){
 const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)})
 const out=await res.json()
 if(!res.ok)throw Error(out.error?.message||String(out.detail||'Request failed'))
 return out
}
export async function auth(action:string,email='',password=''){
 if(!key)throw Error('Firebase is not configured. Guest scanning is available.')
 const call=(op:string,data:object)=>post('https://identitytoolkit.googleapis.com/v1/accounts:'+op+'?key='+key,data)
 if(action==='reset')return call('sendOobCode',{requestType:'PASSWORD_RESET',email})
 const user=await call(action,{email,password,returnSecureToken:true})
 if(action==='signUp')await call('sendOobCode',{requestType:'VERIFY_EMAIL',idToken:user.idToken})
 await Secure.setItemAsync('refresh',user.refreshToken)
 return user.localId as string
}
export async function api(path:string,data:object){
 if(!base?.startsWith('https://'))throw Error('Configure an HTTPS backend first.')
 const refresh_token=await Secure.getItemAsync('refresh')
 if(!refresh_token)throw Error('Sign in first')
 const r=await post('https://securetoken.googleapis.com/v1/token?key='+key,{grant_type:'refresh_token',refresh_token})
 await Secure.setItemAsync('refresh',r.refresh_token)
 return post(base+'/'+path,data,r.id_token)
}
