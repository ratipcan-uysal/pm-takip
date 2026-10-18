// "Bekleme" (birinden cevap bekleme) ve kontrol listesi alanlarinin
// dogrulama ve normallestirme kurallari.
//
// Buradaki en onemli test `baslangic`in korunmasi: blokaj.baslangic'te tam
// olarak bu hata bir kez yasandi (sebep duzenlenince gun sayaci sifirlaniyordu)
// ve orada istemcinin damgayi geri gondermesine guvenilmisti.

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KOK = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

let sunucu;
let taban;
let veriKlasoru;

function sunucuyuBaslat() {
  return new Promise((cozumle, reddet) => {
    veriKlasoru = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-bekleme-'));
    sunucu = spawn(process.execPath, [path.join(KOK, 'server.mjs'), '--tarayici-acma'], {
      env: { ...process.env, PM_DATA: veriKlasoru, PM_PORT: '4402' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let cikti = '';
    const zamanAsimi = setTimeout(() => reddet(new Error(`sunucu baslamadi:\n${cikti}`)), 10000);
    sunucu.stdout.on('data', (parca) => {
      cikti += parca;
      const eslesme = cikti.match(/Adres\s*:\s*(http:\/\/127\.0\.0\.1:\d+)/);
      if (eslesme) {
        clearTimeout(zamanAsimi);
        cozumle(eslesme[1]);
      }
    });
    sunucu.stderr.on('data', (parca) => (cikti += parca));
    sunucu.on('error', reddet);
  });
}

async function istek(yol, secenekler = {}) {
  const yanit = await fetch(taban + yol, {
    headers: { 'Content-Type': 'application/json' },
    ...secenekler,
    body: secenekler.govde === undefined ? undefined : JSON.stringify(secenekler.govde),
  });
  const metin = await yanit.text();
  let govde = null;
  try {
    govde = metin ? JSON.parse(metin) : null;
  } catch {
    govde = metin;
  }
  return { kod: yanit.status, govde };
}

const yarat = (yol, govde) => istek(yol, { method: 'POST', govde });
const yamala = (yol, govde) => istek(yol, { method: 'PATCH', govde });

before(async () => {
  taban = await sunucuyuBaslat();
});

after(() => {
  sunucu?.kill('SIGTERM');
  if (veriKlasoru) fs.rmSync(veriKlasoru, { recursive: true, force: true });
});

async function gorevYarat(uzat = {}) {
  const { govde } = await yarat('/api/gorevler', { baslik: 'Test görevi', ...uzat });
  return govde;
}

// --- Bekleme ---------------------------------------------------------------

test('bekleme kaydi baslangic damgasini kendiliginden aliyor', async () => {
  const g = await gorevYarat({ bekleme: { kim: 'Hukuk', konu: 'Sözleşme onayı' } });
  assert.match(g.bekleme.baslangic, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(g.bekleme.kim, 'Hukuk');
  assert.equal(g.bekleme.hatirlat, null);
});

test('bekleme duzenlenirken baslangic KORUNUYOR (gun sayaci sifirlanmiyor)', async () => {
  const g = await gorevYarat({
    bekleme: { kim: 'Hukuk', konu: 'ilk', baslangic: '2026-07-01' },
  });
  assert.equal(g.bekleme.baslangic, '2026-07-01');

  // Istemci baslangic GONDERMEDEN yalnizca konuyu duzeltiyor.
  const { govde } = await yamala(`/api/gorevler/${g.id}`, {
    bekleme: { kim: 'Hukuk', konu: 'düzeltilmiş konu' },
  });
  assert.equal(govde.bekleme.baslangic, '2026-07-01', 'baslangic damgasi tazelenmemeli');
  assert.equal(govde.bekleme.konu, 'düzeltilmiş konu');
});

test('hatirlatma temizlenebiliyor -- baslangic gibi kayda dusmuyor', async () => {
  const g = await gorevYarat({ bekleme: { kim: 'Ali', hatirlat: '2026-08-20' } });
  assert.equal(g.bekleme.hatirlat, '2026-08-20');

  const { govde } = await yamala(`/api/gorevler/${g.id}`, { bekleme: { kim: 'Ali' } });
  assert.equal(govde.bekleme.hatirlat, null, 'hatirlatma kullanici verisi, kaldirilabilmeli');
});

test('bekleme null yazilarak kapatilabiliyor', async () => {
  const g = await gorevYarat({ bekleme: { kim: 'Ali', konu: 'x' } });
  const { govde } = await yamala(`/api/gorevler/${g.id}`, { bekleme: null });
  assert.equal(govde.bekleme, null);
});

test('bekleme durumu DEGISTIRMIYOR -- blokajdan farki bu', async () => {
  const g = await gorevYarat({ durum: 'devam', bekleme: { kim: 'Ali', konu: 'x' } });
  assert.equal(g.durum, 'devam', 'bekleme gorevi blokaja cekmemeli');
  assert.equal(g.blokaj, null);
});

test('gecersiz bekleme reddediliyor', async () => {
  const g = await gorevYarat();

  const dizi = await yamala(`/api/gorevler/${g.id}`, { bekleme: [1, 2] });
  assert.equal(dizi.kod, 400);

  const bozukTarih = await yamala(`/api/gorevler/${g.id}`, {
    bekleme: { kim: 'Ali', hatirlat: 'yarın' },
  });
  assert.equal(bozukTarih.kod, 400);
  assert.match(bozukTarih.govde.hata, /Hatirlatma tarihi/);

  const uzunKim = await yamala(`/api/gorevler/${g.id}`, { bekleme: { kim: 'a'.repeat(200) } });
  assert.equal(uzunKim.kod, 400);
});

// --- Kontrol listesi -------------------------------------------------------

test('alt gorevlere sunucuda kimlik uretiliyor ve bitti normallesiyor', async () => {
  const g = await gorevYarat({
    altGorevler: [{ metin: 'Taslak' }, { metin: 'Gönder', bitti: true }],
  });
  assert.equal(g.altGorevler.length, 2);
  assert.ok(g.altGorevler[0].id, 'kimlik sunucuda uretilmeli');
  assert.notEqual(g.altGorevler[0].id, g.altGorevler[1].id);
  assert.equal(g.altGorevler[0].bitti, false, 'eksik "bitti" false olmali');
  assert.equal(g.altGorevler[1].bitti, true);
});

test('var olan alt gorev kimlikleri guncellemede korunuyor', async () => {
  const g = await gorevYarat({ altGorevler: [{ metin: 'Adım 1' }, { metin: 'Adım 2' }] });
  const idler = g.altGorevler.map((m) => m.id);

  const { govde } = await yamala(`/api/gorevler/${g.id}`, {
    altGorevler: [
      { ...g.altGorevler[0], bitti: true },
      g.altGorevler[1],
      { metin: 'Sonradan eklenen' },
    ],
  });
  assert.deepEqual(govde.altGorevler.slice(0, 2).map((m) => m.id), idler);
  assert.equal(govde.altGorevler[0].bitti, true);
  assert.ok(govde.altGorevler[2].id);
});

test('tum maddeler bitse bile gorev KENDILIGINDEN kapanmiyor', async () => {
  const g = await gorevYarat({
    durum: 'devam',
    altGorevler: [{ metin: 'a', bitti: true }, { metin: 'b' }],
  });
  const { govde } = await yamala(`/api/gorevler/${g.id}`, {
    altGorevler: g.altGorevler.map((m) => ({ ...m, bitti: true })),
  });
  // Sessiz durum degisiklikleri bu projede bir kez yikici sonuc verdi
  // (tablodan "bitti" secmek tekrarli gorevi oldururdu). Karar kullanicinin.
  assert.equal(govde.durum, 'devam');
  assert.equal(govde.bitis, null);
});

test('gecersiz kontrol listesi reddediliyor', async () => {
  const g = await gorevYarat();

  const diziDegil = await yamala(`/api/gorevler/${g.id}`, { altGorevler: 'a,b' });
  assert.equal(diziDegil.kod, 400);

  const bosMetin = await yamala(`/api/gorevler/${g.id}`, { altGorevler: [{ metin: '   ' }] });
  assert.equal(bosMetin.kod, 400);

  const bozukBitti = await yamala(`/api/gorevler/${g.id}`, {
    altGorevler: [{ metin: 'x', bitti: 'evet' }],
  });
  assert.equal(bozukBitti.kod, 400);

  const cokFazla = await yamala(`/api/gorevler/${g.id}`, {
    altGorevler: Array.from({ length: 101 }, (_, i) => ({ metin: `madde ${i}` })),
  });
  assert.equal(cokFazla.kod, 400);
});

test('reddedilen istek kaydi hic degistirmiyor', async () => {
  const g = await gorevYarat({ baslik: 'Dokunulmasın', altGorevler: [{ metin: 'tek madde' }] });
  await yamala(`/api/gorevler/${g.id}`, {
    baslik: 'Değişti',
    altGorevler: [{ metin: '' }],
  });
  const { govde } = await istek(`/api/gorevler/${g.id}`);
  assert.equal(govde.baslik, 'Dokunulmasın');
  assert.equal(govde.altGorevler.length, 1);
});

// --- Aktivite gunlugu politikasi -------------------------------------------

test('bekleme gunluge dusuyor, kontrol listesi DUSMUYOR', async () => {
  const g = await gorevYarat({ baslik: 'Günlük testi' });
  await yamala(`/api/gorevler/${g.id}`, { bekleme: { kim: 'Ayşe', konu: 'onay' } });
  await yamala(`/api/gorevler/${g.id}`, { altGorevler: [{ metin: 'adım' }] });

  const { govde } = await istek(`/api/aktivite?id=${g.id}`);
  const alanlar = govde.map((k) => k.alan);
  assert.ok(alanlar.includes('bekleme'), 'bekleme anlamli bir olay, gunluge girmeli');
  assert.ok(
    !alanlar.includes('altGorevler'),
    'kutu isaretlemek yuksek frekansli, gunlugu sisirmemeli'
  );
});

// --- Migrasyon --------------------------------------------------------------

test('yeni alanlari tanimayan eski kayitlar guvenli varsayilan aliyor', async () => {
  const { migrasyon } = await import('../src/sema.mjs');
  const sonuc = migrasyon({
    surum: 2,
    gorevler: [{ id: 'g1', kod: 'GEN-1', baslik: 'Eski kayıt', durum: 'devam' }],
  });
  const g = sonuc.gorevler[0];
  // `bekleme: null` ve bos dizi, "veri yok" anlamina gelen dogru degerler:
  // undefined kalsalardi her yuzeyde ayri ayri korunmalari gerekirdi.
  assert.equal(g.bekleme, null);
  assert.deepEqual(g.altGorevler, []);
  assert.equal(g.baslik, 'Eski kayıt', 'mevcut degerler korunmali');
});

// --- Alan allowlist ve denetimsiz kalan alanlar ------------------------------

test('sunucunun turettigi alanlar disaridan yazilamaz', async () => {
  const g = await gorevYarat({ baslik: 'Korunan alanlar' });

  for (const alan of ['kod', 'geriAlma', 'bitis', 'sonTamamlanma', 'durumDegisim', 'kaynakId']) {
    const y = await yamala(`/api/gorevler/${g.id}`, { [alan]: 'X' });
    assert.equal(y.kod, 400, `${alan} reddedilmeliydi`);
    assert.match(y.govde.hata, new RegExp(alan));
  }

  // Kayit gercekten dokunulmamis olmali.
  const sonra = (await istek(`/api/gorevler/${g.id}`)).govde;
  assert.equal(sonra.kod, g.kod);
});

test('semada olmayan alan reddediliyor', async () => {
  const y = await yarat('/api/gorevler', { baslik: 'x', bilinmeyenAlan: 1 });
  assert.equal(y.kod, 400);
});

test('normal alanlar hala yazilabiliyor', async () => {
  // Allowlist'in fazla siki olmadiginin kontrolu: arayuzun gonderdigi her alan.
  const g = await gorevYarat({ baslik: 'Genis govde' });
  const y = await yamala(`/api/gorevler/${g.id}`, {
    baslik: 'Yeni',
    aciklama: 'a',
    durum: 'devam',
    oncelik: 'yuksek',
    projeId: null,
    notId: null,
    atananKisiId: null,
    sonTarih: '2026-09-01',
    tekrar: { tip: 'yok', haftaGunleri: [] },
    linkler: [{ etiket: 'J', url: 'https://ornek.test/a' }],
    blokaj: null,
    bekleme: null,
    altGorevler: [{ metin: 'adım' }],
    arsiv: false,
    jiraAnahtari: 'PAY-1',
    sira: 5,
  });
  assert.equal(y.kod, 200, JSON.stringify(y.govde));
});

test('javascript: baglantilari reddediliyor', async () => {
  const g = await gorevYarat({ baslik: 'Link denetimi' });
  for (const url of ['javascript:alert(1)', 'data:text/html,<script>', 'vbscript:x']) {
    const y = await yamala(`/api/gorevler/${g.id}`, { linkler: [{ etiket: 'k', url }] });
    assert.equal(y.kod, 400, `${url} reddedilmeliydi`);
  }
  const iyi = await yamala(`/api/gorevler/${g.id}`, {
    linkler: [{ etiket: 'k', url: 'https://ornek.test' }],
  });
  assert.equal(iyi.kod, 200);
});

test('not icerigi ve etiketleri sinirlaniyor', async () => {
  const uzun = await yarat('/api/notlar', { baslik: 'x', icerik: 'a'.repeat(200001) });
  assert.equal(uzun.kod, 400);

  const sayiIcerik = await yarat('/api/notlar', { baslik: 'x', icerik: 42 });
  assert.equal(sayiIcerik.kod, 400);

  const cokEtiket = await yarat('/api/notlar', {
    baslik: 'x',
    etiketler: Array.from({ length: 51 }, (_, i) => `e${i}`),
  });
  assert.equal(cokEtiket.kod, 400);

  assert.equal((await yarat('/api/notlar', { baslik: 'x', pinli: 'evet' })).kod, 400);
  assert.equal((await yarat('/api/notlar', { baslik: 'x', icerik: 'kısa' })).kod, 201);
});

test('__proto__ kaydin prototipini bozmuyor', async () => {
  const g = await gorevYarat({ baslik: 'Prototip' });

  // Govde HAM dize olarak gonderiliyor: `{ __proto__: ... }` nesne
  // degismezinde prototip atamasi demek ve JSON.stringify'a hic girmiyor --
  // yani nesne uzerinden bu senaryo test EDILEMEZ.
  const yanit = await fetch(`${taban}/api/gorevler/${g.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: '{"__proto__": {"kotu": 1}}',
  });

  assert.equal(yanit.status, 400, 'allowlist __proto__ anahtarini reddetmeli');
  assert.equal({}.kotu, undefined, 'Object.prototype kirlenmemeli');
  assert.equal(Object.getPrototypeOf((await istek(`/api/gorevler/${g.id}`)).govde), Object.prototype);
});
