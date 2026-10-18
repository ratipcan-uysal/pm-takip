// Veri deposu: data/veriler.json uzerinde bellek ici calisan, her degisiklikte
// atomik olarak diske yazan basit bir store.
//
// Atomik yazma: gecici dosyaya yaz -> rename. Boylece yazma sirasinda program
// olurse veri dosyasi yarim kalmaz.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as aktivite from './aktivite.mjs';
import { bosVeri, migrasyon, KOLEKSIYONLAR, VARSAYILANLAR, IZLENEN_ALANLAR } from './sema.mjs';
import { simdiISO } from './tarih.mjs';

const KOK = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const YEDEK_ARALIGI_DK = 60; // bu sureden once yeni yedek alinmaz
const YEDEK_SAYISI = 20;

let klasorYolu = path.join(KOK, 'data');
let yedekKlasoru = path.join(klasorYolu, 'yedek');
let dosyaYolu = path.join(klasorYolu, 'veriler.json');
let veri = bosVeri();

// Acilis anormalse doldurulur (bozuk dosya / bos dosya / yedekten kurtarma).
// /api/durum uzerinden arayuze tasinip kalici bir serit olarak gosteriliyor.
let acilisRaporu = null;

// Kurtarilacak yedek bulunamadan bos acildiysa rotasyon durur. Aksi halde
// 60 dakikada bir BOS dosya yedek klasorune kopyalanir ve ~20 saat icinde
// iyi kopyalarin hepsi sirayla silinir -- sessiz ve geri donusu olmayan kayip.
let yedekAlmaKapali = false;

function kayitSayisi(v) {
  return KOLEKSIYONLAR.reduce((t, kol) => t + (Array.isArray(v?.[kol]) ? v[kol].length : 0), 0);
}

export function baslat(klasor) {
  if (klasor) klasorYolu = klasor;
  yedekKlasoru = path.join(klasorYolu, 'yedek');
  dosyaYolu = path.join(klasorYolu, 'veriler.json');
  acilisRaporu = null;
  yedekAlmaKapali = false;

  fs.mkdirSync(yedekKlasoru, { recursive: true });
  aktivite.baslat(klasorYolu);

  let ham = null;
  let bozukAd = null;

  if (fs.existsSync(dosyaYolu)) {
    try {
      ham = JSON.parse(fs.readFileSync(dosyaYolu, 'utf8'));
      if (!ham || typeof ham !== 'object' || Array.isArray(ham)) {
        throw new Error('beklenen bicimde degil');
      }
    } catch (hata) {
      // Bozuk dosyayi ezmeyelim: kenara al.
      const bozukYol = path.join(klasorYolu, `veriler.bozuk-${Date.now()}.json`);
      fs.renameSync(dosyaYolu, bozukYol);
      console.error(`[uyari] veriler.json okunamadi (${hata.message}). Dosya su adrese tasindi: ${bozukYol}`);
      bozukAd = path.basename(bozukYol);
      ham = null;
    }
  }

  veri = migrasyon(ham);

  // Iki ayri felaket, tek belirti: veri bos.
  //   1) Dosya bozuldu ve yukarida kenara alindi.
  //   2) Dosya ayristirilabiliyor ama icerigi ucmus (yarim yazma, elektrik
  //      kesintisi). Bu ikincisi eskiden hic fark edilmiyordu; uygulama uyari
  //      bile vermeden bos aciliyordu.
  //
  // Kullanicinin kendi eliyle her seyi silmis olmasindan ayirt etmek icin
  // `surum` damgasina bakiyoruz: bizim yazdigimiz her dosyada bu alan var.
  // Damgali ve bos bir dosya "kullanici temizledi" demektir, dokunmuyoruz.
  const supheli = kayitSayisi(veri) === 0 && (ham === null || typeof ham.surum !== 'number');

  if (supheli) {
    const yedek = kurtarilabilirYedek();
    if (yedek) {
      veri = migrasyon(yedek.veri);
      acilisRaporu = {
        tip: 'kurtarildi',
        dosya: yedek.dosya,
        tarih: yedek.tarih,
        sayi: kayitSayisi(veri),
        bozukDosya: bozukAd,
      };
      console.error(
        `[kurtarma] veri dosyasi bostu; ${yedek.dosya} yedeginden ${acilisRaporu.sayi} kayit geri yuklendi.`
      );
    } else if (bozukAd) {
      yedekAlmaKapali = true;
      acilisRaporu = { tip: 'bos', bozukDosya: bozukAd };
      console.error('[uyari] kurtarilabilir yedek bulunamadi; bu oturumda otomatik yedekleme kapali.');
    }
  }

  yaz();
  return veri;
}

/** Acilista bir anormallik olduysa arayuze tasinacak rapor, yoksa null. */
export function acilisDurumu() {
  return acilisRaporu;
}

/** Kullanici durumu gordukten sonra serit kapansin ve rotasyon yeniden acilsin. */
export function acilisRaporunuKapat() {
  acilisRaporu = null;
  yedekAlmaKapali = false;
}

/** yedek/ icindeki kopyalar, yeniden eskiye. Ayarlar ekrani bunu listeliyor. */
export function yedekListesi() {
  let dosyalar;
  try {
    dosyalar = fs
      .readdirSync(yedekKlasoru)
      .filter((a) => a.startsWith('veriler-') && a.endsWith('.json'))
      .sort()
      .reverse();
  } catch {
    return [];
  }

  return dosyalar.map((dosya) => {
    const yol = path.join(yedekKlasoru, dosya);
    try {
      const icerik = JSON.parse(fs.readFileSync(yol, 'utf8'));
      return {
        dosya,
        tarih: fs.statSync(yol).mtime.toISOString(),
        sayi: kayitSayisi(icerik),
        gecerli: true,
      };
    } catch {
      return { dosya, tarih: null, sayi: 0, gecerli: false };
    }
  });
}

/** En yeni, gecerli ve icinde kayit olan yedegi okur. */
function kurtarilabilirYedek() {
  for (const y of yedekListesi()) {
    if (!y.gecerli || y.sayi === 0) continue;
    try {
      const veri = JSON.parse(fs.readFileSync(path.join(yedekKlasoru, y.dosya), 'utf8'));
      return { ...y, veri };
    } catch {
      // Listeleme ile okuma arasinda dosya degismis olabilir; sonrakine gec.
    }
  }
  return null;
}

/** Ayarlar ekranindan secilen otomatik yedegi geri yukler. */
export function yedektenGeriYukle(dosya) {
  // Yol gezinmesine karsi: yalnizca listelenen dosya adlari kabul edilir.
  if (!yedekListesi().some((y) => y.dosya === dosya)) {
    throw new Error('yedek bulunamadi');
  }
  const icerik = JSON.parse(fs.readFileSync(path.join(yedekKlasoru, dosya), 'utf8'));
  return tumVeriyiDegistir(icerik);
}

export function tumVeri() {
  return veri;
}

export function veriYolu() {
  return dosyaYolu;
}

export function veriKlasoru() {
  return klasorYolu;
}

export function yedekYolu() {
  return yedekKlasoru;
}

/** Tum veriyi topluca degistirir (yedekten geri yukleme icin). */
export function tumVeriyiDegistir(yeni) {
  // Kurtarilamayan bir acilistan sonra rotasyon kapali; bos durumu yedeklemeyelim.
  if (!yedekAlmaKapali) yedekAl(true);
  veri = migrasyon(yeni);
  yaz();
  aktivite.yaz({ varlik: 'sistem', id: '-', alan: '_geri_yukle' });
  // Geri yukleme yapildiysa ortalik toplandi: serit kalksin, rotasyon acilsin.
  acilisRaporunuKapat();
  return veri;
}

function yedekAl(zorla = false) {
  if (!fs.existsSync(dosyaYolu)) return;
  try {
    const mevcut = fs
      .readdirSync(yedekKlasoru)
      .filter((a) => a.startsWith('veriler-') && a.endsWith('.json'))
      .sort();

    if (!zorla && mevcut.length) {
      const sonYol = path.join(yedekKlasoru, mevcut[mevcut.length - 1]);
      const yasDk = (Date.now() - fs.statSync(sonYol).mtimeMs) / 60000;
      if (yasDk < YEDEK_ARALIGI_DK) return;
    }

    const damga = simdiISO().replace(/[:.]/g, '-');
    fs.copyFileSync(dosyaYolu, path.join(yedekKlasoru, `veriler-${damga}.json`));

    const guncelListe = fs
      .readdirSync(yedekKlasoru)
      .filter((a) => a.startsWith('veriler-') && a.endsWith('.json'))
      .sort();
    for (const eski of guncelListe.slice(0, Math.max(0, guncelListe.length - YEDEK_SAYISI))) {
      fs.unlinkSync(path.join(yedekKlasoru, eski));
    }
  } catch (hata) {
    console.error('[uyari] yedek alinamadi:', hata.message);
  }
}

/**
 * Windows'ta antivirus taramasi ya da OneDrive senkronu dosyayi bir an kilitleyip
 * rename'i EPERM/EBUSY ile dusurebiliyor. Birkac kez yeniden deniyoruz; yine
 * olmazsa hata yukari cikar (sessizce veri kaybetmektense gurultulu hata).
 */
function yenidenAdlandir(kaynak, hedef, kalanDeneme = 3) {
  try {
    fs.renameSync(kaynak, hedef);
  } catch (hata) {
    const gecici = hata.code === 'EPERM' || hata.code === 'EBUSY' || hata.code === 'EACCES';
    if (!gecici || kalanDeneme <= 0) throw hata;
    // Kisa, bloklayan bekleme: yazma yolu zaten senkron.
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    yenidenAdlandir(kaynak, hedef, kalanDeneme - 1);
  }
}

function yaz() {
  if (!yedekAlmaKapali) yedekAl();
  const gecici = dosyaYolu + '.tmp';
  // tmp+rename sirayi garanti eder ama DAYANIKLILIGI etmez: bircok dosya
  // sistemi rename'i veriden once kalici kilabiliyor, elektrik kesintisinde
  // geriye sifir uzunluklu bir veriler.json kaliyor. fsync bunu kapatiyor;
  // yazma yolu zaten senkron, olculen 4.9 ms'nin yaninda maliyeti ihmal edilebilir.
  const fd = fs.openSync(gecici, 'w');
  try {
    fs.writeFileSync(fd, JSON.stringify(veri, null, 2));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  yenidenAdlandir(gecici, dosyaYolu);
}

export function yeniId() {
  return crypto.randomBytes(9).toString('base64url');
}

/**
 * Okunabilir gorev kodu uretir: proje kodu + artan sayi (ODM-14).
 * Sayaclar veride tutulur, boylece silinen gorevin numarasi tekrar kullanilmaz.
 */
export function yeniGorevKodu(projeId) {
  const proje = projeId ? veri.projeler.find((p) => p.id === projeId) : null;
  const onEk = (proje?.kod || 'GEN').toUpperCase();
  const sonraki = (veri.sayaclar[onEk] || 0) + 1;
  veri.sayaclar[onEk] = sonraki;
  return `${onEk}-${sonraki}`;
}

function etiketAl(kol, kayit) {
  if (kol === 'gorevler') return kayit.kod;
  if (kol === 'projeler' || kol === 'kisiler' || kol === 'milestonelar') return kayit.ad;
  return kayit.baslik;
}

function farkliMi(a, b) {
  if (a === b) return false;
  return JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);
}

export function listele(kol) {
  return veri[kol] || [];
}

export function getir(kol, id) {
  return (veri[kol] || []).find((k) => k.id === id) || null;
}

export function ekle(kol, nesne) {
  if (!KOLEKSIYONLAR.includes(kol)) throw new Error(`bilinmeyen koleksiyon: ${kol}`);
  const simdi = simdiISO();
  const kayit = {
    ...VARSAYILANLAR[kol](),
    ...nesne,
    id: yeniId(),
    olusturma: simdi,
    guncelleme: simdi,
  };
  if (kol === 'gorevler' && !kayit.kod) kayit.kod = yeniGorevKodu(kayit.projeId);
  // Yeni gorev ilk durumuna simdi girdi; "kac gundur" sayaci burada basliyor.
  if (kol === 'gorevler' && !kayit.durumDegisim) kayit.durumDegisim = simdi;
  veri[kol].push(kayit);
  yaz();
  aktivite.yaz({ varlik: kol, id: kayit.id, etiket: etiketAl(kol, kayit), alan: '_olustur' });
  return kayit;
}

/**
 * Kaydi yerinde degistirir ve gunluk satirlarini uretir -- DISKE YAZMAZ.
 *
 * `guncelle` ile `topluGuncelle` arasindaki ortak dikis. Toplu islem kendi
 * diff mantigini yazsaydi `IZLENEN_ALANLAR` iki yerde takip edilirdi.
 */
function kaydiUygula(kol, id, degisiklikler) {
  const kayit = getir(kol, id);
  if (!kayit) return null;

  const izlenen = IZLENEN_ALANLAR[kol] || [];
  const gunlukKayitlari = [];
  for (const [alan, yeniDeger] of Object.entries(degisiklikler)) {
    // `__proto__` duz atamada Object.prototype'in setter'ini cagirir ve o
    // kaydin prototipini degistirir. Global kirlenme degil ama kayit
    // JSON.stringify'da alanlarini kaybedebiliyor -- guard zaten burada,
    // ismi eklemek yetiyor.
    if (alan === 'id' || alan === 'olusturma' || alan === '__proto__') continue;
    if (izlenen.includes(alan) && farkliMi(kayit[alan], yeniDeger)) {
      gunlukKayitlari.push({
        varlik: kol,
        id,
        etiket: etiketAl(kol, kayit),
        alan,
        eski: kayit[alan] ?? null,
        yeni: yeniDeger ?? null,
      });
    }
    kayit[alan] = yeniDeger;
  }
  kayit.guncelleme = simdiISO();
  return { kayit, gunlukKayitlari };
}

export function guncelle(kol, id, degisiklikler) {
  const sonuc = kaydiUygula(kol, id, degisiklikler);
  if (!sonuc) return null;
  yaz();
  aktivite.yazCoklu(sonuc.gunlukKayitlari);
  return sonuc.kayit;
}

/**
 * Birden fazla kaydi TEK dosya yazmasiyla gunceller.
 *
 * `guncelle`yi N kez cagirmak N tam dosya yazmasi + N fsync demek ve dongu
 * ortasinda bir hata yarim uygulanmis durum birakir. Burada tum kayitlar once
 * bellekte degisiyor, sonra bir kez yaziliyor.
 *
 * `depo.toplu()` de tek yazma veriyor ama aktivite gunlugunu tamamen atliyor;
 * o yol secilseydi haftalik rapor toplu yapilan her degisiklige kor kalirdi.
 *
 * Degisiklikler CAGIRAN tarafindan hesaplanmis olmali: yan etkiler kaydin o
 * anki halini gerektiriyor ve kod uretimi `veri.sayaclar`i artiriyor -- ikisi
 * de ayni yazmaya girmeli.
 *
 * @param {string} kol
 * @param {{id:string, degisiklikler:object, gunluk?:object[]}[]} islemler
 *        `gunluk`: alan diffinden turemeyen ek satirlar (ornegin _tamamla).
 * @returns {{kayitlar:object[], bulunamayan:string[]}}
 */
export function topluGuncelle(kol, islemler) {
  const kayitlar = [];
  const bulunamayan = [];
  const gunluk = [];

  for (const { id, degisiklikler, gunluk: ek } of islemler) {
    const sonuc = kaydiUygula(kol, id, degisiklikler);
    if (!sonuc) {
      bulunamayan.push(id);
      continue;
    }
    kayitlar.push(sonuc.kayit);
    gunluk.push(...sonuc.gunlukKayitlari, ...(ek || []));
  }

  yaz();
  // yazCoklu partideki tum satirlara ayni ts damgasini basiyor: toplu islem
  // gunlukte tek bir olay olarak okunabiliyor.
  aktivite.yazCoklu(gunluk);
  return { kayitlar, bulunamayan };
}

export function sil(kol, id) {
  const dizin = (veri[kol] || []).findIndex((k) => k.id === id);
  if (dizin === -1) return false;
  const [kayit] = veri[kol].splice(dizin, 1);
  yaz();
  aktivite.yaz({ varlik: kol, id, etiket: etiketAl(kol, kayit), alan: '_sil' });
  return true;
}

/** Tek yazma ile birden fazla kaydi degistirmek icin (ornegin board siralama). */
export function toplu(islem) {
  const sonuc = islem(veri);
  yaz();
  return sonuc;
}
