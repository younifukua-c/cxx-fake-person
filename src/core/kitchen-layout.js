import {centimeters} from './home-scale.js'
import {depth} from './country-space.js'

// Cabinet fittings use a local origin 91 units below the countertop.
// Keep the floor footprint fixed when the cabinet changes height.
export const counterHeight=centimeters(92)
export const counterLift=counterHeight-91
export const railHeight=counterHeight+48
export const fridgeHeight=centimeters(188)
export const hoodLift=centimeters(8)
const vertical=Math.sqrt(1-depth*depth)
const rise=Math.round(counterLift*vertical)
const hoodRise=Math.round((counterLift+hoodLift)*vertical)

// Counter coordinates include the projected height of each contact.
// Work stations are boot positions on the navigation plane.
export const kitchenLayout={
  pot:[678,114-rise],rail:[738,56-rise],cup:[731,109-rise],
  prep:[542,307],cut:[614,246],stir:[694,188],mitts:[761,178],
  drink:[789,193],sink:[855,180],wash:[887,187],dry:[805,193],fridge:[904,183]
}

// In the cutaway the work surface and the floor have different projections.
// Pair each surface with its own reachable side of the counter.
export const kitchenStations={
  hood:{at:[684,174],icon:['hood','hood.name',684,49-hoodRise],hit:[636,-16-hoodRise,702,64-hoodRise]},
  basin:{at:kitchenLayout.sink,icon:['drop','cook.sink',843,98-rise],hit:[803,66-rise,879,135-rise]},
  fridge:{at:kitchenLayout.fridge,icon:['crate','cook.fridge',950,75],hit:[912,-33,981,174]},
  board:{at:kitchenLayout.cut,icon:['bowl','cook.board',542,222-rise],hit:[512,178-rise,580,287-rise]}
}

export const pantryIcon=['jar','spice.rack',733,47-rise]
export const kitchenHits=[['pantry',697,12-rise,779,85-rise],['kitchen',593,54-rise,912,168-rise]]
