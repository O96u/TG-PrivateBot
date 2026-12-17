const W=320,H=220;
export const names=['苹果','香蕉','橙子','葡萄','梨','西瓜','草莓','菠萝'];
const rand=n=>crypto.getRandomValues(new Uint32Array(1))[0]%n;
export function question(){const target=rand(names.length),options=[target];while(options.length<4){const n=rand(names.length);if(!options.includes(n))options.push(n);}for(let i=options.length-1;i>0;i--){const j=rand(i+1);[options[i],options[j]]=[options[j],options[i]];}return {target,options};}
export function fruitPNG(id){
 const raw=new Uint8Array(H*(1+W*3));const shift=rand(19)-9;const cx=160+shift,cy=103;const bg=[242,245,239];
 function ellipse(x,y,rx,ry,c){for(let yy=Math.max(0,Math.floor(y-ry));yy<Math.min(H,y+ry+1);yy++)for(let xx=Math.max(0,Math.floor(x-rx));xx<Math.min(W,x+rx+1);xx++)if(((xx-x)/rx)**2+((yy-y)/ry)**2<=1){const i=yy*(W*3+1)+1+xx*3;raw.set(c,i);}}
 function line(x,y,x2,y2,r,c){const n=Math.ceil(Math.hypot(x2-x,y2-y));for(let i=0;i<=n;i++)ellipse(x+(x2-x)*i/(n||1),y+(y2-y)*i/(n||1),r,r,c);}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++)raw.set(bg,y*(W*3+1)+1+x*3);
 ellipse(cx,182,78,9,[214,220,211]);const green=[55,133,63],dark=[102,73,44];
 if(id===0){ellipse(cx-24,cy,43,56,[193,38,47]);ellipse(cx+23,cy,43,56,[218,47,55]);ellipse(cx-36,cy-15,9,20,[247,112,106]);line(cx,cy-45,cx+3,cy-72,5,dark);ellipse(cx+20,cy-65,21,9,green);}
 if(id===1){for(let a=0;a<3;a++)for(let t=0;t<=80;t++){const q=t/80;ellipse(cx-65+130*q,cy+36*Math.sin(q*Math.PI)-a*15,12,13,[241-a*7,201-a*5,52]);}line(cx-65,cy,cx-71,cy-12,5,dark);line(cx+64,cy-10,cx+70,cy-20,5,dark);}
 if(id===2){ellipse(cx,cy,62,62,[235,133,29]);ellipse(cx-22,cy-18,17,27,[255,176,57]);for(let i=0;i<25;i++){const x=rand(96)-48,y=rand(96)-48;if(x*x+y*y<2400)ellipse(cx+x,cy+y,1.6,1.6,[202,104,20]);}ellipse(cx+12,cy-61,20,8,green);}
 if(id===3){line(cx,cy-65,cx+10,cy-80,4,dark);ellipse(cx+25,cy-63,23,9,green);for(let row=0;row<4;row++)for(let j=0;j<4-row;j++){const x=cx+(j-(3-row)/2)*31,y=cy-37+row*30;ellipse(x,y,19,19,[111+row*7,48,150]);ellipse(x-5,y-6,5,6,[170,107,195]);}}
 if(id===4){ellipse(cx,cy+21,52,47,[142,180,53]);ellipse(cx,cy-22,32,45,[157,191,65]);line(cx,cy-60,cx+4,cy-77,4,dark);ellipse(cx+19,cy-65,17,7,green);}
 if(id===5){ellipse(cx,cy+4,78,62,[42,126,61]);ellipse(cx,cy+4,69,53,[203,228,157]);ellipse(cx,cy+4,61,46,[228,68,77]);for(let i=0;i<11;i++){const a=i*2.4,r=13+(i%3)*13;ellipse(cx+Math.cos(a)*r,cy+4+Math.sin(a)*r*.7,3,6,[54,43,39]);}}
 if(id===6){ellipse(cx,cy-12,53,44,[220,45,57]);ellipse(cx,cy+20,35,42,[211,36,48]);for(let i=0;i<22;i++){const x=rand(84)-42,y=rand(86)-35;if((x/43)**2+(y/49)**2<.9)ellipse(cx+x,cy+y,2,3,[249,215,113]);}for(let i=-2;i<=2;i++)line(cx,cy-47,cx+i*15,cy-60+Math.abs(i)*4,6,green);}
 if(id===7){ellipse(cx,cy+21,47,62,[213,164,45]);for(let y=-24;y<70;y+=19)for(let x=-32;x<35;x+=18)if((x/43)**2+((y-21)/59)**2<.85){line(cx+x-5,cy+y,cx+x,cy+y+5,2,[145,105,35]);line(cx+x,cy+y+5,cx+x+5,cy+y,2,[145,105,35]);}for(let i=-3;i<=3;i++)line(cx,cy-37,cx+i*11,cy-83+Math.abs(i)*8,5,green);}
 const bytes=[],u32=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];function chunk(type,data){const tag=Array.from(type,c=>c.charCodeAt(0));let crc=0xffffffff;for(const part of [tag,data])for(const b of part){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}bytes.push(...u32(data.length),...tag);for(const b of data)bytes.push(b);bytes.push(...u32((crc^0xffffffff)>>>0));}
 bytes.push(137,80,78,71,13,10,26,10);chunk('IHDR',[...u32(W),...u32(H),8,2,0,0,0]);const z=[0x78,0x01];let a=1,b=0;for(let i=0;i<raw.length;){const n=Math.min(65535,raw.length-i);z.push(i+n===raw.length?1:0,n&255,n>>>8,(~n)&255,((~n)>>>8)&255);for(let j=0;j<n;j++){const v=raw[i++];z.push(v);a=(a+v)%65521;b=(b+a)%65521;}}z.push(...u32((b<<16)|a));chunk('IDAT',z);chunk('IEND',[]);return Uint8Array.from(bytes);
}
