import {actionGlyph} from './action-glyph.js'

// A group is useful only if selecting it will expose an executable action.
export function availableAction(row){
  return !!row?.id&&!row.blocked&&!row.done&&!row.empty&&row.id!=='empty'&&
    (!row.children||row.children.some(availableAction))
}

export function actionButton({shape,id,glyph,label},index=0){
  const button=document.createElement('button')
  button.type='button'
  button.ariaLabel=label||id
  if(index)button.style.setProperty('--i',index)
  button.innerHTML=actionGlyph(shape,glyph??id)
  return button
}
