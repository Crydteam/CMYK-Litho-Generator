/* LithoChroma – filament database
 *
 * New filaments are added to this file by pull request (see CONTRIBUTING.md).
 * Nothing can be saved in the tool itself.
 *
 * Fields per entry:
 *   id      unique, only lowercase letters, digits and hyphens (e.g. "bambu-pla-basic-cyan")
 *   brand   manufacturer
 *   name    product name and color, as printed on the spool
 *   role    what the filament can be selected for in the tool:
 *           "white", "grey", "black", "cyan", "magenta" or "yellow"
 *   hex     color as #rrggbb
 *   td      transmission distance in mm
 *   light   optional: color of the light the filament lets through, if it differs from hex.
 *           Whites get a warm tone by default (CL.WHITE_LIGHT in js/color.js); set this only if
 *           you have measured your white against a backlight.
 *   abs     optional: measured absorption per mm for red, green and blue light, [r, g, b], as the color
 *           card gives it (photo of the printed card on a screen). With it the tool computes with the
 *           measurement instead of the estimate from hex and td. Give all four of a set from one card.
 *   note    optional: material, how it was measured, printer, anything special
 *   kit     optional: key of a set in CL.FILAMENT_KITS. Filaments with the same key can be
 *           applied in the tool for all colors with one click.
 *
 * The "generic" set holds the tool's starting values. The interface shows its names in the
 * selected language (see js/i18n.js); brand and name here are the English fallback.
 */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});
  // Sets: key -> display name
  CL.FILAMENT_KITS = {
    'generic': 'Generic (starting values)',
    'esun-pla-plus-cmyk': 'eSUN PLA+ CMYK',
    'sunlu-pla-plus-cmyk': 'SUNLU PLA+ CMYK Lithophane',
    'snapmaker-snapspeed-pla-cmyk': 'Snapmaker SnapSpeed PLA CMYK',
    'bavaria-pla-cmyk-lithophane': 'Bavaria Filaments PLA CMYK Lithophane',
    'bavaria-pla-cmyk-lithophane-v2': 'Bavaria Filaments PLA CMYK Lithophane V2',
    'bambu-pla-basic-cmyk': 'Bambu Lab PLA Basic CMYK',
    'bambu-pla-palette': 'Bambu Lab PLA Palette (CMYKW)',
    'extrudr-pla-litho': 'Extrudr PLA Litho',
  };

  /**
   * Solver tuning per set (the p.* switches of CL.solve in js/solver.js). Every set has its own complete
   * block, so tuning one set leaves the others alone. A set without a block uses 'default'.
   *
   * 'esun-pla-plus-cmyk' was validated by a test print on 2026-12-05 (see docs/filaments/esun-pla-plus-cmyk.md)
   * and was frozen until 2026-12-07. Since then it is tuned like every other set (project owner's decision):
   * new rules apply to it too, and the print no longer confirms the current values.
   */
  CL.SOLVER_TUNING = {
    'default': Object.freeze({
      follow: true, followBlur: 0, followL: 0.25, followKnee: 0.7, followFix: Infinity, followHue: true,
      followGray: true, grayTo: 0.06, grayC: 3, grayG: 0.15, followReach: true, reachC: 0.08, chromaKeep: 2,
      screen: true, screenDL: 0.08, screenGain: 0.5, islandArea: 1, hair: true, hairDL: 0.2,
      soft: 3, calm: true, calmMm: 0.15, calmN: 3, rise: 0.6, narrow: true,
      // pale skin keeps the bare white instead of a red stack (calculated on a portrait, not printed yet)
      overC: 20, overK: 1, over0: 0, overL: 0.35,
      // relief ridges must be 1.5 nozzle widths wide to rise more than one layer (floating regions in the slicer)
      narrowX: 1.5,
      // only with gray or black ticked: a gray takes the key stack that fits its lightness, so a gray gradient
      // walks up the key layers one way instead of jumping between them (calculated on gray ramps, not printed)
      keyL: 0.5,
    }),
    'esun-pla-plus-cmyk': Object.freeze({
      follow: true, followBlur: 0, followL: 0.25, followKnee: 0.7, followFix: Infinity, followHue: true,
      followGray: true, grayTo: 0.06, grayC: 3, grayG: 0.15, followReach: true, reachC: 0.08, chromaKeep: 2,
      screen: true, screenDL: 0.08, screenGain: 0.5, islandArea: 1, hair: true, hairDL: 0.2,
      soft: 3, calm: true, calmMm: 0.15, calmN: 3, rise: 0.6, narrow: true,
      // Skin rule, changed 2026-12-07 (calculated on the test photos, not printed): the milder values used
      // before (overK 1.3, over0 0.03) left solid red patches in faces and fur. Now as strict as 'default',
      // but only from a lighter tone on (overL 0.45 instead of 0.35): with 0.35 the dark background of a
      // picture turned teal with this set.
      overC: 20, overK: 1, over0: 0, overL: 0.45,
      narrowX: 1.5,
      // as 'default' (only acts with gray or black ticked; calculated, not printed)
      keyL: 0.5,
    }),
    'bambu-pla-basic-cmyk': Object.freeze({
      // This set always takes its stacks from the maker's table (CL.KIT_PALETTES, CL.KIT_PALETTE_ONLY in
      // data/palettes.js): every cell gets the stack of the table's nearest color and the relief follows the
      // picture's brightness. Only the rules that keep the relief printable stay on.
      match: 'pixel', follow: false, soft: 0, adapt: false,
      calm: true, calmMm: 0.15, calmN: 3, rise: 0.6, narrow: true, narrowX: 1.5,
      // the switches of the general stack choice, without effect while match is 'pixel'
      followBlur: 0, followL: 0.25, followKnee: 0.7, followFix: Infinity, followHue: true,
      followGray: true, grayTo: 0.06, grayC: 3, grayG: 0.15, followReach: true, reachC: 0.08, chromaKeep: 2,
      screen: false, screenDL: 0.08, screenGain: 0.5, islandArea: 1, hair: false, hairDL: 0.2,
      overC: 20, overK: 1, over0: 0, overL: 0.35, keyL: 0.5,
      // Layers the automatic fit may choose for this set (read in js/app.js, not by the solver).
      optZoneMin: 5, optRangeMax: 1.6,
    }),
  };
  /** Tuning of a set as a fresh object; an unknown or empty set gets 'default'. */
  CL.tuningFor = function (kit) { return Object.assign({}, CL.SOLVER_TUNING[kit] || CL.SOLVER_TUNING['default']); };

  // Measured stacks of a set: what its printed measuring card gave, read from photos on the lamp. Per stack of
  // cyan / magenta / yellow layers (index c + (max + 1) m + (max + 1)² y) the light it lets through in R, G, B,
  // relative to white of the same thickness. Where a set has such a table, the colors of its stacks are looked
  // up here and not calculated from the absorption values. h: layer height of the card, max: most layers per
  // color on it. A table of the measuring card (sum: most layers of a stack in all) holds only the stacks up to
  // that height, in the card's order: yellow, then magenta, then cyan counting up.
  CL.KIT_STACKS = {
    // two measuring cards and the white plate, five raw photos on the lamp with its edge covered, two exposures per card
    'bambu-pla-basic-cmyk': { h: 0.1, max: 7, sum: 7, t: [
      // yellow 0
      [1, 1, 1], [0.0387, 0.371, 0.928], [0.002, 0.177, 0.791], [0.002, 0.0931, 0.692], [0.002, 0.05, 0.587], [0.002, 0.0205, 0.53], [0.002, 0.002, 0.447], [0.002, 0.002, 0.394],
      [0.833, 0.153, 0.418], [0.152, 0.0655, 0.386], [0.0359, 0.0307, 0.339], [0.002, 0.0081, 0.302], [0.002, 0.002, 0.275], [0.002, 0.002, 0.236], [0.002, 0.002, 0.214],
      [0.724, 0.0329, 0.228], [0.168, 0.0165, 0.211], [0.0565, 0.0047, 0.206], [0.0157, 0.002, 0.188], [0.0026, 0.002, 0.166], [0.002, 0.002, 0.155],
      [0.621, 0.002, 0.153], [0.152, 0.002, 0.14], [0.0565, 0.002, 0.132], [0.0243, 0.002, 0.125], [0.0104, 0.002, 0.111],
      [0.609, 0.002, 0.0996], [0.142, 0.002, 0.093], [0.056, 0.002, 0.0898], [0.0268, 0.002, 0.0816],
      [0.522, 0.002, 0.0706], [0.121, 0.002, 0.0641], [0.0522, 0.002, 0.0613],
      [0.521, 0.002, 0.05], [0.125, 0.002, 0.048],
      [0.477, 0.002, 0.0333],
      // yellow 1
      [0.946, 1, 0.186], [0.134, 0.468, 0.205], [0.0038, 0.277, 0.191], [0.002, 0.181, 0.158], [0.002, 0.13, 0.142], [0.002, 0.0899, 0.114], [0.002, 0.0677, 0.107],
      [0.869, 0.214, 0.0525], [0.193, 0.123, 0.07], [0.0642, 0.0792, 0.066], [0.0258, 0.0554, 0.0631], [0.01, 0.0412, 0.0556], [0.004, 0.0294, 0.0521],
      [0.743, 0.0837, 0.0269], [0.195, 0.0539, 0.0327], [0.0723, 0.0352, 0.0355], [0.0325, 0.0256, 0.0323], [0.0196, 0.02, 0.0311],
      [0.621, 0.0283, 0.0118], [0.167, 0.023, 0.0193], [0.0663, 0.0182, 0.0195], [0.0338, 0.0139, 0.0204],
      [0.574, 0.0084, 0.0066], [0.148, 0.0121, 0.0115], [0.0607, 0.0091, 0.0119],
      [0.541, 0.002, 0.0033], [0.137, 0.0064, 0.0083],
      [0.496, 0.002, 0.0028],
      // yellow 2
      [1, 0.993, 0.0697], [0.164, 0.457, 0.127], [0.0247, 0.277, 0.116], [0.002, 0.182, 0.105], [0.002, 0.128, 0.0895], [0.002, 0.0948, 0.0778],
      [0.857, 0.215, 0.0187], [0.2, 0.13, 0.0391], [0.0719, 0.0828, 0.0387], [0.0284, 0.0555, 0.0366], [0.0133, 0.0419, 0.0337],
      [0.732, 0.0842, 0.0067], [0.175, 0.0511, 0.0165], [0.0684, 0.0342, 0.0184], [0.0371, 0.0266, 0.0183],
      [0.629, 0.0291, 0.002], [0.163, 0.0237, 0.0081], [0.0696, 0.0196, 0.0103],
      [0.576, 0.0083, 0.002], [0.147, 0.0128, 0.0051],
      [0.57, 0.002, 0.002],
      // yellow 3
      [1, 0.997, 0.0233], [0.16, 0.447, 0.0884], [0.0364, 0.267, 0.0851], [0.002, 0.173, 0.0756], [0.002, 0.119, 0.0646],
      [0.896, 0.212, 0.002], [0.198, 0.127, 0.0249], [0.0789, 0.0836, 0.0282], [0.0337, 0.0571, 0.0261],
      [0.738, 0.0817, 0.002], [0.181, 0.0521, 0.0101], [0.0773, 0.0352, 0.0132],
      [0.65, 0.0286, 0.002], [0.172, 0.0267, 0.0062],
      [0.615, 0.0087, 0.002],
      // yellow 4
      [1, 0.969, 0.002], [0.186, 0.434, 0.0619], [0.0404, 0.259, 0.0682], [0.003, 0.17, 0.0613],
      [0.889, 0.222, 0.002], [0.207, 0.125, 0.0168], [0.075, 0.0794, 0.0217],
      [0.762, 0.0886, 0.002], [0.188, 0.0531, 0.0077],
      [0.606, 0.0276, 0.002],
      // yellow 5
      [1, 0.955, 0.002], [0.179, 0.402, 0.0435], [0.0438, 0.231, 0.0494],
      [0.876, 0.199, 0.002], [0.203, 0.119, 0.0097],
      [0.745, 0.0771, 0.002],
      // yellow 6
      [1, 0.915, 0.002], [0.19, 0.406, 0.0348],
      [0.89, 0.202, 0.002],
      // yellow 7
      [1, 0.888, 0.002],
    ] },
    // two measuring cards, six raw photos (three exposures per card), and the white plate. Cyan and magenta were
    // exchanged on the print, so a field named c/m/y holds m/c/y; the table names what is really there
    'snapmaker-snapspeed-pla-cmyk': { h: 0.1, max: 7, sum: 7, t: [
      // yellow 0
      [1, 1, 1], [0.089, 0.408, 0.952], [0.002, 0.218, 0.844], [0.002, 0.118, 0.76], [0.002, 0.0712, 0.711], [0.002, 0.0387, 0.635], [0.002, 0.0208, 0.605], [0.002, 0.0049, 0.523],
      [0.932, 0.128, 0.396], [0.201, 0.0604, 0.412], [0.0523, 0.0246, 0.359], [0.002, 0.0027, 0.324], [0.002, 0.002, 0.311], [0.002, 0.002, 0.272], [0.002, 0.002, 0.262],
      [0.767, 0.0219, 0.212], [0.201, 0.0083, 0.213], [0.0702, 0.002, 0.195], [0.0192, 0.002, 0.185], [0.002, 0.002, 0.169], [0.002, 0.002, 0.156],
      [0.674, 0.002, 0.123], [0.182, 0.002, 0.126], [0.0692, 0.002, 0.12], [0.0258, 0.002, 0.114], [0.0068, 0.002, 0.104],
      [0.59, 0.002, 0.0825], [0.167, 0.002, 0.0771], [0.0706, 0.002, 0.0726], [0.028, 0.002, 0.0704],
      [0.537, 0.002, 0.0525], [0.157, 0.002, 0.0495], [0.0676, 0.002, 0.0487],
      [0.464, 0.002, 0.0326], [0.142, 0.002, 0.0334],
      [0.439, 0.002, 0.0274],
      // yellow 1
      [1, 1, 0.117], [0.195, 0.482, 0.168], [0.0498, 0.304, 0.169], [0.002, 0.2, 0.142], [0.002, 0.141, 0.138], [0.002, 0.103, 0.12], [0.002, 0.0822, 0.114],
      [0.949, 0.176, 0.0362], [0.236, 0.108, 0.0552], [0.0922, 0.0737, 0.0571], [0.0339, 0.0463, 0.0519], [0.0128, 0.0336, 0.0451], [0.0028, 0.0259, 0.0463],
      [0.78, 0.0512, 0.0181], [0.211, 0.0352, 0.0236], [0.0887, 0.0239, 0.0265], [0.0395, 0.0165, 0.0232], [0.0164, 0.0116, 0.0236],
      [0.677, 0.0133, 0.0072], [0.186, 0.015, 0.015], [0.0819, 0.0102, 0.0143], [0.0363, 0.0071, 0.014],
      [0.598, 0.0022, 0.0057], [0.173, 0.0057, 0.0081], [0.0741, 0.0057, 0.0096],
      [0.51, 0.002, 0.0029], [0.153, 0.0024, 0.0067],
      [0.463, 0.002, 0.0036],
      // yellow 2
      [1, 0.983, 0.0221], [0.218, 0.46, 0.0843], [0.0675, 0.292, 0.0912], [0.0096, 0.197, 0.0834], [0.002, 0.138, 0.075], [0.002, 0.113, 0.0726],
      [0.965, 0.185, 0.002], [0.252, 0.109, 0.0193], [0.092, 0.0662, 0.0226], [0.0377, 0.0468, 0.0236], [0.0179, 0.0351, 0.0231],
      [0.789, 0.0536, 0.002], [0.213, 0.0378, 0.0078], [0.0863, 0.0228, 0.01], [0.0433, 0.0185, 0.0113],
      [0.681, 0.0201, 0.002], [0.186, 0.0145, 0.0043], [0.0772, 0.0119, 0.0072],
      [0.585, 0.0026, 0.002], [0.172, 0.0061, 0.0027],
      [0.526, 0.002, 0.002],
      // yellow 3
      [1, 0.992, 0.002], [0.219, 0.46, 0.0534], [0.0733, 0.289, 0.0627], [0.0169, 0.194, 0.0604], [0.002, 0.139, 0.0552],
      [0.967, 0.172, 0.002], [0.251, 0.108, 0.01], [0.0981, 0.0673, 0.0147], [0.0422, 0.0486, 0.0174],
      [0.804, 0.0537, 0.002], [0.211, 0.0378, 0.0039], [0.0831, 0.0253, 0.0084],
      [0.683, 0.0173, 0.002], [0.184, 0.016, 0.0022],
      [0.574, 0.002, 0.002],
      // yellow 4
      [1, 0.979, 0.002], [0.26, 0.461, 0.0366], [0.0795, 0.285, 0.0467], [0.0227, 0.186, 0.0448],
      [0.955, 0.177, 0.002], [0.253, 0.106, 0.0042], [0.0996, 0.0684, 0.0104],
      [0.804, 0.057, 0.002], [0.224, 0.0373, 0.002],
      [0.696, 0.0157, 0.002],
      // yellow 5
      [1, 0.997, 0.002], [0.232, 0.441, 0.0247], [0.08, 0.272, 0.034],
      [0.952, 0.165, 0.002], [0.244, 0.101, 0.002],
      [0.771, 0.0509, 0.002],
      // yellow 6
      [1, 0.977, 0.002], [0.239, 0.436, 0.0157],
      [0.991, 0.174, 0.002],
      // yellow 7
      [1, 0.941, 0.002],
    ] },
    // the maker's second blend (received 2026-12): two measuring cards and a white plate printed with a 0.4 mm nozzle, seven raw
    // photos on the lamp with its edge covered (1/15, 1/100 and 1/200 s; the long ones for the dark stacks), read 2026-12-23
    'bavaria-pla-cmyk-lithophane-v2': { h: 0.1, max: 7, sum: 7, t: [
      // yellow 0
      [1, 1, 1], [0.0575, 0.415, 0.936], [0.002, 0.213, 0.802], [0.002, 0.121, 0.706], [0.002, 0.0749, 0.562], [0.002, 0.041, 0.518], [0.002, 0.0199, 0.431], [0.002, 0.0214, 0.382],
      [0.864, 0.106, 0.501], [0.158, 0.0475, 0.45], [0.0226, 0.0219, 0.376], [0.002, 0.0081, 0.334], [0.002, 0.002, 0.29], [0.002, 0.002, 0.251], [0.002, 0.002, 0.224],
      [0.729, 0.012, 0.279], [0.16, 0.0053, 0.242], [0.05, 0.0037, 0.226], [0.0047, 0.002, 0.203], [0.002, 0.002, 0.168], [0.002, 0.002, 0.156],
      [0.62, 0.002, 0.171], [0.143, 0.002, 0.152], [0.0462, 0.002, 0.133], [0.0141, 0.002, 0.127], [0.0027, 0.002, 0.109],
      [0.576, 0.002, 0.0991], [0.138, 0.002, 0.094], [0.0446, 0.002, 0.0868], [0.0186, 0.002, 0.0763],
      [0.509, 0.002, 0.0662], [0.11, 0.002, 0.0593], [0.0466, 0.002, 0.0556],
      [0.485, 0.002, 0.0411], [0.111, 0.002, 0.0399],
      [0.425, 0.002, 0.0241],
      // yellow 1
      [1, 1, 0.305], [0.146, 0.453, 0.3], [0.002, 0.257, 0.284], [0.002, 0.158, 0.244], [0.002, 0.108, 0.22], [0.002, 0.0696, 0.183], [0.002, 0.0483, 0.167],
      [0.899, 0.144, 0.178], [0.202, 0.0808, 0.18], [0.0512, 0.0477, 0.152], [0.0114, 0.0343, 0.144], [0.002, 0.0239, 0.122], [0.002, 0.0145, 0.114],
      [0.774, 0.0398, 0.117], [0.193, 0.0244, 0.1], [0.0569, 0.0149, 0.0931], [0.0184, 0.0103, 0.0809], [0.0075, 0.0082, 0.0771],
      [0.631, 0.0067, 0.0617], [0.158, 0.0067, 0.0601], [0.0553, 0.0057, 0.0545], [0.0217, 0.0037, 0.0532],
      [0.55, 0.002, 0.0365], [0.142, 0.0025, 0.0384], [0.05, 0.0024, 0.0361],
      [0.506, 0.002, 0.0204], [0.128, 0.002, 0.0244],
      [0.452, 0.002, 0.0137],
      // yellow 2
      [1, 0.958, 0.112], [0.188, 0.456, 0.175], [0.026, 0.26, 0.158], [0.002, 0.163, 0.144], [0.002, 0.108, 0.123], [0.002, 0.0758, 0.107],
      [0.893, 0.143, 0.0847], [0.208, 0.0884, 0.0938], [0.069, 0.0537, 0.0824], [0.0193, 0.0362, 0.0765], [0.0051, 0.0263, 0.068],
      [0.755, 0.046, 0.0488], [0.178, 0.0269, 0.0532], [0.0613, 0.0185, 0.051], [0.0299, 0.014, 0.0454],
      [0.645, 0.0096, 0.0264], [0.162, 0.0098, 0.0303], [0.0595, 0.0089, 0.0294],
      [0.572, 0.002, 0.0141], [0.142, 0.005, 0.019],
      [0.541, 0.002, 0.0087],
      // yellow 3
      [1, 0.967, 0.0375], [0.177, 0.439, 0.104], [0.0364, 0.244, 0.101], [0.002, 0.159, 0.0905], [0.002, 0.102, 0.0816],
      [0.94, 0.143, 0.0397], [0.216, 0.0878, 0.0553], [0.0755, 0.0572, 0.0544], [0.0273, 0.0382, 0.0482],
      [0.775, 0.0466, 0.0249], [0.185, 0.0283, 0.031], [0.0711, 0.0202, 0.0311],
      [0.654, 0.0113, 0.01], [0.169, 0.0124, 0.0193],
      [0.606, 0.002, 0.0047],
      // yellow 4
      [1, 0.937, 0.002], [0.205, 0.419, 0.0649], [0.0436, 0.246, 0.0762], [0.002, 0.151, 0.068],
      [0.931, 0.154, 0.0232], [0.221, 0.0859, 0.0359], [0.0743, 0.0539, 0.0371],
      [0.793, 0.0478, 0.0102], [0.198, 0.0301, 0.0214],
      [0.617, 0.0096, 0.005],
      // yellow 5
      [1, 0.953, 0.002], [0.2, 0.404, 0.0438], [0.0483, 0.227, 0.0529],
      [0.918, 0.135, 0.0065], [0.222, 0.081, 0.0244],
      [0.771, 0.0405, 0.0022],
      // yellow 6
      [1, 0.909, 0.002], [0.212, 0.406, 0.0312],
      [0.937, 0.132, 0.002],
      // yellow 7
      [1, 0.86, 0.002],
    ] },
    // two measuring cards and a white plate, seven raw photos on the lamp with its edge covered (1/100 and 1/200 s)
    // start: the colors are mild, so the relief is thicker than that of the other sets and carries more of the dark tones
    'bavaria-pla-cmyk-lithophane': { h: 0.1, max: 7, sum: 7, start: { zone: 7, range: 3 }, t: [
      // yellow 0
      [1, 1, 1], [0.222, 0.574, 1], [0.0171, 0.39, 0.995], [0.002, 0.288, 0.929], [0.002, 0.225, 0.868], [0.002, 0.179, 0.844], [0.002, 0.131, 0.802], [0.002, 0.108, 0.765],
      [0.958, 0.256, 0.73], [0.335, 0.174, 0.685], [0.13, 0.13, 0.662], [0.0331, 0.0945, 0.646], [0.002, 0.0711, 0.624], [0.002, 0.052, 0.577], [0.002, 0.0471, 0.556],
      [0.894, 0.103, 0.513], [0.376, 0.0777, 0.493], [0.166, 0.06, 0.497], [0.0633, 0.0378, 0.482], [0.0144, 0.028, 0.463], [0.002, 0.0229, 0.448],
      [0.788, 0.053, 0.394], [0.304, 0.0313, 0.39], [0.148, 0.0184, 0.388], [0.0753, 0.012, 0.384], [0.0309, 0.0064, 0.366],
      [0.813, 0.0172, 0.31], [0.32, 0.0112, 0.305], [0.16, 0.0022, 0.306], [0.08, 0.002, 0.3],
      [0.707, 0.0025, 0.257], [0.305, 0.002, 0.246], [0.173, 0.002, 0.245],
      [0.768, 0.002, 0.202], [0.313, 0.002, 0.208],
      [0.713, 0.002, 0.158],
      // yellow 1
      [0.996, 0.99, 0.307], [0.321, 0.615, 0.32], [0.114, 0.435, 0.343], [0.0293, 0.33, 0.325], [0.002, 0.262, 0.328], [0.002, 0.209, 0.299], [0.002, 0.175, 0.309],
      [0.983, 0.289, 0.236], [0.386, 0.21, 0.247], [0.176, 0.163, 0.247], [0.0846, 0.136, 0.253], [0.0397, 0.117, 0.233], [0.0094, 0.0891, 0.249],
      [0.925, 0.15, 0.208], [0.413, 0.116, 0.192], [0.192, 0.0852, 0.206], [0.101, 0.0717, 0.191], [0.0584, 0.06, 0.199],
      [0.827, 0.0774, 0.147], [0.352, 0.0586, 0.157], [0.179, 0.0475, 0.151], [0.0999, 0.036, 0.16],
      [0.783, 0.0398, 0.12], [0.333, 0.0336, 0.122], [0.186, 0.0256, 0.131],
      [0.752, 0.022, 0.0902], [0.335, 0.0158, 0.104],
      [0.729, 0.01, 0.0786],
      // yellow 2
      [1, 0.932, 0.118], [0.368, 0.614, 0.172], [0.161, 0.442, 0.188], [0.0719, 0.346, 0.189], [0.0163, 0.275, 0.19], [0.002, 0.225, 0.184],
      [0.982, 0.3, 0.114], [0.398, 0.233, 0.136], [0.199, 0.177, 0.136], [0.104, 0.137, 0.135], [0.0541, 0.114, 0.134],
      [0.909, 0.145, 0.0898], [0.374, 0.112, 0.102], [0.198, 0.0915, 0.106], [0.118, 0.0738, 0.108],
      [0.854, 0.0787, 0.0715], [0.375, 0.0642, 0.0783], [0.212, 0.0548, 0.0825],
      [0.827, 0.0467, 0.0547], [0.368, 0.0397, 0.0656],
      [0.792, 0.0293, 0.0451],
      // yellow 3
      [1, 0.948, 0.0492], [0.364, 0.598, 0.106], [0.171, 0.436, 0.121], [0.077, 0.34, 0.123], [0.0252, 0.26, 0.126],
      [1, 0.299, 0.0604], [0.418, 0.223, 0.0787], [0.225, 0.172, 0.0848], [0.123, 0.145, 0.0885],
      [0.911, 0.153, 0.046], [0.386, 0.114, 0.0599], [0.222, 0.0903, 0.0647],
      [0.868, 0.0801, 0.0333], [0.405, 0.0657, 0.0459],
      [0.889, 0.0518, 0.0248],
      // yellow 4
      [1, 0.921, 0.0037], [0.414, 0.58, 0.0659], [0.184, 0.456, 0.0817], [0.0894, 0.345, 0.0919],
      [1, 0.323, 0.0356], [0.433, 0.238, 0.055], [0.243, 0.174, 0.0635],
      [1, 0.158, 0.0263], [0.457, 0.12, 0.0414],
      [0.958, 0.0935, 0.0184],
      // yellow 5
      [1, 0.956, 0.002], [0.395, 0.565, 0.0405], [0.182, 0.392, 0.0583],
      [1, 0.272, 0.0104], [0.449, 0.204, 0.032],
      [1, 0.15, 0.0088],
      // yellow 6
      [1, 0.92, 0.002], [0.433, 0.597, 0.0232],
      [1, 0.286, 0.002],
      // yellow 7
      [1, 0.933, 0.002],
    ] },
    // two measuring cards and a white plate, four raw photos on the lamp with its edge covered (1/100 and 1/200 s); where the four
    // fields of a stack differ by more than 15 % (streaks on the print), the cards of a second print help decide
    'esun-pla-plus-cmyk': { h: 0.1, max: 7, sum: 7, t: [
      // yellow 0
      [1, 1, 1], [0.002, 0.291, 0.903], [0.002, 0.121, 0.73], [0.002, 0.0614, 0.664], [0.002, 0.0181, 0.562], [0.002, 0.002, 0.509], [0.002, 0.002, 0.452], [0.002, 0.002, 0.4],
      [0.754, 0.0823, 0.267], [0.121, 0.0264, 0.25], [0.0309, 0.005, 0.221], [0.002, 0.002, 0.21], [0.002, 0.002, 0.191], [0.002, 0.002, 0.172], [0.002, 0.002, 0.156],
      [0.663, 0.002, 0.118], [0.134, 0.0035, 0.117], [0.047, 0.002, 0.116], [0.0176, 0.002, 0.104], [0.0088, 0.002, 0.0946], [0.0042, 0.002, 0.0872],
      [0.54, 0.002, 0.0667], [0.111, 0.002, 0.0615], [0.0444, 0.002, 0.0598], [0.0226, 0.002, 0.0566], [0.0136, 0.002, 0.0525],
      [0.561, 0.002, 0.0351], [0.107, 0.002, 0.0359], [0.0426, 0.002, 0.0339], [0.0242, 0.002, 0.0317],
      [0.439, 0.002, 0.0239], [0.088, 0.002, 0.0211], [0.0434, 0.002, 0.0225],
      [0.449, 0.002, 0.0149], [0.0923, 0.002, 0.0164],
      [0.429, 0.002, 0.0099],
      // yellow 1
      [1, 0.999, 0.103], [0.0925, 0.37, 0.141], [0.002, 0.215, 0.129], [0.002, 0.136, 0.105], [0.002, 0.0933, 0.0954], [0.002, 0.0655, 0.0775], [0.002, 0.0493, 0.0734],
      [0.781, 0.11, 0.0139], [0.149, 0.064, 0.0289], [0.0509, 0.0394, 0.0289], [0.0254, 0.0287, 0.0295], [0.0132, 0.0211, 0.0251], [0.0092, 0.0167, 0.024],
      [0.648, 0.0289, 0.007], [0.15, 0.0225, 0.0159], [0.0557, 0.0165, 0.0144], [0.0272, 0.0118, 0.012], [0.0187, 0.0098, 0.0117],
      [0.561, 0.002, 0.002], [0.126, 0.009, 0.0078], [0.051, 0.0074, 0.0076], [0.0267, 0.006, 0.0069],
      [0.507, 0.002, 0.002], [0.109, 0.004, 0.0055], [0.0445, 0.0039, 0.0045],
      [0.464, 0.002, 0.0022], [0.1, 0.002, 0.0049],
      [0.435, 0.002, 0.002],
      // yellow 2
      [1, 0.9, 0.0128], [0.133, 0.36, 0.0819], [0.0159, 0.202, 0.0776], [0.002, 0.136, 0.068], [0.002, 0.0914, 0.0572], [0.002, 0.0674, 0.0497],
      [0.785, 0.111, 0.002], [0.158, 0.0721, 0.017], [0.0547, 0.0401, 0.0168], [0.0256, 0.0273, 0.0159], [0.0149, 0.0212, 0.0154],
      [0.64, 0.0337, 0.002], [0.131, 0.0197, 0.0053], [0.0544, 0.0136, 0.0069], [0.0293, 0.011, 0.0077],
      [0.584, 0.002, 0.002], [0.123, 0.0074, 0.0032], [0.0529, 0.0081, 0.0043],
      [0.522, 0.002, 0.002], [0.11, 0.0059, 0.0032],
      [0.501, 0.002, 0.0021],
      // yellow 3
      [1, 0.917, 0.002], [0.123, 0.356, 0.0535], [0.0252, 0.201, 0.0553], [0.002, 0.127, 0.0478], [0.002, 0.0868, 0.0417],
      [0.784, 0.127, 0.002], [0.16, 0.0724, 0.0091], [0.0616, 0.0437, 0.0126], [0.0297, 0.0294, 0.0117],
      [0.637, 0.0415, 0.002], [0.139, 0.0219, 0.004], [0.0586, 0.0166, 0.0068],
      [0.583, 0.005, 0.002], [0.131, 0.01, 0.0043],
      [0.565, 0.002, 0.002],
      // yellow 4
      [1, 0.918, 0.002], [0.144, 0.325, 0.035], [0.0317, 0.196, 0.0402], [0.0032, 0.127, 0.0382],
      [0.83, 0.118, 0.002], [0.174, 0.0706, 0.006], [0.0665, 0.0453, 0.0104],
      [0.702, 0.0362, 0.002], [0.154, 0.0246, 0.0041],
      [0.593, 0.007, 0.002],
      // yellow 5
      [1, 0.896, 0.002], [0.138, 0.312, 0.0217], [0.0339, 0.175, 0.0277],
      [0.821, 0.119, 0.002], [0.173, 0.0627, 0.0021],
      [0.683, 0.0401, 0.002],
      // yellow 6
      [1, 0.854, 0.002], [0.163, 0.322, 0.0135],
      [0.881, 0.117, 0.002],
      // yellow 7
      [1, 0.87, 0.002],
    ] },
    // two measuring cards and a white plate, six raw photos on the lamp with its edge covered (1/15, 1/100 and 1/200 s; the
    // long ones for the dark stacks). The cards are blotchy from adhesive spray: fields of one stack differ by about 10 %,
    // a field far off the others of its stack counts less
    'sunlu-pla-plus-cmyk': { h: 0.1, max: 7, sum: 7, t: [
      // yellow 0
      [1, 1, 1], [0.002, 0.0735, 0.488], [0.002, 0.0253, 0.292], [0.002, 0.0141, 0.185], [0.002, 0.0071, 0.119], [0.002, 0.0077, 0.0829], [0.002, 0.0045, 0.0611], [0.002, 0.0055, 0.0447],
      [0.848, 0.0472, 0.131], [0.0126, 0.0069, 0.103], [0.0042, 0.0028, 0.0697], [0.0034, 0.0025, 0.048], [0.0041, 0.0023, 0.035], [0.0059, 0.0051, 0.0244], [0.0058, 0.0036, 0.0196],
      [0.711, 0.008, 0.0642], [0.0247, 0.0031, 0.0538], [0.0107, 0.0047, 0.0446], [0.0074, 0.0026, 0.0307], [0.0084, 0.0041, 0.0218], [0.0081, 0.0051, 0.0185],
      [0.742, 0.002, 0.0475], [0.0266, 0.0024, 0.0373], [0.0147, 0.0036, 0.0274], [0.0116, 0.0047, 0.0231], [0.0085, 0.0033, 0.0165],
      [0.721, 0.002, 0.0318], [0.031, 0.002, 0.0271], [0.0133, 0.0024, 0.0197], [0.0142, 0.0062, 0.0168],
      [0.707, 0.002, 0.0257], [0.0303, 0.002, 0.0197], [0.0161, 0.0067, 0.0208],
      [0.681, 0.002, 0.0208], [0.0311, 0.0043, 0.0183],
      [0.791, 0.002, 0.0199],
      // yellow 1
      [1, 1, 0.0382], [0.002, 0.113, 0.0796], [0.002, 0.0491, 0.0602], [0.002, 0.0242, 0.0378], [0.0039, 0.0183, 0.0301], [0.002, 0.0107, 0.0208], [0.0037, 0.0096, 0.0178],
      [0.929, 0.0789, 0.0046], [0.0254, 0.0228, 0.0223], [0.0092, 0.0115, 0.0172], [0.0082, 0.0087, 0.0156], [0.0074, 0.0065, 0.011], [0.0065, 0.0057, 0.0098],
      [0.781, 0.0255, 0.0051], [0.0335, 0.0125, 0.0139], [0.0134, 0.0087, 0.0128], [0.0099, 0.0063, 0.0093], [0.0096, 0.0059, 0.0082],
      [0.761, 0.0054, 0.0043], [0.0328, 0.0081, 0.0092], [0.0164, 0.007, 0.0079], [0.0113, 0.0049, 0.0071],
      [0.75, 0.002, 0.0055], [0.034, 0.0052, 0.0061], [0.0156, 0.0045, 0.0061],
      [0.792, 0.002, 0.006], [0.0364, 0.0056, 0.0066],
      [0.796, 0.002, 0.0073],
      // yellow 2
      [1, 1, 0.002], [0.002, 0.112, 0.051], [0.002, 0.0457, 0.0346], [0.0025, 0.029, 0.0304], [0.0036, 0.0163, 0.0197], [0.0043, 0.0115, 0.0155],
      [0.948, 0.0834, 0.002], [0.0295, 0.0256, 0.0125], [0.0116, 0.0125, 0.0107], [0.0088, 0.0089, 0.0091], [0.0081, 0.0069, 0.0079],
      [0.788, 0.0313, 0.002], [0.0329, 0.0121, 0.0061], [0.0147, 0.0076, 0.0062], [0.0126, 0.0064, 0.0062],
      [0.823, 0.0064, 0.002], [0.0363, 0.0075, 0.0049], [0.0178, 0.0075, 0.0055],
      [0.835, 0.002, 0.0028], [0.0412, 0.009, 0.0059],
      [0.912, 0.002, 0.0076],
      // yellow 3
      [1, 1, 0.002], [0.0022, 0.111, 0.0355], [0.002, 0.0456, 0.0261], [0.002, 0.0239, 0.0188], [0.0049, 0.0164, 0.0152],
      [1, 0.097, 0.002], [0.0354, 0.0269, 0.0095], [0.016, 0.0164, 0.0108], [0.012, 0.0104, 0.0076],
      [0.957, 0.0329, 0.002], [0.0382, 0.0134, 0.0055], [0.0181, 0.0105, 0.0084],
      [0.939, 0.0086, 0.002], [0.0426, 0.0101, 0.0071],
      [0.978, 0.002, 0.002],
      // yellow 4
      [1, 1, 0.002], [0.0073, 0.113, 0.0301], [0.003, 0.0468, 0.0257], [0.0026, 0.0257, 0.0181],
      [1, 0.0994, 0.002], [0.0356, 0.0261, 0.0075], [0.0171, 0.0158, 0.0091],
      [1, 0.0367, 0.002], [0.0444, 0.0152, 0.0063],
      [1, 0.0106, 0.002],
      // yellow 5
      [1, 1, 0.002], [0.0078, 0.118, 0.0229], [0.002, 0.0458, 0.0186],
      [1, 0.114, 0.002], [0.042, 0.0304, 0.0065],
      [1, 0.0411, 0.002],
      // yellow 6
      [1, 1, 0.002], [0.0117, 0.135, 0.0218],
      [1, 0.137, 0.002],
      // yellow 7
      [1, 1, 0.002],
    ] },
  };

  // Start values per measured set: color layers and relief range (mm) beginner mode sets when a picture is
  // loaded, without trying out variants. The picture shows at once; "Optimize" still fits them to the picture.
  // Taken 2026-12-13 from what the automatic fit chose for the reference photo with each set (cold white lamp).
  CL.KIT_START = {
    'esun-pla-plus-cmyk': { zone: 4, range: 1.8 },
    'sunlu-pla-plus-cmyk': { zone: 3, range: 2.6 },
    'snapmaker-snapspeed-pla-cmyk': { zone: 3, range: 2 },
    'bavaria-pla-cmyk-lithophane': { zone: 5, range: 1.8 },
    'bambu-pla-basic-cmyk': { zone: 7, range: 1.6 },
  };

  // Shop links per set (affiliate links of the project owner). The tool shows the link of the selected
  // set below the set list and marks it as an affiliate link.
  CL.FILAMENT_LINKS = {
    'esun-pla-plus-cmyk': 'https://www.3djake.de/esun/pla-cmyk-magenta?sai=34669',
    'sunlu-pla-plus-cmyk': 'https://link.amazon/B0dx9udwW',
    'snapmaker-snapspeed-pla-cmyk': 'https://snapmaker.sjv.io/qWYBOO',
    'bambu-pla-basic-cmyk': 'https://www.3djake.de/bambu-lab/pla-basic-cmyk?sai=23864',
    'bavaria-pla-cmyk-lithophane': 'https://www.bavaria-filaments.com/products/pla-cmyk-lithophane?sca_ref=12923305.37TPo7vKsKIrTDQ',
  };

  CL.FILAMENTS = [
    // Starting values of the tool. Not measured and not printed – only so the tool runs without input.
    { id: 'generic-white', brand: 'Generic', name: 'White', role: 'white', hex: '#ffffff', td: 4.0, note: 'starting value', kit: 'generic' },
    { id: 'generic-grey', brand: 'Generic', name: 'Gray', role: 'grey', hex: '#8c8c8c', td: 2.0, note: 'starting value', kit: 'generic' },
    { id: 'generic-black', brand: 'Generic', name: 'Black', role: 'black', hex: '#000000', td: 0.6, note: 'starting value', kit: 'generic' },
    { id: 'generic-cyan', brand: 'Generic', name: 'Cyan', role: 'cyan', hex: '#0086d6', td: 7.2, note: 'starting value', kit: 'generic' },
    { id: 'generic-magenta', brand: 'Generic', name: 'Magenta', role: 'magenta', hex: '#ec008c', td: 3.9, note: 'starting value', kit: 'generic' },
    { id: 'generic-yellow', brand: 'Generic', name: 'Yellow', role: 'yellow', hex: '#f4ee2a', td: 6.2, note: 'starting value', kit: 'generic' },

    // eSUN PLA+ CMYK. TD values provided by the project owner. The colors are the slicer colors
    // from his print profile, not measured.
    // abs since 2026-12-10: from the project owner's color card with 30 fields (0.1 mm layers, 0.4 mm nozzle),
    // four raw photos on a screen, fitted together (they agree within 4 points). The colors are so dense that every field with two or three layers was too dark
    // to measure; yellow in blue is a lower bound. Before: white 0.43/0.54/0.84, cyan 17.82/7.75/4.35,
    // magenta 0.46/21.39/8.68, yellow 0/0/15.61 (old card, read with the tone-curve error). Not printed.
    { id: 'esun-pla-plus-cmyk-white', brand: 'eSUN', name: 'PLA+ CMYK White', role: 'white', hex: '#ffffff', td: 4.9, abs: [0.47, 0.49, 0.78], note: 'PLA+; abs from a color card, 0.1 mm layers, raw photo on a screen', kit: 'esun-pla-plus-cmyk' },
    { id: 'esun-pla-plus-cmyk-cyan', brand: 'eSUN', name: 'PLA+ CMYK Cyan', role: 'cyan', hex: '#00a3ff', td: 1.4, abs: [20.35, 8.03, 1.62], note: 'PLA+; abs from a color card', kit: 'esun-pla-plus-cmyk' },
    { id: 'esun-pla-plus-cmyk-magenta', brand: 'eSUN', name: 'PLA+ CMYK Magenta', role: 'magenta', hex: '#ff37af', td: 2.5, abs: [2.07, 26.26, 7.4], note: 'PLA+; abs from a color card', kit: 'esun-pla-plus-cmyk' },
    { id: 'esun-pla-plus-cmyk-yellow', brand: 'eSUN', name: 'PLA+ CMYK Yellow', role: 'yellow', hex: '#fff014', td: 4.3, abs: [0.31, 0.37, 26.11], note: 'PLA+; abs from a color card (blue: at least this much, the fields were black there)', kit: 'esun-pla-plus-cmyk' },

    // SUNLU CMYK Lithophane PLA+ (amazon.de/dp/B0F439NBX4). TD values provided by the project owner.
    // The color codes were provided by the project owner as well; they are not measured on a print.
    // abs: from the project owner's color card with 30 fields (0.1 mm layers, 0.4 mm cells), one raw photo in
    // front of a lamp (neutral white), 2026-12-12, the lamp masked with black card so that only the card is
    // lit. Read outside the app: the camera's colors unmixed with the mixing this camera showed on the screen
    // photos, then a field with one layer of a color against white of the same thickness; white as the line
    // through 0.6 to 2 mm. The same reading of the eSUN, Snapmaker and Bavaria cards came out close to their
    // screen presets. Cyan in red and yellow in blue are darker than the photo can tell: at least this much.
    // A photo on a screen gave values that were too light for this dense set (stray light), and a print made
    // with them turned green where it should be dark. Not confirmed by a print.
    { id: 'sunlu-pla-plus-cmyk-white', brand: 'SUNLU', name: 'PLA+ CMYK White', role: 'white', hex: '#ffffff', td: 2.5, abs: [0.9, 1.13, 1.63], note: 'PLA+; abs from a color card in front of a masked lamp, 0.1 mm layers', kit: 'sunlu-pla-plus-cmyk' },
    { id: 'sunlu-pla-plus-cmyk-cyan', brand: 'SUNLU', name: 'PLA+ CMYK Cyan', role: 'cyan', hex: '#00a3e0', td: 0.1, abs: [38.57, 22.33, 9.05], note: 'PLA+; abs from a color card in front of a masked lamp (red: at least this much)', kit: 'sunlu-pla-plus-cmyk' },
    { id: 'sunlu-pla-plus-cmyk-magenta', brand: 'SUNLU', name: 'PLA+ CMYK Magenta', role: 'magenta', hex: '#c52e79', td: 3.2, abs: [2.48, 28, 15], note: 'PLA+; abs from a color card in front of a masked lamp', kit: 'sunlu-pla-plus-cmyk' },
    { id: 'sunlu-pla-plus-cmyk-yellow', brand: 'SUNLU', name: 'PLA+ CMYK Yellow', role: 'yellow', hex: '#fff13f', td: 3.9, abs: [0, 1.3, 30], note: 'PLA+; abs from a color card in front of a masked lamp (blue: at least this much)', kit: 'sunlu-pla-plus-cmyk' },

    // Snapmaker SnapSpeed PLA CMYK lithophane filament bundle. TD values provided by the project owner.
    // The colors come from the print profile exported by Snapmaker's own lithophane tool.
    // abs: from the project owner's full color card (30 fields, 0.1 mm layers), three raw photos on a screen,
    // 2026-12-10 (mean of the three fits; a field differs by about 3 % between photos). Not confirmed by a print.
    { id: 'snapmaker-snapspeed-pla-cmyk-white', brand: 'Snapmaker', name: 'SnapSpeed PLA CMYK White', role: 'white', hex: '#ffffff', td: 5.0, abs: [0.64, 0.75, 1.06], note: 'PLA; abs from a color card, 0.1 mm layers, raw photo on a screen', kit: 'snapmaker-snapspeed-pla-cmyk' },
    { id: 'snapmaker-snapspeed-pla-cmyk-cyan', brand: 'Snapmaker', name: 'SnapSpeed PLA CMYK Cyan', role: 'cyan', hex: '#0086d6', td: 1.5, abs: [18.81, 6.66, 2.15], note: 'PLA; abs from a color card, 0.1 mm layers, raw photo on a screen', kit: 'snapmaker-snapspeed-pla-cmyk' },
    { id: 'snapmaker-snapspeed-pla-cmyk-magenta', brand: 'Snapmaker', name: 'SnapSpeed PLA CMYK Magenta', role: 'magenta', hex: '#ec008c', td: 2.2, abs: [2.27, 21.56, 6.18], note: 'PLA; abs from a color card, 0.1 mm layers, raw photo on a screen', kit: 'snapmaker-snapspeed-pla-cmyk' },
    { id: 'snapmaker-snapspeed-pla-cmyk-yellow', brand: 'Snapmaker', name: 'SnapSpeed PLA CMYK Yellow', role: 'yellow', hex: '#fce300', td: 4.6, abs: [0.76, 0.63, 29.12], note: 'PLA; abs from a color card, 0.1 mm layers, raw photo on a screen', kit: 'snapmaker-snapspeed-pla-cmyk' },

    // Bavaria Filaments PLA CMYK Lithophane (bavaria-filaments.com/en/products/pla-cmyk-lithophane).
    // TD values and colors provided by the project owner. The colors match the tool's standard CMY tones.
    // abs: from the project owner's full calibration card (0.1 mm layers, 0.4 mm nozzle), three raw photos of it
    // on a screen (2026-12-10), read together. The photos agree within 2 points of light let through, except
    // yellow in blue (22 to 28 %).
    // Not confirmed by a print.
    { id: 'bavaria-pla-cmyk-lithophane-white', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane White', role: 'white', hex: '#ffffff', td: 7.2, abs: [0.39, 0.41, 0.64], note: 'PLA; abs from the full calibration card, two raw photos on a screen', kit: 'bavaria-pla-cmyk-lithophane' },
    { id: 'bavaria-pla-cmyk-lithophane-cyan', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane Cyan', role: 'cyan', hex: '#0086d6', td: 2.5, abs: [10.71, 3.66, 0.88], note: 'PLA; abs from the full calibration card', kit: 'bavaria-pla-cmyk-lithophane' },
    { id: 'bavaria-pla-cmyk-lithophane-magenta', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane Magenta', role: 'magenta', hex: '#ec008c', td: 4.2, abs: [0.47, 10.88, 3.24], note: 'PLA; abs from the full calibration card', kit: 'bavaria-pla-cmyk-lithophane' },
    { id: 'bavaria-pla-cmyk-lithophane-yellow', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane Yellow', role: 'yellow', hex: '#f4ee2a', td: 6.2, abs: [0.33, 0.08, 13.75], note: 'PLA; abs from the full calibration card (blue: from one and two layers, three were too dark to read)', kit: 'bavaria-pla-cmyk-lithophane' },

    // Bavaria Filaments PLA CMYK Lithophane, second blend (2026-12). abs: white from the white steps of its measuring cards
    // (1.4 to 2.8 mm), the colors from their single layers of 0.1 mm on white. TD values not measured: those of the first blend.
    { id: 'bavaria-pla-cmyk-lithophane-v2-white', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane V2 White', role: 'white', hex: '#ffffff', td: 7.2, abs: [0.38, 0.45, 0.56], note: 'PLA; abs from the white steps of the measuring cards, raw photos on the lamp', kit: 'bavaria-pla-cmyk-lithophane-v2' },
    { id: 'bavaria-pla-cmyk-lithophane-v2-cyan', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane V2 Cyan', role: 'cyan', hex: '#0086d6', td: 2.5, abs: [28.94, 9.24, 1.22], note: 'PLA; abs from one layer on the measuring cards', kit: 'bavaria-pla-cmyk-lithophane-v2' },
    { id: 'bavaria-pla-cmyk-lithophane-v2-magenta', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane V2 Magenta', role: 'magenta', hex: '#ec008c', td: 4.2, abs: [1.84, 22.89, 7.47], note: 'PLA; abs from one layer on the measuring cards', kit: 'bavaria-pla-cmyk-lithophane-v2' },
    { id: 'bavaria-pla-cmyk-lithophane-v2-yellow', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane V2 Yellow', role: 'yellow', hex: '#f4ee2a', td: 6.2, abs: [0.38, 0.45, 12.43], note: 'PLA; abs from one layer on the measuring cards', kit: 'bavaria-pla-cmyk-lithophane-v2' },

    // Bambu Lab PLA Basic, the four filaments of the CMYK lithophane set. TD values provided by the project owner.
    // The colors are the hex codes from Bambu Lab's description of the set.
    { id: 'bambu-pla-basic-jade-white', brand: 'Bambu Lab', name: 'PLA Basic Jade White', role: 'white', hex: '#ffffff', td: 6.1, abs: [0.39, 0.42, 0.71], note: 'PLA; abs from a color card, 0.1 mm layers, raw photo on a screen', kit: 'bambu-pla-basic-cmyk' },
    { id: 'bambu-pla-basic-cyan', brand: 'Bambu Lab', name: 'PLA Basic Cyan', role: 'cyan', hex: '#0086d6', td: 1.4, abs: [20.59, 7.3, 2.18], note: 'PLA; abs from a color card, 0.1 mm layers, raw photo on a screen', kit: 'bambu-pla-basic-cmyk' },
    { id: 'bambu-pla-basic-magenta', brand: 'Bambu Lab', name: 'PLA Basic Magenta', role: 'magenta', hex: '#ec008c', td: 2.9, abs: [1.95, 16.92, 5.47], note: 'PLA; abs from a color card, 0.1 mm layers, raw photo on a screen', kit: 'bambu-pla-basic-cmyk' },
    { id: 'bambu-pla-basic-yellow', brand: 'Bambu Lab', name: 'PLA Basic Yellow', role: 'yellow', hex: '#f4ee2a', td: 5.4, abs: [0.61, 0.32, 29.48], note: 'PLA; abs from a color card, 0.1 mm layers, raw photo on a screen', kit: 'bambu-pla-basic-cmyk' },

    // Bambu Lab PLA Palette (CMYKW), product codes 18100 to 18600. Colors from a filament database listing,
    // TD values provided by the project owner. The key (black) is translucent in this set.
    { id: 'bambu-pla-palette-white', brand: 'Bambu Lab', name: 'PLA Palette White', role: 'white', hex: '#ffffff', td: 4.1, note: 'PLA, 18100', kit: 'bambu-pla-palette' },
    { id: 'bambu-pla-palette-cyan', brand: 'Bambu Lab', name: 'PLA Palette Cyan', role: 'cyan', hex: '#0090da', td: 1.7, note: 'PLA, 18600', kit: 'bambu-pla-palette' },
    { id: 'bambu-pla-palette-magenta', brand: 'Bambu Lab', name: 'PLA Palette Magenta', role: 'magenta', hex: '#e24585', td: 2.5, note: 'PLA, 18200', kit: 'bambu-pla-palette' },
    { id: 'bambu-pla-palette-yellow', brand: 'Bambu Lab', name: 'PLA Palette Yellow', role: 'yellow', hex: '#fce300', td: 3.5, note: 'PLA, 18400', kit: 'bambu-pla-palette' },
    { id: 'bambu-pla-palette-key', brand: 'Bambu Lab', name: 'PLA Palette Key', role: 'black', hex: '#000000', td: 2.3, note: 'PLA, 18101', kit: 'bambu-pla-palette' },

    // Extrudr PLA litho colors. TD values provided by the project owner; colors from a filament
    // database listing.
    // abs: from the project owner's reading of the old color card with 10 fields (2026-12), taken from the
    // whole percent the page showed (white 70/66/70 % per mm; per 0.1 mm layer cyan 56/63/81, magenta
    // 85/38/60, yellow 100/100/83 %). Coarse: 100 % is entered as 99.5 %. Not confirmed by a print, and not
    // yet read from the color card with 30 fields.
    { id: 'extrudr-pla-lithowhite', brand: 'Extrudr', name: 'PLA Lithowhite', role: 'white', hex: '#f4f4f4', td: 6.4, abs: [0.36, 0.42, 0.36], note: 'PLA; abs from the owner’s color card, coarse', kit: 'extrudr-pla-litho' },
    { id: 'extrudr-pla-lithocyan', brand: 'Extrudr', name: 'PLA Lithocyan', role: 'cyan', hex: '#77b5fe', td: 1.8, abs: [5.8, 4.62, 2.11], note: 'PLA; abs from the owner’s color card, coarse', kit: 'extrudr-pla-litho' },
    { id: 'extrudr-pla-lithomagenta', brand: 'Extrudr', name: 'PLA Lithomagenta', role: 'magenta', hex: '#c51975', td: 4.2, abs: [1.63, 9.68, 5.11], note: 'PLA; abs from the owner’s color card, coarse', kit: 'extrudr-pla-litho' },
    { id: 'extrudr-pla-lithoyellow', brand: 'Extrudr', name: 'PLA Lithoyellow', role: 'yellow', hex: '#b19245', td: 7.5, abs: [0.05, 0.05, 1.86], note: 'PLA; abs from the owner’s color card, coarse', kit: 'extrudr-pla-litho' },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
