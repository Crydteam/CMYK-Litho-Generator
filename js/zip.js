/* LithoChroma – minimal ZIP writer. CL.zipParts stores files as they are, CL.zipPack deflates them. */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});
  let table = null;
  /** Continues a CRC-32 over further bytes. c is the running value: 0xffffffff at the start, inverted at the end. */
  function crcAdd(c, u8) {
    if (!table) {
      table = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[i] = c >>> 0;
      }
    }
    for (let i = 0; i < u8.length; i++) c = table[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return c;
  }
  function crc32(u8) { return (crcAdd(0xffffffff, u8) ^ 0xffffffff) >>> 0; }

  /**
   * The error for a model or file that is too large to be written. The page tells it apart by `tooBig`
   * and says what to do instead of showing the technical message.
   */
  CL.tooBig = function (what) {
    const e = new Error(what + ' is too large');
    e.tooBig = true;
    return e;
  };
  // Sizes and positions are 32-bit numbers in a zip (the 64-bit extension is not written here)
  const MAX = 0xffffffff;

  /**
   * One file for CL.zipParts, read piece by piece and deflated on the way, so that neither the file nor
   * its deflated form ever exists in one piece. chunks: anything for-of reads, giving strings or Uint8Arrays.
   * Without CompressionStream('deflate-raw') (browsers before 2023) the pieces are stored as they are.
   * Returns { name, crc, usize, size, method, parts: [Uint8Array] }.
   *
   * A full plate takes many seconds. So the work pauses about every 40 ms and lets the page draw and answer;
   * without that the browser sees a page that does not respond. tick(bytes), if given, is called at each
   * pause with the number of bytes read so far.
   */
  CL.zipFile = async function (name, chunks, tick) {
    const enc = new TextEncoder(), parts = [];
    let crc = 0xffffffff, usize = 0, size = 0, cs = null, failed = null, last = Date.now();
    try { cs = typeof CompressionStream === 'undefined' ? null : new CompressionStream('deflate-raw'); } catch (e) { cs = null; }
    const writer = cs && cs.writable.getWriter(), reader = cs && cs.readable.getReader();
    // Take what the deflater gives while it is fed: it stops accepting pieces when nobody reads
    const drained = cs && (async function () {
      for (;;) {
        const r = await reader.read();
        if (r.done) return;
        parts.push(r.value); size += r.value.length;
      }
    })().catch(function (e) { failed = e; });
    try {
      for (const c of chunks) {
        const u8 = typeof c === 'string' ? enc.encode(c) : c;
        if (!u8.length) continue;
        crc = crcAdd(crc, u8); usize += u8.length;
        if (usize > MAX) throw CL.tooBig(name);
        if (cs) await writer.write(u8); else { parts.push(u8); size += u8.length; }
        if (Date.now() - last > 40) {
          if (tick) tick(usize);
          await new Promise(function (ok) { setTimeout(ok, 0); });
          last = Date.now();
        }
      }
      if (cs) { await writer.close(); await drained; }
    } catch (e) {
      if (cs) writer.abort(e).catch(function () {});
      throw e;
    }
    if (failed) throw failed;
    return { name: name, crc: (crc ^ 0xffffffff) >>> 0, usize: usize, size: size, method: cs ? 8 : 0, parts: parts };
  };

  /**
   * files: [{ name, data: Uint8Array, comp?: Uint8Array (deflate-raw of data) }] or results of CL.zipFile
   * → parts for a Blob
   */
  CL.zipParts = function (files) {
    const parts = [], central = [];
    let offset = 0;
    const enc = new TextEncoder();
    if (files.length > 0xffff) throw CL.tooBig('zip of ' + files.length + ' files');
    files.forEach(function (f) {
      const name = enc.encode(f.name), packed = !!f.parts; // packed: CRC and sizes were counted by CL.zipFile
      const crc = packed ? f.crc : crc32(f.data), usize = packed ? f.usize : f.data.length;
      const body = packed ? f.parts : [f.comp || f.data], size = packed ? f.size : body[0].length, method = packed ? f.method : f.comp ? 8 : 0;
      if (usize > MAX || size > MAX || offset > MAX) throw CL.tooBig(f.name);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, method, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, usize, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name);
      for (let i = 0; i < body.length; i++) parts.push(body[i]);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true); ch.setUint16(10, method, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, usize, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + size;
    });
    let csize = 0;
    central.forEach(function (c) { csize += c.length; });
    if (offset > MAX) throw CL.tooBig('zip');
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return parts.concat(central, [new Uint8Array(end.buffer)]);
  };

  /**
   * CL.zipParts with every file deflated. A file gives `data` (Uint8Array) or, when it is too large to
   * exist in one piece, `chunks` (see CL.zipFile). tick(bytes): see CL.zipFile, bytes counted over all files.
   * → parts for a Blob
   */
  CL.zipPack = async function (files, tick) {
    const packed = [];
    let done = 0;
    for (const f of files) {
      const z = await CL.zipFile(f.name, f.chunks || [f.data], tick && function (n) { tick(done + n); });
      done += z.usize; packed.push(z);
    }
    return CL.zipParts(packed);
  };
})(typeof window !== 'undefined' ? window : globalThis);
