import test from 'node:test';
import assert from 'node:assert/strict';
import { raporUret } from '../src/rapor.mjs';

const BUGUN = '2026-08-09';
const BAS = '2026-08-03';
const BIT = '2026-08-09';

function veriKur(uzat = {}) {
  return {
    projeler: [
      {
        id: 'p1',
        ad: 'Ödeme Modülü',
        kod: 'ODM',
        arsiv: false,
        hedefTarih: '2026-09-30',
        saglik: { durum: 'sari', gerekce: 'Hukuk onayı gecikiyor' },
      },
    ],
    kisiler: [{ id: 'k1', ad: 'Deniz Arslan' }],
    milestonelar: [],
    riskler: [],
    notlar: [],
    gorevler: [],
    ...uzat,
  };
}

const gorev = (uzat) => ({
  id: 'g' + Math.abs(uzat.kod?.length || 1),
  kod: 'ODM-1',
  baslik: 'İş',
  durum: 'yapilacak',
  projeId: 'p1',
  atananKisiId: null,
  sonTarih: null,
  blokaj: null,
  bitis: null,
  ...uzat,
});

function uret(veri, aktiviteler = []) {
  return raporUret({ veri, aktiviteler, bas: BAS, bit: BIT, bugun: BUGUN });
}

test('bos veride tum bolumler "yok" ile cikar', () => {
  const metin = uret(veriKur());
  assert.match(metin, /# Haftalık Statü — 3 Ağu 2026 – 9 Ağu 2026/);
  assert.match(metin, /## Bu dönem bitenler \(0\)/);
  assert.match(metin, /## Blokajdakiler \(0\)/);
  assert.match(metin, /_yok_/);
});

test('proje sagligi, gerekce ve hedef tarih satiri yazilir', () => {
  const metin = uret(veriKur());
  assert.match(metin, /🟡 \*\*Ödeme Modülü\*\* — Riskli/);
  assert.match(metin, /Hukuk onayı gecikiyor/);
  assert.match(metin, /hedef 30 Eyl 2026 \(52 gün kaldı\)/);
});

test('donem icinde bitene gecen gorev aktivite gunlugunden bulunur', () => {
  const veri = veriKur({
    gorevler: [gorev({ id: 'g1', kod: 'ODM-7', baslik: 'Sözleşme', durum: 'bitti' })],
  });
  const aktiviteler = [
    { varlik: 'gorevler', id: 'g1', alan: 'durum', eski: 'devam', yeni: 'bitti', ts: '2026-08-05T10:00:00Z' },
  ];
  const metin = uret(veri, aktiviteler);
  assert.match(metin, /## Bu dönem bitenler \(1\)/);
  assert.match(metin, /\*\*ODM-7\*\* Sözleşme/);
});

test('gunluk yoksa bitis damgasi yedek kaynak olur', () => {
  const veri = veriKur({
    gorevler: [gorev({ id: 'g1', kod: 'ODM-8', durum: 'bitti', bitis: '2026-08-06T09:00:00Z' })],
  });
  assert.match(uret(veri), /## Bu dönem bitenler \(1\)/);
});

test('donem disinda biten gorev sayilmaz', () => {
  const veri = veriKur({
    gorevler: [gorev({ id: 'g1', durum: 'bitti', bitis: '2026-07-20T09:00:00Z' })],
  });
  assert.match(uret(veri), /## Bu dönem bitenler \(0\)/);
});

test('bittiye gecip sonra yeniden acilan gorev bitenlerde gorunmez', () => {
  const veri = veriKur({ gorevler: [gorev({ id: 'g1', durum: 'devam' })] });
  const aktiviteler = [
    { varlik: 'gorevler', id: 'g1', alan: 'durum', yeni: 'bitti', ts: '2026-08-04T10:00:00Z' },
    { varlik: 'gorevler', id: 'g1', alan: 'durum', yeni: 'devam', ts: '2026-08-07T10:00:00Z' },
  ];
  assert.match(uret(veri, aktiviteler), /## Bu dönem bitenler \(0\)/);
});

test('blokajdaki gorev sebebi ve kac gundur oldugu ile yazilir', () => {
  const veri = veriKur({
    gorevler: [
      gorev({
        id: 'g1',
        kod: 'ODM-3',
        baslik: 'Sağlayıcı sözleşmesi',
        durum: 'blokajda',
        atananKisiId: 'k1',
        blokaj: { sebep: 'Hukuk onayı bekliyor', baslangic: '2026-07-28' },
      }),
    ],
  });
  const metin = uret(veri);
  assert.match(metin, /## Blokajdakiler \(1\)/);
  assert.match(metin, /\*\*ODM-3\*\* Sağlayıcı sözleşmesi \(Deniz Arslan\) — Hukuk onayı bekliyor \(12 gündür\)/);
});

test('geciken gorev kac gun gecikti bilgisiyle listelenir', () => {
  const veri = veriKur({
    gorevler: [gorev({ id: 'g1', kod: 'ODM-5', durum: 'devam', sonTarih: '2026-08-06' })],
  });
  const metin = uret(veri);
  assert.match(metin, /## Gecikenler \(1\)/);
  assert.match(metin, /3 gün gecikti/);
});

test('bitmis gorev geciken sayilmaz', () => {
  const veri = veriKur({
    gorevler: [gorev({ id: 'g1', durum: 'bitti', sonTarih: '2026-08-01' })],
  });
  assert.match(uret(veri), /## Gecikenler \(0\)/);
});

test('30 gun icindeki milestone listelenir, sonrasi listelenmez', () => {
  const veri = veriKur({
    milestonelar: [
      { id: 'm1', projeId: 'p1', ad: 'Canlıya çıkış', tarih: '2026-08-20', tamamlandi: false },
      { id: 'm2', projeId: 'p1', ad: 'Çok ileri', tarih: '2026-12-01', tamamlandi: false },
      { id: 'm3', projeId: 'p1', ad: 'Bitmiş olan', tarih: '2026-08-12', tamamlandi: true },
    ],
  });
  const metin = uret(veri);
  assert.match(metin, /## Yaklaşan milestone’lar \(1\)/);
  assert.match(metin, /\*\*Canlıya çıkış\*\* \(Ödeme Modülü\) — 20 Ağu 2026, 11 gün/);
});

test('acik riskler listelenir, kapanmis olanlar gizlenir', () => {
  const veri = veriKur({
    riskler: [
      { id: 'r1', projeId: 'p1', tip: 'risk', baslik: 'PSP oranları', acilis: '2026-08-01', kapanis: null, sahipKisiId: 'k1' },
      { id: 'r2', projeId: 'p1', tip: 'blokaj', baslik: 'Kapanmış', acilis: '2026-07-01', kapanis: '2026-08-02' },
    ],
  });
  const metin = uret(veri);
  assert.match(metin, /## Açık risk ve blokajlar \(1\)/);
  assert.match(metin, /\*\*Risk\*\* PSP oranları \(Ödeme Modülü\) · Deniz Arslan · 8 gündür açık/);
  assert.doesNotMatch(metin, /Kapanmış/);
});

test('birden fazla proje varsa gorevler proje basliklari altinda gruplanir', () => {
  const veri = veriKur({
    projeler: [
      { id: 'p1', ad: 'Ödeme Modülü', kod: 'ODM', arsiv: false, saglik: { durum: 'yesil' } },
      { id: 'p2', ad: 'Mobil', kod: 'MOB', arsiv: false, saglik: { durum: 'yesil' } },
    ],
    gorevler: [
      gorev({ id: 'g1', kod: 'ODM-1', durum: 'devam', projeId: 'p1' }),
      gorev({ id: 'g2', kod: 'MOB-1', durum: 'devam', projeId: 'p2' }),
    ],
  });
  const metin = uret(veri);
  assert.match(metin, /- \*\*Mobil\*\*\n {2}- \*\*MOB-1\*\*/);
  assert.match(metin, /- \*\*Ödeme Modülü\*\*\n {2}- \*\*ODM-1\*\*/);
});

test('arsivlenmis proje statuye girmez', () => {
  const veri = veriKur({
    projeler: [{ id: 'p1', ad: 'Eski', kod: 'ESK', arsiv: true, saglik: { durum: 'yesil' } }],
  });
  assert.doesNotMatch(uret(veri), /## Projeler/);
});

// --- Beklenenler ------------------------------------------------------------

test('beklenenler bolumu kimden ne kadar suredir bekledigini yaziyor', () => {
  const veri = veriKur({
    gorevler: [
      gorev({
        id: 'g1',
        kod: 'ODM-7',
        baslik: 'Sözleşme',
        durum: 'devam',
        bekleme: { kim: 'Hukuk', konu: 'onay', baslangic: '2026-07-30', hatirlat: null },
      }),
    ],
  });
  const metin = uret(veri);
  assert.match(metin, /## Beklenenler \(1\)/);
  assert.match(metin, /\*\*ODM-7\*\* Sözleşme — \*\*Hukuk\*\* · onay \(10 gündür\)/);
});

test('bitmis ve arsivlenmis gorevler beklenenlere girmez', () => {
  const bekleme = { kim: 'Ali', konu: 'x', baslangic: '2026-07-30', hatirlat: null };
  const veri = veriKur({
    gorevler: [
      gorev({ id: 'g1', kod: 'ODM-1', durum: 'bitti', bekleme }),
      gorev({ id: 'g2', kod: 'ODM-2', durum: 'devam', arsiv: true, bekleme }),
    ],
  });
  assert.match(uret(veri), /## Beklenenler \(0\)/);
});

test('bekleme raporda blokajdan AYRI bir bolumde duruyor', () => {
  const veri = veriKur({
    gorevler: [
      gorev({
        id: 'g1',
        kod: 'ODM-1',
        durum: 'blokajda',
        blokaj: { sebep: 'API hazır değil', baslangic: '2026-08-01' },
      }),
      gorev({
        id: 'g2',
        kod: 'ODM-2',
        durum: 'devam',
        bekleme: { kim: 'Ali', konu: 'geri dönüş', baslangic: '2026-08-05', hatirlat: null },
      }),
    ],
  });
  const metin = uret(veri);
  // Ikisi ayni sorunun iki farkli siddeti; statuyu okuyan icin ayni satirda
  // gorunmeleri "is durdu mu durmadi mi" sorusunu belirsiz birakirdi.
  assert.match(metin, /## Blokajdakiler \(1\)[\s\S]*ODM-1/);
  assert.match(metin, /## Beklenenler \(1\)[\s\S]*ODM-2/);
  assert.doesNotMatch(metin.split('## Blokajdakiler')[1].split('##')[0], /ODM-2/);
});

// --- Arsiv suzgecleri --------------------------------------------------------
//
// Bir projeyi ya da gorevi arsivlemek Bugun ekranini temizliyordu ama raporda
// hersey duruyordu: ayni projeye Projeler ekrani "12/40", rapor "12/95"
// diyordu -- ve disariya gonderilen sayi ikincisiydi.

test('arşivlenmiş görev devam/gecikenler/blokajda listelerine girmez', () => {
  const veri = veriKur({
    gorevler: [
      gorev({ id: 'g1', kod: 'ODM-1', durum: 'devam', arsiv: true }),
      gorev({ id: 'g2', kod: 'ODM-2', durum: 'blokajda', arsiv: true, blokaj: { sebep: 'x' } }),
      gorev({ id: 'g3', kod: 'ODM-3', durum: 'yapilacak', sonTarih: '2026-07-01', arsiv: true }),
      gorev({ id: 'g4', kod: 'ODM-4', durum: 'devam' }),
    ],
  });
  const metin = uret(veri);

  assert.match(metin, /## Devam edenler \(1\)/);
  assert.match(metin, /## Blokajdakiler \(0\)/);
  assert.match(metin, /## Gecikenler \(0\)/);
  assert.doesNotMatch(metin, /ODM-1|ODM-2|ODM-3/);
});

test('proje sayacı arşivlenmiş görevleri saymaz', () => {
  const veri = veriKur({
    gorevler: [
      gorev({ id: 'g1', kod: 'ODM-1', durum: 'bitti' }),
      gorev({ id: 'g2', kod: 'ODM-2', durum: 'devam' }),
      gorev({ id: 'g3', kod: 'ODM-3', durum: 'bitti', arsiv: true }),
      gorev({ id: 'g4', kod: 'ODM-4', durum: 'bitti', arsiv: true }),
    ],
  });
  // Projeler ekraniyla ayni kural: 4 kayittan 2'si arsivli -> 1/2.
  assert.match(uret(veri), /· 1\/2 görev bitti/);
});

test('arşivlenmiş projenin milestone ve riski rapora girmez', () => {
  const veri = veriKur({
    projeler: [{ id: 'p9', ad: 'Kapanan', kod: 'KPN', arsiv: true, saglik: { durum: 'yesil' } }],
    milestonelar: [{ id: 'm1', projeId: 'p9', ad: 'Lansman', tarih: '2026-08-20', tamamlandi: false }],
    riskler: [{ id: 'r1', projeId: 'p9', tip: 'risk', baslik: 'Eski risk', acilis: '2026-08-01' }],
  });
  const metin = uret(veri);

  assert.match(metin, /## Yaklaşan milestone’lar \(0\)/);
  assert.match(metin, /## Açık risk ve blokajlar \(0\)/);
  assert.doesNotMatch(metin, /Lansman|Eski risk/);
});

test('"bu dönem bitenler" arşiv süzgecinden GEÇMEZ', () => {
  // Bitmis gorevler 168 saat sonra kendiliginden arsivleniyor. Suzseydik
  // 7 gunden eski hicbir donemin raporunda tamamlanan is gorunmezdi.
  const veri = veriKur({
    gorevler: [
      gorev({ id: 'g1', kod: 'ODM-9', durum: 'bitti', bitis: '2026-08-05T10:00:00Z', arsiv: true }),
    ],
  });
  const metin = uret(veri);
  assert.match(metin, /## Bu dönem bitenler \(1\)/);
  assert.match(metin, /ODM-9/);
});
