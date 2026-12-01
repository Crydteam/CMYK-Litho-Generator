/* CrydLitho – 3MF model: ONE object with one named part per filament.
 * Through Metadata/model_settings.config (OrcaSlicer / Bambu Studio) the parts are
 * already assigned to the filament slots 1, 2, 3 ...
 */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function num(v) { return String(Math.round(v * 1e4) / 1e4); }

  /** parts: [{ name, hex, tris: Float32Array (9 values per triangle, mm) }] → XML text */
  CL.model3mf = function (parts, title) {
    const asm = parts.length + 2; // object ID of the assembly
    const out = ['<?xml version="1.0" encoding="UTF-8"?>\n',
      '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n',
      '<metadata name="Application">CrydLitho</metadata>\n<resources>\n<basematerials id="1">\n'];
    parts.forEach(function (p) {
      out.push('<base name="' + esc(p.name) + '" displaycolor="' + esc(String(p.hex).toUpperCase()) + 'FF"/>\n');
    });
    out.push('</basematerials>\n');
    parts.forEach(function (p, pi) {
      const t = p.tris, ids = new Map(), vs = [], ts = [];
      let chunk = [];
      const vid = function (q) {
        // Key accurate to 1 µm: identical points become one vertex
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
    out.push('<object id="' + asm + '" type="model" name="' + esc(title || 'CrydLitho') + '">\n<components>\n');
    parts.forEach(function (p, pi) { out.push('<component objectid="' + (pi + 2) + '"/>\n'); });
    out.push('</components>\n</object>\n</resources>\n<build>\n<item objectid="' + asm + '"/>\n</build>\n</model>\n');
    return out.join('');
  };

  /** Part assignment for OrcaSlicer / Bambu Studio: part i → filament slot i+1 */
  // `settings`: print settings stored as overrides on the object, e.g. { layer_height: 0.1,
  // sparse_infill_density: '100%' }. OrcaSlicer, Bambu Studio and Creality Print apply them to this
  // object when the file is opened. Only settings that exist per object work here; the first layer
  // height is a global setting in these slicers and cannot be carried this way.
  // A part may carry its own slot number (p.slot); without one the parts are numbered in order.
  CL.config3mf = function (parts, title, settings) {
    const out = ['<?xml version="1.0" encoding="UTF-8"?>\n<config>\n  <object id="' + (parts.length + 2) + '">\n',
      '    <metadata key="name" value="' + esc(title || 'CrydLitho') + '"/>\n    <metadata key="extruder" value="1"/>\n'];
    Object.keys(settings || {}).forEach(function (k) {
      out.push('    <metadata key="' + esc(k) + '" value="' + esc(settings[k]) + '"/>\n');
    });
    parts.forEach(function (p, pi) {
      out.push('    <part id="' + (pi + 2) + '" subtype="normal_part">\n      <metadata key="name" value="' + esc(p.name) + '"/>\n',
        '      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>\n      <metadata key="extruder" value="' + (p.slot || pi + 1) + '"/>\n    </part>\n');
    });
    out.push('  </object>\n</config>\n');
    return out.join('');
  };

  /**
   * Height ranges with their own layer height for OrcaSlicer / Bambu Studio (Metadata/layer_config_ranges.xml).
   * ranges: [{ min, max, layer }] in mm. The id is the running number of the object in the project (always 1 here),
   * not the object ID from the model. extruder 0 = leave the filament of the parts unchanged.
   */
  CL.ranges3mf = function (ranges) {
    const out = ['<?xml version="1.0" encoding="utf-8"?>\n<objects>\n <object id="1">\n'];
    ranges.forEach(function (r) {
      out.push('  <range min_z="' + num(r.min) + '" max_z="' + num(r.max) + '">\n   <option opt_key="extruder">0</option>\n   <option opt_key="layer_height">' + num(r.layer) + '</option>\n  </range>\n');
    });
    out.push(' </object>\n</objects>\n');
    return out.join('');
  };

  /** Files of a 3MF package (gets packed as a ZIP). */
  CL.files3mf = function (modelXml, configXml, rangesXml) {
    const enc = new TextEncoder();
    return [
      { name: '[Content_Types].xml', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="application/xml"/><Default Extension="xml" ContentType="application/xml"/></Types>') },
      { name: '_rels/.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>') },
      { name: '3D/3dmodel.model', data: enc.encode(modelXml) },
    ].concat(configXml ? [{ name: 'Metadata/model_settings.config', data: enc.encode(configXml) }] : [])
      .concat(rangesXml ? [{ name: 'Metadata/layer_config_ranges.xml', data: enc.encode(rangesXml) }] : []);
  };
})(typeof window !== 'undefined' ? window : globalThis);
