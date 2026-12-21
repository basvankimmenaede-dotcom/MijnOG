// Fixed A4 page geometry shared by preview, print and PDF.
export const A4={width:210,height:297,margin:8}
export function fitScoutingPage(width,height){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new Error('Scoutingkaart heeft geen geldige afmetingen.')
  const scale=Math.min((A4.width-2*A4.margin)/width,(A4.height-2*A4.margin)/height)
  const w=width*scale,h=height*scale
  return {x:(A4.width-w)/2,y:A4.margin,w,h}
}
export function scoutingRasterScale(width,height){
  // Constrain the canvas on mobile devices, even for unusually long cards.
  return Math.min(2.5,Math.sqrt(10000000/(width*height)),4096/Math.max(width,height))
}
// The existing A4 card stylesheet has flat rules before its print section.
// Scope every screen rule to our temporary renderer, without applying print rules to Mijn OG.
export function scopeScoutingCss(css){
  return css.split('@media print')[0].replace(/@page\s*\{[^{}]*\}/g,'').replace(/([^{}]+)\{([^{}]*)\}/g,(_,selectors,declarations)=>{
    const scoped=selectors.split(',').map(s=>{
      s=s.trim()
      if(s==='body')return '.scout-render'
      if(s==='*')return '.scout-render,.scout-render *'
      return '.scout-render '+s
    }).join(',')
    return scoped+'{'+declarations+'}'
  })
}
