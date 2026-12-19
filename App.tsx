import React,{useState,useEffect} from 'react'
import {View,Text,Pressable,ScrollView,Image,TextInput,Alert,ActivityIndicator,StatusBar,StyleSheet,BackHandler,KeyboardAvoidingView} from 'react-native'
import {ScanLine,House,Files,Settings,Star,ImagePlus,FileUp,Sparkles,ChevronLeft,Camera,ShieldCheck} from 'lucide-react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {requireNativeModule} from 'expo'
import * as Picker from 'expo-image-picker'
import * as FS from 'expo-file-system/legacy'
import * as Secure from 'expo-secure-store'
import {randomUUID} from 'expo-crypto'
import {analyze,matches,csv,Doc,Page} from './logic'
import {api,auth} from './api'
const kit=requireNativeModule('ScanKit')
const blue='#4F46E5',ink='#0F172A',muted='#64748B'
const tabs=['Home','Library','Scan','Favorites','Settings']
const s=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',gap:10,flexWrap:'wrap'},
 card:{padding:17,backgroundColor:'white',borderRadius:20,gap:12,borderColor:'#E7EAF5',borderWidth:1},
 title:{fontSize:28,fontWeight:'800',color:ink,letterSpacing:-.8},
 h:{fontSize:18,fontWeight:'700',color:ink},
 sub:{color:muted,fontSize:14,lineHeight:21},
 input:{backgroundColor:'white',color:ink,borderWidth:1,borderColor:'#DFE3EF',padding:13,borderRadius:14,fontSize:16},
 button:{paddingHorizontal:15,minHeight:46,justifyContent:'center',alignItems:'center',borderRadius:14}
})
function Button({label,on,primary=false}:{label:string,on:()=>void,primary?:boolean}){
 return <Pressable accessibilityRole="button" onPress={on} style={({pressed})=>[s.button,{backgroundColor:primary?blue:'#ECECFF',opacity:pressed?.65:1}]}><Text style={{color:primary?'white':blue,fontWeight:'700'}}>{label}</Text></Pressable>
}
const input=(placeholder:string,value:string,onChangeText:(v:string)=>void,secret=false)=><TextInput {...{placeholder,value,onChangeText}} accessibilityLabel={placeholder} placeholderTextColor={muted} style={s.input} autoCapitalize="none" secureTextEntry={secret}/>
const confirm=(title:string,message:string,yes:()=>void)=>Alert.alert(title,message,[{text:'Cancel'},{text:'Continue',onPress:yes}])
const paths=(docs:Doc[])=>new Set(docs.flatMap(d=>d.pages.flatMap(p=>[p.uri,p.original])))
export default function App(){
 const [screen,go]=useState('Loading'),[step,setStep]=useState(0),[busy,wait]=useState('')
 const [docs,setDocs]=useState<Doc[]>([]),[id,select]=useState(''),[index,at]=useState(0)
 const [q,query]=useState(''),[email,mail]=useState(''),[pw,password]=useState(''),[uid,user]=useState('guest')
 const [question,ask]=useState(''),[result,answer]=useState(''),[before,compare]=useState(false)
 const [folder,filter]=useState(''),[hits,rank]=useState<string[]|null>(null)
 const d=docs.find(x=>x.id===id)!,page=d?.pages[index]
 async function run(label:string,fn:()=>Promise<void>){
   wait(label)
   try{await fn()}catch(e:any){Alert.alert('ScanIQ',e.message||'Please try again')}finally{wait('')}
 }
 async function load(key:string){
   const rows=JSON.parse(await kit.state(key,null)||'[]')
   user(key);setDocs(rows);select('');query('');filter('');rank(null);password('');answer('');ask('')
   await Secure.setItemAsync('uid',key)
   go('Home')
 }
 useEffect(()=>{run('Opening library',async()=>{
   const key=await Secure.getItemAsync('uid')
   if(key)await load(key);else go('Welcome')
 })},[])
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{
 if(busy)return true
 if(['Home','Welcome','Loading'].includes(screen))return false
 go('Home');return true
 });return ()=>sub.remove()},[screen,busy])
 const queue=React.useRef(Promise.resolve())
 function persist(next:Doc[]){
   const old=paths(docs),keep=paths(next)
   setDocs(next);rank(null)
   queue.current=queue.current.then(async()=>{
     await kit.state(uid,JSON.stringify(next))
     for(const uri of old)if(!keep.has(uri)&&uri.startsWith(FS.documentDirectory!))await FS.deleteAsync(uri,{idempotent:true})
   }).catch(()=>Alert.alert('Storage error','Save or cleanup failed. Check free space.'))
   return queue.current
 }
 function update(changes:Partial<Doc>){
   const next={...d,...changes,updated:Date.now()}
   return persist([next,...docs.filter(x=>x.id!==id)])
 }
 function change(pages:Page[]){
   answer('')
   return update({pages,...analyze(pages)})
 }
 function replace(p:Page){return change(d.pages.map((x,i)=>i===index?p:x))}
 function open(x:Doc){select(x.id);at(0);compare(false);answer('');ask('');go('Pages')}
 async function read(uri:string){try{return String(await kit.ocr(uri))}catch{return ''}}
 function scan(kind:string,append=false){run('Preparing pages & reading text…',async()=>{
   let images:string[]=[]
   if(kind==='Scan'||kind==='PDF')images=await kit.capture(kind==='PDF')
   else{
     if(kind==='Camera'&&!(await Picker.requestCameraPermissionsAsync()).granted)throw Error('Allow camera access in Android settings or import an image.')
     const res=kind==='Camera'?await Picker.launchCameraAsync({allowsEditing:true,quality:1}):await Picker.launchImageLibraryAsync({allowsMultipleSelection:kind==='Images',allowsEditing:kind==='Crop',selectionLimit:20,quality:1})
     for(const a of res.assets||[])images.push(await kit.edit(a.uri,'Original'))
   }
   if(!images.length)return
   const pages:Page[]=[]
   for(const uri of images)pages.push({uri,original:uri,text:await read(uri)})
   if(append){await change([...d.pages,...pages]);at(d.pages.length);go('Pages')}
   else{
     const fields=analyze(pages)
     const item={id:randomUUID(),pages,...fields,title:fields.category+' · '+new Date().toLocaleDateString(),tags:'',folder:'',star:false,updated:Date.now()}
     await persist([item,...docs]);open(item)
   }
   if(pages.some(p=>!p.text))Alert.alert('Some pages have no text','Check lighting or apply a filter and retry OCR.')
 })}
 function remote(task:string){
   confirm('Use online analysis?', 'This sends '+(task==='search'?'all library text':'this document’s text')+' to your backend and configured AI provider.',()=>run('Analyzing…',async()=>{
     const data=await api(task,{documents:(task==='search'?docs:[d]).map(x=>({id:x.id,pages:x.pages.map(p=>p.text)})),question:task==='search'?q:question})
     if(task==='search')rank(data.ids)
     else if(task==='extract')await update({category:data.category,fields:data.fields})
     else answer(data.answer)
   }))
 }
 function backup(restore:boolean){
   confirm(restore?'Restore cloud snapshot?':'Replace cloud snapshot?',restore?'Local documents will be replaced.':'Uploads all images, text and fields to your private account.',()=>run('Transferring documents…',async()=>{
     if(!restore){
       const files:Record<string,string>={}
       let size=0
       for(const uri of paths(docs)){
         const info=await FS.getInfoAsync(uri)
         if(!info.exists||(size+=info.size)>14000000)throw Error('Backup limit is 14 MB.')
         files[uri]=await FS.readAsStringAsync(uri,{encoding:FS.EncodingType.Base64})
       }
       await api('backup',{docs,files})
     }else{
       const data=await api('restore',{})
       const map=new Map<string,string>()
       for(const [key,value] of Object.entries(data.files)){
         const uri=FS.documentDirectory+randomUUID()+'.jpg'
         await FS.writeAsStringAsync(uri,String(value),{encoding:FS.EncodingType.Base64});map.set(key,uri)
       }
       for(const x of data.docs)for(const p of x.pages){
         p.uri=map.get(p.uri);p.original=map.get(p.original)
         if(!p.uri||!p.original)throw Error('Incomplete snapshot')
       }
       await persist(data.docs)
     }
     Alert.alert('Transfer complete')
   }))
 }
 const list=docs.filter(x=>(screen!=='Favorites'||x.star)&&(screen==='Home'||((hits?hits.includes(x.id):matches(x,q))&&(!folder||folder===x.folder))))
 if(hits&&screen!=='Home')list.sort((a,b)=>hits.indexOf(a.id)-hits.indexOf(b.id))
 const detail=['Pages','Text','Fields','Ask','Export'].includes(screen)
 const actions=(append=false)=><View style={s.row}>{['Scan','Camera','Images','Crop','PDF'].map((name,i)=>{
 const Icon=[ScanLine,Camera,ImagePlus,ImagePlus,FileUp][i]
 return <Pressable key={name} onPress={()=>scan(name,append)} style={{alignItems:'center',flexGrow:1,gap:7,paddingVertical:8}}><Icon color={blue}/><Text style={s.sub}>{name}</Text></Pressable>})}</View>
 return <KeyboardAvoidingView behavior="height" style={{flex:1,backgroundColor:'#F7F8FC',paddingTop:StatusBar.currentHeight||24,paddingBottom:24}}>
 <StatusBar barStyle="dark-content"/>
 <ScrollView key={screen} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:16,padding:20,paddingBottom:60}}>
 <View style={s.row}>{detail&&<Pressable accessibilityLabel="Back" onPress={()=>go('Library')}><ChevronLeft size={30} color={blue}/></Pressable>}
 <ScanLine color={blue} size={28}/><Text style={s.h}>ScanIQ</Text><View style={{flex:1}}/><ShieldCheck size={17} color={muted}/><Text style={s.sub}>{uid==='guest'?'On device':'Manual backup'}</Text></View>
 {screen==='Welcome'&&<>
 <LinearGradient colors={[blue,'#8B5CF6']} style={{height:300,borderRadius:32,alignItems:'center',justifyContent:'center',gap:24}}>
 {React.createElement([ScanLine,Files,Sparkles][step],{size:110,color:'white',strokeWidth:1.2})}
 <Text style={{color:'white',fontSize:18}}>Scan. Extract. Understand.</Text></LinearGradient>
 <Text style={s.title}>{['Scan anything','Extract what matters','Ask your documents'][step]}</Text>
 <Text style={s.sub}>{['Capture pages, straighten corners and build a PDF.','Read printed text offline. Check every field against its source.','Sign in for online answers with page references.'][step]}</Text>
 <Text style={s.sub}>{step+1} / 3</Text>
 <Button primary label={step===2?'Get started':'Next'} on={()=>step===2?run('Opening',()=>load('guest')):setStep(step+1)}/>
 <Button label="Skip · Continue as guest" on={()=>run('Opening',()=>load('guest'))}/></>}
 {screen==='Home'&&<>
 <Text style={s.title}>Your workspace</Text>
 <Pressable onPress={()=>go('Library')}><Text style={s.input}>Search documents and text…</Text></Pressable>
 <Pressable onPress={()=>scan('Scan')}><LinearGradient colors={['#3730A3',blue,'#8454EB']} start={{x:0,y:0}} end={{x:1,y:1}} style={{padding:24,borderRadius:24,gap:12}}>
 <ScanLine color="white" size={44}/><Text style={[s.title,{color:'white'}]}>Scan document</Text>
 <Text style={{color:'#E0E7FF'}}>{docs.length} documents    ·    {docs.reduce((a,b)=>a+b.pages.length,0)} pages    ·    {docs.filter(x=>x.star).length} starred</Text></LinearGradient></Pressable>
 <View style={s.card}>{actions()}<Text style={s.sub}>Camera works without the smart scanner. Crop opens a photo for trimming.</Text></View>
 <Text style={s.h}>Recent scans</Text></>}
 {['Library','Favorites'].includes(screen)&&<>
 <Text style={s.title}>{screen}</Text>{input('Search titles, tags or OCR text',q,v=>{query(v);rank(null)})}
 <View style={s.row}><Button label="All folders" on={()=>{filter('');rank(null)}}/>{Array.from(new Set(docs.map(x=>x.folder).filter(Boolean))).map(f=><Button key={f} primary={folder===f} label={f} on={()=>filter(f)}/>)}</View>
 {q.trim()&&uid!=='guest'?<Button label={hits?'Semantic results · refresh':'Semantic search'} on={()=>remote('search')}/>:null}</>}
 {['Home','Library','Favorites'].includes(screen)&&(list.length?list.slice(0,screen==='Home'?5:undefined).map(x=><Pressable key={x.id} onPress={()=>open(x)} style={[s.card,s.row]}>
 <Image source={{uri:x.pages[0].uri}} style={{width:52,height:68,borderRadius:6}}/><View style={{flex:1,gap:5}}><Text numberOfLines={2} style={s.h}>{x.title||'Untitled'}</Text><Text style={s.sub}>{x.folder||x.category} · {x.pages.length} pp.</Text></View><Star color={x.star?blue:'#CBD5E1'} fill={x.star?blue:'transparent'}/></Pressable>):<View style={s.card}><Text style={s.h}>{docs.length?'No matching documents':'Your first scan starts here'}</Text><Text style={s.sub}>Tap Scan to capture paper or import a file.</Text></View>)}
 {detail&&d&&page&&<>
 {input('Document title',d.title,v=>update({title:v}))}
 <View style={s.row}>{['Pages','Text','Fields','Ask','Export'].map(t=><Pressable key={t} onPress={()=>go(t)} style={{flexGrow:1,paddingVertical:12}}><Text style={{color:t===screen?blue:muted,fontWeight:'700'}}>{t}</Text></Pressable>)}</View>
 <ScrollView horizontal><View style={s.row}>{d.pages.map((p,i)=><Button key={i} label={'P '+(i+1)} primary={index===i} on={()=>at(i)}/>)}</View></ScrollView>
 {screen==='Pages'&&<>
 <Pressable onPressIn={()=>compare(true)} onPressOut={()=>compare(false)}><Image resizeMode="contain" style={{height:340,backgroundColor:'#E8EAF4'}} source={{uri:before?page.original:page.uri}}/></Pressable>
 <Text style={s.sub}>Hold for original · Filters stack. Changes to pages rebuild fields and clear corrections.</Text>
 <View style={s.row}>{['Rotate','Enhance','Mono','B&W','Color','Contrast','Light','Dark','Reset'].map(mode=><Button key={mode} label={mode} on={()=>run('Updating image',async()=>{
 const uri=mode==='Reset'?page.original:await kit.edit(page.uri,mode)
 await replace({...page,uri,text:await read(uri)})
 })}/>)}</View>
 <View style={s.row}>{index>0&&<Button label="Move earlier" on={()=>{const arr=[...d.pages];arr.splice(index,1);arr.splice(index-1,0,page);change(arr);at(index-1)}}/>}
 {d.pages.length>1&&<Button label="Remove page" on={()=>confirm('Remove page?','This cannot be undone.',()=>{at(0);change(d.pages.filter((_,i)=>i!==index))})}/>}</View>
 <View style={s.card}><Text style={s.h}>Add pages</Text>{actions(true)}</View>
 {input('Create or enter folder',d.folder,v=>update({folder:v}))}{input('Tags',d.tags,v=>update({tags:v}))}
 <Button label={d.star?'Remove favorite':'Add favorite'} on={()=>update({star:!d.star})}/>
 <Button label="Delete document" on={()=>confirm('Delete local document?','Cloud snapshots remain until replaced or deleted.',()=>{go('Home');persist(docs.filter(x=>x.id!==id))})}/></>}
 {screen==='Text'&&<>
 <Text style={s.sub}>{page.text.match(/\S+/g)?.length||0} words · {page.text.length} characters · Editing rebuilds fields</Text>
 <TextInput multiline textAlignVertical="top" style={[s.input,{minHeight:290}]} value={page.text} placeholder="No text detected. Type here or retry." onChangeText={text=>replace({...page,text})}/>
 <View style={s.row}><Button label="Copy" on={()=>kit.copy(page.text)}/><Button label="Retry OCR" on={()=>run('Reading page',async()=>{const text=await kit.ocr(page.uri);if(!text)throw Error('No text found');await replace({...page,text})})}/></View></>}
 {screen==='Fields'&&<>
 <Text style={s.h}>{d.category} · {d.fields.length} fields</Text>
 {uid!=='guest'&&<Button label="Replace with AI extraction" on={()=>remote('extract')}/>}
 {d.fields.map((f,i)=>{
 const sensitive=/aadhaar|account|passport|identity|document number/i.test(f.label)||['Identity','Bank statement'].includes(d.category)
 function patch(v:object){update({fields:d.fields.map((a,j)=>i===j?{...a,...v}:a)})}
 return <View key={i} style={s.card}><Text style={s.h}>{f.label} · p. {f.page}</Text>
 {input('Value',f.value,value=>patch({value,verified:false}),sensitive)}
 <Text style={s.sub}>{sensitive?'Check source in Text':f.evidence}</Text>
 <Button label={f.verified?'Verified ✓':'Mark verified'} primary={f.verified} on={()=>patch({verified:!f.verified})}/></View>
 })}</>}
 {screen==='Ask'&&<>{uid==='guest'?<Text style={s.sub}>Sign in from Settings to analyze documents in your account library. Guest files stay separate.</Text>:<>
 {input('Ask a question',question,ask)}<Button primary label="Ask document" on={()=>remote('ask')}/><Button label="Summarize" on={()=>remote('summary')}/><Text selectable style={s.h}>{result}</Text></>}</>}
 {screen==='Export'&&<><Text style={s.sub}>Exports include unmasked values. JPG shares the selected page. Other formats include the entire document.</Text>
 {['pdf','jpg','txt','csv','json'].map(ext=><Button key={ext} label={'Share '+ext.toUpperCase()} primary={ext==='pdf'} on={()=>run('Preparing copy',()=>kit.share(ext==='jpg'?[page.uri]:d.pages.map(p=>p.uri),ext,ext==='csv'?csv(d.fields):ext==='json'?JSON.stringify({title:d.title,category:d.category,fields:d.fields},null,2):d.pages.map(p=>p.text).join('\n\n')))}/>)}</>}
 </>}
 {screen==='Settings'&&<>
 <Text style={s.title}>Account & privacy</Text>
 <Text style={s.sub}>Documents are stored locally in separate libraries. Cloud backup runs only when requested. Signing out retains local files.</Text>
 {uid==='guest'?<>
 {input('Email',email,mail)}{input('Password',pw,password,true)}
 {['Sign in','Register','Reset password'].map((label,i)=><Button key={label} label={label} primary={!i} on={()=>run(label,async()=>{
 if(!/^\S+@\S+\.\S+$/.test(email)||i!==2&&pw.length<6)throw Error('Enter a valid email and at least six password characters.')
 const key=await auth(['signInWithPassword','signUp','reset'][i],email.trim(),pw)
 if(i===2)Alert.alert('Check your email')
 else {await load(key);if(i===1)Alert.alert('Verify your email before using cloud features')}
 })}/>)}</>:<>
 <Button label="Back up now" on={()=>backup(false)}/><Button label="Restore backup" on={()=>backup(true)}/>
 <Button label="Sign out" on={()=>run('Signing out',async()=>{await Secure.deleteItemAsync('refresh');await load('guest')})}/>
 <Button label="Delete account" on={()=>confirm('Delete account and files?','Permanently removes your cloud snapshot and this local account library.',()=>run('Deleting',async()=>{await api('delete',{});await persist([]);await Secure.deleteItemAsync('refresh');await load('guest')}))}/></>}
 <Button label="Clear local library" on={()=>confirm('Clear this library?','All local scans in this library will be deleted.',()=>persist([]))}/></>}
 </ScrollView>
 {!['Welcome','Loading'].includes(screen)&&<View style={{flexDirection:'row',paddingVertical:10,backgroundColor:'white'}}>{tabs.map((t,i)=>{
 const Icon=[House,Files,ScanLine,Star,Settings][i]
 return <Pressable key={t} onPress={()=>i===2?scan('Scan'):go(t)} style={{flex:1,alignItems:'center',gap:5}}>
 <View style={i===2?{backgroundColor:blue,borderRadius:19,padding:13,marginTop:-26}:null}><Icon color={i===2?'white':screen===t?blue:muted} size={24}/></View>
 <Text style={{fontSize:11,color:screen===t?blue:muted,fontWeight:'600'}}>{t}</Text></Pressable>})}</View>}
 {!!busy&&<View style={[StyleSheet.absoluteFillObject,{backgroundColor:'#F7F8FCED',alignItems:'center',justifyContent:'center',gap:16}]}><ActivityIndicator size="large" color={blue}/><Text style={s.h}>{busy}</Text></View>}
 </KeyboardAvoidingView>
}
