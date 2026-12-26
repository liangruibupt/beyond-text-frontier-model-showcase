import * as THREE from 'three';

if (typeof window !== 'undefined') {
  window.THREE = THREE;
}
if (typeof globalThis !== 'undefined') {
  globalThis.THREE = THREE;
}
