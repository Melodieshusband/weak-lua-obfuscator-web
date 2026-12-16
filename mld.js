import { Buf as Buffer } from './compat.js';
import * as mltn from './mltn.js';

export const MLD_MAGIC = Buffer.from('MLD1', 'ascii');
export const FIELD_DICT_MIN_OCCURRENCES = 3;
export const FIELD_DICT_MAX_ENTRIES = 63;

export function buildFullAtoms(instructions) {
  const atoms = [];
  for (const ins of instructions) {
    const fields = [];
    for (const v of [ins.a, ins.b, ins.c]) {
      if (v !== null && v !== undefined) {
        fields.push(v >>> 0);
      }
    }
    atoms.push([ins.op, fields]);
  }
  return atoms;
}

function atomKey(atom) {
  return `${atom[0]}:${atom[1].join(',')}`;
}

export function buildFieldDictionary(atoms) {
  const counts = new Map();
  const atomByKey = new Map();
  for (const a of atoms) {
    const k = atomKey(a);
    if (!atomByKey.has(k)) atomByKey.set(k, a);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const candidates = [];
  for (const [k, cnt] of counts.entries()) {
    if (cnt >= FIELD_DICT_MIN_OCCURRENCES) {
      candidates.push([k, cnt]);
    }
  }
  function score(k, cnt) {
    const [, fields] = atomByKey.get(k);
    return fields.length > 0 ? (fields.length - 1) * cnt : 0;
  }
  candidates.sort((a, b) => score(b[0], b[1]) - score(a[0], a[1]));
  const dictionary = [];
  for (const [k, cnt] of candidates.slice(0, FIELD_DICT_MAX_ENTRIES)) {
    if (score(k, cnt) > 0) {
      dictionary.push(atomByKey.get(k));
    }
  }
  return dictionary;
}

export function pickFieldDictMarker(usedOpBytes) {
  const used = new Set(usedOpBytes);
  for (let i = 0; i < FIELD_DICT_MAX_ENTRIES + 4; i++) {
    used.add(i);
  }
  for (let candidate = 255; candidate >= 0; candidate--) {
    if (!used.has(candidate)) return candidate;
  }
  throw new Error('no free byte value available for MLD field-dict marker');
}

export function encodeInstructionsWithFieldDict(instructions, existingOpValues, fieldDictMarker) {
  const atoms = buildFullAtoms(instructions);
  const dictionary = buildFieldDictionary(atoms);
  const dictIndex = new Map();
  for (let idx = 0; idx < dictionary.length; idx++) {
    dictIndex.set(atomKey(dictionary[idx]), idx);
  }

  const opStream = [];
  const fieldParts = [];
  for (const atom of atoms) {
    const [op, fields] = atom;
    const idx = dictIndex.get(atomKey(atom));
    if (idx !== undefined) {
      opStream.push(fieldDictMarker, idx);
    } else {
      opStream.push(op);
      for (const v of fields) {
        fieldParts.push(mltn.writeUvarint(v));
      }
    }
  }

  const dictParts = [mltn.writeUvarint(dictionary.length)];
  for (const [op, fields] of dictionary) {
    dictParts.push(Buffer.from([op, fields.length]));
    for (const v of fields) {
      dictParts.push(mltn.writeUvarint(v));
    }
  }

  return [opStream, Buffer.concat(fieldParts), Buffer.concat(dictParts)];
}

export function decodeDictBody(data, i = 0) {
  let ndict;
  [ndict, i] = mltn.readUvarint(data, i);
  const dictionary = [];
  for (let k = 0; k < ndict; k++) {
    const op = data[i];
    i += 1;
    const flen = data[i];
    i += 1;
    const fields = [];
    for (let f = 0; f < flen; f++) {
      let v;
      [v, i] = mltn.readUvarint(data, i);
      fields.push(v);
    }
    dictionary.push([op, fields]);
  }
  return [dictionary, i];
}
