import { profile } from './neck.js?v=1.18.0';
import { removeBackground } from './portrait.js?v=1.17.0';
export { profile };
// Trace the two ponytails, the gaps behind the ears and both hands on the public crop.
const outline={
557:'M0 100 Q3 22 40 31 L47 21 L56 27 Q88 11 112 31 L122 23 L132 33 Q153 30 159 60 L159 275 H0Z M25 52 Q10 68 34 112 L37 110 Q25 89 35 56Z M133 48 Q140 70 134 99 L140 96 Q148 59 138 47Z M44 126 Q41 137 47 148 L53 151 L53 133 Z M116 128 L122 146 119 120 123 112 118 119 Z',
624:'M0 178 Q27 147 22 85 Q16 17 53 4 L76 0 Q106 5 119 48 Q128 65 126 85 L141 145 L159 149 V275 H17 Q25 201 0 178Z'
};
const erase={
  119:'M100 0H60L76 11 79 31 75 38 87 34 100 37Z M25 0H41V6H25Z',
  174:'M100 0H64L76 16 88 34 100 41Z',
  207:'M0 0H18L14 40 0 55Z',
  249:'M100 0H84L88 27 77 44 70 46 77 54H100Z',
  324:'M100 0H73L77 24 88 57 100 62Z',
  535:'M100 16L74 18 70 25 74 28 73 36 79 24 84 24 81 34 88 25 91 29 86 38 96 31 98 35 89 44 100 51Z',
  547:'M100 0H91L84 39 62 55 68 60 100 45Z M39 0H64L65 10 52 8 39 10Z',
  634:'M0 25L27 54 0 58ZM100 33L76 55 100 59ZM100 56L44 100H100Z',
  28:'M0 70H36V100H0Z',35:'M0 0H22V12H0Z',65:'M0 62H11V100H0Z',78:'M0 0H17V80H0Z',
  131:'M0 0H17L9 38 0 45Z',
  189:'M100 0H75L85 40 100 47Z',202:'M100 0H65L82 15 76 52 100 55Z',
  222:'M100 0H92L82 48 100 37Z',234:'M100 0H75L89 24 100 34Z',244:'M0 0H10V53H0Z',
  279:'M100 22L81 25 83 39 100 48Z',333:'M100 84L61 100H100Z',335:'M100 46L55 81 49 100H100Z',
  362:'M100 71L66 100H100Z',380:'M0 39L13 58 0 99Z',473:'M0 0H22L16 47 0 58Z',
  528:'M100 43L80 43 100 76Z',550:'M0 0H16L7 49 0 61Z',560:'M0 55L11 57 10 100H0Z M54 100L64 82 78 80 82 88 76 100Z',
  577:'M100 0H94L76 53 100 97Z',586:'M0 0H15V100H0Z',590:'M100 51L80 59 72 100H100Z',
  596:'M100 70L76 100H100Z',610:'M21 100L31 68 70 84 83 100Z',614:'M100 44L82 54 69 100H100Z',
  617:'M0 0H14V49H0Z',619:'M100 47L77 100H100Z',622:'M100 51L28 74 47 100H100Z',
  630:'M0 0H16L23 60 0 67Z',636:'M100 50L32 100H100Z',
  642:'M0 0H28L17 52 0 46ZM100 0H87V90H100Z',649:'M100 0H80L86 18 100 17Z'
};
async function decode(src){const img=new Image();img.src=src;await img.decode();return img}
export async function framed(src,head,trim=1){
  const [id,percent]=profile(src);
  const photo=await decode(src);
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const w=canvas.width=photo.width,h=canvas.height=photo.height;
  if(outline[id]){
    ctx.save();ctx.scale(w/159,h/275);ctx.clip(new Path2D(outline[id]),'evenodd');
    ctx.drawImage(photo,0,0,159,275);ctx.restore();
  }else{
    const result=await removeBackground(src,35,false,Math.max(0,trim-1));
    ctx.drawImage(await decode(result.url),0,0);
  }
  if(keep[id]){
    ctx.save();ctx.scale(w/160,h/220);ctx.clip(new Path2D(keep[id]));
    ctx.drawImage(photo,0,0,160,220);ctx.restore();
  }
  if(erase[id]){
    ctx.save();ctx.scale(w/100,h/100);ctx.globalCompositeOperation='destination-out';
    ctx.fill(new Path2D(erase[id]));ctx.restore();
  }
  const top=0,bottom=Math.round(h*(head?percent:id===557?76:id===624?61:100)/100);
  const pixels=ctx.getImageData(0,0,w,h);
  if(head)removeScraps(pixels,w,bottom);
  let left=w,right=-1,first=bottom;
  for(let y=top;y<bottom;y++)for(let x=0;x<w;x++){
    if(pixels.data[(y*w+x)*4+3]>40){left=Math.min(left,x);right=Math.max(right,x);first=Math.min(first,y)}
  }
  if(right<left)throw Error();
  if(!head&&!outline[id]){left=0;right=w-1;first=0}
  left=Math.max(0,left-2);right=Math.min(w-1,right+2);const y0=Math.max(top,first-2);
  canvas.width=right-left+1;canvas.height=bottom-y0;
  ctx.putImageData(pixels,-left,-y0);
  const url=canvas.toDataURL('image/png');
  return {url,ai:true,crop:[left,y0]};
}
// In the original 160 × 220 reference grid, include fingers missed by
// segmentation. Draw from the unmodified photograph, never invent pixels.
const keep={
65:'M0 140L27 72 14 62 9 51 27 60 32 34 38 58 48 49 56 51 58 60 54 70 50 63 43 70 51 77 56 65 59 76 47 92 30 147 0 172Z',
92:'M0 70L8 68 18 81 11 63 17 61 35 86 33 68 39 67 50 91 80 99 74 104 50 106 32 128 22 156 0 169Z',
115:'M0 74Q6 68 22 67L44 65 64 55 68 48 69 55 48 68 80 74 85 78 75 79 47 75 47 89 37 92 27 84 16 84 0 144Z',
121:'M91 92 108 84 97 86 100 62 109 54 122 63 137 85 160 101 160 127 125 102 105 95 91 93Z',
259:'M90 98L116 89 138 94 160 102 160 85 128 54 115 52 94 60 96 68 117 62 128 78 95 86Z',
278:'M83 39L86 59 116 75 107 52 113 52 127 75 124 51 130 50 141 74 144 57 148 60 148 81 160 104 160 145 132 117 94 120 99 113 118 108 109 91 86 79Z',
426:'M0 14L24 26 64 3 65 10 58 19 25 40 33 65 27 66 15 45 0 40Z',
455:'M0 89L15 96 31 59 45 66 36 90 52 90 64 97 60 100 39 98 29 106 0 119Z',
535:'M90 111L104 110 111 101 111 83 115 62 119 62 119 82 126 56 131 56 128 82 139 61 143 63 136 87 151 72 154 77 143 96 144 117 160 158 160 185 121 127 110 119 89 117Z',
621:'M104 89L132 53 147 45 151 47 140 56 157 47 159 53 136 69 127 88 146 116 160 136 160 171 113 112Z',
636:'M0 70L28 64 42 55 59 54 62 59 45 60 34 67 64 86 61 90 32 75 35 91 27 94 15 88 0 87Z'
};
function removeScraps(pixels,w,h){
  const a=pixels.data,seen=new Uint8Array(w*h),q=new Int32Array(w*h);
  for(let start=0;start<w*h;start++){
    if(seen[start]||a[start*4+3]<16)continue;
    q[0]=start;seen[start]=1;let length=1;
    for(let j=0;j<length;j++){
      const k=q[j],x=k%w;
      for(const t of [x?k-1:-1,x<w-1?k+1:-1,k-w,k+w]){
        if(t>=0&&t<w*h&&!seen[t]&&a[t*4+3]>=16){seen[t]=1;q[length++]=t}
      }
    }
    if(length<w*h*.022)for(let j=0;j<length;j++)a[q[j]*4+3]=0;
  }
}
