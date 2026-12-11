// Map and legend geometry, in local coordinates about the electrical connection.
const npccSymbols = (() => {
  const ink = '#1b1b1b';
  const circle = 'M0 -5.8 A5.8 5.8 0 1 1 0 5.8 A5.8 5.8 0 1 1 0 -5.8 Z';
  const box = 'M-7 -7 H7 V7 H-7 Z';
  const shapes = {
    bus:  {body:'M-4.8 -1.15 H4.8 V1.15 H-4.8 Z', weight:0.7, defaultFill:'#000000'},
    sync: {body:circle, weight:1.2},
    gfl:  {body:'M-5 -5 H5 V5 H-5 Z', weight:1.2},
    gfm:  {body:box, weight:1.25, mark:circle, innerScale:0.85}
  };
  for (const s of Object.values(shapes)) {
    s.outline = new Path2D(s.body);
    if (s.mark) s.detail = new Path2D(s.mark);
  }
  function draw(ctx, type, x, y, scale = 1, fill) {
    const s = shapes[type];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const signalFill = Array.isArray(fill) ? fill[0] : fill;
    ctx.fillStyle = signalFill ?? s.defaultFill ?? 'white';
    ctx.fill(s.outline);
    // Multiple synchronous units at a bus keep their individual speed sectors.
    if (Array.isArray(fill) && fill.length > 1) {
      ctx.save();
      ctx.clip(s.outline);
      for (let i = 1; i < fill.length; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 7, 2*Math.PI*i/fill.length-Math.PI/2, 2*Math.PI*(i+1)/fill.length-Math.PI/2);
        ctx.closePath();
        ctx.fillStyle = fill[i];
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.strokeStyle = type === 'bus' && signalFill != null ? '#405052' : (s.defaultFill ?? ink);
    ctx.lineWidth = s.weight;
    ctx.stroke(s.outline);
    if (s.detail) {
      ctx.scale(s.innerScale, s.innerScale);
      ctx.lineWidth = 1.55;
      ctx.stroke(s.detail);
    }
    ctx.restore();
  }
  const ns = 'http://www.w3.org/2000/svg';
  function element(name, attributes, parent) {
    const el = document.createElementNS(ns, name);
    for (const [key,value] of Object.entries(attributes)) el.setAttribute(key,value);
    if (parent) parent.appendChild(el);
    return el;
  }
  function svg(parent, type, x, y, scale = 1) {
    const s = shapes[type];
    const group = element('g', {transform:'translate('+x+' '+y+') scale('+scale+')',stroke:s.defaultFill ?? ink,'data-equipment':type}, parent);
    element('path',{d:s.body,fill:s.defaultFill ?? 'white','stroke-width':s.weight},group);
    if (s.mark) element('path',{d:s.mark, fill:'none', transform:'scale('+s.innerScale+')',
      'stroke-width':1.55},group);
    return group;
  }
  function key(type) {
    const icon = element('svg',{width:23,height:23,viewBox:'-11.5 -11.5 23 23','aria-hidden':'true'});
    svg(icon,type,0,0);
    return icon;
  }
  return {draw, svg, key};
})();

