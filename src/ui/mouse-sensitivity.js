// One device setting for pointer motion, drag and continuous edge turning.
// Never read storage from an input frame or put it in a character save.
export let sensitivity=1
const min=25,max=250
function percent(value){
  const n=Number(value)
  return Number.isFinite(n)&&n>=min&&n<=max?Math.round(n/5)*5:100
}
export function installSensitivity(saved,store){
  sensitivity=percent(saved)/100
  document.addEventListener('input',event=>{
    const control=event.target
    if(!control.matches?.('[data-look-speed]'))return
    const value=percent(control.value)
    sensitivity=value/100
    control.nextElementSibling.value=value+'%'
    control.setAttribute('aria-valuetext',value+'%')
    store(value)
  })
}
export function sensitivityRow(label){
  const value=Math.round(sensitivity*100)
  return '<label class="lookSpeed"><span>'+label+'</span>'+
    '<input data-look-speed type="range" min="'+min+'" max="'+max+'" step="5" value="'+value+
    '" aria-label="'+label+'" aria-valuetext="'+value+'%"><output>'+value+'%</output></label>'
}
