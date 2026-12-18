// A small, dependency-free frontal face detector for the camera screen.
//
// It is the same Viola-Jones (Haar cascade) detector the backend uses, so the
// browser accepts what the backend will accept. It works on a small grey
// picture of the part of the camera image that will be saved, a few times a
// second, which is cheap enough for a weak tablet. Pure functions: no DOM.

const WINDOW = 24; // size the cascade was trained at
const SCALE_STEP = 1.15;
// Faces smaller than this share of the picture's width are too far away to count
const MIN_FACE_SHARE = 0.22;
// Overlapping hits needed before a spot is called a face (like OpenCV's minNeighbors)
const MIN_NEIGHBOURS = 4;

// Grey picture from RGBA pixels (canvas ImageData)
export function toGrey(rgba, pixels) {
  const grey = new Uint8Array(pixels);
  for (let i = 0, p = 0; i < pixels; i += 1, p += 4) {
    grey[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
  }
  return grey;
}

// Sums of any rectangle in constant time
function integrals(grey, width, height) {
  const stride = width + 1;
  const sum = new Float64Array(stride * (height + 1));
  const squares = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let row = 0;
    let rowSquares = 0;
    for (let x = 0; x < width; x += 1) {
      const value = grey[y * width + x];
      row += value;
      rowSquares += value * value;
      const at = (y + 1) * stride + x + 1;
      sum[at] = sum[at - stride] + row;
      squares[at] = squares[at - stride] + rowSquares;
    }
  }
  return { sum, squares, stride };
}

// The cascade's rectangles for one window size, as flat typed arrays of offsets
// into the integral picture (fast to read in the inner loop). The first
// rectangle's weight is corrected so each feature still sums to zero after
// rounding, as OpenCV does.
function scaleFeatures(cascade, scale, stride) {
  const starts = new Int32Array(cascade.features.length + 1);
  const offsets = [];
  const weights = [];
  cascade.features.forEach((flat, index) => {
    starts[index] = weights.length;
    const rects = [];
    for (let i = 0; i < flat.length; i += 5) {
      rects.push({
        x: Math.round(flat[i] * scale),
        y: Math.round(flat[i + 1] * scale),
        w: Math.max(1, Math.round(flat[i + 2] * scale)),
        h: Math.max(1, Math.round(flat[i + 3] * scale)),
        weight: flat[i + 4],
      });
    }
    let others = 0;
    for (let i = 1; i < rects.length; i += 1) others += rects[i].weight * rects[i].w * rects[i].h;
    rects[0].weight = -others / (rects[0].w * rects[0].h);
    for (const { x, y, w, h, weight } of rects) {
      offsets.push(y * stride + x, y * stride + x + w, (y + h) * stride + x, (y + h) * stride + x + w);
      weights.push(weight);
    }
  });
  starts[cascade.features.length] = weights.length;
  return { starts, offsets: new Int32Array(offsets), weights: new Float64Array(weights) };
}

function windowPasses(cascade, features, size, left, top, tables) {
  const { sum, squares, stride } = tables;
  const area = size * size;
  const origin = top * stride + left;
  const corner = (table, x, y) => table[origin + y * stride + x];

  const total = corner(sum, size, size) - corner(sum, 0, size) - corner(sum, size, 0) + corner(sum, 0, 0);
  const totalSquares =
    corner(squares, size, size) - corner(squares, 0, size) - corner(squares, size, 0) + corner(squares, 0, 0);
  const mean = total / area;
  const variance = totalSquares / area - mean * mean;
  // A flat picture (no detail) cannot hold a face
  if (variance < 1) return false;
  const spread = Math.sqrt(variance);
  const { starts, offsets, weights } = features;

  for (const stage of cascade.stages) {
    let score = 0;
    for (const node of stage.nodes) {
      const feature = node[0];
      let value = 0;
      for (let r = starts[feature]; r < starts[feature + 1]; r += 1) {
        const at = origin + offsets[r * 4];
        value +=
          weights[r] *
          (sum[origin + offsets[r * 4 + 3]] - sum[origin + offsets[r * 4 + 2]] - sum[origin + offsets[r * 4 + 1]] + sum[at]);
      }
      score += value / area < node[1] * spread ? node[2] : node[3];
    }
    if (score < stage.threshold) return false;
  }
  return true;
}

// Two hits describe the same face when their positions and sizes are close
function similar(a, b) {
  const delta = 0.2 * 0.5 * (Math.min(a.size, b.size) * 2);
  return (
    Math.abs(a.x - b.x) <= delta && Math.abs(a.y - b.y) <= delta && Math.abs(a.size - b.size) <= delta
  );
}

function cluster(hits) {
  const groups = [];
  for (const hit of hits) {
    const group = groups.find((g) => similar(g[0], hit));
    if (group) group.push(hit);
    else groups.push([hit]);
  }
  return groups;
}

// Prepares a detector for pictures of one size. The per-size rectangle tables are
// built once here, so each later check is only the scan itself.
export function createFaceDetector(cascade, width, height, options = {}) {
  const minNeighbours = options.minNeighbours ?? MIN_NEIGHBOURS;
  const smallest = Math.max(WINDOW, Math.round(width * (options.minFaceShare ?? MIN_FACE_SHARE)));
  const stride = width + 1;
  const levels = [];
  for (let scale = smallest / WINDOW; WINDOW * scale <= Math.min(width, height); scale *= SCALE_STEP) {
    const size = Math.round(WINDOW * scale);
    levels.push({
      size,
      step: Math.max(1, Math.round(scale)),
      features: scaleFeatures(cascade, size / WINDOW, stride),
    });
  }

  // Faces in a grey picture of exactly this size: [{ x, y, size, neighbours }]
  return function findFaces(grey) {
    const tables = integrals(grey, width, height);
    const hits = [];
    for (const { size, step, features } of levels) {
      for (let top = 0; top + size <= height; top += step) {
        for (let left = 0; left + size <= width; left += step) {
          if (windowPasses(cascade, features, size, left, top, tables)) hits.push({ x: left, y: top, size });
        }
      }
    }
    return cluster(hits)
      .filter((group) => group.length >= minNeighbours)
      .map((group) => {
        const mean = (key) => group.reduce((total, hit) => total + hit[key], 0) / group.length;
        return { x: mean('x'), y: mean('y'), size: mean('size'), neighbours: group.length };
      });
  };
}

export const hasFace = (findFaces, grey) => findFaces(grey).length > 0;
