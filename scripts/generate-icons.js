import fs from 'fs';
import zlib from 'zlib';

function createPNG(width, height, colorHex) {
  // Parse hex color
  const r = parseInt(colorHex.slice(1, 3), 16);
  const g = parseInt(colorHex.slice(3, 5), 16);
  const b = parseInt(colorHex.slice(5, 7), 16);

  // PNG Signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR chunk
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.writeUInt8(8, 8); // 8-bit depth
  ihdr.writeUInt8(6, 9); // RGBA color type
  ihdr.writeUInt8(0, 10); // Compression
  ihdr.writeUInt8(0, 11); // Filter
  ihdr.writeUInt8(0, 12); // Interlace

  const ihdrChunk = makeChunk('IHDR', ihdr);

  // Raw image data with filter byte 0 at start of each scanline
  const scanlineLength = width * 4 + 1;
  const rawData = Buffer.alloc(scanlineLength * height);

  const cx = width / 2;
  const cy = height / 2;
  const radius = width * 0.44;
  const innerRadius = width * 0.28;

  for (let y = 0; y < height; y++) {
    const offset = y * scanlineLength;
    rawData[offset] = 0; // Filter None

    for (let x = 0; x < width; x++) {
      const pixelOffset = offset + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Dark background with gradient
      const normY = y / height;
      let pr = Math.round(15 + normY * 15);
      let pg = Math.round(23 + normY * 20);
      let pb = Math.round(42 + normY * 30);
      let pa = 255;

      // Draw glowing shield/circle emblem
      if (dist < radius) {
        if (dist > radius - width * 0.04) {
          // Outer glow ring
          pr = 56; pg = 189; pb = 248; pa = 255; // #38bdf8
        } else if (dist < innerRadius) {
          // Center core
          pr = 96; pg = 165; pb = 250; pa = 255; // #60a5fa
          if (dist < innerRadius * 0.4) {
            pr = 255; pg = 255; pb = 255; pa = 255; // center white
          }
        } else {
          // Shield body
          pr = Math.round(30 + (1 - dist / radius) * 50);
          pg = Math.round(58 + (1 - dist / radius) * 120);
          pb = Math.round(138 + (1 - dist / radius) * 110);
        }
      }

      rawData[pixelOffset] = pr;
      rawData[pixelOffset + 1] = pg;
      rawData[pixelOffset + 2] = pb;
      rawData[pixelOffset + 3] = pa;
    }
  }

  // Deflate compressed data
  const compressedData = zlib.deflateSync(rawData);
  const idatChunk = makeChunk('IDAT', compressedData);

  // IEND chunk
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function makeChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const typeBuf = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeBuf, data]);

  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(calcCRC(crcData) >>> 0, 0);

  return Buffer.concat([length, typeBuf, data, crc]);
}

// Precomputed CRC32 table
const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function calcCRC(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

// Generate files in public/
fs.writeFileSync('public/pwa-192x192.png', createPNG(192, 192, '#38bdf8'));
fs.writeFileSync('public/pwa-512x512.png', createPNG(512, 512, '#38bdf8'));
fs.writeFileSync('public/pwa-maskable-512x512.png', createPNG(512, 512, '#38bdf8'));
fs.writeFileSync('public/apple-touch-icon.png', createPNG(180, 180, '#38bdf8'));
fs.writeFileSync('public/favicon.ico', createPNG(64, 64, '#38bdf8'));

console.log('PWA PNG and ICO icons generated successfully!');
