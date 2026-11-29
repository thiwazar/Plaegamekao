function decodeSd0(input) {
 const view=new DataView(input.buffer,input.byteOffset,input.byteLength);
 const raw=new Uint8Array(view.getUint32(8,true)&0xffffff);
 let out=0,pos=12,flags=0,bits=0;
 while(out<raw.length){
  if(!bits){flags=input[pos++];bits=8;}
  const coded=flags&1;flags>>=1;bits--;
  if(!coded){raw[out++]=input[pos++];continue;}
  const a=input[pos++],b=input[pos++],type=a&15;
  if(type===2){const n=b*16+(a>>4)+18;raw.set(input.subarray(pos,pos+n),out);out+=n;pos+=n;}
  else if(type===1){const n=(a>>4)+3;raw.fill(b,out,out+n);out+=n;}
  else{const distance=b*16+(a>>4),n=type||input[pos++]+16;for(let j=0;j<n;j++,out++)raw[out]=raw[out-distance];}
 }
 return raw;
}
function encodeSd0(raw, allocated) {
 const output=new Uint8Array(allocated);
 output.set([83,68,48,0]);
 const view=new DataView(output.buffer);
 view.setUint32(8,raw.length,true);
 let pos=12, flagPos=0, bits=0;
 function flag(coded){
  if(!bits)flagPos=pos++;
  if(coded)output[flagPos]|=1<<bits;
  bits=(bits+1)&7;
 }
 function literals(start,n){
  while(n){
   if(n<18){flag(false);output[pos++]=raw[start++];n--;continue;}
   const count=Math.min(n,4113),v=count-18;
   flag(true);output[pos++]=(v<<4)|2;output[pos++]=v>>4;
   output.set(raw.subarray(start,start+count),pos);pos+=count;start+=count;n-=count;
  }
 }
 const heads=new Int32Array(65536),previous=new Int32Array(4096);
 const hash=p=>((raw[p]*251+raw[p+1])*251+raw[p+2])&65535;
 let p=0,start=0;
 while(p<raw.length){
  let best=0,distance=0;
  const max=Math.min(271,raw.length-p);
  if(max>=3){
   for(let q=heads[hash(p)]-1,tries=0;q>=0&&p-q<=4095&&tries++<96;q=previous[q&4095]-1){
    let n=0;while(n<max&&raw[q+n]===raw[p+n])n++;
    if(n>best){best=n;distance=p-q;if(n===max)break;}
   }
  }
  const n=best>=3?best:1;
  if(best>=3){
   literals(start,p-start);flag(true);
   output[pos++]=(distance<<4)|(best<16?best:0);output[pos++]=distance>>4;
   if(best>=16)output[pos++]=best-16;
   start=p+n;
  }
  for(let j=0;j<n&&p+j+2<raw.length;j++){
   const at=p+j,h=hash(at);previous[at&4095]=heads[h];heads[h]=at+1;
  }
  p+=n;
 }
 literals(start,p-start);
 if(pos>allocated)throw Error('ขนาดข้อมูล SD0 เกินพื้นที่');
 view.setUint32(4,pos,true);return output;
}
export async function rebuildSd0(source, literals, at, size) {
 let header=await literals.slice(at,at+20).arrayBuffer();
 const info=new DataView(header);
 const offset=Number(info.getBigUint64(0,true)),packedSize=info.getUint32(8,true),rawSize=info.getUint32(12,true),count=info.getUint32(16,true);
 const packed=new Uint8Array(await source.slice(offset,offset+packedSize).arrayBuffer());
 const raw=decodeSd0(packed);
 if(raw.length!==rawSize)throw Error('ขนาดข้อมูลต้นฉบับไม่ตรง');
 let pos=at+20;
 for(let i=0;i<count;i++){
  header=await literals.slice(pos,pos+8).arrayBuffer();const span=new DataView(header);
  const from=span.getUint32(0,true),n=span.getUint32(4,true);pos+=8;
  raw.set(new Uint8Array(await literals.slice(pos,pos+n).arrayBuffer()),from);pos+=n;
 }
 return encodeSd0(raw,size);
}
