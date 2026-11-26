export async function cropImageFile(file,{shape,zoom,offset,maxBytes}) {
  const image=await loadImageFile(file)
  const outW=shape==='circle'?512:1200, outH=shape==='circle'?512:675
  const base=Math.max(outW/image.width,outH/image.height)
  const scale=base*zoom
  const drawnW=image.width*scale, drawnH=image.height*scale
  const stageW=shape==='circle'?320:520, stageH=shape==='circle'?320:293
  const factor=outW/stageW
  const dx=(outW-drawnW)/2 + offset.x*factor
  const dy=(outH-drawnH)/2 + offset.y*factor
  const canvas=document.createElement('canvas'); canvas.width=outW; canvas.height=outH
  const ctx=canvas.getContext('2d',{alpha:false}); ctx.fillStyle='#fff'; ctx.fillRect(0,0,outW,outH); ctx.drawImage(image,dx,dy,drawnW,drawnH)
  let quality=.82, blob=await canvasToBlob(canvas,quality)
  while(blob.size>maxBytes && quality>.35){ quality-=.06; blob=await canvasToBlob(canvas,quality) }
  if(blob.size>maxBytes) throw new Error('Afbeelding blijft te groot. Kies een andere foto.')
  return blob
}

export async function compressImage(file, { maxWidth, maxHeight, maxBytes, square }) {
  const image = await loadImageFile(file)
  let sourceX = 0, sourceY = 0, sourceWidth = image.width, sourceHeight = image.height
  let width, height
  if (square) {
    const side = Math.min(image.width, image.height)
    sourceX = (image.width - side) / 2
    sourceY = (image.height - side) / 2
    sourceWidth = side; sourceHeight = side
    width = Math.min(maxWidth, side); height = width
  } else {
    const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height)
    width = Math.max(1, Math.round(image.width * scale))
    height = Math.max(1, Math.round(image.height * scale))
  }
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height)
  ctx.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height)
  let quality = .82
  let blob = await canvasToBlob(canvas, quality)
  while (blob.size > maxBytes && quality > .38) {
    quality -= .07
    blob = await canvasToBlob(canvas, quality)
  }
  if (blob.size > maxBytes) throw new Error(`Afbeelding blijft te groot (${Math.round(blob.size/1024)} KB). Kies een andere foto.`)
  return blob
}

export function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => { URL.revokeObjectURL(url); resolve(image) }
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Deze afbeelding kon niet worden gelezen.')) }
    image.src = url
  })
}

export function canvasToBlob(canvas, quality) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Afbeelding verwerken mislukt.')), 'image/webp', quality))
}
