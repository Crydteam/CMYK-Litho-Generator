/* CrydLitho – 3MF-Modell: ein benanntes Objekt pro Filament, mit Anzeigefarbe. */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function num(v) { return String(Math.round(v * 1e4) / 1e4); }

  /** parts: [{ name, hex, tris: Float32Array (9 Werte pro Dreieck, mm) }] → XML-Text */
  CL.model3mf = function (parts) {
    const out = ['<?xml version="1.0" encoding="UTF-8"?>\n',
      '<model unit="millimeter" xml:lang="de-DE" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n',
      '<metadata name="Application">CrydLitho</metadata>\n<resources>\n<basematerials id="1">\n'];
    parts.forEach(function (p) {
      out.push('<base name="' + esc(p.name) + '" displaycolor="' + esc(String(p.hex).toUpperCase()) + 'FF"/>\n');
    });
    out.push('</basematerials>\n');
    parts.forEach(function (p, pi) {
      const t = p.tris, ids = new Map(), vs = [], ts = [];
      let chunk = [];
      const vid = function (q) {
        // Schlüssel auf 1 µm genau: gleiche Punkte werden zu einem Vertex
        const key = (Math.round(t[q] * 1000) * 524288 + Math.round(t[q + 1] * 1000)) * 16384 + Math.round(t[q + 2] * 1000);
        let id = ids.get(key);
        if (id === undefined) {
          id = ids.size; ids.set(key, id);
          chunk.push('<vertex x="' + num(t[q]) + '" y="' + num(t[q + 1]) + '" z="' + num(t[q + 2]) + '"/>');
          if (chunk.length >= 4096) { vs.push(chunk.join('\n')); chunk = []; }
        }
        return id;
      };
      let tc = [];
      for (let q = 0; q < t.length; q += 9) {
        const a = vid(q), b = vid(q + 3), c = vid(q + 6);
        if (a === b || b === c || a === c) continue;
        tc.push('<triangle v1="' + a + '" v2="' + b + '" v3="' + c + '"/>');
        if (tc.length >= 4096) { ts.push(tc.join('\n')); tc = []; }
      }
      vs.push(chunk.join('\n')); ts.push(tc.join('\n'));
      out.push('<object id="' + (pi + 2) + '" type="model" name="' + esc(p.name) + '" pid="1" pindex="' + pi + '">\n<mesh>\n<vertices>\n',
        vs.join('\n'), '\n</vertices>\n<triangles>\n', ts.join('\n'), '\n</triangles>\n</mesh>\n</object>\n');
    });
    out.push('</resources>\n<build>\n');
    parts.forEach(function (p, pi) { out.push('<item objectid="' + (pi + 2) + '"/>\n'); });
    out.push('</build>\n</model>\n');
    return out.join('');
  };

  /** Dateien eines 3MF-Pakets (wird als ZIP verpackt). */
  CL.files3mf = function (modelXml) {
    const enc = new TextEncoder();
    return [
      { name: '[Content_Types].xml', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>') },
      { name: '_rels/.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>') },
      { name: '3D/3dmodel.model', data: enc.encode(modelXml) },
    ];
  };
})(typeof window !== 'undefined' ? window : globalThis);
