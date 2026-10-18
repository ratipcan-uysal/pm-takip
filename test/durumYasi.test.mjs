// "Kac gundur bu durumda" damgasi.
//
// En kritik kural: damga YALNIZCA durum gercekten degisince tazelenmeli.
// durumYanEtkileri blokaj sebebi duzenlenirken de cagriliyor (durum ayni
// kalarak) ve orada tazelenirse yas sessizce sifirlanir.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import * as depo from '../src/depo.mjs';
import { durumYanEtkileri, gorevDegisimPlani } from '../src/gorevKurallari.mjs';
import { migrasyon } from '../src/sema.mjs';

const geciciKlasor = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pm-yas-'));
const araclar = { kodUret: () => 'X-1', onEkAl: () => 'X' };

test('yeni gorev olusturulurken damgalanir', () => {
  depo.baslat(geciciKlasor());
  const g = depo.ekle('gorevler', { baslik: 'Yeni' });
  assert.ok(g.durumDegisim, 'sayac olusturmada baslamali');
});

test('durum degisince damga tazelenir', () => {
  const eski = '2026-01-01T00:00:00.000Z';
  const kayit = { durum: 'yapilacak', durumDegisim: eski };
  const d = durumYanEtkileri(kayit, 'devam', null);
  assert.ok(d.durumDegisim);
  assert.notEqual(d.durumDegisim, eski);
});

test('durum AYNI kalirken damga tazelenmez (blokaj sebebi duzenleme)', () => {
  const eski = '2026-01-01T00:00:00.000Z';
  const kayit = {
    durum: 'blokajda',
    durumDegisim: eski,
    blokaj: { sebep: 'Ilk sebep', baslangic: '2026-01-01', riskId: null },
  };

  // Yalnizca sebep degisiyor; durum blokajda kaliyor.
  const d = gorevDegisimPlani(kayit, { blokaj: { sebep: 'Yeni sebep' }, durum: 'blokajda' }, araclar);

  assert.equal(d.durumDegisim, undefined, 'yas sayaci sifirlanmamali');
  assert.equal(d.blokaj.sebep, 'Yeni sebep');
  assert.equal(d.blokaj.baslangic, '2026-01-01', 'blokaj sayaci da korunmali');
});

test('durum disindaki alanlari degistirmek damgayi tazelemez', () => {
  const eski = '2026-01-01T00:00:00.000Z';
  const kayit = { durum: 'devam', durumDegisim: eski, oncelik: 'orta' };
  const d = gorevDegisimPlani(kayit, { oncelik: 'yuksek' }, araclar);
  assert.equal(d.durumDegisim, undefined);
});

test('migrasyon eksik damgayi guncellemeden geri doldurur', () => {
  const sonuc = migrasyon({
    surum: 2,
    gorevler: [
      { id: 'g1', kod: 'GEN-1', baslik: 'Eski', durum: 'devam',
        olusturma: '2026-01-01T00:00:00.000Z', guncelleme: '2026-03-05T00:00:00.000Z' },
    ],
  });
  // Tam dogru degil ama hata yonu guvenli: gorevi oldugundan GENC gosterir.
  assert.equal(sonuc.gorevler[0].durumDegisim, '2026-03-05T00:00:00.000Z');
});

test('migrasyon var olan damgayi ezmez', () => {
  const damga = '2026-02-02T00:00:00.000Z';
  const sonuc = migrasyon({
    surum: 2,
    gorevler: [{ id: 'g1', kod: 'GEN-1', baslik: 'x', durum: 'devam', durumDegisim: damga,
                 guncelleme: '2026-03-05T00:00:00.000Z' }],
  });
  assert.equal(sonuc.gorevler[0].durumDegisim, damga);
});
