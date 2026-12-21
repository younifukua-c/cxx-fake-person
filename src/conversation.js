import {voices} from './story.js'

// A topic is addressed by meaning, not by its position in a menu. The remaining
// fields are leads mentioned by this particular speaker and an optional retort.
const plots={
  dad:{
    hello:['小野，过来。别站在窗户跟前。','duty knock visitor'],
    duty:['我先把枪擦干净，再到后门看看。门闩有点松。','knock visitor'],
    knock:['两下，停一会儿，再敲一下。你妈和我记着呢。','door visitor'],
    visitor:['他说他是护林员？林场上周就撤空了。问问他打哪条路来的。','bridge door'],
    bridge:['十月五号发大水，北桥就塌了。我亲眼见的。','door visitor'],
    door:['刚才门外有人叫你的名字，声音跟我一模一样。','knock visitor'],
    hand:['钥匙是谷仓的。我还有把备用的，红线是你妈给系的。','door knock'],
    annoyed:['刚说过，你倒是往心里记啊。','duty'],
    leave:['让我先把活儿做完，等会儿再说吧。','duty']
  },
  mom:{
    hello:['回来了？冷不冷，先喝口热的。','duty visitor dinner'],
    duty:['先把菜切了，再给你们盛汤。你爸又要出去巡夜？','dinner knock'],
    dinner:['八份口粮，省着点还够撑两天。木箱里有罐头。','visitor duty'],
    visitor:['他进门就问你爸今晚在哪儿。我没告诉他。','door knock'],
    knock:['先两下，等一会儿，再一下。你可别跟外人说。','visitor door'],
    door:['我在厨房听见过两次开门声，可只进来一个人。','knock visitor'],
    hand:['这碗沿儿磕了一道口子。小时候你摔的，还记得吗？','dinner visitor'],
    annoyed:['别催啦，我听得见，锅还开着呢。','dinner'],
    leave:['小野，稍后再说，先让我忙一会儿。','duty']
  },
  zhou:{
    duty:['我在前台核对证件。','duty'],
    annoyed:['我记住了。','duty'],
    leave:['待会儿再聊。','duty']
  },
  lin:{
    threat:['别拿枪指着我！我把手举起来，你看好了。','hand work'],
    gone:['你还回来吗？外头好像有人。你听见没？','room work'],
    annoyed:['这话你问过了。要查就快查，我快站不住了。','room'],
    leave:['算了，把证件给我。我去别处。','room'],
    price:['一晚六十，住两晚就是一百二吧？我能用现金吗？','room medicine sign'],
    sign:['这是我的证件。住址写卫生所可以吗？我已经在那儿睡了半个月了。','work road injury'],
    hello:['好大的雨啊……你这儿，今晚还收人吗？','rain room road'],
    rain:['在雨里走了四个钟头。我裤腿上的泥，都是从水厂那儿蹭的。','water shoe bridge','雨衣都透了。你听，口袋里还有水呢。'],
    road:['从青溪镇出来，本想抄近路。看到北桥的时候，我又走回去了。','bridge water work','水厂后头有条土路，地图上没有。'],
    bridge:['桥已经断了。十月五号那晚，救护车开到一半就掉头了。','date work injury','你不信，问问水厂值夜班的那个小伙子。他戴眼镜。'],
    date:['十月五号。那天是我妈的生日，本来订了个栗子蛋糕。','family work rain'],
    water:['穿蓝衣服的技师给我开了侧门。他说电台还能收到信号。','radio friend bridge'],
    friend:['只知道他姓陆。那条黄围巾特别显眼。','radio work water'],
    family:['我妈住在南坡，电话一直打不通。我不敢再拨了。','phone work sick'],
    phone:['我手机进了水，一直黑着屏。你能借我打个电话吗？','family rain'],
    work:['林知夏，青溪镇卫生所的。值夜班的时候，总有人敲后门。','knock bag sick','我做的是急救。你的手要是冻僵了，可别直接烤火。'],
    knock:['昨晚敲门的人，用的是我妈的声音。可她从来不叫我全名。','family sick fear'],
    fear:['我怕它学会我说话。这里还有别的人吗？','knock room family'],
    sick:['有个病人睡着了，嘴里还在学走廊里的人说话。','knock injury bag'],
    bag:['背包外头那条纱布是我系的。里头有两支肾上腺素，别压着。','medicine injury work','包底有我的工作证。要看就看吧。'],
    medicine:['是急救药。你们家要是有人受伤，叫我一声。','injury work room'],
    injury:['左胳膊被铁丝划的，我自己包扎了。你想看就让我把外套脱了。','undress sick water','伤口在绷带下面，血早就干了。'],
    shoe:['鞋底卡着白石子，水厂门口到处都是。','water road'],
    room:['住两晚。六十一晚，对吧？我身上刚好一百二。','work family agree'],
    stand:['好，我站好。你要看证件的话，在我背包里。','bag work undress'],
    undress:['你帮我拿一下包。我把雨衣搭栏杆上，别碰到左胳膊。','injury medicine'],
    wait:['还有多久？我的手冻得都没知觉了。','room hand'],
    rush:['能先借我用一下洗手间吗？我真的有点急。','room stand'],
    last:['你看外面那棵树。刚才树后面，是不是站着个人？','fear knock'],
    unknown:['我刚才光顾着听雨了。你说的是镇上的事，还是我的事？','road work family','我知道的都在那只包里。你自己看吧。'],
    hand:['酒精擦多了，指头一弯就疼。你看我的手有点抖。','work injury'],
    radio:['他说会一直开着应急频道。要是他也来了，让他放给你听。','friend water'],
  },
  gu:{
    normalDate:['十月十七号，赶了一天的路。','road'],
    normalStand:['我站好了，你慢慢查吧。','work'],
    threat:['枪里，有六发。你父亲也有一把，是吗？','barn knock'],
    gone:['你走吧。我在这儿等着。等你父亲过来。','barn family'],
    annoyed:['这个问题，你已经问过我了。现在该轮到我问你了吧？','barn'],
    leave:['我知道你们住在哪儿了。再见。','room'],
    price:['九十？这儿有一百。多的你留着，别问我从哪儿来。','money road sign'],
    sign:['你看，证件上写的就是顾卫东。日期……今天五号，对吗？','date work road'],
    hello:['你这屋檐漏水啊。还有靠近谷仓的空房吗？','room rain work'],
    rain:['不冷。我在北桥上站了一下午，雨都没停过。','bridge road','这场雨，和昨天的一模一样。'],
    room:['就一晚，九十。在谷仓边上就行。那边晚上谁守着？','barn family work','你父亲住哪间？我好……避开他。'],
    barn:['我听你爸在那边喊你。你们晚上怎么认得出自己人？','knock family work'],
    knock:['敲一下，再敲一下，再敲一下。这有什么难的？','barn family'],
    road:['我从青溪镇来的。过北桥，沿着电线杆一直走。','bridge work shoe'],
    bridge:['我刚过的北桥。桥头的人，还收了我八块钱。','date money water','断了？哦。那我就是从水厂绕过来的。你说得对。'],
    water:['水厂？对，我去过。那儿有三座塔。还是两座？','bridge friend'],
    date:['今天是十月五号。你们墙上的钟坏了。','bridge phone'],
    money:['八块，一分不少。那人穿着你父亲的衣服。','barn family'],
    family:['女儿在等我。她一个人住在桥那头，胆子小，天一黑就怕。','friend road'],
    phone:['手机？刚才在桥头摔了一跤，屏幕磕在石头上了。','bridge work','早上就摔坏了，我一直没再开过机。'],
    screen:['裂成这样了，哪儿还能用啊。我今晚没动过它。','bridge road'],
    contact:['有啊。她刚刚发来的。你看，这就是我女儿。她笑得多开心。','black'],
    black:['黑的？你看仔细点。她还在冲你笑呢。','bridge barn'],
    caught:['不对。我没说过手机坏了。你把刚才的话忘了，好不好？','bridge barn'],
    friend:['她叫……林知夏。对，林知夏。这个名字你听过吧？','family phone'],
    work:['顾卫东，护林员。我的证章在后面那只包上。','bag road barn'],
    bag:['那枚章是老林场的。背带断了，我把它打了个结。','work injury'],
    sick:['我没有生病。我连疼都感觉不到。','hand injury'],
    injury:['血？不会。那不是我的。是挂在树上的那个人的。','bag sick'],
    shoe:['鞋是我在桥头捡的。跟我的脚一样大。','bridge work'],
    hand:['人都是这样放手的吧？我看他们都这样。','sick work'],
    stand:['别动。我得核对你的身份。哦，是让我别动。','work undress hand'],
    undress:['行。林场发的衣服，脱下来谁穿都一样。','injury bag'],
    wait:['你父亲还在外面。你不担心他吗？','barn family'],
    rush:['你父亲还在外面。你不担心他吗？','barn knock'],
    last:['是我，开门。外面太冷了。','knock room'],
    unknown:['你刚才那句话，能再说一遍吗？我想记住。','work phone barn','我记住了。现在可以把钥匙给我了吗？'],
  },
  lu:{
    threat:['别开枪，我慢慢把手从包上挪开。','bag work'],
    gone:['喂，你还听得见吗？屋檐底下信号比林子里好。','radio room'],
    annoyed:['同样的话我还得说几遍？我真没力气陪你耗了。','room'],
    leave:['别问了，我走。电台你自己修吧。','room'],
    price:['四十五，我出得起。晚上我再帮你把那只喇叭调好。','radio work sign'],
    sign:['陆鸣，北山水厂。手上有油，抱歉把你这页纸弄脏了。','hand water radio'],
    hello:['这雨一时半会停不了。你门口的喇叭，怎么只剩杂音了？','radio rain room'],
    rain:['水位涨得太快了。下午又冲走了两根电线杆。','water bridge radio'],
    road:['北山水厂，走后面的土坡。顺路还给一个大夫开了门。','friend water shoe'],
    bridge:['十月五号就断了。现在还有人说自己走过北桥？','date radio sick','广播我存着呢。你听一遍就明白了。'],
    date:['十月五号，晚上八点十七分。断电记录还在。','water radio'],
    water:['水厂只有一座塔。白石子路太滑，摔了我一跤。','shoe injury friend'],
    shoe:['你看，鞋底还有白石子。','water road'],
    work:['我叫陆鸣，给水厂修电台。现在就剩我一个值班了。','radio water friend'],
    radio:['我找一下……听，这是之前录下来的断桥通知。','bridge date phone'],
    phone:['移动信号断了快两周了。现在靠短波，还能叫到附近的人。','radio family'],
    friend:['一个穿橙色雨衣的女大夫。她左手臂挂到了铁丝上。','injury medicine water'],
    medicine:['她说药得避光，死死护着那只背包。','friend bag'],
    injury:['眼镜腿摔歪了。我拿胶带缠了两圈，还能戴。','water hand'],
    bag:['天线在帆布包右边。别折了，只剩这根能用。','radio work'],
    family:['我弟还在镇上，每天晚上九点我们会试着通话。','radio phone'],
    sick:['值班室有两个人，发出来的声音完全一样。你觉得这正常吗？','knock friend'],
    knock:['别信声音。和家里人约个敲门的节奏，千万别说出去。','family sick'],
    room:['我只有四十五。借住一晚，喇叭我给你修好。','work radio agree'],
    hand:['松香和机油，洗不掉。修东西的手都这样。','work injury'],
    stand:['好，等一下。我把对讲机的音量调低点。','radio bag undress'],
    undress:['可以。让我先把电台放好。里面就一件毛衣，别查太久。','hand injury'],
    wait:['别在外面站太久。它们会学人说话。','sick knock'],
    rush:['能借个厕所吗？我这一路上都没敢停。','room stand'],
    last:['那边树林里有声音。你听见了吗？','sick radio'],
    unknown:['抱歉，信号声太吵，没听清。你是想听广播吗？','radio friend work','这种事我不太懂。我只会修机器。'],
  },
}

export const prompts={
  duty:'在忙什么呢？',visitor:'刚才那位客人呢？',door:'门外有动静吗？',dinner:'吃的还够吗？',
  contact:'你们还有联系吗？',black:'屏幕怎么是黑的？',caught:'你刚才说手机不能用？',
  rain:'淋了多久？',road:'从哪儿过来的？',work:'怎么称呼，做什么的？',bridge:'北桥怎么了？',
  date:'哪一天？',water:'水厂那边呢？',money:'收了多少钱？',family:'说说你家里人',friend:'那人长什么样？',
  sick:'见过感染者吗？',knock:'敲门声？',barn:'为什么要去谷仓？',phone:'让我看看手机',screen:'手机怎么摔成这样的？',
  injury:'伤是怎么来的？',medicine:'带了什么药？',bag:'包里有什么？',hand:'你的手怎么了？',shoe:'鞋上沾了什么？',
  fear:'你在怕什么？',radio:'放一下录音',room:'准备住多久？',stand:'先别动，我得核对身份',undress:'方便脱下外套检查吗？',
  agree:'好，给你办入住。',deny:'抱歉，今晚不能留你。',hello:'你好。',release:'可以动了。',sign:'请在这里签个字。',
  dress:'可以穿回去了。',bye:'等我一下。',
}
const roles={dad:'dad',mom:'mother',zhou:'young',lin:'woman',gu:'man',lu:'young'}
for(const [id,topics] of Object.entries(plots)){
  for(const [topic,entry] of Object.entries(topics)){
    voices[id+'-'+topic]=[roles[id],entry[0]]
    if(entry[2])voices[id+'-'+topic+'2']=[roles[id],entry[2]]
  }
}

export function response(id,topic,asked){
  const script=plots[id]
  if(!script[topic])topic='unknown'
  const [,follow,repeat]=script[topic]
  const key=id+'-'+topic+(asked.has(topic)&&repeat?'2':'')
  asked.add(topic)
  return {key,leads:follow.split(' ').filter(t=>script[t]||t==='agree')}
}

// Suggested questions depend on what was heard and examined.
export function permitted(id,topic,chat){
  const saw=what=>chat.clues.has(what)
  const heard=what=>chat.asked.has(what)
  if(topic==='injury'&&!saw('bandage')&&!heard('sick')&&!heard('friend')&&!heard('water'))return 'work'
  if(topic==='bag'&&!saw('bag')&&!heard('stand')&&!heard('work'))return 'work'
  if(id!=='gu')return topic
  const phone=saw('crack')?'screen':'phone'
  if(topic==='screen'&&!saw('crack'))return 'phone'
  if(topic==='caught'&&(!saw('black')||!heard('screen')))return phone
  if(topic==='black'&&!saw('black'))return phone
  if(topic==='contact'&&!(saw('crack')&&heard('family')))return phone
  if(topic==='friend'&&!heard('family'))return 'work'
  return topic
}

export function nextTopics(id,chat){
  const leads=[...chat.leads]
  if(id==='gu'){
    if(chat.clues.has('crack'))leads.unshift('screen')
    if(!chat.asked.has('contact') && permitted(id,'contact',chat)==='contact')leads.unshift('contact')
    if(chat.clues.has('black'))leads.unshift('black','caught')
  }
  if(chat.clues.has('bandage'))leads.unshift('injury')
  return [...new Set(leads)].filter(t=>permitted(id,t,chat)===t && t!=='agree' && !chat.asked.has(t)).slice(0,3)
}
