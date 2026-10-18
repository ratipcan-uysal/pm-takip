import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { veriYeriCoz, tasi, hazirla, KLASOR_ADI } from '../src/veriYeri.mjs';

const gecici = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pm-yer-'));

/** Ev + proje kokunden olusan izole bir dunya kurar. */
function dunyaKur() {
  const kok = gecici();
  const ev = gecici();
  return { kok, ev, eski: path.join(kok, 'data'), yeni: path.join(ev, KLASOR_ADI) };
}

function veriYaz(klasor, veri = {}) {
  fs.mkdirSync(klasor, { recursive: true });
  fs.writeFileSync(
    path.join(klasor, 'veriler.json'),
    JSON.stringify({ surum: 1, sayaclar: {}, gorevler: [], projeler: [], notlar: [], ...veri })
  );
}

// --- Karar mantigi ---------------------------------------------------------

test('temiz kurulumda ana dizindeki klasor secilir, tasima yok', () => {
  const { kok, ev, yeni } = dunyaKur();
  const karar = veriYeriCoz({ ev, kok });

  assert.equal(karar.klasor, yeni);
  assert.equal(karar.tasinacak, false);
  assert.equal(karar.sebep, 'temiz-kurulum');
});

test('PM_DATA verilmisse tasima mantigi hic calismaz', () => {
  const { kok, ev, eski } = dunyaKur();
  veriYaz(eski, { gorevler: [{ id: 'g1' }] });

  const karar = veriYeriCoz({ ev, kok, env: { PM_DATA: '/tmp/deneme-kopyasi' } });
  assert.equal(karar.klasor, '/tmp/deneme-kopyasi');
  assert.equal(karar.tasinacak, false);
  assert.equal(karar.sebep, 'PM_DATA');
});

test('yalnizca eski klasor doluysa tasima gerekli isaretlenir', () => {
  const { kok, ev, eski, yeni } = dunyaKur();
  veriYaz(eski, { gorevler: [{ id: 'g1' }] });

  const karar = veriYeriCoz({ ev, kok });
  assert.equal(karar.tasinacak, true);
  assert.equal(karar.kaynak, eski);
  assert.equal(karar.klasor, yeni);
});

test('yalnizca yeni klasor doluysa oldugu gibi kullanilir', () => {
  const { kok, ev, yeni } = dunyaKur();
  veriYaz(yeni, { gorevler: [{ id: 'g1' }] });

  const karar = veriYeriCoz({ ev, kok });
  assert.equal(karar.tasinacak, false);
  assert.equal(karar.sebep, 'yeni-yerde-veri-var');
});

test('ikisi de doluysa yeni kullanilir ve ASLA birlestirilmez', () => {
  const { kok, ev, eski, yeni } = dunyaKur();
  veriYaz(eski, { gorevler: [{ id: 'eski1' }, { id: 'eski2' }] });
  veriYaz(yeni, { gorevler: [{ id: 'yeni1' }] });

  const karar = veriYeriCoz({ ev, kok });
  assert.equal(karar.klasor, yeni);
  assert.equal(karar.tasinacak, false);
  assert.equal(karar.sebep, 'iki-klasorde-de-veri-var');

  // Eski dosya oldugu gibi durmali
  const eskiVeri = JSON.parse(fs.readFileSync(path.join(eski, 'veriler.json'), 'utf8'));
  assert.equal(eskiVeri.gorevler.length, 2);
});

test('bos veriler.json dolu sayilmaz', () => {
  const { kok, ev, eski } = dunyaKur();
  fs.mkdirSync(eski, { recursive: true });
  fs.writeFileSync(path.join(eski, 'veriler.json'), '');

  assert.equal(veriYeriCoz({ ev, kok }).tasinacak, false);
});

test('ana dizin yazilamiyorsa eski klasorde devam edilir', () => {
  const { kok, eski } = dunyaKur();
  // Var olmayan, olusturulamayacak bir yol
  const ev = '/olmayan-kok-dizin-pm-takip';

  const karar = veriYeriCoz({ ev, kok });
  assert.equal(karar.klasor, eski);
  assert.equal(karar.sebep, 'ana-dizin-yazilamiyor');
});

// --- Tasima ----------------------------------------------------------------

test('tasima kopyalar, kaynagi silmez, yeniden adlandirir', () => {
  const { ev, eski, yeni } = dunyaKur();
  veriYaz(eski, { gorevler: [{ id: 'g1' }, { id: 'g2' }], projeler: [{ id: 'p1' }] });
  fs.writeFileSync(path.join(eski, 'aktivite.jsonl'), '{"ts":"2026-08-01"}\n');
  fs.mkdirSync(path.join(eski, 'yedek'), { recursive: true });
  fs.writeFileSync(path.join(eski, 'yedek', 'veriler-eski.json'), '{}');

  const sonuc = tasi({ ev, kaynak: eski, hedef: yeni });

  assert.equal(sonuc.basarili, true);
  assert.equal(fs.existsSync(eski), false, 'kaynak yeniden adlandirilmis olmali');
  assert.ok(sonuc.eskiAd && fs.existsSync(sonuc.eskiAd), 'kaynak silinmemeli, durmali');
  assert.ok(fs.existsSync(path.join(sonuc.eskiAd, 'OKU-BENI.txt')));

  const tasinan = JSON.parse(fs.readFileSync(path.join(yeni, 'veriler.json'), 'utf8'));
  assert.equal(tasinan.gorevler.length, 2);
  assert.ok(fs.existsSync(path.join(yeni, 'aktivite.jsonl')), 'aktivite gunlugu de tasinmali');
  assert.ok(fs.existsSync(path.join(yeni, 'yedek', 'veriler-eski.json')), 'yedekler de tasinmali');
});

test('gecici ve bozuk dosyalar ile kilit tasinmaz', () => {
  const { ev, eski, yeni } = dunyaKur();
  veriYaz(eski, { gorevler: [] });
  fs.writeFileSync(path.join(eski, 'veriler.json.tmp'), 'yarim');
  fs.writeFileSync(path.join(eski, 'veriler.bozuk-123.json'), '{');
  fs.writeFileSync(path.join(eski, 'kilit.json'), '{"pid":1}');

  tasi({ ev, kaynak: eski, hedef: yeni });

  assert.equal(fs.existsSync(path.join(yeni, 'veriler.json.tmp')), false);
  assert.equal(fs.existsSync(path.join(yeni, 'veriler.bozuk-123.json')), false);
  assert.equal(fs.existsSync(path.join(yeni, 'kilit.json')), false, 'kilit tasinmamali');
});

test('bozuk kaynak JSON tasimayi iptal eder, hedefi kirletmez', () => {
  const { ev, eski, yeni } = dunyaKur();
  fs.mkdirSync(eski, { recursive: true });
  fs.writeFileSync(path.join(eski, 'veriler.json'), '{ bu gecerli json degil');

  const sonuc = tasi({ ev, kaynak: eski, hedef: yeni });

  assert.equal(sonuc.basarili, false);
  assert.equal(fs.existsSync(yeni), false, 'basarisiz tasima hedef birakmamali');
  assert.ok(fs.existsSync(path.join(eski, 'veriler.json')), 'kaynak dokunulmadan kalmali');
});

test('onceki yarim tasimadan kalan artik klasorler temizlenir', () => {
  const { ev, eski, yeni } = dunyaKur();
  const artik = path.join(ev, `${KLASOR_ADI}.tasiniyor-99999`);
  fs.mkdirSync(artik, { recursive: true });
  fs.writeFileSync(path.join(artik, 'cop.json'), '{}');
  veriYaz(eski, { gorevler: [{ id: 'g1' }] });

  tasi({ ev, kaynak: eski, hedef: yeni });

  assert.equal(fs.existsSync(artik), false);
  assert.equal(
    fs.readdirSync(ev).filter((a) => a.includes('.tasiniyor-')).length,
    0,
    'gecici klasor birakilmamali'
  );
});

// --- Uctan uca -------------------------------------------------------------

test('hazirla: eski yerlesimden tasiyip yeni klasoru dondurur', () => {
  const { kok, ev, eski, yeni } = dunyaKur();
  veriYaz(eski, { gorevler: [{ id: 'g1' }] });

  const klasor = hazirla({ ev, kok });

  assert.equal(klasor, yeni);
  assert.ok(fs.existsSync(path.join(yeni, '.tasima.json')), 'bildirim bayragi yazilmali');
});

test('hazirla: temiz kurulumda bayrak yazmaz', () => {
  const { kok, ev, yeni } = dunyaKur();
  assert.equal(hazirla({ ev, kok }), yeni);
  assert.equal(fs.existsSync(path.join(yeni, '.tasima.json')), false);
});

test('hazirla: PM_DATA verilmisse o klasoru dondurur', () => {
  const { kok, ev, eski } = dunyaKur();
  veriYaz(eski, { gorevler: [{ id: 'g1' }] });
  const hedef = gecici();

  assert.equal(hazirla({ ev, kok, env: { PM_DATA: hedef } }), hedef);
  assert.ok(fs.existsSync(path.join(eski, 'veriler.json')), 'eski klasore dokunulmamali');
});
