const API = '/api'
export function getToken(){ return localStorage.getItem('stuverse_token') }
export async function request(path, options={}) {
 const headers = { 'Content-Type':'application/json', ...(options.headers||{}) }
 if(getToken()) headers.Authorization = `Bearer ${getToken()}`
 let response
 try {
  response = await fetch(`${API}${path}`,{...options,headers})
 } catch {
  throw new Error('Cannot reach the Stuverse server. Open a terminal in the project folder and run: npm run dev')
 }
 const data = await response.json().catch(()=>({}))
 if(!response.ok) throw new Error(data.error || `Request failed (${response.status}). Please try again.`)
 return data
}
export function saveSession(data){
 if(!data?.token || !data?.user) throw new Error('The server returned an incomplete sign-in response. Please try again.')
 localStorage.setItem('stuverse_token',data.token)
 localStorage.setItem('stuverse_user',JSON.stringify(data.user))
}
export function clearSession(){localStorage.removeItem('stuverse_token');localStorage.removeItem('stuverse_user')}
