// Toplu guncelleme: tek dosya yazmasi, tam aktivite gunlugu, hepsi-ya-da-hic.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import * as depo from '../src/depo.mjs';
import * as aktivite from '../src/aktivite.mjs';

const geciciKlasor = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pm-toplu-'));

test('topluGuncelle 200 kayit icin TEK yazma yapar', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);

  const idler = [];
  for (let i = 0; i < 200; i++) idler.push(depo.ekle('gorevler', { baslik: `Is ${i}` }).id);

  // fsyncSync yazma yolunda tam bir kez cagriliyor (depo.yaz). Sayarak
  // olcmek zamanlamaya bagli olmaktan iyi.
  const sayac = mock.method(fs, 'fsyncSync');
  try {
    const sonuc = depo.topluGuncelle(
      'gorevler',
      idler.map((id) => ({ id, degisiklikler: { oncelik: 'yuksek', durum: 'devam' } }))
    );
    assert.equal(sayac.mock.callCount(), 1, '200 kayit icin tek yazma bekleniyor');
    assert.equal(sonuc.kayitlar.length, 200);
    assert.deepEqual(sonuc.bulunamayan, []);
  } finally {
    sayac.mock.restore();
  }

  assert.equal(depo.getir('gorevler', idler[0]).oncelik, 'yuksek');
  assert.equal(depo.getir('gorevler', idler[199]).durum, 'devam');
});

test('gunluk satirlari tam ve ayni ts damgasiyla dusuyor', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  const a = depo.ekle('gorevler', { baslik: 'A' });
  const b = depo.ekle('gorevler', { baslik: 'B' });

  const oncekiSayi = aktivite.oku({ varlik: 'gorevler' }).length;
  depo.topluGuncelle('gorevler', [
    { id: a.id, degisiklikler: { oncelik: 'yuksek', durum: 'devam' } },
    { id: b.id, degisiklikler: { oncelik: 'yuksek', durum: 'devam' } },
  ]);

  const yeniler = aktivite.oku({ varlik: 'gorevler' }).slice(oncekiSayi);
  // Iki kayit x iki izlenen alan = dort satir.
  assert.equal(yeniler.length, 4);
  assert.equal(new Set(yeniler.map((k) => k.ts)).size, 1, 'hepsi ayni ts almali');
});

test('ek gunluk satirlari (ornegin _tamamla) ayni yazmaya biniyor', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  const g = depo.ekle('gorevler', { baslik: 'Tekrarli' });

  const oncekiSayi = aktivite.oku({ varlik: 'gorevler' }).length;
  depo.topluGuncelle('gorevler', [
    {
      id: g.id,
      degisiklikler: { sonTarih: '2026-09-01' },
      gunluk: [{ varlik: 'gorevler', id: g.id, etiket: g.kod, alan: '_tamamla' }],
    },
  ]);

  const yeniler = aktivite.oku({ varlik: 'gorevler' }).slice(oncekiSayi);
  assert.ok(yeniler.some((k) => k.alan === '_tamamla'));
  assert.ok(yeniler.some((k) => k.alan === 'sonTarih'));
});

test('bulunamayan id islemi durdurmaz, raporlanir', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  const g = depo.ekle('gorevler', { baslik: 'Var olan' });

  const sonuc = depo.topluGuncelle('gorevler', [
    { id: g.id, degisiklikler: { oncelik: 'dusuk' } },
    { id: 'yok-boyle-bir-id', degisiklikler: { oncelik: 'dusuk' } },
  ]);

  assert.equal(sonuc.kayitlar.length, 1);
  assert.deepEqual(sonuc.bulunamayan, ['yok-boyle-bir-id']);
});

test('guncelle davranisi degismedi (kaydiUygula ayrimindan sonra)', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  const g = depo.ekle('gorevler', { baslik: 'Tekil' });

  const once = depo.getir('gorevler', g.id).guncelleme;
  const sonuc = depo.guncelle('gorevler', g.id, { baslik: 'Yeni ad' });

  assert.equal(sonuc.baslik, 'Yeni ad');
  assert.ok(sonuc.guncelleme >= once, 'guncelleme damgasi yenilenmeli');
  assert.equal(depo.guncelle('gorevler', 'yok', { baslik: 'x' }), null);
});
