// Olcum icin sahte veri uretir. Gercek veriye ASLA dokunmaz: hedef klasoru
// komut satirindan alir ve `PM_DATA` ile izole bir sunucuya verilir.
//
//   node arac/tohumla.mjs /tmp/pm-olcum 500 10 10
//   PM_DATA=/tmp/pm-olcum PM_PORT=4199 node server.mjs
//
// Uretilen dagilim gercekci: gorevlerin bir kismi bitmis, bir kismi blokajda,
// bir kismi tekrarli, bir kisminda aciklama var. Hepsi ayni olsaydi tablo
// gercekte olacagindan ucuz cizilirdi.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const [, , hedef, gorevSayisiHam, projeSayisiHam, kisiSayisiHam] = process.argv;

if (!hedef) {
  console.error('Kullanim: node arac/tohumla.mjs <klasor> [gorev] [proje] [kisi]');
  process.exit(1);
}

const gorevSayisi = Number(gorevSayisiHam) || 500;
const projeSayisi = Number(projeSayisiHam) || 10;
const kisiSayisi = Number(kisiSayisiHam) || 10;

const yeniId = () => crypto.randomBytes(9).toString('base64url');
const simdi = new Date().toISOString();
const gun = (kaydir) => {
  const t = new Date();
  t.setDate(t.getDate() + kaydir);
  return t.toISOString().slice(0, 10);
};

const DURUMLAR = ['backlog', 'yapilacak', 'devam', 'blokajda', 'bitti'];
const ONCELIKLER = ['yuksek', 'orta', 'dusuk'];
const RENKLER = ['#3b62f6', '#7a5af8', '#2f9e5f', '#c98a12', '#d64545', '#0e9aa7', '#e0679a'];

const kisiler = Array.from({ length: kisiSayisi }, (_, i) => ({
  id: yeniId(),
  ad: `Kisi ${i + 1}`,
  olusturma: simdi,
  guncelleme: simdi,
}));

const projeler = Array.from({ length: projeSayisi }, (_, i) => ({
  id: yeniId(),
  ad: `Proje ${i + 1}`,
  kod: `P${String(i + 1).padStart(2, '0')}`,
  renk: RENKLER[i % RENKLER.length],
  sira: i,
  hedefTarih: gun(30 + i),
  saglik: { durum: 'yesil', gerekce: '', guncelleme: null },
  jiraEpik: { anahtar: '', url: '' },
  arsiv: false,
  olusturma: simdi,
  guncelleme: simdi,
}));

const sayaclar = {};
const gorevler = Array.from({ length: gorevSayisi }, (_, i) => {
  const proje = projeler[i % projeSayisi];
  const durum = DURUMLAR[i % DURUMLAR.length];
  sayaclar[proje.kod] = (sayaclar[proje.kod] || 0) + 1;

  return {
    id: yeniId(),
    kod: `${proje.kod}-${sayaclar[proje.kod]}`,
    baslik: `Gorev ${i + 1} — ornek is kaydi`,
    // Her ucte birinde aciklama: "kac satirda 📄 cikiyor" gerceklige yakin olsun.
    aciklama: i % 3 === 0 ? `## Baglam\n\nBu **${i + 1}** numarali kaydin aciklamasi.\n\n- madde\n- madde` : '',
    durum,
    sira: (i + 1) * 1000,
    projeId: proje.id,
    notId: null,
    atananKisiId: i % 4 === 0 ? null : kisiler[i % kisiSayisi].id,
    oncelik: ONCELIKLER[i % ONCELIKLER.length],
    sonTarih: i % 7 === 0 ? null : gun((i % 60) - 20),
    tekrar: i % 11 === 0 ? { tip: 'haftalik', haftaGunleri: [1] } : { tip: 'yok', haftaGunleri: [] },
    linkler: [],
    jiraAnahtari: i % 5 === 0 ? `JIRA-${1000 + i}` : null,
    kaynakId: null,
    blokaj:
      durum === 'blokajda'
        ? { sebep: `Bekleyen konu ${i}`, baslangic: gun(-(i % 20)), riskId: null }
        : null,
    bitis: durum === 'bitti' ? simdi : null,
    sonTamamlanma: null,
    geriAlma: null,
    arsiv: false,
    olusturma: simdi,
    guncelleme: simdi,
  };
});

fs.mkdirSync(hedef, { recursive: true });
fs.writeFileSync(
  path.join(hedef, 'veriler.json'),
  JSON.stringify(
    { surum: 2, sayaclar, kisiler, projeler, milestonelar: [], riskler: [], notlar: [], gorevler },
    null,
    2
  )
);

console.log(
  `  ${hedef}: ${gorevSayisi} gorev, ${projeSayisi} proje, ${kisiSayisi} kisi yazildi.`
);
console.log(`  PM_DATA=${hedef} PM_PORT=4199 node server.mjs`);
