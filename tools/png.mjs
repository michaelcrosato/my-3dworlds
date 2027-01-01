// Read the GPU test screenshots, including indexed PNGs.
import zlib from 'node:zlib';
export function decodePNG(buf) {
  let o = 8, w = 0, h = 0, ct = 0, bd = 8, pal = null, trns = null; const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len); o += 12 + len;
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; if (![1, 2, 4, 8, 16].includes(bd) || d[12]) throw new Error('PNG: interlaced'); ct = d[9]; }
    else if (type === 'PLTE') pal = d; else if (type === 'tRNS') trns = d; else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break;
  }
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct], bits = ch * bd, bpp = Math.max(1, bits >> 3), raw = zlib.inflateSync(Buffer.concat(idat)), stride = Math.ceil(w * bits / 8), px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = px.subarray(y * stride, (y + 1) * stride), up = y ? px.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? row[x - bpp] : 0, b = up ? up[x] : 0, c = up && x >= bpp ? up[x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      row[x] = v & 255;
    }
  }
  // a sample: low bit depths packed high bit first; a 16-bit sample keeps its high byte
  const at = (i, c) => { const y = (i / w) | 0, x = i % w; if (bd >= 8) return px[y * stride + (x * ch + c) * (bd >> 3)]; const bit = (x * ch + c) * bd; return (px[y * stride + (bit >> 3)] >> (8 - bd - (bit & 7))) & ((1 << bd) - 1); };
  const rgba = new Uint8Array(w * h * 4), scale = bd < 8 && ct !== 3 ? 255 / ((1 << bd) - 1) : 1;
  for (let i = 0; i < w * h; i++) {
    let r, g, b, al = 255;
    if (ct === 3) { const k = at(i, 0); r = pal[k * 3]; g = pal[k * 3 + 1]; b = pal[k * 3 + 2]; if (trns && k < trns.length) al = trns[k]; }
    else if (ct === 0 || ct === 4) { r = g = b = Math.round(at(i, 0) * scale); if (ct === 4) al = at(i, 1); else if (trns && at(i, 0) === trns.readUInt16BE(0) >> (bd === 16 ? 8 : 0)) al = 0; }
    else { r = at(i, 0); g = at(i, 1); b = at(i, 2); if (ct === 6) al = at(i, 3); else if (trns && r === trns[1] && g === trns[3] && b === trns[5]) al = 0; }
    rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = al;
  }
  return { w, h, rgba };
}
