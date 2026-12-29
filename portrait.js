import { analyse,cut } from './cutout.js?v=1.12.0';

let model;
async function loadModel(){
  const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const {FilesetResolver,ImageSegmenter}=await import(base+'/vision_bundle.mjs');
  return ImageSegmenter.createFromOptions(await FilesetResolver.forVisionTasks(base+'/wasm'),{
    baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite'},
    runningMode:'IMAGE',outputConfidenceMasks:true,outputCategoryMask:false
  });
}
export async function removeBackground(src,strength,manual,trim=1){
  const img=new Image(); img.src=src; await img.decode();
  const canvas=document.createElement('canvas');
  const w=canvas.width=img.naturalWidth,h=canvas.height=img.naturalHeight;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(img,0,0);
  const pixels=ctx.getImageData(0,0,w,h);
  let ai=false;
  if(!manual)try{
    model??=loadModel().catch(e=>{model=null;throw e});
    const engine=await Promise.race([model,new Promise((_,fail)=>setTimeout(fail,15000))]);
    const result=engine.segment(canvas);
    try{
      const mask=result.confidenceMasks[0], values=mask.getAsFloat32Array();
      const alpha=new Uint8ClampedArray(w*h);
      let kept=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const score=values[Math.floor(y*mask.height/h)*mask.width+Math.floor(x*mask.width/w)];
        const a=Math.min(1,Math.max(0,(score-.41)/.38));
        if(a>.5)kept++;
        alpha[y*w+x]=pixels.data[(y*w+x)*4+3]*a*a*(3-2*a);
      }
      if(kept<.045*w*h||kept>.994*w*h)throw Error();
      // Keep the connected foreground that contains the centre of the head.
      const seen=new Uint8Array(w*h),queue=new Int32Array(w*h);
      let winner=[],best=0;
      for(let k=0;k<alpha.length;k++){
        if(seen[k]||alpha[k]<36)continue;
        queue[0]=k;seen[k]=1;
        let count=1,weight=0;
        for(let j=0;j<count;j++){
          const i=queue[j],x=i%w,y=Math.floor(i/w);
          weight+=Math.abs(x/w-.5)<.22&&y/h<.6?5:1;
          for(const n of [x>0?i-1:-1,x<w-1?i+1:-1,i-w,i+w]){
            if(n>=0&&n<w*h&&!seen[n]&&alpha[n]>=36){seen[n]=1;queue[count++]=n}
          }
        }
        if(weight>best){winner=queue.slice(0,count);best=weight}
      }
      if(!winner.length)throw Error();
      seen.fill(0);
      for(const i of winner)seen[i]=1;
      for(let i=0;i<alpha.length;i++)if(!seen[i])alpha[i]=0;
      for(let pass=0;pass<trim;pass++){
        const prev=alpha.slice();
        for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
          const i=y*w+x;
          alpha[i]=Math.round(.15*prev[i]+.85*Math.min(prev[i],prev[i-1],prev[i+1],prev[i-w],prev[i+w]));
        }
      }
      alpha.forEach((a,i)=>pixels.data[i*4+3]=a);
      ai=true;
    }finally{result.close?.()}
  }catch{}
  if(!ai){
    const out=cut(analyse(pixels),{strength});
    if(out.removed<.005||out.removed>.94)throw Error();
    pixels.data.set(out.data);
  }
  ctx.putImageData(pixels,0,0);
  return {url:canvas.toDataURL('image/png'),ai};
}
