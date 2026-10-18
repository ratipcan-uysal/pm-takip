// Degisiklik gunlugu: data/aktivite.jsonl (satir basina bir JSON kaydi).
//
// Ayri ve append-only tutulmasinin sebebi, her kucuk degisiklikte tum gunlugu
// yeniden yazmamak. Haftalik statu raporu dogrudan bu dosyadan uretilir.

import fs from 'node:fs';
import path from 'node:path';
import { simdiISO } from './tarih.mjs';

let dosyaYolu = null;

// Gunluk append-only ve her rapor uretiminde bastan sona okunuyor. Sinirsiz
// buyumesin diye acilista eski satirlar bir kez kirpiliyor.
const SAKLAMA_GUNU = 180;

export function baslat(veriKlasoru) {
  dosyaYolu = path.join(veriKlasoru, 'aktivite.jsonl');
  if (!fs.existsSync(dosyaYolu)) {
    fs.writeFileSync(dosyaYolu, '');
    return;
  }
  kirp();
}

/** SAKLAMA_GUNU'nden eski satirlari atar. Yalnizca gerekiyorsa dosyayi yazar. */
export function kirp(saklamaGunu = SAKLAMA_GUNU) {
  if (!dosyaYolu || !fs.existsSync(dosyaYolu)) return { atilan: 0 };

  try {
    const esik = new Date(Date.now() - saklamaGunu * 86400000).toISOString().slice(0, 10);
    const satirlar = fs.readFileSync(dosyaYolu, 'utf8').split('\n').filter((s) => s.trim());
    const kalanlar = satirlar.filter((satir) => {
      // Bozuk satirlari da bu vesileyle temizliyoruz.
      const damga = satir.slice(0, 40).match(/"ts":"(\d{4}-\d{2}-\d{2})/);
      return damga ? damga[1] >= esik : false;
    });

    const atilan = satirlar.length - kalanlar.length;
    if (atilan > 0) {
      const gecici = dosyaYolu + '.tmp';
      fs.writeFileSync(gecici, kalanlar.length ? kalanlar.join('\n') + '\n' : '');
      fs.renameSync(gecici, dosyaYolu);
    }
    return { atilan };
  } catch (hata) {
    console.error('[uyari] aktivite gunlugu kirpilamadi:', hata.message);
    return { atilan: 0 };
  }
}

/**
 * Tek bir alan degisikligini gunluge ekler.
 * @param {{varlik:string,id:string,kod?:string,ad?:string,alan:string,eski?:any,yeni?:any}} kayit
 */
export function yaz(kayit) {
  if (!dosyaYolu) return;
  const satir = JSON.stringify({ ts: simdiISO(), ...kayit });
  fs.appendFileSync(dosyaYolu, satir + '\n');
}

export function yazCoklu(kayitlar) {
  if (!dosyaYolu || !kayitlar.length) return;
  const ts = simdiISO();
  const metin = kayitlar.map((k) => JSON.stringify({ ts, ...k })).join('\n') + '\n';
  fs.appendFileSync(dosyaYolu, metin);
}

/**
 * Gunlugu okur ve filtreler.
 * @param {{bas?:string,bit?:string,varlik?:string,id?:string}} filtre
 *        bas/bit gun anahtari ("YYYY-MM-DD"); bit dahildir.
 */
export function oku(filtre = {}) {
  if (!dosyaYolu || !fs.existsSync(dosyaYolu)) return [];
  const satirlar = fs.readFileSync(dosyaYolu, 'utf8').split('\n');
  const sonuc = [];
  for (const satir of satirlar) {
    if (!satir.trim()) continue;
    let kayit;
    try {
      kayit = JSON.parse(satir);
    } catch {
      continue; // bozuk satir gunlugu tumden bozmasin
    }
    const gun = String(kayit.ts || '').slice(0, 10);
    if (filtre.bas && gun < filtre.bas) continue;
    if (filtre.bit && gun > filtre.bit) continue;
    if (filtre.varlik && kayit.varlik !== filtre.varlik) continue;
    if (filtre.id && kayit.id !== filtre.id) continue;
    sonuc.push(kayit);
  }
  return sonuc;
}
