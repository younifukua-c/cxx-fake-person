import {profiles} from './catalog.js'
import {rooms} from './provisions.js'
import {reflectOnSelf} from './self-knowledge.js'

const sounds={steps:'脚步声',glass:'玻璃碎裂声',help:'呼救声',gun:'枪声',crash:'重物倒地的闷响'}
const soles={block:'方块纹',wave:'波浪纹'}
const place=id=>rooms[id]?.[0]
const speaker=(s,id)=>profiles[s.people[id]?.profile]?.identity.name

// Only project the part of each statement already shown in the case record.
function testimony(s,c){
  const answers=new Map()
  for(const [id,a] of Object.entries(c.accounts??{})){
    if(!(a?.asked>0))continue
    const name=speaker(s,id),first=place(a.place)
    if(!name||!first)continue
    const last=a.asked>=2&&place(a.repeat)||first
    answers.set(id,{name,first,last,seen:a.seen??[],sound:a.sound,sole:c.examined&&soles[a.tread]})
  }
  return answers
}

function* statements({answers}){
  for(const [id,a] of answers){
    if(a.first!==a.last)yield ['repeat:'+id,a.name+'先说在'+a.first+'，后来又说在'+a.last+'。怎么换了地方？']
  }
  for(const [id,a] of answers){
    for(const other of a.seen){
      const b=answers.get(other)
      if(!b||id===other||a.first===b.last)continue
      const pair=[id,other].sort().join(':')
      yield ['seen:'+pair,a.name+'说在'+a.first+'见过'+b.name+'，'+b.name+'却说在'+b.last+'。是同一刻吗？']
    }
  }
}

function* evidence({c,answers},compare){
  if(compare&&c.examined){
    const sole=soles[c.track]
    if(sole)for(const [id,a] of answers){
      if(a.sole===sole)yield ['sole:'+id,'现场脚印和'+a.name+'的鞋底都是'+sole+'。还得看看谁也穿这种鞋。']
    }
    if(c.traces>1)yield ['prints','现场脚印互相叠着。得问问当时还有谁在那里。']
  }
  const quiet=compare&&[...answers.entries()].find(([,a])=>a.sound==='')
  for(const event of c.heard??[]){
    const sound=sounds[event.type]
    if(!sound)continue
    if(quiet)yield ['quiet:'+event.type+':'+quiet[0],'我听到了'+sound+'，'+quiet[1].name+'说没听到。也许隔得远？']
    else yield ['heard:'+event.type,'我听到了'+sound+'。光凭动静，还分不出是谁。']
  }
}

// Never add a question, comparison or investigation to the original record.
function insight(s,book,iq){
  if(!(iq>=100))return
  const compare=iq>=110
  const cases=(s.cases??[]).filter(c=>c.day<s.day).map(c=>({c,answers:compare?testimony(s,c):null}))
  for(const clues of iq>120?[statements,evidence]:[evidence]){
    for(const row of cases){
      for(const [key,line] of clues(row,compare)){
        const id=row.c.day+':'+key
        if(book.noticed[id])continue
        book.noticed[id]=true
        return '第'+row.c.day+'夜，'+line
      }
    }
  }
}

function lesson(s,p,book){
  const tips=[]
  if(p.feedCarry==='hay')tips.push('这捆干草得放进牛槽。腾出手来，才能去拿碎谷。')
  if(p.feedCarry==='grain')tips.push('把碎谷撒在鸡鸭跟前，等它们啄一会儿再去捡蛋。')
  if(p.cupId)tips.push('杯子带在身上，喝完水还能拿到厨房水槽边再接。')
  if(s.guest==='waiting')tips.push('先走到院门边，问问来客的来意，再决定留不留人。')
  if(p.zone==='yard')tips.push('谷仓里找找谷袋和草堆。鸡鸭吃碎谷，牛吃干草。')
  else tips.push('去卫生间照照镜子，再听听熟人眼里的我是什么样。')
  tips.push('累了坐下歇歇脚，犯困了才需要回床上补一觉。',
    '同一个问题隔会儿再问一次，听听前后说法对不对得上。',
    '有人告诉我一件事，先记下是谁说的，再找另一个人核对。')
  return tips[book.next++%tips.length]
}

const recalled=(stats,day)=>Object.values(stats.selfKnowledge??{}).filter(r=>r.experienced===day).length

export function think(s,p){
  if(!s?.life||s.ending||p?.profile?.identity?.job!=='keeper')return ''
  const stats=s.people[p.id]
  if(!stats)return ''
  const before=recalled(stats,s.day),self=reflectOnSelf(s,p)
  if(!self)return ''
  const book=stats.reflection??={noticed:{},next:0}
  const clue=insight(s,book,p.nature.iq)
  if(clue)return clue
  return recalled(stats,s.day)>before?self:lesson(s,p,book)
}
