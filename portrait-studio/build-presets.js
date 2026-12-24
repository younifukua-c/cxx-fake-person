// Only edit distribution and soft tissue. Keep the skeleton, customised
// face, stature, age, clothes and hands already chosen for this study.
export const builds={
 '清瘦':{adiposity:-75,waist:-18,cheekFat:-22,belly:-13},
 '匀称':{},
 '壮实':{adiposity:33,pec:39,chest:36,armWidth:42,forearm:32,thigh:23,back:33,belly:-28},
 '丰润':{adiposity:68,hip:24,seat:29,thigh:27,cheekFat:26,bellyDrop:36},
 '大腹':{adiposity:84,waist:48,flanks:23,gut:48,belly:38,bellyDrop:59,subchin:29},
 '厚重':{adiposity:100,waist:25,flanks:41,body:36,hip:34,armWidth:29,thigh:28,neck:38,cheekFat:37,subchin:47,chest:29,back:17}
}
const reset=Object.fromEntries(Object.values(builds).flatMap(o=>Object.keys(o).map(k=>[k,0])))
export const buildValues=key=>({...reset,...builds[key]})
export function buildPanel(parent,choose,values){
 const area=document.createElement('section')
 area.innerHTML='<div class="label"><h3>体型起点</h3><small>联动脸颊、下巴和躯干四肢</small></div><div class="face-studies"></div>'
 const restore=document.createElement('button')
 restore.textContent='还原体型起点'
 restore.onclick=()=>choose('restore',{values:Object.keys(reset)})
 area.firstChild.append(restore)
 for(const name of Object.keys(builds)){
   const b=document.createElement('button'),target=buildValues(name)
   b.dataset.build=name;b.textContent=name
   b.classList.toggle('on',Object.entries(target).every(([k,v])=>values[k]===v))
   b.onclick=()=>choose('features',target)
   area.lastChild.append(b)
 }
 parent.append(area)
}
