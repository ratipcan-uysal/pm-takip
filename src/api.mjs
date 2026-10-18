// REST katmani. Tek giris noktasi: isle(req, res) -> islendi mi (boolean).

import * as depo from './depo.mjs';
import * as aktivite from './aktivite.mjs';
import { gorevDegisimPlani } from './gorevKurallari.mjs';
import * as veriYeri from './veriYeri.mjs';
import * as ornekVeri from './ornekVeri.mjs';
import { UYGULAMA_SURUMU } from './surum.mjs';
import { gunAnahtari } from './tarih.mjs';
import {
  KOLEKSIYONLAR,
  DURUMLAR,
  ONCELIKLER,
  TEKRAR_TIPLERI,
  SAGLIK_DURUMLARI,
  RISK_TIPLERI,
  SIDDETLER,
  NOT_TURLERI,
  SURUM,
  baglariKopar,
  yazilabilirAlanlar,
} from './sema.mjs';

class ApiHatasi extends Error {
  constructor(kod, mesaj) {
    super(mesaj);
    this.kod = kod;
  }
}

/**
 * Govdeli isteklerde JSON content-type sart.
 *
 * `ayniKaynakMi` (server.mjs) savunmasi tek bacakli: her iki basligi da
 * gondermeyen istemcileri geciriyor. Tarayicinin "basit istek" (preflight
 * tetiklemeyen) olarak gonderebilecegi tipler yalnizca text/plain,
 * application/x-www-form-urlencoded ve multipart/form-data; JSON sart kosmak
 * bir HTML <form>'un bu uc noktalara ulasmasini imkansiz kiliyor.
 */
function icerikTipiniDenetle(req) {
  const tip = String(req.headers['content-type'] || '');
  // Bos govde (ornegin govdesiz POST eylemleri) muaf.
  if (!tip && !req.headers['content-length']) return;
  if (!tip.toLowerCase().startsWith('application/json')) {
    throw new ApiHatasi(415, 'Govde application/json olmali');
  }
}

function govdeOku(req) {
  icerikTipiniDenetle(req);
  return new Promise((cozumle, reddet) => {
    const parcalar = [];
    let boyut = 0;
    req.on('data', (p) => {
      boyut += p.length;
      if (boyut > 20 * 1024 * 1024) {
        reddet(new ApiHatasi(413, 'Govde cok buyuk'));
        req.destroy();
        return;
      }
      parcalar.push(p);
    });
    req.on('end', () => {
      const metin = Buffer.concat(parcalar).toString('utf8');
      if (!metin.trim()) return cozumle({});
      try {
        cozumle(JSON.parse(metin));
      } catch {
        reddet(new ApiHatasi(400, 'Gecersiz JSON'));
      }
    });
    req.on('error', reddet);
  });
}

function yanit(res, kod, govde) {
  const metin = JSON.stringify(govde);
  res.writeHead(kod, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(metin),
  });
  res.end(metin);
}

// --- Dogrulama -------------------------------------------------------------

function enumKontrol(nesne, alan, izinliler, etiket) {
  if (nesne[alan] === undefined) return;
  if (!izinliler.includes(nesne[alan])) {
    throw new ApiHatasi(400, `${etiket} gecersiz: "${nesne[alan]}". Beklenen: ${izinliler.join(', ')}`);
  }
}

function referansKontrol(nesne, alan, kol, etiket) {
  const id = nesne[alan];
  if (id === undefined || id === null) return;
  // Bos dize "referans yok" demek, ama oldugu gibi saklandiginda null ile
  // her yerde farkli karsilastiriliyordu. Sinirda normallestiriyoruz.
  if (id === '') {
    nesne[alan] = null;
    return;
  }
  if (!depo.getir(kol, id)) throw new ApiHatasi(400, `${etiket} bulunamadi: ${id}`);
}

// Kullanici tarihleri yerel duvar saati olarak saklaniyor: "YYYY-MM-DD" ya da
// "YYYY-MM-DDTHH:mm". Bicim hic kontrol edilmiyordu; "yarin" gibi bir deger
// sessizce saklanip rapora "— null gun gecikti" olarak dusuyordu.
const TARIH_KALIBI = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/;

function tarihKontrol(nesne, alan, etiket) {
  const deger = nesne[alan];
  if (deger === undefined || deger === null || deger === '') return;
  if (typeof deger !== 'string' || !TARIH_KALIBI.test(deger)) {
    throw new ApiHatasi(400, `${etiket} gecersiz: "${deger}". Beklenen bicim: 2026-08-15`);
  }
}

/** Metin alanlari: tip ve makul bir ust sinir (govde siniri 20 MB, tek alan degil). */
function metinKontrol(nesne, alan, etiket, { zorunlu = false, enFazla = 5000 } = {}) {
  const deger = nesne[alan];
  if (deger === undefined) return;
  if (typeof deger !== 'string') {
    throw new ApiHatasi(400, `${etiket} metin olmali`);
  }
  if (zorunlu && !deger.trim()) throw new ApiHatasi(400, `${etiket} bos olamaz`);
  if (deger.length > enFazla) {
    throw new ApiHatasi(400, `${etiket} cok uzun (en fazla ${enFazla} karakter)`);
  }
}

function sayiKontrol(nesne, alan, etiket) {
  const deger = nesne[alan];
  if (deger === undefined || deger === null) return;
  if (typeof deger !== 'number' || !Number.isFinite(deger)) {
    throw new ApiHatasi(400, `${etiket} sayi olmali`);
  }
}

function mantiksalKontrol(nesne, alan, etiket) {
  if (nesne[alan] === undefined) return;
  if (typeof nesne[alan] !== 'boolean') {
    throw new ApiHatasi(400, `${etiket} true/false olmali`);
  }
}

function metinDizisiKontrol(nesne, alan, etiket, { enFazla = 50, uzunluk = 100 } = {}) {
  const deger = nesne[alan];
  if (deger === undefined || deger === null) return;
  if (!Array.isArray(deger)) throw new ApiHatasi(400, `${etiket} dizi olmali`);
  if (deger.length > enFazla) {
    throw new ApiHatasi(400, `${etiket} en fazla ${enFazla} oge olabilir`);
  }
  for (const oge of deger) {
    if (typeof oge !== 'string' || oge.length > uzunluk) {
      throw new ApiHatasi(400, `${etiket} icindeki degerler en fazla ${uzunluk} karakterlik metin olmali`);
    }
  }
}

/**
 * Kullanicinin girdigi baglantilar. Sema denetimi burada, cunku bu degerler
 * arayuzde dogrudan `href`e yaziliyor: `javascript:` bir URL, tiklandiginda
 * sayfanin kendi origin'inde kod calistirir. `notlar.js` bunu istemcide
 * kontrol ediyordu ama Gorevler ve Projeler ekranlari etmiyordu -- ve
 * geri yuklenen bir yedek dosyasi zaten istemci denetimini hic gormuyor.
 */
const GUVENLI_URL = /^https?:\/\//i;

function linklerKontrol(linkler) {
  if (linkler === undefined || linkler === null) return;
  if (!Array.isArray(linkler)) throw new ApiHatasi(400, 'Baglantilar dizi olmali');
  if (linkler.length > 50) throw new ApiHatasi(400, 'En fazla 50 baglanti olabilir');
  for (const l of linkler) {
    if (!l || typeof l !== 'object' || Array.isArray(l)) {
      throw new ApiHatasi(400, 'Baglanti {etiket, url} biciminde olmali');
    }
    metinKontrol(l, 'etiket', 'Baglanti etiketi', { enFazla: 200 });
    metinKontrol(l, 'url', 'Baglanti adresi', { enFazla: 2000 });
    // Bos url'ye izin: arayuz once bos satir ekleyip sonra doldurtuyor.
    if (l.url && !GUVENLI_URL.test(l.url)) {
      throw new ApiHatasi(400, `Baglanti adresi http:// ya da https:// ile baslamali: "${l.url}"`);
    }
  }
}

/**
 * HTTP govdesindeki anahtarlari denetler: semada olmayan ya da sunucunun
 * turettigi bir alan gelirse istek reddedilir.
 *
 * BILEREK `dogrula`nin disinda: `dogrula`yi ice aktarma da cagiriyor ve orada
 * `bitis`/`kaynakId` gibi turetilmis alanlarin yazilmasi mesru. Bu denetim
 * yalnizca dis sinirda, yani POST/PATCH govdesine uygulaniyor.
 */
function alanlariDenetle(kol, govde) {
  const izinli = new Set(yazilabilirAlanlar(kol));
  for (const alan of Object.keys(govde)) {
    if (!izinli.has(alan)) {
      throw new ApiHatasi(400, `"${alan}" alani yazilamaz ya da taninmiyor.`);
    }
  }
}

export function dogrula(kol, nesne, mevcutId = null) {
  if (kol === 'gorevler') {
    metinKontrol(nesne, 'baslik', 'Gorev basligi', { zorunlu: true, enFazla: 500 });
    metinKontrol(nesne, 'aciklama', 'Aciklama', { enFazla: 20000 });
    enumKontrol(nesne, 'durum', DURUMLAR, 'Gorev durumu');
    enumKontrol(nesne, 'oncelik', ONCELIKLER, 'Oncelik');
    tarihKontrol(nesne, 'sonTarih', 'Son tarih');
    sayiKontrol(nesne, 'sira', 'Sira');
    tekrarKontrol(nesne.tekrar);
    blokajKontrol(nesne.blokaj);
    beklemeKontrol(nesne.bekleme);
    altGorevlerKontrol(nesne.altGorevler);
    linklerKontrol(nesne.linkler);
    mantiksalKontrol(nesne, 'arsiv', 'Arsiv');
    metinKontrol(nesne, 'jiraAnahtari', 'Jira anahtari', { enFazla: 60 });
    referansKontrol(nesne, 'projeId', 'projeler', 'Proje');
    referansKontrol(nesne, 'notId', 'notlar', 'Not');
    referansKontrol(nesne, 'atananKisiId', 'kisiler', 'Kisi');
  }
  if (kol === 'projeler') {
    metinKontrol(nesne, 'ad', 'Proje adi', { zorunlu: true, enFazla: 200 });
    if (nesne.saglik) enumKontrol(nesne.saglik, 'durum', SAGLIK_DURUMLARI, 'Proje saglik durumu');
    tarihKontrol(nesne, 'hedefTarih', 'Hedef tarih');
    projeKoduKontrol(nesne, mevcutId);
  }
  if (kol === 'riskler') {
    metinKontrol(nesne, 'baslik', 'Kayit basligi', { zorunlu: true, enFazla: 500 });
    enumKontrol(nesne, 'tip', RISK_TIPLERI, 'Kayit tipi');
    enumKontrol(nesne, 'siddet', SIDDETLER, 'Siddet');
    tarihKontrol(nesne, 'acilis', 'Acilis tarihi');
    tarihKontrol(nesne, 'kapanis', 'Kapanis tarihi');
    referansKontrol(nesne, 'projeId', 'projeler', 'Proje');
    referansKontrol(nesne, 'sahipKisiId', 'kisiler', 'Kisi');
    referansKontrol(nesne, 'gorevId', 'gorevler', 'Gorev');
  }
  if (kol === 'milestonelar') {
    metinKontrol(nesne, 'ad', 'Milestone adi', { zorunlu: true, enFazla: 200 });
    tarihKontrol(nesne, 'tarih', 'Milestone tarihi');
    referansKontrol(nesne, 'projeId', 'projeler', 'Proje');
  }
  if (kol === 'notlar') {
    metinKontrol(nesne, 'baslik', 'Not basligi', { enFazla: 300 });
    // `icerik` hic denetlenmiyordu: ne tip ne uzunluk. Uygulamanin en buyuk
    // serbest metin alani ve veri dosyasi BUTUN halinde yaziliyor -- 20 MB'lik
    // bir yapistirma her kaydetmede 20 MB JSON.stringify + fsync, saatte bir
    // 20 MB yedek ve 20 kopya (~400 MB) demekti.
    metinKontrol(nesne, 'icerik', 'Not icerigi', { enFazla: 200000 });
    enumKontrol(nesne, 'tur', NOT_TURLERI, 'Not turu');
    metinDizisiKontrol(nesne, 'etiketler', 'Etiketler', { enFazla: 50, uzunluk: 60 });
    linklerKontrol(nesne.linkler);
    mantiksalKontrol(nesne, 'pinli', 'Pinli');
    mantiksalKontrol(nesne, 'arsiv', 'Arsiv');
    referansKontrol(nesne, 'projeId', 'projeler', 'Proje');
  }
  if (kol === 'kisiler') {
    metinKontrol(nesne, 'ad', 'Kisi adi', { zorunlu: true, enFazla: 120 });
  }
}

/**
 * Yalnizca `tekrar.tip` kontrol ediliyordu, o da `nesne.tekrar` NESNEYSE.
 * `tekrar: "gunluk"` (dize) kontrolden geciyor, tekrarliMi false donuyor ve
 * gorev sessizce tekrarsiz kaliyordu. haftaGunleri de hic denetlenmiyordu.
 */
function tekrarKontrol(tekrar) {
  if (tekrar === undefined || tekrar === null) return;
  if (typeof tekrar !== 'object' || Array.isArray(tekrar)) {
    throw new ApiHatasi(400, 'Tekrar bilgisi {tip, haftaGunleri} biciminde olmali');
  }
  enumKontrol(tekrar, 'tip', TEKRAR_TIPLERI, 'Tekrar tipi');
  if (tekrar.haftaGunleri === undefined) return;
  if (
    !Array.isArray(tekrar.haftaGunleri) ||
    tekrar.haftaGunleri.some((g) => !Number.isInteger(g) || g < 1 || g > 7)
  ) {
    throw new ApiHatasi(400, 'Hafta gunleri 1-7 arasi sayilardan olusmali (1 = Pazartesi)');
  }
}

function blokajKontrol(blokaj) {
  if (blokaj === undefined || blokaj === null) return;
  if (typeof blokaj !== 'object' || Array.isArray(blokaj)) {
    throw new ApiHatasi(400, 'Blokaj bilgisi {sebep} biciminde olmali');
  }
  metinKontrol(blokaj, 'sebep', 'Blokaj sebebi', { enFazla: 500 });
  referansKontrol(blokaj, 'riskId', 'riskler', 'Blokaj kaydi');
}

function beklemeKontrol(bekleme) {
  if (bekleme === undefined || bekleme === null) return;
  if (typeof bekleme !== 'object' || Array.isArray(bekleme)) {
    throw new ApiHatasi(400, 'Bekleme bilgisi {kim, konu} biciminde olmali');
  }
  metinKontrol(bekleme, 'kim', 'Beklenen kisi', { enFazla: 120 });
  metinKontrol(bekleme, 'konu', 'Bekleme konusu', { enFazla: 500 });
  tarihKontrol(bekleme, 'baslangic', 'Bekleme baslangici');
  tarihKontrol(bekleme, 'hatirlat', 'Hatirlatma tarihi');
}

// Kontrol listesi gorevin icinde tasindigi icin ust sinir sart: sinirsiz
// birakilirsa tek bir gorev tum veri dosyasini sisirebilir ve her yazma
// yavaslar (dosya butun halinde yaziliyor).
const EN_FAZLA_ALT_GOREV = 100;

function altGorevlerKontrol(altGorevler) {
  if (altGorevler === undefined || altGorevler === null) return;
  if (!Array.isArray(altGorevler)) {
    throw new ApiHatasi(400, 'Kontrol listesi dizi olmali');
  }
  if (altGorevler.length > EN_FAZLA_ALT_GOREV) {
    throw new ApiHatasi(400, `Kontrol listesi en fazla ${EN_FAZLA_ALT_GOREV} madde olabilir`);
  }
  for (const madde of altGorevler) {
    if (!madde || typeof madde !== 'object' || Array.isArray(madde)) {
      throw new ApiHatasi(400, 'Kontrol listesi maddeleri {metin, bitti} biciminde olmali');
    }
    metinKontrol(madde, 'metin', 'Kontrol listesi maddesi', { zorunlu: true, enFazla: 300 });
    if (madde.bitti !== undefined && typeof madde.bitti !== 'boolean') {
      throw new ApiHatasi(400, 'Kontrol listesi maddesinin "bitti" alani true/false olmali');
    }
  }
}

/**
 * Gorev govdesindeki, dogrulamanin otesindeki kucuk duzeltmeler. POST ve PATCH
 * ayni yerden geciyor -- ikisi ayrisirsa "tabloda calisiyor, modalda
 * calismiyor" turu hatalar dogar (bu dosyada bir kez yasandi).
 *
 * Yerinde degistirir; govde zaten istege ozel bir nesne.
 */
function gorevGirdisiniDuzelt(govde, mevcut = null) {
  if (govde.bekleme) {
    govde.bekleme = {
      kim: govde.bekleme.kim ?? '',
      konu: govde.bekleme.konu ?? '',
      // "Kac gundur bekliyorum" sorusunun tek kaynagi, ve sirasi onemli:
      // once govde, sonra KAYITTAKI eski damga, en son bugun. Ortadaki adim
      // olmasa bekleme konusunu duzeltmek ya da hatirlatmayi ertelemek sayaci
      // sifirlardi -- blokaj.baslangic'te tam olarak bu hata yasanmisti,
      // orada istemcinin damgayi geri gondermesine guvenilmisti.
      baslangic: govde.bekleme.baslangic || mevcut?.bekleme?.baslangic || gunAnahtari(),
      // `hatirlat` BILEREK kayda dusmuyor, `baslangic`in aksine: baslangic
      // kullanicinin hic girmedigi turetilmis bir damga, hatirlatma ise
      // kullanici verisi ve TEMIZLENEBILMESI gerekiyor. Ikisi de kayda
      // duseydi hatirlatmayi kaldirmanin bir yolu kalmazdi.
      hatirlat: govde.bekleme.hatirlat || null,
    };
  }
  if (Array.isArray(govde.altGorevler)) {
    govde.altGorevler = govde.altGorevler.map((madde) => ({
      // Kimlik sunucuda uretiliyor: istemcinin urettigi id iki sekmede
      // cakisabilir ve "hangi kutuyu isaretledim" karisir.
      id: madde.id || yeniAltGorevId(),
      metin: String(madde.metin).trim(),
      bitti: !!madde.bitti,
    }));
  }
}

let altGorevSayaci = 0;
function yeniAltGorevId() {
  altGorevSayaci++;
  return `ag${Date.now().toString(36)}${altGorevSayaci.toString(36)}`;
}

/**
 * Proje kodu gorev numaralarinin on eki ve sayaclarin anahtari. Iki proje ayni
 * kodu alirsa AYNI sayaci paylasir ve cift gorev kodu uretilir.
 */
function projeKoduKontrol(nesne, mevcutId) {
  if (nesne.kod === undefined) return;
  const kod = String(nesne.kod).trim().toUpperCase();
  if (!kod) return; // bos birakilirsa GEN on eki kullanilir
  if (!/^[A-Z][A-Z0-9]{0,9}$/.test(kod)) {
    throw new ApiHatasi(400, 'Proje kodu harfle baslamali, 1-10 harf/rakam olmali (orn. ODM)');
  }
  const cakisan = depo
    .listele('projeler')
    .find((p) => p.id !== mevcutId && String(p.kod || '').toUpperCase() === kod);
  if (cakisan) {
    throw new ApiHatasi(400, `"${kod}" kodu zaten "${cakisan.ad}" projesinde kullaniliyor.`);
  }
  nesne.kod = kod;
}

/**
 * `gorevDegisimPlani`nin depoya bagli yardimcilari. Tek yerde durup hem PATCH
 * hem toplu guncelleme tarafindan kullaniliyor.
 */
export function gorevPlanAraclari(blokaj = null) {
  return {
    blokaj,
    kodUret: (projeId) => depo.yeniGorevKodu(projeId),
    onEkAl: (projeId) => (projeId ? depo.getir('projeler', projeId)?.kod : 'GEN')?.toUpperCase(),
  };
}

// --- Iliskisel butunluk ----------------------------------------------------

// Silme oncesi/sonrasi bagli kayitlarin ne olacagi. Amac: hicbir silme
// islemi kullanicinin emegini sessizce yok etmesin.
function silmeOncesi(kol, id) {
  if (kol === 'projeler') {
    throw new ApiHatasi(
      409,
      'Proje silinemez, yalnizca arsivlenebilir. Bagli gorev, not ve risk kayitlari kopmasin diye.'
    );
  }
  // Tum baglar (kisi->gorev/risk, not->gorev, gorev->risk, risk->gorev.blokaj)
  // sema.mjs'teki REFERANSLAR tablosundan turetiliyor. Elle yazildigi surece
  // risk silmenin gorev.blokaj.riskId'yi kopuk birakmasi gibi bosluklar
  // gozden kaciyordu.
  depo.toplu((veri) => baglariKopar(veri, kol, id));
}

// --- Yonlendirme -----------------------------------------------------------

async function yonlendir(req, res, parcalar, sorgu) {
  const [ilk, ikinci, ucuncu] = parcalar;

  // Koleksiyona bagli olmayan yollar (rapor, yedek, disa-aktar ...).
  const yolIsleyici = yolEylemler.get(`${req.method} /${parcalar.join('/')}`);
  if (yolIsleyici) {
    const govde = req.method === 'GET' ? {} : await govdeOku(req);
    const sonuc = await yolIsleyici({ govde, sorgu, req });
    // Isleyici ham icerik dondurduyse (CSV, dosya indirme) oldugu gibi yaz.
    if (sonuc && sonuc.__ham) {
      const icerik = Buffer.from(sonuc.icerik, 'utf8');
      const basliklar = {
        'Content-Type': sonuc.tip || 'text/plain; charset=utf-8',
        'Content-Length': icerik.length,
        'Cache-Control': 'no-store',
      };
      if (sonuc.dosyaAdi) {
        basliklar['Content-Disposition'] = `attachment; filename="${sonuc.dosyaAdi}"`;
      }
      res.writeHead(200, basliklar);
      res.end(icerik);
      return;
    }
    return yanit(res, 200, sonuc);
  }

  if (ilk === 'durum' && req.method === 'GET') {
    const veri = depo.tumVeri();
    return yanit(res, 200, {
      surum: SURUM,
      uygulamaSurumu: UYGULAMA_SURUMU,
      veriYolu: depo.veriYolu(),
      yedekYolu: depo.yedekYolu(),
      veriKlasoru: depo.veriKlasoru(),
      // Veri klasoru bu acilista tasindiysa arayuz kalici bir serit gosterir.
      tasima: veriYeri.bayrakOku(depo.veriKlasoru()),
      // Acilista veri dosyasi bozuk/bos bulunduysa (ve varsa yedekten
      // kurtarildiysa) kullanici bunu mutlaka gormeli -- toast degil serit.
      acilis: depo.acilisDurumu(),
      bos: ornekVeri.bosMu(),
      ornekVeriVar: ornekVeri.ornekVarMi(),
      sayilar: Object.fromEntries(KOLEKSIYONLAR.map((k) => [k, veri[k].length])),
    });
  }

  // Kullanici tasima bildirimini okuyup kapattiginda.
  if (ilk === 'tasima' && req.method === 'DELETE') {
    veriYeri.bayrakSil(depo.veriKlasoru());
    return yanit(res, 200, { kapatildi: true });
  }

  // Kullanici acilis uyarisini okuyup kapattiginda: serit kalkar ve varsa
  // askiya alinmis otomatik yedekleme yeniden acilir.
  if (ilk === 'acilis' && req.method === 'DELETE') {
    depo.acilisRaporunuKapat();
    return yanit(res, 200, { kapatildi: true });
  }

  if (ilk === 'aktivite' && req.method === 'GET') {
    return yanit(res, 200, aktivite.oku({
      bas: sorgu.get('bas') || undefined,
      bit: sorgu.get('bit') || undefined,
      varlik: sorgu.get('varlik') || undefined,
      id: sorgu.get('id') || undefined,
    }));
  }

  if (KOLEKSIYONLAR.includes(ilk)) {
    const kol = ilk;

    if (!ikinci) {
      if (req.method === 'GET') return yanit(res, 200, depo.listele(kol));
      if (req.method === 'POST') {
        const govde = await govdeOku(req);
        alanlariDenetle(kol, govde);
        dogrula(kol, govde);
        // Dogrudan "Blokajda" olarak olusturulan gorev de baslangic damgasi
        // almali; almazsa tablodaki "N gundur" sayaci o gorevlerde hic
        // gorunmuyordu. PATCH bu damgayi durumYanEtkileri'nden aliyor,
        // POST hicbir yan etkiden gecmiyordu.
        if (kol === 'gorevler' && govde.durum === 'blokajda') {
          govde.blokaj = {
            sebep: govde.blokaj?.sebep ?? '',
            baslangic: govde.blokaj?.baslangic || gunAnahtari(),
            riskId: govde.blokaj?.riskId ?? null,
          };
        }
        if (kol === 'gorevler') gorevGirdisiniDuzelt(govde);
        return yanit(res, 201, depo.ekle(kol, govde));
      }
      throw new ApiHatasi(405, 'Desteklenmeyen metot');
    }

    // Koleksiyon seviyesindeki eylemler (ornegin gorevler/siralama) id
    // sanilmadan once yakalanmali.
    const koleksiyonIsleyici = koleksiyonEylemler.get(`${kol}/${ikinci}`);
    if (koleksiyonIsleyici) {
      eylemMetodunuDenetle(req);
      return yanit(res, 200, await koleksiyonIsleyici({ govde: await govdeOku(req), req }));
    }

    const kayit = depo.getir(kol, ikinci);
    if (!kayit) throw new ApiHatasi(404, 'Kayit bulunamadi');

    if (ucuncu) {
      const ozel = await ozelEylem(req, res, kol, kayit, ucuncu);
      if (ozel) return ozel;
      throw new ApiHatasi(404, `Bilinmeyen eylem: ${ucuncu}`);
    }

    if (req.method === 'GET') return yanit(res, 200, kayit);
    if (req.method === 'PATCH') {
      const govde = await govdeOku(req);
      alanlariDenetle(kol, govde);
      // Yalnizca GOVDEDE gelen alanlar dogrulanir. Birlestirilmis nesne
      // dogrulanirsa, kayitta kalmis kopuk bir referans yuzunden yalnizca
      // basligi degistiren istek bile reddedilir ve kayit salt-okunur olur.
      dogrula(kol, govde, ikinci);
      if (kol === 'gorevler') gorevGirdisiniDuzelt(govde, kayit);

      // Gorevlerde yan etkiler ve kod yenileme ortak planlayicidan geciyor;
      // toplu guncelleme de ayni yerden gecer, ikisi ayrisamaz.
      const uygulanacak =
        kol === 'gorevler' ? gorevDegisimPlani(kayit, govde, gorevPlanAraclari()) : govde;

      return yanit(res, 200, depo.guncelle(kol, ikinci, uygulanacak));
    }
    if (req.method === 'DELETE') {
      silmeOncesi(kol, ikinci);
      depo.sil(kol, ikinci);
      return yanit(res, 200, { silindi: true });
    }
    throw new ApiHatasi(405, 'Desteklenmeyen metot');
  }

  throw new ApiHatasi(404, 'Bilinmeyen API yolu');
}

/**
 * Eylem rotalari (tamamla, geri-al, siralama, toplu-guncelle, arsivle)
 * YALNIZCA POST kabul eder.
 *
 * Neden: `server.mjs`teki Origin / Sec-Fetch-Site denetimi GET ve HEAD'i
 * bilerek muaf tutuyor, gerekcesi "GET okumadir". Ama bu iki isleyici metoda
 * hic bakmiyordu, yalnizca govde okumasini atliyordu -- yani eylemler GET ile
 * de calisiyordu ve denetimin tamamen disindaydi.
 *
 * Somut ornek: `GET /api/gorevler/arsivle` govdesiz cagrilinca `gunSayisi`
 * varsayilani 30'a dusuyor ve 30 gunden eski butun bitmis gorevleri
 * arsivliyordu. Kullanicinin actigi herhangi bir web sayfasindaki tek bir
 *   <img src="http://127.0.0.1:4173/api/gorevler/arsivle">
 * bunu tetiklemeye yetiyordu; yanitin okunamamasi onemsiz, yan etki olusmustu.
 *
 * Arayuz bu rotalari zaten POST ile cagiriyor (durum.js), yani hicbir akis
 * degismiyor.
 */
function eylemMetodunuDenetle(req) {
  if (req.method !== 'POST') {
    throw new ApiHatasi(405, 'Bu islem yalnizca POST ile cagrilabilir.');
  }
}

// Koleksiyona ozel eylemler sonraki fazlarda buraya eklenir
// (gorevler/:id/tamamla, gorevler/:id/tasi).
const ozelEylemler = new Map();
const koleksiyonEylemler = new Map();
const yolEylemler = new Map();

/** Koleksiyona bagli olmayan yol: yolEkle('GET', 'rapor', isleyici) */
export function yolEkle(metot, yol, isleyici) {
  yolEylemler.set(`${metot} /${yol}`, isleyici);
}

export function eylemEkle(kol, ad, isleyici) {
  ozelEylemler.set(`${kol}/${ad}`, isleyici);
}

/** Tek bir kayda degil, koleksiyonun tamamina yonelik eylem. */
export function koleksiyonEylemEkle(kol, ad, isleyici) {
  koleksiyonEylemler.set(`${kol}/${ad}`, isleyici);
}

async function ozelEylem(req, res, kol, kayit, ad) {
  const isleyici = ozelEylemler.get(`${kol}/${ad}`);
  if (!isleyici) return null;
  eylemMetodunuDenetle(req);
  const sonuc = await isleyici({ kayit, govde: await govdeOku(req), req });
  yanit(res, 200, sonuc);
  return true;
}

/** Sunucudan cagrilir. API yolu degilse false doner. */
export async function isle(req, res, url) {
  if (!url.pathname.startsWith('/api/') && url.pathname !== '/api') return false;
  const parcalar = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  try {
    await yonlendir(req, res, parcalar, url.searchParams);
  } catch (hata) {
    const kod = hata instanceof ApiHatasi ? hata.kod : 500;
    if (kod === 500) console.error('[api hatasi]', hata);
    if (res.headersSent) {
      // Ham icerik dalinda (CSV indirme) basliklar gitmis olabilir. Yeni bir
      // yanit yazamayiz; baglantiyi kapatmazsak istek asili kalir.
      res.destroy();
    } else {
      yanit(res, kod, { hata: hata.message });
    }
  }
  return true;
}

export { ApiHatasi };
