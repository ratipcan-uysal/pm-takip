// Acilistaki otomatik arsivleme.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import * as depo from '../src/depo.mjs';
import { bitmisleriArsivle, BITMIS_ARSIV_SAATI } from '../src/bakim.mjs';

const geciciKlasor = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pm-bakim-'));
const saatOnce = (n) => new Date(Date.now() - n * 3600_000).toISOString();

test('168 saatten eski bitmis gorev arsivlenir', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);

  const eski = depo.ekle('gorevler', { baslik: 'Eski', durum: 'bitti', bitis: saatOnce(200) });
  const yeni = depo.ekle('gorevler', { baslik: 'Yeni', durum: 'bitti', bitis: saatOnce(10) });
  const acik = depo.ekle('gorevler', { baslik: 'Acik', durum: 'devam' });

  assert.equal(bitmisleriArsivle(), 1);
  assert.equal(depo.getir('gorevler', eski.id).arsiv, true);
  assert.equal(depo.getir('gorevler', yeni.id).arsiv, false, '10 saatlik gorev durmali');
  assert.equal(depo.getir('gorevler', acik.id).arsiv, false, 'acik gorev hic etkilenmemeli');
});

test('sinirin tam ustu arsivlenir, altinda kalan durur', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  const tam = depo.ekle('gorevler', {
    baslik: 'Tam sinirda', durum: 'bitti', bitis: saatOnce(BITMIS_ARSIV_SAATI + 1),
  });
  const bir = depo.ekle('gorevler', {
    baslik: 'Bir saat once', durum: 'bitti', bitis: saatOnce(BITMIS_ARSIV_SAATI - 1),
  });

  bitmisleriArsivle();
  assert.equal(depo.getir('gorevler', tam.id).arsiv, true);
  assert.equal(depo.getir('gorevler', bir.id).arsiv, false);
});

test('bitis damgasi yoksa son tamamlanmaya, o da yoksa guncellemeye duser', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);

  // Disaridan aktarilmis kayit: bitis yok ama sonTamamlanma var.
  const aktarilan = depo.ekle('gorevler', {
    baslik: 'Aktarilan', durum: 'bitti', bitis: null, sonTamamlanma: saatOnce(300),
  });
  assert.equal(bitmisleriArsivle(), 1);
  assert.equal(depo.getir('gorevler', aktarilan.id).arsiv, true);
});

test('tekrarli gorev asla otomatik arsivlenmez', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  // Tekrarli gorev "bitti"ye hic gecmiyor; otelenip yapilacak olarak kaliyor.
  const tekrarli = depo.ekle('gorevler', {
    baslik: 'Haftalik',
    durum: 'yapilacak',
    tekrar: { tip: 'haftalik', haftaGunleri: [1] },
    sonTamamlanma: saatOnce(400),
  });

  assert.equal(bitmisleriArsivle(), 0);
  assert.equal(depo.getir('gorevler', tekrarli.id).arsiv, false);
});

test('zaten arsivlenmis gorev tekrar islenmez', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  depo.ekle('gorevler', { baslik: 'Zaten arsiv', durum: 'bitti', bitis: saatOnce(300), arsiv: true });
  assert.equal(bitmisleriArsivle(), 0);
});

test('arsivlenecek bir sey yoksa yazma yapilmaz', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  depo.ekle('gorevler', { baslik: 'Acik is' });
  const once = fs.statSync(path.join(klasor, 'veriler.json')).mtimeMs;

  assert.equal(bitmisleriArsivle(), 0);
  assert.equal(fs.statSync(path.join(klasor, 'veriler.json')).mtimeMs, once, 'dosyaya dokunulmamali');
});
