// Hand-built panoramic layers. Static silhouettes are painted once per location.
(function(G){
  'use strict';
  const {random,sin,cos,abs,max,min,PI,floor,ceil,pow,round}=Math;
  const tau=2*PI,ink='#070a0d',pitch='#040609';
  function seed(n){return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);}
  function plate(w,h,k,draw){
    const a=document.createElement('canvas'); a.width=ceil(w*k);a.height=ceil(h*k);
    const c=a.getContext('2d'); c.scale(k,k);draw?.(c);return a;
  }
  function path(c,color,...points){
    c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.fillStyle=color;c.fill();
  }
  function stroke(c,color,w,...points){
    c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.strokeStyle=color;c.lineWidth=w;c.stroke();
  }
  function grad(c,x,y,a,b,stops){
    const g=c.createLinearGradient(x,y,a,b);
    for(let i=0;i<stops.length;i+=2)g.addColorStop(stops[i],stops[i+1]);return g;
  }
  function cable(c,x,y,ex,ey,sag,w=2,color=ink){
    c.beginPath();c.moveTo(x,y);
    c.quadraticCurveTo((x+ex)*.5,(y+ey)*.5+2*sag,ex,ey);c.lineWidth=w;c.strokeStyle=color;c.stroke();
  }
  function halo(c,x,y,r,col){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,col);g.addColorStop(1,'transparent');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  function tuft(c,x,y,s,r,color){
    for(let j=0;j<17;j++){
      const u=x+(r()-.5)*s*.9,h=s*(.11+.89*r()**2),v=u+(r()-.85)*h*.97;
      const w=.2+r()*s*.042;
      c.beginPath();c.moveTo(u-w,y);c.quadraticCurveTo(u-w,y-.56*h,v,y-h);
      c.quadraticCurveTo(u+w,y-.49*h,u+w,y);c.fillStyle=color;c.fill();
      if(h>29&&r()<.24){
        path(c,color,v,y-h,v-4,y-h-9,v-2,y-h-12,v+1,y-h-3);
      }
    }
  }
  function stone(c,x,y,w,h,r,color=ink){
    const a=r()*.3+.26,b=r()*.2+.15;
    path(c,color,x-w*.5,y,x-w*a,y-h*.67,x-w*.2,y-h,x+w*b,y-h*.84,x+w*.5,y-h*.48,x+w*.55,y+3);
    path(c,'#78848921',x-w*a,y-h*.67,x-w*.2,y-h,x+w*b,y-h*.84,x,y-h*.87);
  }
  function spar(c,x,y,dx,dy,w,r,col=ink){
    const X=x+dx,Y=y+dy;
    path(c,col,x-w*.52,y,X-w*.46,Y+1,X-w*.35,Y-6,X-w*.29,Y+1,X-w*.2,Y-2,X+w*.3,Y,X+w*.39,Y-2,X+w*.49,Y+1,x+w*.48,y);
    stroke(c,'#a1a6a42b',.75,x+w*.48,y-8,X+w*.49,Y+1,X-w*.46,Y);
    for(let i=0;i<5;i++){
      const a=r()*.5+.25,b=a+.13*r(),k=w*(r()-.5)*.86;
      stroke(c,'#97abb31e',r()*1.2,x+k+dx*a,y+dy*a,x+k+dx*b,y+dy*b);
    }
    for(let i=0;i<5;i++){
      const u=.76+i*.027;
      stroke(c,i%2?'#1e2224':'#070809',3,x+dx*u-w*.67,y+dy*u,x+dx*u+w*.55,y+dy*u+2-r()*5);
    }
  }
  function rock(c,w,r){
    let edge=[0,0];
    for(let x=0;x<=w;x+=3)edge.push(x,-r()*3.6+sin(x/24)*1.4+cos(x/47)*1.6);
    edge.push(w,0);
    path(c,grad(c,0,0,0,80,[0,'#13171a',1,pitch]),...edge,w-4,14,w-16,21,w-8,32,w-30,73,w-19,84,w-6,135,w,250,0,250,13,105,16,54,3,35,9,27,0,12);
    for(let x=16;x<w-25;x+=r()*32+6){
      const y=r()*37,d=r()*33;
      path(c,r()>.6?'#20272b52':'#05080ba2',x,y,x+d,y+3,x+d*.45,y+6,x-d*.25,y+12);
    }
    for(let x=7;x<w-14;x+=r()*28+3){
      tuft(c,x,4,r()**2*34+7,r,ink);
      if(r()<.46)stone(c,x,2,r()*29+4,r()*11+2,r);
    }
    for(let i=0;i<w*.16;i++){
      const x=r()*(w-35)+20,y=r()*56;
      stroke(c,'#818a8e33',r()+.25,x,y,x+r()*4,y-r()*3);
    }
    stroke(c,'#acb6ac6b',.65,...edge);
  }
  function pier(c,w,r,deck){
    if(!deck){
      const n=ceil(w/176);
      for(let i=0;i<n;i++){
        let x=15+(w-30)*i/n,step=(w-30)/n;
        stroke(c,'#11171a',10,x,174,x+step,11);
        stroke(c,'#07090c',12,x-2,9,x+step,174);
        if(i===0)spar(c,x,296,-3,-305,21,r);
        spar(c,x+step,296,1,-308-r()*10,21,r);
        if(r()>.42)cable(c,x,29,x+step,27,8+r()*70,2.5);
        if(r()>.58)cable(c,x,30,x+step,18,41+r()*42,1);
        if(r()>.5)cable(c,x,18,x+38,200,35,3);
      }
    }
    c.fillStyle=ink;c.fillRect(3,5,w-6,18);
    c.fillStyle='#252c2f';c.fillRect(1,9,w-2,1);
    for(let x=0;x<w;){
      let d=min(28+r()*34,w-x),y=-r()*2;
      c.fillStyle=r()>.45?'#14191b':'#101416';c.fillRect(x,y,d-1,9);
      stroke(c,'#7c8687',.9,x,y,x+d-2,y);
      stroke(c,'#2e3233',1,x+1,13,x+d,13+r());
      c.fillStyle='#4d5555';c.fillRect(x+4,3,1.8,1.8);
      x+=d;
    }
    for(let x=16;x<w;x+=60+r()*76){
      c.fillStyle='#050709';c.fillRect(x,10,8,15);
      c.fillStyle='#383e3f';c.fillRect(x+2,13,3,3);
      if(r()>.57)tuft(c,x,1,r()*14+5,r,ink);
    }
    if(deck){
      for(const a of [14,w-12]){stroke(c,ink,2,a,-480,a,18);stroke(c,'#181d1e',1,a+6,-480,a+3,18);}
    }
  }
  function island(w,kind,s){
    const r=seed(s);
    const a=kind==='deck'?492:64;
    return {img:plate(w+32,306+a,1.55,c=>{
      c.translate(16,a);
      if(kind==='rock')rock(c,w,r);else pier(c,w,r,kind==='deck');
    }),a};
  }

  function grove(s,fore){
    const img=G.TideElm;
    return plate(760,820,1,c=>{
      if(!img?.naturalWidth)return;
      c.translate(380,440);if(s%2)c.scale(-1,1);
      c.filter=fore?'blur(5.1px)':'blur(1.7px)';
      c.rotate((s%3-1)*.095);
      const w=fore?715:470+64*(s%3);
      c.drawImage(img,-w*.46,-545-(s%3)*67,w,1170);
    });
  }
  function gantry(s,fore){
    const r=seed(s+215);
    return plate(720,780,1,c=>{
      const col=fore?'#030709':'#151d21',x=120+r()*78,dx=r()*56-28,h=fore?-20:50+r()*190;
      c.translate(x,h); c.rotate(dx/860);
      for(let y=0;y<=820;y+=128){
        stroke(c,col,5,0,y,70,y+128);stroke(c,col,4,70,y,0,y+128);stroke(c,col,8,0,y,70,y);
      }
      for(let k of [0,70]){
        c.fillStyle=col;c.fillRect(k-9,0,18,810);
        stroke(c,col,4,k+21,-80,k+21,858);
      }
      c.fillRect(-45,-7,219,17);stroke(c,col,6,70,103,166,0);
      for(let i=0;i<4;i++){
        cable(c,150,4+i*7,480,25,30+r()*140,r()*3+1,col);
        stroke(c,col,1.6,180+i*23,-270,177+i*21,100+r()*216);
      }
      c.beginPath();c.arc(107,44,25,0,tau);c.strokeStyle=col;c.lineWidth=6;c.stroke();
      stroke(c,col,5,107,44,140,r()*120-52);
    });
  }
  function coastSilhouette(w,h,s){
    const r=seed(433);
    return plate(w,h,s,c=>{
      c.scale(h/720,h/720);w*=720/h;
      const edge=w*.579,y=545;
      // A broken handrail quietly frames the keeper on the point.
      const at=min(w*.388,w*.44-84);
      cable(c,at-82,y+31,at-17,y-56,28,3);
      cable(c,at-12,y-64,at+88,y-32,22,2.6);
      cable(c,at-8,y-62,at+83,y-32,32,1.3);
      spar(c,at,y+6,-15,-84,17,r);
      spar(c,at+83,y+6,4,-49,11,r);
      let a=[];
      for(let x=-15;x<edge;x+=4){
        const t=x/edge;
        const Y=y+min(18,20*(1-t))+sin(t*16)*7*(1-t)+sin(t*57)*4*(1-t)+r()*3-1;
        a.push(x,Y);
        if(t<.83){
          if(r()>.55)tuft(c,x,Y+6,8+r()**2*(t<.6?35:66),r,ink);
          if(r()>.8)stone(c,x,Y+8,24+r()*39,15*r()+10,r);
        }else if(t<.99&&r()>.5)tuft(c,x,Y+5,6+r()*12,r,ink);
      }
      path(c,grad(c,0,y,0,655,[0,'#0b0e11',1,'#020408']),...a,edge+5,y+5,edge+20,y+14,edge+21,y+21,edge+12,y+27,edge-11,y+33,edge-17,y+43,edge-12,y+51,edge-43,y+62,edge-39,y+69,edge-88,740,-5,740);
      c.save();c.clip();
      stroke(c,'#323839',1,...a);
      for(let j=0;j<130;j++){
        const x=r()*(edge-30),v=y+14+r()*130;
        stone(c,x,v,5+r()*44,1+r()*11,r,'#070a0d');
      }
      for(let j=0;j<25;j++){
        let x=edge-r()*93;
        path(c,'#68707522',x,y+r()*5,x-10,y+4+r()*7,x+18,y+3);
      }
      c.restore();
      for(let i=0;i<45;i++)tuft(c,w*r()*.32,612+50*r(),22+r()*63,r,pitch);
      for(let j=0;j<6;j++)stone(c,edge-40+r()*142,727-r()*22,45+r()*69,25+r()*37,r,pitch);
      for(let j=0;j<16;j++)stone(c,w*.856+r()*w*.2,748-(r()**3)*45,89+r()*112,r()*76,r,pitch);
    });
  }
  function mist(){
    const r=seed(3459);return plate(640,192,1,c=>{
      for(let j=0;j<970;j++){
        const x=r()*640,y=96+(r()+r()+r()-1.5)*46,d=8+35*r();
        halo(c,x,y,d,'rgba(211,222,226,'+(.055*r())+')');
      }
      c.globalCompositeOperation='destination-in';
      c.fillStyle=grad(c,0,0,640,0,[0,'transparent',.22,'white',.78,'white',1,'transparent']);c.fillRect(0,0,640,192);
    });
  }
  function grain(){
    let r=seed(362);
    return plate(210,210,1,c=>{
      let a=c.createImageData(210,210);
      for(let i=0;i<a.data.length;i+=4){
        a.data[i]=a.data[i+1]=a.data[i+2]=r()<.49?240:24;a.data[i+3]=r()*15;
      }
      c.putImageData(a,0,0);
    });
  }
  G.TideArt={plate,path,stroke,cable,grad,halo,seed,island,grove,gantry,coastSilhouette,mist,grain,tuft,spar};
})(globalThis);
