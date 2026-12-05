'use strict';
 
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SUBJECTS = path.join(ROOT, 'data', 'cg-subjects.json');
const ROSTER = path.join(ROOT, 'data', 'entrance-roster.json');

const STYLE = 'Anime illustration, vertical 9:16, high-quality gacha-game character key art, clean thin lineart, soft cel shading.';
const IDENTITY = 'Same character as reference 2: exact same face, hair and colors.';
 
const NO_REDESIGN = 'keep every garment piece with the same colors, the same hem length, the same silhouette and the same layering; do NOT redesign it, do NOT shorten the skirt, do NOT turn a long gown into a short slip dress, do NOT swap it for a simpler dress';

 
const FRAMING = 'WIDE SHOT, full body visible, the character occupies about 62 percent of the frame height, generous empty space above and below, her body centre line exactly on the frame centre line, the background visible on her left and on her right in equal width, no part of her body, hair or tail touching or leaving the frame edge';
const NEGATIVE = 'no text, no watermark';

 
const STAND_LOCK = 'She stays in exactly the same spot in the frame for the whole shot, her body centre line on the frame centre line, the same width of background visible on her left and on her right; she never drifts, slides or steps toward either edge, and no part of her body, hair, tail or props leaves the frame.';
 
const SCALE_LOCK = 'She is at exactly the SAME SIZE, the SAME DISTANCE from the camera and the SAME position in frame as in the final frame, from the very first moment she is visible. The camera does NOT move, does NOT push in, does NOT zoom, does NOT dolly. Never show her small, never show a distant figure.';
 
const LIMB_LOCK = 'Never show partial limbs, never show a disembodied silhouette, never show body parts lighting up separately.';

 
const ENTRY_LOCK = 'She is already standing in her final position the moment she becomes visible: she does NOT walk in, does NOT enter from the left or the right side of the frame, and does NOT rise from below or descend from above; her first visible frame already has her fully inside the frame, at her final spot, at full size.';

 
const FULL_GRADE = ' Push the volumetric light, the shadow depth and the floating particles to the full-tilt key-art grade.';

let CACHE = null;
let RCACHE = null;

function readSubjects() {
  if (CACHE) return CACHE;
  const raw = fs.readFileSync(SUBJECTS, 'utf8').replace(/^\uFEFF/, '');
  CACHE = JSON.parse(raw);
  return CACHE;
}

function readRoster() {
  if (RCACHE) return RCACHE;
  const raw = fs.readFileSync(ROSTER, 'utf8').replace(/^\uFEFF/, '');
  RCACHE = JSON.parse(raw);
  return RCACHE;
}

 
function allForms() {
  const out = new Set();
  for (const card of Object.values(readSubjects().cards || {})) {
    for (const form of Object.keys(card.form_elements || {})) out.add(form);
  }
  for (const form of Object.keys(readRoster().elements || {})) out.add(form);
  return [...out].sort();
}

 
function elementsOf(form) {
  for (const card of Object.values(readSubjects().cards || {})) {
    const e = (card.form_elements || {})[form];
    if (e) return e;
  }
  throw new Error(`form_elements 里没有 ${form}：新形态必须先补设计元素表再进产线`);
}

 
function entranceOf(form) {
  const el = (readRoster().elements || {})[form];
  if (!el) {
    throw new Error(`entrance-roster 里没有 ${form}：每个形态必须有自己的一套出场脚本（禁止共用母题）`);
  }
  for (const k of ['motif', 'verbs', 'props', 'emptyPrompt', 'entrancePrompt', 'idlePrompt', 'loop']) {
    if (el[k] === undefined || el[k] === null || (Array.isArray(el[k]) && el[k].length === 0 && k !== 'props')) {
      throw new Error(`entrance-roster 的 ${form} 缺少 ${k}`);
    }
  }
  if (!el.props || typeof el.props !== 'object' || Array.isArray(el.props)) {
    throw new Error(`entrance-roster 的 ${form} 的 props 必须是 {full:[], plain:[]}——两档造型的道具集**不一样**（素装的定义就是摘掉道具），一档一份`);
  }
  for (const mode of ['full', 'plain']) {
    if (!Array.isArray(el.props[mode])) {
      throw new Error(`entrance-roster 的 ${form} 缺 props.${mode}（没有道具也要写 []，空数组＝「手是空的」是有效声明）`);
    }
    for (const p of el.props[mode]) {
      const bad = ['name', 'state', 'hold'].filter((k) => typeof p[k] !== 'string' || p[k] === '');
      if (bad.length) throw new Error(`entrance-roster 的 ${form} 的 props.${mode} 有一条缺 ${bad.join('/')}`);
      if (!['steady', 'transition'].includes(p.hold)) {
        throw new Error(`${form} 的 props.${mode}「${p.name}」hold 只能是 steady 或 transition，实测 ${p.hold}`);
      }
      if (p.hold === 'transition' && (typeof p.motion !== 'string' || p.motion === '')) {
        throw new Error(`${form} 的 props.${mode}「${p.name}」是 transition，必须写 motion（只允许一次单向过渡，且必须停在终态）`);
      }
    }
  }
  return el;
}

 
function propsOf(el, mode, form) {
  const list = el.props[mode];
  if (!Array.isArray(list)) throw new Error(`${form} 缺 props.${mode}`);
  return list;
}

 
function propsClause(props, segment) {
  if (!props.length) return 'Her hands stay empty for the whole shot: no prop appears in them.';
  const lines = props.map((p) => {
    const steady = `the ${p.name} is ${p.state}, identically in the first frame, the last frame and every frame between; it must never open, close, fold, unfold, flip, appear, vanish, swap hands or change shape`;
    if (segment === 'entrance' && p.hold === 'transition') {
      return `the ${p.name} is ${p.state}; it may only travel one way (${p.motion}) and must end and STAY in that state, never reverting`;
    }
    return steady;
  });
  return `Props are locked to this exact state across the cut: ${lines.join('; ')}. The idle shot starts with exactly what the last frame shows.`;
}

 
function mainPrompt(form, mode) {
  const el = elementsOf(form);
  if (mode === 'full') {
    return `${STYLE} ${IDENTITY} ${el.speciesClause} Outfit: the FULL signature outfit exactly as in reference 1, keeping every accessory, prop and magical effect. The outfit is: ${el.garmentCore}. ${el.outfitFull}. Environment: ${el.environment}, with dramatic volumetric light, deeper shadows and richer floating particles. ${FRAMING}, ${NEGATIVE}.`;
  }
  return `${STYLE} ${IDENTITY} ${el.speciesClause} Outfit: EXACTLY the same outfit as reference 1 - ${NO_REDESIGN}. The outfit is: ${el.garmentCore}. ${el.outfitPlain}. Environment: ${el.environment}. ${FRAMING}, no props in hands, ${NEGATIVE}.`;
}

 
function emptyPrompt(form, mode) {
  const el = entranceOf(form);
  return mode === 'full' ? el.emptyPrompt + FULL_GRADE : el.emptyPrompt;
}

 
const IDLEPOSE_RULE = 'Change ONLY the pose: both feet planted side by side, weight even, hands relaxed, shoulders down, chin slightly up, a calm expression. Keep the entire scene, every light and the colour grading exactly as in the reference. NO walking, NO stepping, NO mid-stride legs.';
function idlePosePrompt(form, mode) {
  const el = elementsOf(form);
  const outfit = mode === 'full'
    ? `the same outfit as the reference: ${el.garmentCore}. ${el.outfitFull}`
    : `the same outfit as the reference: ${el.garmentCore}. ${el.outfitPlain}`;
  return `${STYLE} Keep her face, hairstyle silhouette and colors exactly the same as the reference. Outfit: ${outfit}. ${IDLEPOSE_RULE} ${FRAMING}, ${NEGATIVE}.`;
}

 
 
function withLocks(body, locks) {
  const NEG = 'No text, no watermark.';
  const i = body.lastIndexOf(NEG);
  if (i === -1) return `${body} ${locks}`.replace(/\s+/g, ' ').trim();
  return `${body.slice(0, i).trim()} ${locks} ${body.slice(i).trim()}`.replace(/\s+/g, ' ').trim();
}

function entrancePrompt(form, mode) {
  const el = entranceOf(form);
  const tail = mode === 'full' ? FULL_GRADE : '';
  const body = mode === 'plain' && typeof el.entrancePromptPlain === 'string'
    ? el.entrancePromptPlain
    : el.entrancePrompt;
  const locks = `${SCALE_LOCK} ${ENTRY_LOCK} ${LIMB_LOCK} ${STAND_LOCK} ${propsClause(propsOf(el, mode, form), 'entrance')}`;
  return `${withLocks(body, locks)}${tail}`;
}

 
function idlePrompt(form, mode) {
  const el = entranceOf(form);
  const tail = mode === 'full' ? FULL_GRADE : '';
  const body = mode === 'plain' && typeof el.idlePromptPlain === 'string'
    ? el.idlePromptPlain
    : el.idlePrompt;
  const locks = `${STAND_LOCK} ${propsClause(propsOf(el, mode, form), 'idle')}`;
  return `${withLocks(body, locks)}${tail}`;
}

 
function loopOf(form) {
  return entranceOf(form).loop;
}

 
function isReleased(form) {
  return entranceOf(form).status !== 'unreleased';
}

module.exports = {
  ROOT, SUBJECTS, ROSTER, STYLE, IDENTITY, NO_REDESIGN, FRAMING, NEGATIVE, FULL_GRADE,
  STAND_LOCK, SCALE_LOCK, LIMB_LOCK, ENTRY_LOCK, propsClause, propsOf,
  allForms, elementsOf, entranceOf, loopOf, isReleased,
  mainPrompt, emptyPrompt, idlePosePrompt, entrancePrompt, idlePrompt, IDLEPOSE_RULE,
};
