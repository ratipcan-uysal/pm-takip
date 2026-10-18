// Ornek veri olusturma/silme. Bu modul (205 satir) daha once ne dogrudan
// ne dolayli test ediliyordu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import * as depo from '../src/depo.mjs';
import * as ornekVeri from '../src/ornekVeri.mjs';

const geciciKlasor = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pm-ornek-'));

test('bos uygulamada ornek veri olusur ve isaretlenir', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);

  assert.equal(ornekVeri.bosMu(), true);
  assert.equal(ornekVeri.ornekVarMi(), false);

  ornekVeri.olustur();

  assert.equal(ornekVeri.ornekVarMi(), true);
  assert.equal(ornekVeri.bosMu(), false);
  assert.ok(depo.listele('projeler').length > 0);
  assert.ok(depo.listele('gorevler').length > 0);
  assert.ok(fs.existsSync(path.join(klasor, 'ornek-kayitlar.json')));
});

test('silme yalnizca ornek kayitlari kaldirir, kullanicininkine dokunmaz', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  ornekVeri.olustur();

  const benimProje = depo.ekle('projeler', { ad: 'Benim Projem', kod: 'BEN' });
  const benimGorev = depo.ekle('gorevler', { baslik: 'Benim isim', projeId: benimProje.id });

  const sonuc = ornekVeri.sil();

  assert.ok(sonuc.silindi > 0);
  assert.equal(ornekVeri.ornekVarMi(), false);
  assert.equal(depo.listele('projeler').length, 1, 'yalnizca benim projem kalmali');
  assert.equal(depo.getir('gorevler', benimGorev.id).baslik, 'Benim isim');
  assert.equal(depo.getir('gorevler', benimGorev.id).projeId, benimProje.id);
  assert.ok(!fs.existsSync(path.join(klasor, 'ornek-kayitlar.json')));
});

test('ornek projeye baglanmis kullanici gorevi kopuk referansla kalmaz', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  ornekVeri.olustur();

  // Kullanici kendi gorevini ornek projeye bagladi.
  const ornekProje = depo.listele('projeler')[0];
  const benimGorev = depo.ekle('gorevler', { baslik: 'Ornek projeye bagli', projeId: ornekProje.id });

  ornekVeri.sil();

  const kalan = depo.getir('gorevler', benimGorev.id);
  assert.ok(kalan, 'kullanicinin gorevi silinmemeli');
  assert.equal(kalan.projeId, null, 'kopuk projeId birakilmamali');
});

test('izleme dosyasi yoksa silme sessizce gecer', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  assert.deepEqual(ornekVeri.sil(), { silindi: 0 });
});

test('bosMu yalnizca hicbir kayit yokken dogru', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  assert.equal(ornekVeri.bosMu(), true);
  depo.ekle('kisiler', { ad: 'Ece' });
  assert.equal(ornekVeri.bosMu(), false);
});
