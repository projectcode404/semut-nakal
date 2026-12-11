// RNG deterministik (mulberry32). Dipakai server untuk membuat medan dari seed,
// sehingga kedua pemain mendapatkan medan identik. Tanpa Math.random di shared/.
export type Rng = () => number; // menghasilkan float [0,1)

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Bilangan bulat dalam [min, max] inklusif dari rng.
export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}
