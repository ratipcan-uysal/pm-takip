// PM Takip -- local sunucu.
//
// Sadece 127.0.0.1'e baglanir: ayni agdaki baska makineler erisemez.
// Kimlik dogrulama yok, cunku uygulama tek kullanicinin kendi makinesinde calisir.

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import * as depo from './src/depo.mjs';
import * as api from './src/api.mjs';
import * as kilit from './src/kilit.mjs';
import * as veriYeri from './src/veriYeri.mjs';
import * as bakim from './src/bakim.mjs';
import './src/eylemler.mjs'; // ozel API eylemlerini kaydeder

const KOK = path.dirname(fileURLToPath(import.meta.url));
const GENEL = path.join(KOK, 'public');
const ADRES = '127.0.0.1';
const ILK_PORT = Number(process.env.PM_PORT) || 4173;
const SON_PORT = ILK_PORT + 20;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function statikSun(res, url) {
  let istenen;
  try {
    istenen = decodeURIComponent(url.pathname);
  } catch {
    // Bozuk yuzde kacisi (/%zz): istemci hatasi, sunucu hatasi degil.
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Gecersiz adres');
    return;
  }
  if (istenen === '/' || istenen === '') istenen = '/index.html';

  const tamYol = path.join(GENEL, istenen);
  // Dizin disina cikmayi engelle (../ ile kaynak dosyalarina erisim).
  if (!tamYol.startsWith(GENEL + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Yasak');
    return;
  }
  if (!fs.existsSync(tamYol) || !fs.statSync(tamYol).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bulunamadi');
    return;
  }

  const icerik = fs.readFileSync(tamYol);
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(tamYol)] || 'application/octet-stream',
    'Content-Length': icerik.length,
    // Dosyalar zaten diskten okunuyor ve uygulama local. Onbellek tutmak
    // "klasoru guncelledim ama eski surumu goruyorum" hatasindan baska bir
    // sey getirmiyor, o yuzden tamamen kapali.
    'Cache-Control': 'no-store, must-revalidate',
  });
  res.end(icerik);
}

// Dinlenen port; Host ve Origin kontrolu icin gerekiyor, portBul() sonrasi doluyor.
let aktifPort = null;

/**
 * Istek gercekten bu uygulamanin kendi sayfasindan mi geliyor?
 *
 * Sunucu 127.0.0.1'e bagli ve kimlik dogrulamasi yok -- tasarim geregi, cunku
 * uygulama tek kullanicinin makinesinde calisiyor. Ama govdeOku Content-Type'a
 * bakmadan ayristirdigi icin, kullanicinin ziyaret ettigi HERHANGI bir web
 * sayfasi `Content-Type: text/plain` ile (preflight tetiklemeyen "basit" istek)
 * POST /api/yedek atip her seyi silebiliyordu. CORS yanitin OKUNMASINI engeller,
 * yan etkiyi degil; port araligi da 21 tahmin.
 *
 * Tarayicilar bu iki basligi sayfanin bastiramayacagi sekilde ekliyor:
 *   - Sec-Fetch-Site: modern tarayicilarin hepsinde, her istekte.
 *   - Origin: capraz kaynakli POST'larda her zaman.
 * Ikisi de yoksa istek tarayicidan gelmiyor demektir (curl, kendi testlerimiz);
 * orada saldirgan zaten baglami kontrol etmiyor, o yuzden gecirilir.
 */
function ayniKaynakMi(req) {
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;

  const kaynak = req.headers.origin;
  if (kaynak) {
    const izinli = [`http://${ADRES}:${aktifPort}`, `http://localhost:${aktifPort}`];
    if (!izinli.includes(kaynak)) return false;
  }
  return true;
}

/**
 * Istek bu uygulamanin kendi adresine mi yapilmis?
 *
 * DNS rebinding: saldirgan kendi alan adini 127.0.0.1'e cozdururse tarayici
 * onun sayfasini bizimle "ayni kaynak" sayar; CORS ve Sec-Fetch-Site devre disi
 * kalir ve butun veri GET ile okunabilir. Host basligi yine de saldirganin
 * alan adini tasir, sayfa onu degistiremez. Bu yuzden GET dahil her istekte
 * bakiliyor.
 */
function kendiAdresimizMi(req) {
  const host = (req.headers.host || '').toLowerCase();
  return host === `${ADRES}:${aktifPort}` || host === `localhost:${aktifPort}`;
}

const sunucu = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${ADRES}`);
  try {
    if (!kendiAdresimizMi(req)) {
      console.error(`[reddedildi] yabanci adres (host: ${req.headers.host || '-'})`);
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ hata: 'Bu adres PM Takip adresi degil.' }));
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD' && !ayniKaynakMi(req)) {
      console.error(
        `[reddedildi] baska bir sayfadan ${req.method} ${url.pathname}` +
          ` (origin: ${req.headers.origin || '-'})`
      );
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ hata: 'Bu istek PM Takip sayfasindan gelmiyor.' }));
      return;
    }
    if (await api.isle(req, res, url)) return;
    statikSun(res, url);
  } catch (hata) {
    console.error('[sunucu hatasi]', hata);
    if (res.headersSent) {
      // Basliklar gitmisse artik yanit yazamayiz. Baglantiyi kapatmazsak istek
      // istemci zaman asimina kadar ASILI kalir -- arayuzde donmus bir ekran.
      res.destroy();
      return;
    }
    // Arayuz her yaniti .json() ile okuyor; duz metin "Sunucu hatasi" orada
    // hata mesaji yerine ayristirma hatasina donusuyordu.
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ hata: 'Sunucu hatasi' }));
  }
});

function dinle(port) {
  return new Promise((cozumle, reddet) => {
    const hataYakala = (hata) => {
      sunucu.removeListener('listening', basarili);
      reddet(hata);
    };
    const basarili = () => {
      sunucu.removeListener('error', hataYakala);
      cozumle(port);
    };
    sunucu.once('error', hataYakala);
    sunucu.once('listening', basarili);
    sunucu.listen(port, ADRES);
  });
}

async function portBul() {
  for (let port = ILK_PORT; port <= SON_PORT; port++) {
    try {
      return await dinle(port);
    } catch (hata) {
      if (hata.code !== 'EADDRINUSE') throw hata;
    }
  }
  throw new Error(`${ILK_PORT}-${SON_PORT} araliginda bos port bulunamadi.`);
}

function tarayiciAc(adres) {
  const komut =
    process.platform === 'darwin' ? ['open', [adres]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', adres]]
    : ['xdg-open', [adres]];
  try {
    const surec = spawn(komut[0], komut[1], { detached: true, stdio: 'ignore' });
    // spawn'in basarisizligi (open/xdg-open yok) senkron gelmiyor, cocugun
    // 'error' olayiyla geliyor. Dinleyici koymazsak Node bunu YAKALANMAMIS
    // istisna olarak firlatir ve sunucu adresini yazdiktan hemen sonra oluruz.
    surec.on('error', () => {});
    surec.unref();
  } catch {
    // Tarayici acilamadiysa sorun degil, adresi zaten ekrana yazdik.
  }
}

/**
 * Veri klasorune erisilemedigi icin acilamiyorsak: ham yigin izi yerine ne
 * yapilacagini soyleyen bir mesaj. Bu pencere kullanicinin tek geri bildirim
 * kanali -- Baslat.command'a cift tiklayan biri stack trace okumaz.
 */
function acilamadi(hata, klasor) {
  console.error('');
  console.error('  PM Takip acilamadi: veri klasorune erisilemedi.');
  console.error(`  Klasor: ${klasor}`);
  console.error(`  Sebep : ${hata.message}`);
  console.error('');
  console.error('  Klasorun var oldugundan ve yazma izni oldugundan emin ol.');
  console.error('  Baska bir klasor denemek icin: PM_DATA=/baska/klasor node server.mjs');
  console.error('');
  process.exit(1);
}

// Veri, uygulama klasorunun DISINDA (~/PM-Takip) tutulur; boylece "eski
// klasoru sil, yeni surumu koy" talimati veri silmez. Eski yerlesimden
// (<proje>/data) gelen kullanicilarin verisi ilk aciliste bir kez tasinir.
// PM_DATA verilirse hicbir tasima yapilmaz.
const karar = veriYeri.veriYeriCoz({ ev: os.homedir(), kok: KOK, env: process.env });

let veriKlasoru = karar.klasor;

// Beklenmedik cikislarda kilit kalmasin. Asagidaki erken cikistan ONCE
// kayitli olmali; kilidiBirak zaten yalnizca kilit bizimse siliyor, yani
// kilidi alamadan cikan ikinci kopya baskasininkini kaldirmiyor.
process.on('exit', () => kilit.kilidiBirak(veriKlasoru));

// Kilit, veriyi bellege almadan ve TASIMADAN once alinmali:
//  - iki kopya ayni dosyayi acarsa ikincisinin tek bir yazmasi birincinin
//    tum oturumunu siler;
//  - tasima hedef klasoru komple degistiriyor (rmSync + rename); iki kopya
//    ayni anda tasirsa birbirinin gecici klasorunu silebilir.
//
// PM_DATA yolu tasima mantigini atladigi icin yazilabilirlik denetiminden de
// muaf kaliyordu; buradaki try bu bosluk dahil her erisim hatasini yakaliyor.
let kilitSonucu;
try {
  kilitSonucu = kilit.kilitAl(veriKlasoru);
} catch (hata) {
  acilamadi(hata, veriKlasoru);
}

if (!kilitSonucu.alindi) {
  const calisanAdres = `http://${ADRES}:${kilitSonucu.sahip.port || ILK_PORT}`;
  console.log('');
  console.log('  PM Takip zaten calisiyor.');
  console.log(`  Adres: ${calisanAdres}`);
  console.log('');
  console.log('  Ikinci bir kopya acilmadi -- ayni anda iki kopya calisirsa');
  console.log('  birbirinin degisikliklerini silerdi. Tarayici acan pencereye');
  console.log('  gecebilirsin.');
  console.log('');
  if (!process.argv.includes('--tarayici-acma')) tarayiciAc(calisanAdres);
  process.exit(0);
}

if (kilitSonucu.devralindi) {
  console.log('  (Onceki kopya duzgun kapanmamis, kilit devralindi.)');
}

// Tasima artik kilit altinda: ayni anda iki ilk-acilis birbirinin gecici
// klasorunu silemez.
const gercekKlasor = veriYeri.hazirla({ ev: os.homedir(), kok: KOK, env: process.env });

if (gercekKlasor !== veriKlasoru) {
  // Tasima basarisiz oldu ve eski klasorde devam ediliyor: kilidi oraya tasi.
  kilit.kilidiBirak(veriKlasoru);
  veriKlasoru = gercekKlasor;
  const yeniden = kilit.kilitAl(veriKlasoru);
  if (!yeniden.alindi) {
    console.error('  PM Takip zaten calisiyor (veri klasoru: ' + veriKlasoru + ').');
    process.exit(0);
  }
} else {
  // Tasima hedef klasoru komple degistirdiyse kilit dosyasi da gitmis olur.
  kilit.kilidiTazele(veriKlasoru);
}

kilit.kalpAtisiBaslat(veriKlasoru);

try {
  // Dolu disk, izin sorunu, okunamayan yedek klasoru...
  depo.baslat(veriKlasoru);
} catch (hata) {
  acilamadi(hata, veriKlasoru);
}

// Bitmis gorevler 168 saat sonra kendiliginden arsivlenir; listeler ve
// sayaclar temiz kalir, kayit ve rapor gecmisi durur.
const arsivlenen = bakim.bitmisleriArsivle();
if (arsivlenen) {
  console.log(`  ${arsivlenen} bitmis gorev arsivlendi (${bakim.BITMIS_ARSIV_SAATI} saatten eski).`);
}

const port = await portBul();
aktifPort = port;
kilit.kilidePortYaz(veriKlasoru, port);
const adres = `http://${ADRES}:${port}`;

console.log('');
console.log('  PM Takip calisiyor');
console.log(`  Adres    : ${adres}`);
console.log(`  Veri     : ${depo.veriYolu()}`);
console.log('  Kapatmak icin bu pencerede Ctrl+C');
console.log('');

if (!process.argv.includes('--tarayici-acma')) tarayiciAc(adres);

let kapaniyor = false;
function kapat(kod = 0) {
  if (kapaniyor) return;
  kapaniyor = true;
  kilit.kilidiBirak(veriKlasoru);
  sunucu.close(() => process.exit(kod));
  // Acik baglantilar kapanmayi geciktirirse yine de cikalim.
  setTimeout(() => process.exit(kod), 1500).unref();
}

for (const sinyal of ['SIGINT', 'SIGTERM']) {
  process.on(sinyal, () => {
    console.log('\n  Kapatiliyor...');
    kapat(0);
  });
}

// Tek bir async hata kullanicinin oturumunu bitirmemeli. Bir istegin
// basarisiz olmasi uygulamayi kapatmak icin sebep degil: kayitli veri zaten
// diskte, sunucuyu ayakta tutup hatayi terminale yazmak dogru davranis.
//
// `unhandledRejection` hic kayitli degildi; Node'un varsayilan davranisiyla
// uncaughtException'a yukseliyor, o da kapat(1) cagiriyordu.
process.on('unhandledRejection', (sebep) => {
  console.error('[islenmemis reddetme]', sebep);
});
process.on('uncaughtException', (hata) => {
  console.error('[beklenmeyen hata]', hata);
  // EADDRINUSE gibi acilis hatalari disinda ayakta kaliyoruz.
  if (hata?.code === 'EADDRINUSE' || hata?.code === 'EACCES') kapat(1);
});
