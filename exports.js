function encodeCanvas(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Canvas encoding failed'));
    }, type, quality);
  });
}

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export async function makePng(canvas) {
  const png = await encodeCanvas(canvas, 'image/png');
  const data = await png.arrayBuffer();
  const view = new DataView(data);
  const chunk = new Uint8Array(21);
  const header = new DataView(chunk.buffer);
  header.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4);
  header.setUint32(8, 20000);
  header.setUint32(12, 20000);
  chunk[16] = 1;
  header.setUint32(17, crc32(chunk.subarray(4, 17)));

  const parts = [data.slice(0, 33), chunk];
  let offset = 33;
  while (offset < data.byteLength) {
    const next = offset + 12 + view.getUint32(offset);
    if (view.getUint32(offset + 4) !== 0x70485973) parts.push(data.slice(offset, next));
    offset = next;
  }
  return new Blob(parts, { type: 'image/png' });
}

// size 單位為 mm；標籤水平置中，上緣固定距離紙張頂端 20 mm。
export async function makePdf(canvas, { width, height } = { width: 75, height: 18 }) {
  const paper = document.createElement('canvas');
  paper.width = canvas.width;
  paper.height = canvas.height;
  const context = paper.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, paper.width, paper.height);
  context.drawImage(canvas, 0, 0);
  const jpeg = new Uint8Array(await (await encodeCanvas(paper, 'image/jpeg', 0.98)).arrayBuffer());
  const pt = mm => Number((mm * 72 / 25.4).toFixed(5));
  const content = `q\n${pt(width)} 0 0 ${pt(height)} ${pt((210 - width) / 2)} ${pt(277 - height)} cm\n/Label Do\nQ\n`;
  const objects = [
    ['<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>'],
    ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(210)} ${pt(297)}] /Resources << /XObject << /Label 5 0 R >> >> /Contents 4 0 R >>`],
    [`<< /Length ${content.length} >>\nstream\n${content}endstream`],
    [`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream']
  ];
  const parts = ['%PDF-1.4\n'];
  const offsets = [0];
  let length = parts[0].length;

  objects.forEach((object, index) => {
    offsets.push(length);
    const entry = [`${index + 1} 0 obj\n`, ...object, '\nendobj\n'];
    parts.push(...entry);
    length += entry.reduce((total, part) => total + part.length, 0);
  });
  const entries = offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`);
  parts.push(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`, ...entries,
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
