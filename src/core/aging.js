// The campaign counts elapsed days. Weather presets and the machine clock
// never advance a person's age. Only the displayed age drops the fraction.
export const daysPerYear=365
export function ageOnDay(baseAge,day,edit){
  const set=Number.isFinite(edit?.age)
  const first=set?edit.ageDay??1:1
  const years=(set?edit.age:baseAge)+Math.max(0,(day??1)-first)/daysPerYear
  return Math.max(8,Math.min(95,years))
}

export function ageYears(p){
  return p?.nature?.exactAge??p?.nature?.age??p?.profile?.identity?.age??20
}

// Fictional art direction: pigment loss approximately doubles every five
// years, from dark at twenty to half silver at sixty and white at 65.
export function greyFraction(years){
  const age=Math.max(20,Math.min(65,years))
  return (2**((age-20)/5)-1)/(2**9-1)
}

// Radians of resting flexion. Keep the change very small through middle
// age and let the neck compensate so a standing adult can look ahead.
export function backPitch(years){
  const age=Math.max(0,Math.min(1,(years-30)/65))
  return .26*age**2.35
}

// Early shifts also start early in middle age. Other residents gradually
// advance their sleep schedule instead of jumping on their 55th birthday.
export function earlyRoutine(p){
  const n=p.nature
  if(n?.career==='hunter'||n?.career==='kitchen')return 1
  const u=Math.max(0,Math.min(1,(ageYears(p)-45)/20))
  return u*u*(3-2*u)
}
