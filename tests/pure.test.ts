// Tes fungsi murni shared & validate (tanpa DB/jaringan).
import { expect, test } from "bun:test";
import { isValidAvatar, defaultAvatar, AVATAR_COUNTS } from "../shared/avatar.ts";
import { isWeaponId, isAngleInRange, WEAPONS, WEAPON_IDS } from "../shared/weapons.ts";
import { isValidNickname } from "../server/validate.ts";

test("nickname: format 3–16 [A-Za-z0-9_]", () => {
  for (const ok of ["abc", "Tester1", "a_b_c", "x".repeat(16)]) expect(isValidNickname(ok)).toBe(true);
  for (const bad of ["ab", "x".repeat(17), "spasi ada", "tanda-", "émoji", 123, null]) {
    expect(isValidNickname(bad as unknown)).toBe(false);
  }
});

test("avatar: valid hanya jika semua indeks dalam jangkauan", () => {
  expect(isValidAvatar(defaultAvatar())).toBe(true);
  expect(isValidAvatar({ ...defaultAvatar(), gender: AVATAR_COUNTS.gender })).toBe(false); // di luar
  expect(isValidAvatar({ ...defaultAvatar(), skin: -1 })).toBe(false);
  expect(isValidAvatar({ gender: 0 })).toBe(false); // kurang kunci
  expect(isValidAvatar({ ...defaultAvatar(), extra: 1 })).toBe(false); // kunci berlebih
  expect(isValidAvatar({ ...defaultAvatar(), eyes: 1.5 })).toBe(false); // bukan bilangan bulat
  expect(isValidAvatar(null)).toBe(false);
});

test("weapon: id dikenal & rentang sudut", () => {
  expect(WEAPON_IDS.length).toBe(6);
  for (const id of WEAPON_IDS) expect(isWeaponId(id)).toBe(true);
  expect(isWeaponId("palu_thor")).toBe(false);
  // batas inklusif
  expect(isAngleInRange("durian", 30)).toBe(true);
  expect(isAngleInRange("durian", 60)).toBe(true);
  expect(isAngleInRange("durian", 29)).toBe(false);
  expect(isAngleInRange("durian", 61)).toBe(false);
});

test("weapon: angka sesuai keputusan desain", () => {
  expect(WEAPONS.palu.damageMax).toBe(45);
  expect(WEAPONS.bazoka.maxSpeed).toBe(1200);
  expect(WEAPONS.bazoka.windMul).toBeCloseTo(0.4);
  expect(WEAPONS.semangka.angleMin).toBe(10);
  expect(WEAPONS.semangka.angleMax).toBe(80);
});
