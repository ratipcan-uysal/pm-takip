// Buyuk veride yazma maliyeti olcumu.
//
// Depo her degisiklikte TUM veri dosyasini yeniden serilestirip yaziyor.
// Kucuk veride sorun degil; amac, buyudukce ne olacagini olcup varsayimla
// degil olcumle karar vermek. Esik asilirsa yazma yoluna toplu/gecikmeli
// yazma eklenmeli.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import * as depo from '../src/depo.mjs';
import * as aktivite from '../src/aktivite.mjs';

// Not editoru saniyede bir kayit gonderiyor; tek yazmanin bunun cok altinda
// kalmasi gerekiyor ki yazarken takilma hissedilmesin.
const YAZMA_ESIGI_MS = 120;

function geciciKlasor() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pm-yuk-'));
}

function buyukVeriKur(klasor, { gorevSayisi = 1000, notSayisi = 300 } = {}) {
  depo.baslat(klasor);

  const proje = depo.ekle('projeler', { ad: 'Yuk testi', kod: 'YUK' });
  const uzunMetin = 'Toplantı notu satırı. '.repeat(60); // ~1.2 KB

  for (let i = 0; i < gorevSayisi; i++) {
    depo.ekle('gorevler', {
      baslik: `Gorev ${i} — makul uzunlukta bir baslik metni`,
      aciklama: 'Aciklama alani da bos degil, gercekci olsun diye biraz metin.',
      projeId: proje.id,
      durum: i % 4 === 0 ? 'bitti' : 'yapilacak',
      sonTarih: '2026-08-15',
    });
  }
  for (let i = 0; i < notSayisi; i++) {
    depo.ekle('notlar', { baslik: `Not ${i}`, icerik: uzunMetin, projeId: proje.id });
  }
  return proje;
}

test('1000 gorev + 300 notta tek yazma esigin altinda kaliyor', () => {
  const klasor = geciciKlasor();
  buyukVeriKur(klasor);

  const gorev = depo.listele('gorevler')[500];

  // Isinma (ilk yazmada yedek alma da devreye girer)
  depo.guncelle('gorevler', gorev.id, { baslik: 'isinma' });

  const olcumler = [];
  for (let i = 0; i < 10; i++) {
    const bas = process.hrtime.bigint();
    depo.guncelle('gorevler', gorev.id, { baslik: `olcum ${i}` });
    olcumler.push(Number(process.hrtime.bigint() - bas) / 1e6);
  }

  olcumler.sort((a, b) => a - b);
  const ortanca = olcumler[Math.floor(olcumler.length / 2)];
  const dosyaBoyutuKB = Math.round(fs.statSync(depo.veriYolu()).size / 1024);

  console.log(
    `      [olcum] veri ${dosyaBoyutuKB} KB, yazma ortanca ${ortanca.toFixed(1)} ms ` +
      `(en yavas ${olcumler[olcumler.length - 1].toFixed(1)} ms)`
  );

  assert.ok(
    ortanca < YAZMA_ESIGI_MS,
    `yazma ${ortanca.toFixed(1)} ms surdu, esik ${YAZMA_ESIGI_MS} ms — ` +
      'yazma yoluna toplu/gecikmeli yazma eklenmeli'
  );

  fs.rmSync(klasor, { recursive: true, force: true });
});

test('aktivite gunlugu eski satirlari kirpiyor, yenileri koruyor', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);

  const eskiGun = new Date(Date.now() - 400 * 86400000).toISOString();
  const yeniGun = new Date().toISOString();
  const dosya = path.join(klasor, 'aktivite.jsonl');

  const satirlar = [];
  for (let i = 0; i < 500; i++) satirlar.push(JSON.stringify({ ts: eskiGun, varlik: 'gorevler', id: `e${i}`, alan: 'durum' }));
  for (let i = 0; i < 50; i++) satirlar.push(JSON.stringify({ ts: yeniGun, varlik: 'gorevler', id: `y${i}`, alan: 'durum' }));
  satirlar.push('bu satir bozuk');
  fs.writeFileSync(dosya, satirlar.join('\n') + '\n');

  const sonuc = aktivite.kirp(180);

  assert.equal(sonuc.atilan, 501, 'eski satirlar ve bozuk satir atilmali');
  assert.equal(aktivite.oku().length, 50, 'yeni satirlar korunmali');

  fs.rmSync(klasor, { recursive: true, force: true });
});

test('kirpilacak bir sey yoksa dosyaya dokunulmaz', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  depo.ekle('gorevler', { baslik: 'tek kayit' });

  const dosya = path.join(klasor, 'aktivite.jsonl');
  const oncekiIcerik = fs.readFileSync(dosya, 'utf8');

  assert.equal(aktivite.kirp(180).atilan, 0);
  assert.equal(fs.readFileSync(dosya, 'utf8'), oncekiIcerik);

  fs.rmSync(klasor, { recursive: true, force: true });
});

test('300 gorevlik toplu guncelleme tek yazmada kaliyor', () => {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-toplu-yuk-'));
  depo.baslat(klasor);

  const idler = [];
  for (let i = 0; i < 300; i++) idler.push(depo.ekle('gorevler', { baslik: `Is ${i}` }).id);

  const bas = performance.now();
  depo.topluGuncelle(
    'gorevler',
    idler.map((id) => ({ id, degisiklikler: { oncelik: 'yuksek' } }))
  );
  const sure = performance.now() - bas;

  console.log(`      [olcum] 300 gorev toplu guncelleme ${sure.toFixed(1)} ms`);
  // Tek yazma oldugu icin tekil guncellemenin esigi burada da gecerli olmali.
  assert.ok(sure < YAZMA_ESIGI_MS, `toplu guncelleme ${sure.toFixed(1)} ms, esik ${YAZMA_ESIGI_MS} ms`);
});
