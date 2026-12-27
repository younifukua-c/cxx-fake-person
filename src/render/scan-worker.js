self.onmessage=async({data:{blob,options}})=>{
  let image
  try{
    image=await createImageBitmap(blob,options)
    self.postMessage({image},[image])
  }catch(error){
    image?.close()
    self.postMessage({error:error.message})
  }
}
