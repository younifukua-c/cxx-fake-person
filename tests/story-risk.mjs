// Explicit fixture for tests whose assertions require the authored impostor
// sequence. Scoped to this one isolated page. New games use night.humanOnly.
export async function storyRisk(page){
  await page.route('**/src/stories/night.json',async route=>{
    const response=await route.fetch()
    const night=await response.json()
    await route.fulfill({response,json:{...night,humanOnly:false}})
  })
}
