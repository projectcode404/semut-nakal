-- 002_weapon.sql — senjata pemain, dipilih sekali saat onboarding dan dikunci.
-- Daftar senjata: semangka, nanas, durian, bazoka, granat, palu (Palu Petir).
-- Angka tiap senjata ada di shared/weapons.ts (lihat docs/01-GAME-DESIGN.md).

ALTER TABLE users
  ADD COLUMN weapon text CONSTRAINT users_weapon_check
    CHECK (weapon IN ('semangka','nanas','durian','bazoka','granat','palu')),
  ADD COLUMN weapon_chosen_at timestamptz;

ALTER TABLE match_players
  ADD COLUMN weapon text NOT NULL DEFAULT 'nanas' CONSTRAINT match_players_weapon_check
    CHECK (weapon IN ('semangka','nanas','durian','bazoka','granat','palu'));
ALTER TABLE match_players ALTER COLUMN weapon DROP DEFAULT;

-- Kunci senjata: begitu terisi, tidak bisa diubah atau dikosongkan.
-- Pengecualian untuk admin/fitur "tiket ganti senjata" nanti:
--   BEGIN; SET LOCAL semutnakal.allow_weapon_change = 'on'; UPDATE users SET weapon = ...; COMMIT;
CREATE FUNCTION lock_weapon() RETURNS trigger AS $$
BEGIN
  IF OLD.weapon IS NOT NULL
     AND NEW.weapon IS DISTINCT FROM OLD.weapon
     AND coalesce(current_setting('semutnakal.allow_weapon_change', true), '') <> 'on' THEN
    RAISE EXCEPTION 'senjata sudah dipilih dan tidak bisa diganti'
      USING ERRCODE = 'P0001', HINT = 'weapon_locked';
  END IF;
  IF NEW.weapon IS NOT NULL AND OLD.weapon IS NULL THEN
    NEW.weapon_chosen_at = now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_lock_weapon BEFORE UPDATE OF weapon ON users
  FOR EACH ROW EXECUTE FUNCTION lock_weapon();
