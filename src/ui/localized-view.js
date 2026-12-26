// Detached HUDs and their callbacks must not keep a finished campaign alive.
const views=new WeakMap()

export function localized(root,refresh){
  views.set(root,refresh)
  root.setAttribute('data-locale-view','')
  refresh()
}

export function refreshViews(){
  for(const root of document.querySelectorAll('[data-locale-view]'))views.get(root)?.()
}
