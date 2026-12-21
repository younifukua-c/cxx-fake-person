import { guests, family } from './story.js'

export function newNight() {
  return {
    admitted: [], index: 0, cash: 260, food: 8, stage: 'desk',
    called: false, danger: false, rounds: 6, result: null,
  }
}

export const fee = g => g.rate * g.nights
export const residents = state => family.length + state.admitted.length

export function register(state, accept, random = Math.random) {
  if (state.stage !== 'desk') return
  const g = guests[state.index++]
  if (accept) {
    state.admitted.push(g.id)
    state.cash += fee(g)
  }
  if (state.index === guests.length) {
    state.stage = 'dusk'
    state.food -= residents(state)
    // 这一夜只有一只回声种。人类占多数时，仍有一成机会它会继续潜伏。
    state.danger = state.admitted.includes('gu') && random() < 0.9
  }
}

export function rollCall(state) {
  if (!['field','door','dusk'].includes(state.stage)) return
  state.called = true
  return [
    ...family.map(([name], i) => [name, i !== 1]),
    ...guests.filter(g=>state.admitted.includes(g.id)).map(g=>[g.name, g.id !== 'gu' || !state.danger]),
  ]
}

export function openBarn(state, armed) {
  if (state.stage !== 'door') return
  if (state.danger) {
    state.stage = 'attack'
    state.armed = armed
  } else {
    state.stage = 'reunion'
    state.armed = armed
  }
}

export function finish(state, shot = false, random = Math.random) {
  if (!['reunion', 'attack'].includes(state.stage)) return
  const doctor = state.admitted.includes('lin')
  const mimic = state.admitted.includes('gu')
  const counter = state.danger && !shot && random() < 0.18
  const alive = !state.danger || shot || counter
  const savedDad = !state.danger || counter || (shot && doctor)
  let title, summary
  if (!alive) {
    title = '最后一次点名'
    summary = '你没来得及扣动扳机。凌晨四点，母亲听见你在门外喊她。她没有开门。'
  } else if (counter) {
    title = '猎人的最后一发'
    summary = '你被扑倒时，倒在草垛后的父亲扣动了扳机。他的猎枪里只剩这一颗子弹。'
  } else if (state.danger && doctor) {
    title = '天亮前的脉搏'
    summary = '你击中了那东西。林知夏赶到时，父亲已经没了呼吸。两分钟后，她摸到了脉搏。'
  } else if (state.danger) {
    title = '空下来的座位'
    summary = '你击中了那东西。在草垛后找到父亲时，他还有微弱的呼吸。庄园里没有医生能救他。'
  } else if (mimic) {
    title = '借来的脸'
    summary = '父亲平安回来了。天亮时，顾卫东床底有一张脱落的人脸。今晚，它选择了潜伏。'
  } else {
    title = '一家人的早晨'
    summary = '父亲只是在谷仓补漏。天亮后，你在门外看见了四道爬行的印子，从昨晚那位护林员站过的地方，一直通往林子深处。'
  }
  state.result = {title, summary, alive, savedDad, counter, shot, mimic}
  state.stage = 'end'
}
