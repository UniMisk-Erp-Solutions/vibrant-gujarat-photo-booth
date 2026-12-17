// A random ID for the current visit, so the backend can allow one paid portrait
// per visitor. It says nothing about the person and is replaced when the visit ends.
import { onSessionEnd } from './sessionResources.js';

let id = null;

export function visitId() {
  if (!id) {
    id = crypto.randomUUID();
    onSessionEnd(() => {
      id = null;
    });
  }
  return id;
}
