// Point every player route at the same local server, never a live browser session.
const port=Number(process.env.PORT||2050)
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid local game port')
export const playURL='http://127.0.0.1:'+port
export const outputFor=route=>process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/PlayerRelease/'+route
