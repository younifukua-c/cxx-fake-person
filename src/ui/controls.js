import {icon} from '../icons.js'

export const $=s=>document.querySelector(s)
export const btn=(id,label,style='')=>`<button data-do="${id}" class="${style}">${label}</button>`
export const heading=title=>`<div class="head">${title}${btn('close',icon('close'))}</div>`
export const handoff=(label,k)=>label+' <kbd>'+k+'</kbd>'
