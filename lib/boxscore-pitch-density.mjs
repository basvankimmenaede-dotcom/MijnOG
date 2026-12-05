// Gaussian kernel density over the existing scorecode projection. This is
// not a calibration of physical pitch locations. Density is relative to each
// selection's maximum; each registered source coordinate contributes once.
export const HEAT_STOPS=[[0,37,77,244],[0.2,27,194,249],[0.4,40,220,123],[0.6,248,232,54],[0.8,255,136,35],[1,239,45,54]]
export function pitchDensity(points, bounds, {sigma=11,step=2}={}) {
  const {left,top,width,height}=bounds;
  const cols=Math.ceil(width/step), rows=Math.ceil(height/step);
  if(![left,top,width,height,sigma,step].every(Number.isFinite)||width<=0||height<=0||sigma<=0||step<=0||cols*rows>300000)throw new Error('Invalid density grid');
  const dx=width/cols,dy=height/rows, radius=4*sigma, inv=1/(2*sigma*sigma);
  const values=new Float32Array(cols*rows);
  // One kernel per recorded coordinate, including coincident points. Do not
  // spread unlocated pitches or multiply a bundled scorecode into extra locations.
  let count=0;
  const centers=new Map();
  for(const p of points){
    if(!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1]))continue;
    const [x,y]=p;
    if(x<left||x>left+width||y<top||y>top+height)continue;
    const key=x+','+y,old=centers.get(key);
    if(old)old.count++;else centers.set(key,{x,y,count:1});
    count++;
  }
  for(const {x,y,count:weight} of centers.values()){
    const x0=Math.max(0,Math.ceil((x-radius-left)/dx-.5)),x1=Math.min(cols-1,Math.floor((x+radius-left)/dx-.5));
    const y0=Math.max(0,Math.ceil((y-radius-top)/dy-.5)),y1=Math.min(rows-1,Math.floor((y+radius-top)/dy-.5));
    const wx=[];
    for(let i=x0;i<=x1;i++){const d=left+(i+.5)*dx-x;wx.push(Math.exp(-d*d*inv))}
    for(let j=y0;j<=y1;j++){
      const d=top+(j+.5)*dy-y,wy=weight*Math.exp(-d*d*inv);
      for(let i=x0;i<=x1;i++)values[j*cols+i]+=wy*wx[i-x0];
    }
  }
  let peak=0;for(const value of values)if(value>peak)peak=value;
  return {values,peak,cols,rows,count};
}
export function heatPixels(density) {
  const {values,peak}=density,rgba=new Uint8ClampedArray(values.length*4);
  if(!(peak>0))return rgba;
  for(let i=0;i<values.length;i++){
    const v=Math.min(1,values[i]/peak);
    if(v<=.015)continue;
    let j=0;while(j<HEAT_STOPS.length-2&&v>HEAT_STOPS[j+1][0])j++;
    const a=HEAT_STOPS[j],b=HEAT_STOPS[j+1],f=(v-a[0])/(b[0]-a[0]);
    for(let k=0;k<3;k++)rgba[4*i+k]=Math.round(a[k+1]+(b[k+1]-a[k+1])*f);
    rgba[4*i+3]=Math.round(240*Math.pow((v-.015)/.985,.65));
  }
  return rgba;
}
