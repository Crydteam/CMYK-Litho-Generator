/* LithoChroma – 3MF model: ONE object with one named part per filament.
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

  // The model text takes 64 bytes per triangle on a small plate and 70 and more on a full one (the vertex
  // numbers get longer). A zip holds at most 4 GB per file (see CL.zipParts), so past this many triangles
  // the model cannot be written, and that is known before any of it is built.
  const MAX_TRIS = Math.floor(0xffffffff / 70);
  /** Throws (as CL.tooBig) when a model of that many triangles cannot be written as a 3MF. */
  CL.check3mf = function (tris) {
    if (tris > MAX_TRIS) throw CL.tooBig('3MF model of ' + tris + ' triangles');
  };

  /**
   * The model as XML text in pieces, to be read with for-of.
   * parts: [{ name, hex, tris: Float32Array (9 values per triangle, mm) }]
   *
   * A plate of 220 × 220 mm is 480 MB of text, and a string holds 512 MB at most in Chrome. So the text is
   * never joined: a piece is at most 4096 lines (about 0.3 MB), and the mesh of a part is indexed when its
   * turn comes and dropped after it.
   */
  /**
   * The objects of the file: one for all parts, or one per `group` when parts carry one (p.group = running
   * number from 0, p.groupName = its name). Each object is its own item on the plate, so a slicer can
   * leave one out or cancel it during the print.
   */
  function groupsOf(parts, title) {
    const grouped = parts.some(function (p) { return p.group !== undefined; }), at = {}, out = [];
    parts.forEach(function (p, pi) {
      const k = grouped ? String(p.group) : '0';
      if (!at[k]) { at[k] = { name: (grouped && p.groupName) || title || 'LithoChroma', idx: [], set: (grouped && p.groupSet) || null }; out.push(at[k]); }
      at[k].idx.push(pi);
    });
    return out;
  }

  CL.model3mfChunks = function* (parts, title) {
    let all = 0;
    parts.forEach(function (p) { all += p.tris.length / 9; });
    CL.check3mf(all);
    const asm = parts.length + 2; // object ID of the (first) assembly
    const groups = groupsOf(parts, title), mats = [], matOf = {};
    // one material per part; with several objects the same filament is listed once
    const pindex = parts.map(function (p, pi) {
      const k = groups.length > 1 ? p.name + '|' + p.hex : String(pi);
      if (matOf[k] === undefined) { matOf[k] = mats.length; mats.push(p); }
      return matOf[k];
    });
    let head = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n' +
      // CL.VERSION: the version of the page that writes the file (set in js/app.js), so a file sent in says what made it
      '<metadata name="Application">LithoChroma' + (CL.VERSION ? ' ' + esc(CL.VERSION) : '') + '</metadata>\n<resources>\n<basematerials id="1">\n';
    mats.forEach(function (p) {
      head += '<base name="' + esc(p.name) + '" displaycolor="' + esc(String(p.hex).toUpperCase()) + 'FF"/>\n';
    });
    yield head + '</basematerials>\n';
    for (let pi = 0; pi < parts.length; pi++) {
      const p = parts[pi];
      // Indexed and free of edges with more than two faces (see CL.indexMesh)
      const mesh = CL.indexMesh(p.tris), pos = mesh.pos, tri = mesh.tri;
      yield '<object id="' + (pi + 2) + '" type="model" name="' + esc(p.name) + '" pid="1" pindex="' + pindex[pi] + '">\n<mesh>\n<vertices>\n';
      // sep: the line break between two pieces belongs to the later one
      let chunk = [], sep = '';
      for (let i = 0; i < pos.length; i += 3) {
        chunk.push('<vertex x="' + num(pos[i]) + '" y="' + num(pos[i + 1]) + '" z="' + num(pos[i + 2]) + '"/>');
        if (chunk.length >= 4096) { yield sep + chunk.join('\n'); sep = '\n'; chunk = []; }
      }
      yield sep + chunk.join('\n') + '\n</vertices>\n<triangles>\n';
      chunk = []; sep = '';
      for (let i = 0; i < tri.length; i += 3) {
        chunk.push('<triangle v1="' + tri[i] + '" v2="' + tri[i + 1] + '" v3="' + tri[i + 2] + '"/>');
        if (chunk.length >= 4096) { yield sep + chunk.join('\n'); sep = '\n'; chunk = []; }
      }
      yield sep + chunk.join('\n') + '\n</triangles>\n</mesh>\n</object>\n';
    }
    let tail = '';
    groups.forEach(function (gr, gi) {
      tail += '<object id="' + (asm + gi) + '" type="model" name="' + esc(gr.name) + '">\n<components>\n';
      gr.idx.forEach(function (pi) { tail += '<component objectid="' + (pi + 2) + '"/>\n'; });
      tail += '</components>\n</object>\n';
    });
    tail += '</resources>\n<build>\n';
    groups.forEach(function (gr, gi) { tail += '<item objectid="' + (asm + gi) + '"/>\n'; });
    yield tail + '</build>\n</model>\n';
  };

  /** The same model as one string. Only for small models (tests, tools); an export uses the pieces. */
  CL.model3mf = function (parts, title) {
    return Array.from(CL.model3mfChunks(parts, title)).join('');
  };

  /** Part assignment for OrcaSlicer / Bambu Studio: part i → filament slot i+1 */
  // `settings`: print settings stored as overrides on the object, e.g. { layer_height: 0.1,
  // sparse_infill_density: '100%', wall_loops: 1 }. OrcaSlicer, Bambu Studio and Creality Print apply them to this
  // object when the file is opened. Only settings that exist per object work here; the first layer
  // height is a global setting in these slicers and cannot be carried this way.
  // A part may carry its own slot number (p.slot); without one the parts are numbered in order.
  // Parts of a group may carry settings for their object alone (p.groupSet), e.g. { layer_height: 0.2 }.
  CL.config3mf = function (parts, title, settings) {
    const out = ['<?xml version="1.0" encoding="UTF-8"?>\n<config>\n'];
    groupsOf(parts, title).forEach(function (gr, gi) {
      out.push('  <object id="' + (parts.length + 2 + gi) + '">\n',
        '    <metadata key="name" value="' + esc(gr.name) + '"/>\n    <metadata key="extruder" value="1"/>\n');
      const set = Object.assign({}, settings, gr.set); // a group's own settings (p.groupSet) win over the file's
      Object.keys(set).forEach(function (k) {
        out.push('    <metadata key="' + esc(k) + '" value="' + esc(set[k]) + '"/>\n');
      });
      gr.idx.forEach(function (pi) {
        const p = parts[pi];
        out.push('    <part id="' + (pi + 2) + '" subtype="normal_part">\n      <metadata key="name" value="' + esc(p.name) + '"/>\n',
          '      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>\n      <metadata key="extruder" value="' + (p.slot || pi + 1) + '"/>\n    </part>\n');
      });
      out.push('  </object>\n');
    });
    out.push('</config>\n');
    return out.join('');
  };

  /**
   * Height ranges with their own layer height for OrcaSlicer / Bambu Studio (Metadata/layer_config_ranges.xml).
   * ranges: [{ min, max, layer }] in mm, or one such list per object of the file. The id is the running number of
   * the object in the project (1 for a single object), not the object ID from the model. extruder 0 = leave the filament of the parts unchanged.
   */
  CL.ranges3mf = function (ranges) {
    const out = ['<?xml version="1.0" encoding="utf-8"?>\n<objects>\n'];
    (Array.isArray(ranges[0]) ? ranges : [ranges]).forEach(function (list, oi) {
      out.push(' <object id="' + (oi + 1) + '">\n');
      list.forEach(function (r) {
        out.push('  <range min_z="' + num(r.min) + '" max_z="' + num(r.max) + '">\n   <option opt_key="extruder">0</option>\n   <option opt_key="layer_height">' + num(r.layer) + '</option>\n  </range>\n');
      });
      out.push(' </object>\n');
    });
    out.push('</objects>\n');
    return out.join('');
  };

  /**
   * Files of a 3MF package (gets packed as a ZIP). The model is either the text in one string or the
   * pieces of CL.model3mfChunks; the pieces stay pieces (`chunks`) for CL.zipPack.
   */
  CL.files3mf = function (modelXml, configXml, rangesXml) {
    const enc = new TextEncoder();
    return [
      { name: '[Content_Types].xml', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="application/xml"/><Default Extension="xml" ContentType="application/xml"/></Types>') },
      { name: '_rels/.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>') },
      typeof modelXml === 'string' ? { name: '3D/3dmodel.model', data: enc.encode(modelXml) } : { name: '3D/3dmodel.model', chunks: modelXml },
    ].concat(configXml ? [{ name: 'Metadata/model_settings.config', data: enc.encode(configXml) }] : [])
      .concat(rangesXml ? [{ name: 'Metadata/layer_config_ranges.xml', data: enc.encode(rangesXml) }] : []);
  };
})(typeof window !== 'undefined' ? window : globalThis);
