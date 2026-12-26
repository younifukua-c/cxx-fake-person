// The estate uses 125 world units per metre, including the room and barn.
// Apply this to model dimensions, never directly to projected screen Y.
export const centimeters=value=>value*1.25
export const wallHeight=centimeters(240)
// Roof trim and the chimney are authored relative to the former top plate.
export const roofLift=wallHeight-236
