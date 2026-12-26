// API katmaninin uctan uca testleri: gercek sunucuyu ayaga kaldirip gercek
// HTTP ile konusuyoruz. Buradaki kurallarin cogu (silme davranislari, ice
// aktarma, yedek) baska hicbir testte kapsanmiyor.

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KOK = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

let sunucu;
let taban;
let veriKlasoru;

/** Sunucuyu gecici veri klasoruyle baslatir, adresini stdout'tan okur. */
function sunucuyuBaslat() {
  return new Promise((cozumle, reddet) => {
    veriKlasoru = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-api-'));
    sunucu = spawn(process.execPath, [path.join(KOK, 'server.mjs'), '--tarayici-acma'], {
      env: { ...process.env, PM_DATA: veriKlasoru, PM_PORT: '4400' },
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
  return { kod: yanit.status, govde, basliklar: yanit.headers };
}

const al = (yol) => istek(yol);
const yarat = (yol, govde) => istek(yol, { method: 'POST', govde });
const yamala = (yol, govde) => istek(yol, { method: 'PATCH', govde });
const silIstek = (yol) => istek(yol, { method: 'DELETE' });

before(async () => {
  taban = await sunucuyuBaslat();
});

after(() => {
  sunucu?.kill('SIGTERM');
  if (veriKlasoru) fs.rmSync(veriKlasoru, { recursive: true, force: true });
});

// --- Temel -----------------------------------------------------------------

test('durum uc noktasi veri yolunu ve sayaclari doner', async () => {
  const { kod, govde } = await al('/api/durum');
  assert.equal(kod, 200);
  assert.equal(govde.veriKlasoru, veriKlasoru);
  assert.ok(govde.uygulamaSurumu);
  assert.equal(govde.sayilar.gorevler, 0);
});

test('bilinmeyen yol 404 doner', async () => {
  assert.equal((await al('/api/olmayan')).kod, 404);
});

test('gecersiz JSON govdesi 400 doner', async () => {
  const yanit = await fetch(taban + '/api/gorevler', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bozuk',
  });
  assert.equal(yanit.status, 400);
});

// --- Dogrulama -------------------------------------------------------------

test('gecersiz durum ve oncelik reddedilir', async () => {
  const d = await yarat('/api/gorevler', { baslik: 'x', durum: 'olmayan' });
  assert.equal(d.kod, 400);
  assert.match(d.govde.hata, /durum/i);

  const o = await yarat('/api/gorevler', { baslik: 'x', oncelik: 'cokyuksek' });
  assert.equal(o.kod, 400);
});

test('olmayan proje/kisi referansi reddedilir', async () => {
  assert.equal((await yarat('/api/gorevler', { baslik: 'x', projeId: 'yok' })).kod, 400);
  assert.equal((await yarat('/api/gorevler', { baslik: 'x', atananKisiId: 'yok' })).kod, 400);
});

test('bos proje adi reddedilir', async () => {
  assert.equal((await yarat('/api/projeler', { ad: '   ' })).kod, 400);
});

// --- Iliskisel kurallar ----------------------------------------------------

test('proje silinemez, yalnizca arsivlenir', async () => {
  const proje = (await yarat('/api/projeler', { ad: 'Silinemez', kod: 'SIL' })).govde;

  const silme = await silIstek(`/api/projeler/${proje.id}`);
  assert.equal(silme.kod, 409);
  assert.match(silme.govde.hata, /arsivlen/i);

  const arsiv = await yamala(`/api/projeler/${proje.id}`, { arsiv: true });
  assert.equal(arsiv.govde.arsiv, true);
});

test('kisi silinince gorevdeki atama bosalir, gorev kalir', async () => {
  const kisi = (await yarat('/api/kisiler', { ad: 'Gidecek Kisi' })).govde;
  const gorev = (await yarat('/api/gorevler', { baslik: 'Atanmis is', atananKisiId: kisi.id })).govde;

  await silIstek(`/api/kisiler/${kisi.id}`);

  const guncel = (await al(`/api/gorevler/${gorev.id}`)).govde;
  assert.equal(guncel.atananKisiId, null);
  assert.equal(guncel.baslik, 'Atanmis is', 'gorev silinmemeli');
});

test('not silinince bagli gorevin bagi kopar ama gorev kalir', async () => {
  const notKayit = (await yarat('/api/notlar', { baslik: 'Toplanti' })).govde;
  const gorev = (await yarat('/api/gorevler', { baslik: 'Aksiyon', notId: notKayit.id })).govde;

  await silIstek(`/api/notlar/${notKayit.id}`);

  const guncel = (await al(`/api/gorevler/${gorev.id}`)).govde;
  assert.equal(guncel.notId, null);
  assert.equal(guncel.baslik, 'Aksiyon');
});

// --- Gorev eylemleri -------------------------------------------------------

test('tamamla: tekrarsiz gorev biter ve damgalanir', async () => {
  const gorev = (await yarat('/api/gorevler', { baslik: 'Tek seferlik', durum: 'devam' })).govde;
  const sonuc = (await yarat(`/api/gorevler/${gorev.id}/tamamla`, {})).govde;

  assert.equal(sonuc.durum, 'bitti');
  assert.ok(sonuc.bitis);
  assert.ok(sonuc.sonTamamlanma);
  assert.deepEqual(sonuc.geriAlma.durum, 'devam');
});

test('tamamla: tekrarli gorev bitmez, sonraki tarihe otelenir', async () => {
  const gorev = (
    await yarat('/api/gorevler', {
      baslik: 'Haftalik',
      sonTarih: '2026-08-10',
      tekrar: { tip: 'haftalik', haftaGunleri: [1] },
    })
  ).govde;

  const sonuc = (await yarat(`/api/gorevler/${gorev.id}/tamamla`, {})).govde;
  assert.notEqual(sonuc.durum, 'bitti');
  assert.notEqual(sonuc.sonTarih, '2026-08-10', 'tarih ilerlemeli');
  assert.ok(sonuc.sonTamamlanma);
});

test('geri-al tamamlamayi geri sarar, ikinci kez calismaz', async () => {
  const gorev = (await yarat('/api/gorevler', { baslik: 'Geri alinacak', durum: 'devam' })).govde;
  await yarat(`/api/gorevler/${gorev.id}/tamamla`, {});

  const geri = (await yarat(`/api/gorevler/${gorev.id}/geri-al`, {})).govde;
  assert.equal(geri.durum, 'devam');
  assert.equal(geri.bitis, null);
  assert.equal(geri.geriAlma, null);

  const tekrar = await yarat(`/api/gorevler/${gorev.id}/geri-al`, {});
  assert.equal(tekrar.kod, 400);
});

test('PATCH ile bitti yapmak da damga birakir (pano ile ayni davranis)', async () => {
  const gorev = (await yarat('/api/gorevler', { baslik: 'Tablodan bitir' })).govde;
  const sonuc = (await yamala(`/api/gorevler/${gorev.id}`, { durum: 'bitti' })).govde;

  assert.ok(sonuc.bitis, 'PATCH yolu da bitis damgasi vermeli');
  assert.ok(sonuc.sonTamamlanma);
});

test('siralama kolonu 1000er yeniden numaralar ve durumu tasir', async () => {
  const proje = (await yarat('/api/projeler', { ad: 'Siralama', kod: 'SRL' })).govde;
  const a = (await yarat('/api/gorevler', { baslik: 'A', projeId: proje.id })).govde;
  const b = (await yarat('/api/gorevler', { baslik: 'B', projeId: proje.id })).govde;

  await yarat('/api/gorevler/siralama', {
    durum: 'devam',
    sirali: [b.id, a.id],
    tasinanId: b.id,
  });

  const hepsi = (await al('/api/gorevler')).govde;
  const bYeni = hepsi.find((g) => g.id === b.id);
  const aYeni = hepsi.find((g) => g.id === a.id);

  assert.equal(bYeni.sira, 1000);
  assert.equal(aYeni.sira, 2000);
  assert.equal(bYeni.durum, 'devam');
  assert.equal(aYeni.durum, 'devam');
});

test('siralama gecersiz durum ve bilinmeyen id reddeder', async () => {
  assert.equal((await yarat('/api/gorevler/siralama', { durum: 'yok', sirali: [] })).kod, 400);
  assert.equal(
    (await yarat('/api/gorevler/siralama', { durum: 'devam', sirali: ['olmayan-id'] })).kod,
    400
  );
});

test('blokajda kalan gorevde baslangic tarihi korunur', async () => {
  // Eskiden bu kural artik kullanilmayan `gorevler/:id/tasi` uc noktasindan
  // sinaniyordu; arayuz onu hicbir zaman cagirmiyordu. Uygulamanin gercekten
  // kullandigi yol PATCH, test de oradan gecmeli.
  const gorev = (await yarat('/api/gorevler', { baslik: 'Blokaj testi' })).govde;

  const ilk = (
    await yamala(`/api/gorevler/${gorev.id}`, {
      durum: 'blokajda',
      blokaj: { sebep: 'Ilk sebep' },
    })
  ).govde;
  const baslangic = ilk.blokaj.baslangic;
  assert.ok(baslangic, 'blokaja gecerken baslangic damgalanmali');

  const ikinci = (
    await yamala(`/api/gorevler/${gorev.id}`, {
      blokaj: { sebep: 'Yeni sebep' },
      durum: 'blokajda',
    })
  ).govde;

  assert.equal(ikinci.blokaj.baslangic, baslangic, '"kac gundur acik" sayaci sifirlanmamali');
  assert.equal(ikinci.blokaj.sebep, 'Yeni sebep');
});

// --- CSV -------------------------------------------------------------------

const JIRA_CSV = [
  'Issue key,Summary,Status,Assignee,Due date,Priority',
  'TST-1,Ilk is,In Progress,Yeni Kisi,15/Aug/26,High',
  'TST-2,Ikinci is,Waiting for QA,,2026-08-20,Low',
].join('\n');

test('csv onizleme aktarim yapmadan ozet doner', async () => {
  const oncekiSayi = (await al('/api/gorevler')).govde.length;
  const { govde } = await yarat('/api/ice-aktar/csv', { csv: JIRA_CSV });

  assert.equal(govde.onizleme, true);
  assert.equal(govde.toplam, 2);
  assert.deepEqual(govde.bilinmeyenDurumlar, ['Waiting for QA']);
  assert.deepEqual(govde.eksikKisiler, ['Yeni Kisi']);
  assert.equal((await al('/api/gorevler')).govde.length, oncekiSayi, 'onizleme kayit eklememeli');
});

test('csv onayli aktarim durum eslemesini ve kisi olusturmayi uygular', async () => {
  const sonuc = (
    await yarat('/api/ice-aktar/csv', {
      csv: JIRA_CSV,
      onayla: true,
      durumEslemesi: { 'Waiting for QA': 'blokajda' },
      kisiOlustur: true,
    })
  ).govde;

  assert.equal(sonuc.eklenen, 2);

  const gorevler = (await al('/api/gorevler')).govde;
  const ilk = gorevler.find((g) => g.jiraAnahtari === 'TST-1');
  const ikinci = gorevler.find((g) => g.jiraAnahtari === 'TST-2');

  assert.equal(ilk.durum, 'devam');
  assert.equal(ilk.sonTarih, '2026-08-15');
  assert.equal(ilk.oncelik, 'yuksek');
  assert.equal(ikinci.durum, 'blokajda');

  const kisiler = (await al('/api/kisiler')).govde;
  assert.ok(kisiler.some((k) => k.ad === 'Yeni Kisi'), 'eksik kisi olusturulmali');
});

test('ayni csv ikinci kez aktarilmaz (mukerrer korumasi)', async () => {
  const { govde } = await yarat('/api/ice-aktar/csv', { csv: JIRA_CSV });
  assert.equal(govde.eklenecek, 0);
  assert.equal(govde.atlanacak, 2);
});

test('bos csv reddedilir', async () => {
  assert.equal((await yarat('/api/ice-aktar/csv', { csv: '  ' })).kod, 400);
});

test('csv disa aktarma BOM ve indirme basligi ile doner', async () => {
  const yanit = await fetch(taban + '/api/disa-aktar/csv');
  // .text() UTF-8 cozerken bastaki BOM'u spec geregi siliyor; BOM'u
  // gormek icin ham baytlara bakmak gerekiyor.
  const baytlar = Buffer.from(await yanit.arrayBuffer());

  assert.equal(yanit.status, 200);
  assert.match(yanit.headers.get('content-type'), /text\/csv/);
  assert.match(yanit.headers.get('content-disposition'), /attachment; filename=/);
  assert.deepEqual([...baytlar.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'Excel icin BOM olmali');
  assert.match(baytlar.toString('utf8').split('\r\n')[0], /Kod,Başlık/);
});

// --- Rapor ve yedek --------------------------------------------------------

test('rapor varsayilan olarak son 7 gunu uretir', async () => {
  const { govde } = await al('/api/rapor');
  assert.ok(govde.bas < govde.bit || govde.bas === govde.bit);
  assert.match(govde.metin, /# Haftalık Statü/);
  assert.match(govde.metin, /## Blokajdakiler/);
});

test('yedek al -> degistir -> geri yukle turu veriyi geri getirir', async () => {
  const oncesi = await fetch(taban + '/api/yedek');
  const yedek = await oncesi.json();
  const oncekiSayi = yedek.gorevler.length;
  assert.match(oncesi.headers.get('content-disposition'), /pm-takip-yedek-/);

  const gorev = (await yarat('/api/gorevler', { baslik: 'Geri yuklemede kaybolacak' })).govde;
  assert.equal((await al('/api/gorevler')).govde.length, oncekiSayi + 1);

  const geri = await yarat('/api/yedek', { veri: yedek });
  assert.equal(geri.kod, 200);
  assert.equal((await al('/api/gorevler')).govde.length, oncekiSayi);
  assert.equal((await al(`/api/gorevler/${gorev.id}`)).kod, 404);
});

test('gecersiz yedek dosyasi reddedilir', async () => {
  const yanit = await yarat('/api/yedek', { veri: { bu: 'yedek degil' } });
  assert.equal(yanit.kod, 400);
});

// --- Aktivite --------------------------------------------------------------

test('aktivite gunlugu varliga gore filtrelenebilir', async () => {
  const gorev = (await yarat('/api/gorevler', { baslik: 'Gunluk testi' })).govde;
  await yamala(`/api/gorevler/${gorev.id}`, { oncelik: 'yuksek' });

  const { govde } = await al(`/api/aktivite?varlik=gorevler&id=${gorev.id}`);
  const alanlar = govde.map((k) => k.alan);

  assert.ok(alanlar.includes('_olustur'));
  assert.ok(alanlar.includes('oncelik'));
});

// --- Statik sunum ----------------------------------------------------------

test('statik dosyalar sunuluyor', async () => {
  assert.equal((await fetch(taban + '/')).status, 200);
  assert.equal((await fetch(taban + '/app.js')).status, 200);
});

/**
 * Ham HTTP istegi (fetch yolu istemci tarafinda normallestiriyor).
 *
 * Yol gezinmesi iki katmanda eleniyor ve eski test ikisini de kacirtiyordu:
 *  1) Duz `/../server.mjs` -- hem fetch hem WHATWG URL ayristiricisi bunu
 *     `/server.mjs`'e indirger, sonuc 404. Yani o test 403 dalina hic
 *     ugramadan geciyordu.
 *  2) Kodlanmis egik cizgi `/..%2fserver.mjs` -- ayristirici bunu tek bir
 *     segment sayar, decodeURIComponent'ten sonra `/../server.mjs` cikar ve
 *     asil koruma (startsWith kontrolu) devreye girer. Gercek saldiri
 *     vektoru bu, test de bunu surmeli.
 */
function hamIstek(yol) {
  return new Promise((cozumle, reddet) => {
    const { port, hostname } = new URL(taban);
    const soket = net.connect(Number(port), hostname, () => {
      soket.write(`GET ${yol} HTTP/1.1\r\nHost: ${hostname}:${port}\r\nConnection: close\r\n\r\n`);
    });
    let veri = '';
    soket.setTimeout(5000, () => {
      soket.destroy();
      reddet(new Error('zaman asimi'));
    });
    soket.on('data', (p) => (veri += p));
    soket.on('end', () => cozumle(veri));
    soket.on('error', reddet);
  });
}

test('kodlanmis yol gezinmesi 403 ile reddedilir', async () => {
  for (const yol of ['/..%2fserver.mjs', '/%2e%2e%2fserver.mjs', '/..%2f..%2f..%2fetc%2fpasswd']) {
    const durum = (await hamIstek(yol)).split('\r\n')[0];
    assert.match(durum, /403/, `${yol} engellenmeli`);
  }

  // Duz `..` ayristirici tarafindan zaten indirgeniyor: dosya yok, 404.
  assert.match((await hamIstek('/../server.mjs')).split('\r\n')[0], /404/);
});

test('bozuk yuzde kacisi 500 degil 400 doner', async () => {
  const yanit = await hamIstek('/%zz');
  assert.match(yanit.split('\r\n')[0], /400/);
});

// --- Iliskisel butunluk ----------------------------------------------------

test('gorev silinince riskin gorevId bagi kopar', async () => {
  const proje = (await yarat('/api/projeler', { ad: 'Kaskad', kod: 'KSK' })).govde;
  const gorev = (await yarat('/api/gorevler', { baslik: 'Bagli is', projeId: proje.id })).govde;
  const risk = (await yarat('/api/riskler', {
    projeId: proje.id, baslik: 'Bu ise bagli risk', gorevId: gorev.id,
  })).govde;

  assert.equal((await silIstek(`/api/gorevler/${gorev.id}`)).kod, 200);
  assert.equal((await al(`/api/riskler/${risk.id}`)).govde.gorevId, null);
});

test('risk silinince gorevin blokaj.riskId bagi kopar', async () => {
  const proje = (await yarat('/api/projeler', { ad: 'Blokaj', kod: 'BLK' })).govde;
  const risk = (await yarat('/api/riskler', {
    projeId: proje.id, tip: 'blokaj', baslik: 'QA bekliyor',
  })).govde;
  const gorev = (await yarat('/api/gorevler', {
    baslik: 'Blokajli is',
    projeId: proje.id,
    durum: 'blokajda',
    blokaj: { sebep: 'QA bekliyor', riskId: risk.id },
  })).govde;

  await silIstek(`/api/riskler/${risk.id}`);

  const sonrasi = (await al(`/api/gorevler/${gorev.id}`)).govde;
  assert.equal(sonrasi.blokaj.riskId, null);
  assert.equal(sonrasi.blokaj.sebep, 'QA bekliyor', 'sebep metni korunmali');
});

test('kopuk referansli kayit yine de duzenlenebilir', async () => {
  // Kopuk referansi yedekten geri yukleme yoluyla uretiyoruz: gercekte de
  // bu kapidan giriyor.
  const oncekiYedek = (await al('/api/yedek')).govde;

  await yarat('/api/yedek', {
    veri: {
      surum: 2,
      sayaclar: {},
      kisiler: [],
      projeler: [],
      milestonelar: [],
      riskler: [],
      notlar: [],
      gorevler: [{ id: 'kopuk1', kod: 'GEN-1', baslik: 'Kopuk', projeId: 'artik-yok' }],
    },
  });

  // Migrasyon kopuk referansi zaten temizlemis olmali.
  assert.equal((await al('/api/gorevler/kopuk1')).govde.projeId, null);

  // Ve kayit duzenlenebilir durumda (eskiden 400 "Proje bulunamadi" aliyordu).
  const { kod, govde } = await yamala('/api/gorevler/kopuk1', { baslik: 'Yeni baslik' });
  assert.equal(kod, 200);
  assert.equal(govde.baslik, 'Yeni baslik');

  await yarat('/api/yedek', { veri: oncekiYedek });
});

// --- Dogrulama dallari -----------------------------------------------------

test('risk, milestone, not ve kisi dogrulamalari calisiyor', async () => {
  const proje = (await yarat('/api/projeler', { ad: 'Dogrulama', kod: 'DGR' })).govde;

  assert.equal((await yarat('/api/riskler', { projeId: proje.id, baslik: 'x', tip: 'yok-boyle' })).kod, 400);
  assert.equal((await yarat('/api/riskler', { projeId: proje.id, baslik: 'x', siddet: 'cok' })).kod, 400);
  assert.equal((await yarat('/api/riskler', { projeId: proje.id, baslik: 'x', sahipKisiId: 'yok' })).kod, 400);
  assert.equal((await yarat('/api/milestonelar', { projeId: 'yok', ad: 'x' })).kod, 400);
  assert.equal((await yarat('/api/notlar', { baslik: 'x', tur: 'gunluk' })).kod, 400);
  assert.equal((await yarat('/api/notlar', { baslik: 'x', projeId: 'yok' })).kod, 400);
  assert.equal((await yarat('/api/kisiler', { ad: '   ' })).kod, 400);
});

test('bos dize referans null olarak saklanir', async () => {
  const { govde } = await yarat('/api/gorevler', { baslik: 'Projesiz', projeId: '' });
  assert.equal(govde.projeId, null, 'bos dize null ile ayni anlama gelmeli');
});

test('desteklenmeyen metot 405 doner', async () => {
  assert.equal((await istek('/api/gorevler', { method: 'PUT' })).kod, 405);
});

// --- Host kontrolu ---------------------------------------------------------

/** fetch Host basligini degistirtmiyor; istegi http.request ile kuruyoruz. */
function hostIle(host, yol, method = 'GET', basliklar = {}) {
  const { port, hostname } = new URL(taban);
  return new Promise((cozumle, reddet) => {
    const req = http.request(
      { hostname, port, path: yol, method, headers: { ...basliklar, Host: host } },
      (yanit) => {
        let metin = '';
        yanit.on('data', (parca) => (metin += parca));
        yanit.on('end', () => cozumle({ kod: yanit.statusCode, metin }));
      }
    );
    req.on('error', reddet);
    req.end();
  });
}

test('yabanci Host ile gelen istek veri okuyamaz (DNS rebinding)', async () => {
  const { port } = new URL(taban);
  // Rebinding'de tarayici istegi "ayni kaynak" sayar; ayirt eden tek sey Host.
  const ayniKaynak = { 'Sec-Fetch-Site': 'same-origin' };
  for (const host of [`kotu.example:${port}`, 'kotu.example', `127.0.0.1.kotu.example:${port}`, `localhost:${Number(port) + 1}`]) {
    for (const yol of ['/api/durum', '/api/gorevler', '/']) {
      const { kod, metin } = await hostIle(host, yol, 'GET', ayniKaynak);
      assert.equal(kod, 403, `${host}${yol}`);
      assert.ok(!metin.includes(veriKlasoru), 'yanit veri sizdirmamali');
    }
  }
  assert.equal((await hostIle(`kotu.example:${port}`, '/api/ornek-veri', 'POST', ayniKaynak)).kod, 403);
});

test('uygulamanin kendi adresleri Host kontrolunden gecer', async () => {
  const { port } = new URL(taban);
  for (const host of [`127.0.0.1:${port}`, `localhost:${port}`, `LOCALHOST:${port}`]) {
    assert.equal((await hostIle(host, '/api/durum')).kod, 200, host);
    assert.equal((await hostIle(host, '/')).kod, 200, host);
  }
});

// --- Origin kontrolu -------------------------------------------------------

test('baska bir sayfadan gelen yazma istegi 403 ile reddedilir', async () => {
  // Ziyaret edilen herhangi bir sitenin 127.0.0.1'e POST atip veriyi silmesi
  // senaryosu. Tarayici bu basliklari sayfanin bastiramayacagi sekilde ekler.
  const kotu = await fetch(taban + '/api/yedek', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', Origin: 'http://kotu.example' },
    body: JSON.stringify({ veri: { gorevler: [] } }),
  });
  assert.equal(kotu.status, 403);

  const capraz = await fetch(taban + '/api/gorevler', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' },
    body: JSON.stringify({ baslik: 'sizinti' }),
  });
  assert.equal(capraz.status, 403);
});

test('kendi sayfamizdan gelen yazma istegi gecer', async () => {
  const { origin } = new URL(taban);
  const yanit = await fetch(taban + '/api/gorevler', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, 'Sec-Fetch-Site': 'same-origin' },
    body: JSON.stringify({ baslik: 'Kendi sayfamdan' }),
  });
  assert.equal(yanit.status, 201);
});

test('GET istekleri Origin kontrolunden etkilenmez -- ama yalnizca OKUMA rotalari', async () => {
  const yanit = await fetch(taban + '/api/gorevler', { headers: { Origin: 'http://kotu.example' } });
  assert.equal(yanit.status, 200, 'okuma zaten CORS ile korunuyor');
});

test('durum degistiren eylemler GET ile cagrilamaz', async () => {
  // Bu muafiyet "GET okumadir" varsayimina dayaniyordu ve varsayim tutmuyordu:
  // eylem isleyicileri metoda bakmiyor, yalnizca govde okumasini atliyordu.
  // `GET /api/gorevler/arsivle` govdesiz cagrilinca gunSayisi 30'a dusup
  // 30 gunden eski butun bitmis gorevleri arsivliyordu -- yani ziyaret edilen
  // herhangi bir sayfadaki bir <img> etiketi veriyi degistirebiliyordu.
  const bitmis = (
    await yarat('/api/gorevler', { baslik: 'Arsivlenmemeli', durum: 'bitti' })
  ).govde;

  const yanit = await fetch(taban + '/api/gorevler/arsivle', {
    headers: { Origin: 'http://kotu.example' },
  });
  assert.equal(yanit.status, 405, 'GET ile arsivleme reddedilmeli');

  const sonra = (await al(`/api/gorevler/${bitmis.id}`)).govde;
  assert.equal(sonra.arsiv, false, 'hicbir yan etki olusmamali');

  // Kayda bagli eylemler de ayni sekilde.
  const gorev = (await yarat('/api/gorevler', { baslik: 'Tamamlanmamali' })).govde;
  const tamamla = await fetch(`${taban}/api/gorevler/${gorev.id}/tamamla`);
  assert.equal(tamamla.status, 405);
  assert.equal((await al(`/api/gorevler/${gorev.id}`)).govde.durum, 'yapilacak');
});

test('govdeli istekler JSON content-type istiyor', async () => {
  const { origin } = new URL(taban);
  // "Basit istek" (preflight tetiklemeyen) yalnizca text/plain, form-urlencoded
  // ve multipart gonderebiliyor. JSON sart kosmak <form> yolunu kapatiyor.
  const yanit = await fetch(taban + '/api/gorevler', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', Origin: origin },
    body: JSON.stringify({ baslik: 'Form yoluyla' }),
  });
  assert.equal(yanit.status, 415);
});

// --- Dogrulama: bicim ve sekil --------------------------------------------

test('gecersiz tarih bicimi reddedilir', async () => {
  const y = await yarat('/api/gorevler', { baslik: 'x', sonTarih: 'yarın' });
  assert.equal(y.kod, 400);
  assert.match(y.govde.hata, /Son tarih/i);

  assert.equal((await yarat('/api/gorevler', { baslik: 'x', sonTarih: '15.08.2026' })).kod, 400);
  assert.equal((await yarat('/api/gorevler', { baslik: 'x', sonTarih: '2026-08-15' })).kod, 201);
  assert.equal((await yarat('/api/gorevler', { baslik: 'x', sonTarih: '2026-08-15T09:30' })).kod, 201);
});

test('tekrar ve blokaj sekli denetleniyor', async () => {
  // Dize olarak gelen tekrar eskiden geciyordu ve gorev sessizce tekrarsiz kaliyordu.
  assert.equal((await yarat('/api/gorevler', { baslik: 'x', tekrar: 'gunluk' })).kod, 400);
  assert.equal(
    (await yarat('/api/gorevler', { baslik: 'x', tekrar: { tip: 'haftalik', haftaGunleri: ['pzt'] } })).kod,
    400
  );
  assert.equal(
    (await yarat('/api/gorevler', { baslik: 'x', tekrar: { tip: 'haftalik', haftaGunleri: [1, 4] } })).kod,
    201
  );
  assert.equal((await yarat('/api/gorevler', { baslik: 'x', blokaj: 'bekliyor' })).kod, 400);
});

test('baslik metin olmali ve bos gecilmemeli', async () => {
  assert.equal((await yarat('/api/gorevler', { baslik: { a: 1 } })).kod, 400);
  assert.equal((await yarat('/api/gorevler', { baslik: '   ' })).kod, 400);
  assert.equal((await yarat('/api/gorevler', { baslik: 'a'.repeat(600) })).kod, 400);
});

test('sira sayi olmali', async () => {
  assert.equal((await yarat('/api/gorevler', { baslik: 'x', sira: 'abc' })).kod, 400);
});

test('proje kodu benzersiz ve bicimli olmali', async () => {
  const ilk = await yarat('/api/projeler', { ad: 'Kod Testi', kod: 'KTS' });
  assert.equal(ilk.kod, 201);

  assert.equal((await yarat('/api/projeler', { ad: 'Baska', kod: 'KTS' })).kod, 400, 'cift kod');
  assert.equal((await yarat('/api/projeler', { ad: 'Baska', kod: 'kts' })).kod, 400, 'buyuk/kucuk fark etmez');
  assert.equal((await yarat('/api/projeler', { ad: 'Baska', kod: '9AB' })).kod, 400, 'rakamla baslamaz');
  assert.equal((await yarat('/api/projeler', { ad: 'Baska', kod: 'COKUZUNKODBURASI' })).kod, 400);

  // Kendi kodunu korumak bir cakisma sayilmamali.
  assert.equal((await yamala(`/api/projeler/${ilk.govde.id}`, { kod: 'KTS', ad: 'Yeni ad' })).kod, 200);
});

test('CSV ice aktarmada gecersiz durum eslemesi reddedilir', async () => {
  const csv = 'Title,Status\nBir iş,Waiting for QA\n';
  const y = await yarat('/api/ice-aktar/csv', {
    csv,
    onayla: true,
    durumEslemesi: { 'Waiting for QA': 'her neyse' },
  });
  assert.equal(y.kod, 400);
  assert.match(y.govde.hata, /gecersiz durum/i);
});

test('gorev baska projeye tasininca kodu yeni on eki alir', async () => {
  const a = (await yarat('/api/projeler', { ad: 'Tasima A', kod: 'TSA' })).govde;
  const b = (await yarat('/api/projeler', { ad: 'Tasima B', kod: 'TSB' })).govde;

  const gorev = (await yarat('/api/gorevler', { baslik: 'Tasinacak', projeId: a.id })).govde;
  assert.match(gorev.kod, /^TSA-\d+$/);

  const tasindi = (await yamala(`/api/gorevler/${gorev.id}`, { projeId: b.id })).govde;
  assert.match(tasindi.kod, /^TSB-\d+$/, 'kod yeni projenin on ekini almali');

  const projesiz = (await yamala(`/api/gorevler/${gorev.id}`, { projeId: null })).govde;
  assert.match(projesiz.kod, /^GEN-\d+$/);
});

test('tekrarlı görev "bitti" yapılınca kapanmaz, ötelenir', async () => {
  // Tablodaki durum menüsü eskiden düz PATCH atıyordu ve tekrarlayan görevi
  // KALICI olarak kapatıyordu; Bugün ekranındaki tamamla düğmesi ise ötelüyor.
  // Artık iki yol da `tamamla` eyleminden geçiyor. Bu test o ayrışmayı bekler.
  const gorev = (
    await yarat('/api/gorevler', {
      baslik: 'Haftalık ritüel',
      sonTarih: '2026-08-10',
      tekrar: { tip: 'haftalik', haftaGunleri: [1] },
    })
  ).govde;

  const sonuc = (await yarat(`/api/gorevler/${gorev.id}/tamamla`, {})).govde;

  assert.notEqual(sonuc.durum, 'bitti', 'tekrarlı görev kapanmamalı');
  assert.equal(sonuc.durum, 'yapilacak');
  assert.notEqual(sonuc.sonTarih, '2026-08-10', 'sonraki tarihe ötelenmeli');
  assert.ok(sonuc.geriAlma, 'geri alma anlık görüntüsü bırakılmalı');

  // Geri al: hem durum hem ÖTELENEN TARİH geri gelmeli. Menüden eski duruma
  // dönmek tarihi geri getirmiyor -- geri-al'ın var oluş sebebi bu.
  const geri = (await yarat(`/api/gorevler/${gorev.id}/geri-al`, {})).govde;
  assert.equal(geri.sonTarih, '2026-08-10', 'ötelenen tarih geri gelmeli');
  assert.equal(geri.geriAlma, null);
});

// Yukaridaki test `tamamla` EYLEMINI cagiriyor; asagidakiler kurali atlayan
// diger iki yolu deniyor. Bu ikisi uzun sure sessizce bozuktu: duzeltme cagri
// yerine (tablodaki menuye) konmustu, kural katmanina degil.
async function haftalikGorev(baslik) {
  return (
    await yarat('/api/gorevler', {
      baslik,
      sonTarih: '2026-08-10',
      tekrar: { tip: 'haftalik', haftaGunleri: [1] },
    })
  ).govde;
}

test('tekrarlı görev PATCH ile "bitti" yapılınca da kapanmaz (düzenleme modali)', async () => {
  const gorev = await haftalikGorev('Modalden bitirilen');

  const sonuc = (await yamala(`/api/gorevler/${gorev.id}`, { durum: 'bitti' })).govde;

  assert.equal(sonuc.durum, 'yapilacak', 'tekrarlı görev kapanmamalı');
  assert.equal(sonuc.bitis, null, 'bitiş damgası basılmamalı');
  assert.notEqual(sonuc.sonTarih, '2026-08-10', 'sonraki tarihe ötelenmeli');
  assert.ok(sonuc.geriAlma, 'geri alınabilir olmalı');
});

test('tekrarlı görev panodan "Bitti" kolonuna sürüklenince de kapanmaz', async () => {
  const gorev = await haftalikGorev('Panodan bitirilen');

  await yarat('/api/gorevler/siralama', {
    durum: 'bitti',
    sirali: [gorev.id],
    tasinanId: gorev.id,
  });

  const sonuc = (await al(`/api/gorevler/${gorev.id}`)).govde;
  assert.equal(sonuc.durum, 'yapilacak', 'tekrarlı görev kapanmamalı');
  assert.equal(sonuc.bitis, null);
  assert.notEqual(sonuc.sonTarih, '2026-08-10');
});

test('tamamlama blokajı temizler ve durum damgasını tazeler', async () => {
  // Elle yazilmis tekrarsiz dal `durumYanEtkileri`den iki seyi atliyordu:
  // blokaj kayitta kaliyordu (pano kartinda "Bitti" kolonunda kirmizi sebep
  // rozeti gorunuyordu) ve `durumDegisim` basilmiyordu.
  const gorev = (
    await yarat('/api/gorevler', {
      baslik: 'Blokajlı iş',
      durum: 'blokajda',
      blokaj: { sebep: 'Hukuk bekleniyor' },
    })
  ).govde;
  assert.ok(gorev.blokaj?.sebep, 'kurulum: blokaj yazılmış olmalı');
  const oncekiDamga = gorev.durumDegisim;

  const sonuc = (await yarat(`/api/gorevler/${gorev.id}/tamamla`, {})).govde;

  assert.equal(sonuc.durum, 'bitti');
  assert.equal(sonuc.blokaj, null, 'bitmiş görevde blokaj kalmamalı');
  assert.notEqual(sonuc.durumDegisim, oncekiDamga, 'durum damgası tazelenmeli');
  assert.ok(sonuc.bitis);
});

test('arşivleme aktivite günlüğüne düşer', async () => {
  const gorev = (await yarat('/api/gorevler', { baslik: 'Arşivlenecek', durum: 'bitti' })).govde;
  await yamala(`/api/gorevler/${gorev.id}`, { arsiv: true });

  const gunluk = (await al(`/api/aktivite?varlik=gorevler&id=${gorev.id}`)).govde;
  assert.ok(
    gunluk.some((k) => k.alan === 'arsiv'),
    'arsiv IZLENEN_ALANLAR.gorevler icinde olmali'
  );
});

// --- Toplu guncelleme ------------------------------------------------------

test('toplu guncelleme secilen gorevleri tek istekte degistirir', async () => {
  const idler = [];
  for (let i = 0; i < 5; i++) {
    idler.push((await yarat('/api/gorevler', { baslik: `Toplu ${i}` })).govde.id);
  }

  const { kod, govde } = await yarat('/api/gorevler/toplu-guncelle', {
    idler,
    degisiklikler: { oncelik: 'yuksek' },
  });

  assert.equal(kod, 200);
  assert.equal(govde.guncellenen, 5);
  assert.deepEqual(govde.atlanan, []);
  assert.ok(Array.isArray(govde.gorevler), 'koleksiyon donmeli ki istemci tazeleyebilsin');

  for (const id of idler) {
    assert.equal((await al(`/api/gorevler/${id}`)).govde.oncelik, 'yuksek');
  }
});

test('toplu guncelleme allowlist disindaki alani reddeder', async () => {
  const g = (await yarat('/api/gorevler', { baslik: 'Korunacak' })).govde;

  for (const alan of ['kod', 'geriAlma', 'sonTamamlanma', 'bitis']) {
    const y = await yarat('/api/gorevler/toplu-guncelle', {
      idler: [g.id],
      degisiklikler: { [alan]: 'ele gecirildi' },
    });
    assert.equal(y.kod, 400, `${alan} toplu degistirilememeli`);
  }

  assert.equal((await al(`/api/gorevler/${g.id}`)).govde.kod, g.kod, 'kod degismemeli');
});

test('gecersiz govde hicbir kaydi degistirmez (hepsi-ya-da-hic)', async () => {
  const a = (await yarat('/api/gorevler', { baslik: 'A', oncelik: 'orta' })).govde;
  const b = (await yarat('/api/gorevler', { baslik: 'B', oncelik: 'orta' })).govde;

  // Ikinci id yok: hicbiri uygulanmamali.
  const y = await yarat('/api/gorevler/toplu-guncelle', {
    idler: [a.id, 'olmayan-id', b.id],
    degisiklikler: { oncelik: 'yuksek' },
  });
  assert.equal(y.kod, 400);

  assert.equal((await al(`/api/gorevler/${a.id}`)).govde.oncelik, 'orta', 'A dokunulmamali');
  assert.equal((await al(`/api/gorevler/${b.id}`)).govde.oncelik, 'orta', 'B dokunulmamali');

  // Gecersiz enum de ayni sekilde.
  assert.equal(
    (await yarat('/api/gorevler/toplu-guncelle', {
      idler: [a.id],
      degisiklikler: { durum: 'olmayan-durum' },
    })).kod,
    400
  );
  assert.equal((await al(`/api/gorevler/${a.id}`)).govde.durum, 'yapilacak');
});

test('toplu "bitti": tekrarli gorev varsayilan olarak atlanir', async () => {
  const duz = (await yarat('/api/gorevler', { baslik: 'Duz is' })).govde;
  const tekrarli = (
    await yarat('/api/gorevler', {
      baslik: 'Tekrarli is',
      sonTarih: '2026-08-10',
      tekrar: { tip: 'haftalik', haftaGunleri: [1] },
    })
  ).govde;

  const { govde } = await yarat('/api/gorevler/toplu-guncelle', {
    idler: [duz.id, tekrarli.id],
    degisiklikler: { durum: 'bitti' },
  });

  assert.equal(govde.guncellenen, 1);
  assert.equal(govde.atlanan.length, 1);
  assert.equal(govde.atlanan[0].sebep, 'tekrarli');
  assert.equal(govde.atlanan[0].kod, tekrarli.kod);

  assert.equal((await al(`/api/gorevler/${duz.id}`)).govde.durum, 'bitti');
  const kalan = (await al(`/api/gorevler/${tekrarli.id}`)).govde;
  assert.notEqual(kalan.durum, 'bitti', 'tekrarli gorev sessizce kapatilmamali');
  assert.equal(kalan.sonTarih, '2026-08-10', 'dokunulmamis olmali');
});

test('toplu "bitti" + otele: tekrarli gorev sonraki tarihe kayar', async () => {
  const tekrarli = (
    await yarat('/api/gorevler', {
      baslik: 'Otelenecek',
      sonTarih: '2026-08-10',
      tekrar: { tip: 'haftalik', haftaGunleri: [1] },
    })
  ).govde;

  const { govde } = await yarat('/api/gorevler/toplu-guncelle', {
    idler: [tekrarli.id],
    degisiklikler: { durum: 'bitti' },
    tekrarliDavranis: 'otele',
  });

  assert.equal(govde.guncellenen, 1);
  assert.deepEqual(govde.atlanan, []);

  const sonra = (await al(`/api/gorevler/${tekrarli.id}`)).govde;
  assert.equal(sonra.durum, 'yapilacak');
  assert.notEqual(sonra.sonTarih, '2026-08-10', 'tarih ilerlemeli');
  assert.ok(sonra.geriAlma, 'geri alinabilir olmali');
});

test('toplu proje degisimi kodlari yeni on ekle yeniler', async () => {
  const proje = (await yarat('/api/projeler', { ad: 'Toplu Tasima', kod: 'TPL' })).govde;
  const idler = [];
  for (let i = 0; i < 3; i++) {
    idler.push((await yarat('/api/gorevler', { baslik: `Tasinacak ${i}` })).govde.id);
  }

  await yarat('/api/gorevler/toplu-guncelle', { idler, degisiklikler: { projeId: proje.id } });

  const kodlar = [];
  for (const id of idler) kodlar.push((await al(`/api/gorevler/${id}`)).govde.kod);

  for (const k of kodlar) assert.match(k, /^TPL-\d+$/);
  assert.equal(new Set(kodlar).size, 3, 'kodlar cakismamali');
});

test('ayni id iki kez gelirse bir kez uygulanir', async () => {
  const g = (await yarat('/api/gorevler', { baslik: 'Tekil kalmali', durum: 'devam' })).govde;

  const { govde } = await yarat('/api/gorevler/toplu-guncelle', {
    idler: [g.id, g.id, g.id],
    degisiklikler: { durum: 'bitti' },
  });

  assert.equal(govde.guncellenen, 1);
  // geriAlma tamamlamadan ONCEKI durumu tutmali; iki kez uygulansa "bitti"yi
  // tutar ve geri alma islevsiz kalirdi.
  const sonra = (await al(`/api/gorevler/${g.id}`)).govde;
  assert.equal(sonra.geriAlma.durum, 'devam');
});

test('durum yasi: uctan uca damgalama ve blokaj sebebi duzenleme', async () => {
  const g = (await yarat('/api/gorevler', { baslik: 'Yas testi' })).govde;
  assert.ok(g.durumDegisim, 'olusturmada damgalanmali');

  const devam = (await yamala(`/api/gorevler/${g.id}`, { durum: 'devam' })).govde;
  assert.notEqual(devam.durumDegisim, g.durumDegisim, 'durum degisince tazelenmeli');

  const oncelik = (await yamala(`/api/gorevler/${g.id}`, { oncelik: 'yuksek' })).govde;
  assert.equal(oncelik.durumDegisim, devam.durumDegisim, 'ilgisiz alan tazelememeli');

  // Blokaja al, sonra yalnizca sebebi duzelt: yas da blokaj sayaci da durmali.
  const blokajli = (
    await yamala(`/api/gorevler/${g.id}`, { durum: 'blokajda', blokaj: { sebep: 'Ilk' } })
  ).govde;
  const duzeltilmis = (
    await yamala(`/api/gorevler/${g.id}`, { durum: 'blokajda', blokaj: { sebep: 'Duzeltilmis' } })
  ).govde;

  assert.equal(duzeltilmis.durumDegisim, blokajli.durumDegisim, 'yas sifirlanmamali');
  assert.equal(duzeltilmis.blokaj.baslangic, blokajli.blokaj.baslangic);
  assert.equal(duzeltilmis.blokaj.sebep, 'Duzeltilmis');
});

test('dogrudan blokajda olusturulan gorev baslangic damgasi alir', async () => {
  const { govde } = await yarat('/api/gorevler', {
    baslik: 'Dogrudan blokajli',
    durum: 'blokajda',
    blokaj: { sebep: 'hukuk onayi' },
  });
  assert.ok(govde.blokaj.baslangic, '"N gundur" sayaci icin baslangic sart');
  assert.equal(govde.blokaj.sebep, 'hukuk onayi');
});
