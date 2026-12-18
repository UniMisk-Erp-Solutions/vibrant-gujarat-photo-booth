// Turns OpenCV's frontal-face Haar cascade (XML, 1.2 MB) into the compact JSON
// the camera screen loads: node scripts/buildFaceCascade.mjs
//
// The cascade is "Stump-based 24x24 discrete adaboost frontal face detector"
// by Rainer Lienhart, Intel License Agreement (see src/services/faceCascade.NOTICE.txt).
import { readFileSync, writeFileSync } from 'node:fs';

const SOURCE = new URL('../backend/server/assets/haarcascade_frontalface_default.xml', import.meta.url);
const TARGET = new URL('../src/services/faceCascade.json', import.meta.url);

const xml = readFileSync(SOURCE, 'utf8');
const numbers = (text) => text.trim().split(/\s+/).map(Number);
const round = (n) => Number(n.toPrecision(7));

const size = Number(/<width>(\d+)<\/width>/.exec(xml)[1]);
if (size !== 24 || Number(/<height>(\d+)<\/height>/.exec(xml)[1]) !== 24) throw new Error('expected a 24x24 cascade');

// Features: x y w h weight, repeated, flattened with a leading count
const featuresBlock = xml.slice(xml.indexOf('<features>'), xml.indexOf('</features>'));
const features = [...featuresBlock.matchAll(/<rects>([\s\S]*?)<\/rects>/g)].map((match) => {
  const rects = [...match[1].matchAll(/<_>\s*([^<]+?)\s*<\/_>/g)].map((r) => numbers(r[1].replace(/\.$/, '')));
  return rects.flat();
});

// Stages: threshold, then per weak classifier: feature, threshold, left leaf, right leaf
const stagesBlock = xml.slice(xml.indexOf('<stages>'), xml.indexOf('</stages>'));
const stages = [...stagesBlock.matchAll(/<stageThreshold>([^<]+)<\/stageThreshold>\s*<weakClassifiers>([\s\S]*?)<\/weakClassifiers>/g)].map(
  (stage) => {
    const nodes = [...stage[2].matchAll(/<internalNodes>\s*([^<]+?)\s*<\/internalNodes>\s*<leafValues>\s*([^<]+?)\s*<\/leafValues>/g)].map(
      (node) => {
        const [left, right, feature, threshold] = numbers(node[1]);
        if (left !== 0 || right !== -1) throw new Error('expected one-node (stump) classifiers');
        const [leftLeaf, rightLeaf] = numbers(node[2]);
        return [feature, round(threshold), round(leftLeaf), round(rightLeaf)];
      },
    );
    return { threshold: round(Number(stage[1])), nodes };
  },
);

if (stages.length !== 25 || features.length < 2000) throw new Error('the cascade was not read completely');
const weak = stages.reduce((total, stage) => total + stage.nodes.length, 0);

writeFileSync(TARGET, JSON.stringify({ size, features, stages }));
console.log(`${stages.length} stages, ${weak} weak classifiers, ${features.length} features`);
