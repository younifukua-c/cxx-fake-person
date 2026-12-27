import {daysPerYear} from './aging.js'

// The story opens on October 1. Estate years stay exactly as long as
// character years, independent of time zones, leap years and the host clock.
const months=[31,28,31,30,31,30,31,31,30,31,30,31]
const ordinal=(month,date)=>months.slice(0,month-1).reduce((a,b)=>a+b,0)+date-1
const opening=ordinal(10,1)
const quarters=['winter','spring','summer','autumn']
const centres=[ordinal(1,15),ordinal(4,15),ordinal(7,15),opening]

// Interpolate through the seasonal normals, including December to January.
// Keep the result independent of render rate and cache only the fixed year.
function normal(i){
  let month=1,date=i+1
  while(date>months[month-1]){
    date-=months[month-1]
    month++
  }
  const season=quarters[Math.floor(month/3)%4]
  const right=centres.findIndex(c=>c>i)
  const next=right<0?0:right,prev=(next+3)%4
  const elapsed=(i-centres[prev]+daysPerYear)%daysPerYear
  const t=elapsed/((centres[next]-centres[prev]+daysPerYear)%daysPerYear)
  return Object.freeze({month,date,season,from:quarters[prev],to:quarters[next],mix:t*t*(3-2*t)})
}
const year=Array.from({length:daysPerYear},(_,i)=>normal((opening+i)%daysPerYear))
const elapsed=day=>Number.isFinite(day)?Math.max(0,Math.floor(day)-1):0

export function dateOn(day){
  return year[elapsed(day)%daysPerYear]
}
export function estateYear(day){
  return 1+Math.floor(elapsed(day)/daysPerYear)
}

// Before natural seasons existed, the heat panel was the only writer of
// life.season. Keep such saves pinned until the player chooses automatic.
export function followsCalendar(life){
  return life?.followCalendar===true||!quarters.includes(life?.season)
}
export function seasonOf(s){
  return followsCalendar(s.life)?dateOn(s.day).season:s.life.season
}
export function seasonalValue(day,values){
  const {from,to,mix}=dateOn(day)
  return values[from]+(values[to]-values[from])*mix
}
