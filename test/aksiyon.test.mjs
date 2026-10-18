import test from 'node:test';
import assert from 'node:assert/strict';
import { aksiyonSatirlari } from '../public/aksiyon.js';

const KISILER = [
  { id: 'k1', ad: 'Deniz Arslan' },
  { id: 'k2', ad: 'Ece Kaya' },
];
const SEC = { kisiler: KISILER, yil: 2026 };

test('aksiyon olmayan satirlari yok sayar', () => {
  const icerik = '## Gündem\n- Normal madde\nDüz metin';
  assert.deepEqual(aksiyonSatirlari(icerik, SEC), []);
});

test('basit aksiyon satirini yakalar', () => {
  const [a] = aksiyonSatirlari('- [ ] Metrikleri çıkar', SEC);
  assert.equal(a.metin, 'Metrikleri çıkar');
  assert.equal(a.tamamlandi, false);
  assert.equal(a.satirNo, 0);
});

test('tamamlanmis aksiyonu isaretler', () => {
  const [a] = aksiyonSatirlari('- [x] Bitti bu', SEC);
  assert.equal(a.tamamlandi, true);
});

test('@ ile kisiyi cozer ve basliktan temizler', () => {
  const [a] = aksiyonSatirlari('- [ ] Dokümanı yaz @Deniz', SEC);
  assert.equal(a.kisiId, 'k1');
  assert.equal(a.metin, 'Dokümanı yaz');
});

test('bilinmeyen kisi null kalir ama ad okunur', () => {
  const [a] = aksiyonSatirlari('- [ ] Bir iş @Kerem', SEC);
  assert.equal(a.kisiId, null);
  assert.equal(a.kisiAdi, 'Kerem');
});

test('oncelik isaretini cozer, Turkce yazimi da kabul eder', () => {
  assert.equal(aksiyonSatirlari('- [ ] X %yuksek', SEC)[0].oncelik, 'yuksek');
  assert.equal(aksiyonSatirlari('- [ ] X %düşük', SEC)[0].oncelik, 'dusuk');
});

test('gun.ay tarihini icinde bulunulan yila gore cozer', () => {
  const [a] = aksiyonSatirlari('- [ ] Sunum hazırla 15.08', SEC);
  assert.equal(a.sonTarih, '2026-08-15');
  assert.equal(a.metin, 'Sunum hazırla');
});

test('yilli ve ISO tarihleri destekler', () => {
  assert.equal(aksiyonSatirlari('- [ ] X 03.09.2027', SEC)[0].sonTarih, '2027-09-03');
  assert.equal(aksiyonSatirlari('- [ ] X 15.08.27', SEC)[0].sonTarih, '2027-08-15');
  assert.equal(aksiyonSatirlari('- [ ] X 2026-12-01', SEC)[0].sonTarih, '2026-12-01');
});

test('gecersiz tarih yok sayilir', () => {
  assert.equal(aksiyonSatirlari('- [ ] Sürüm 15.99', SEC)[0].sonTarih, null);
});

test('tum isaretler birlikte cozulur ve baslik temiz kalir', () => {
  const [a] = aksiyonSatirlari('  - [ ] Funnel raporunu paylaş @Ece %yuksek 20.08', SEC);
  assert.equal(a.metin, 'Funnel raporunu paylaş');
  assert.equal(a.kisiId, 'k2');
  assert.equal(a.oncelik, 'yuksek');
  assert.equal(a.sonTarih, '2026-08-20');
});

test('cok satirli notta satir numaralarini korur', () => {
  const icerik = '## Aksiyonlar\n- [ ] Bir\n- [x] İki\nnot\n- [ ] Üç';
  const hepsi = aksiyonSatirlari(icerik, SEC);
  assert.deepEqual(hepsi.map((a) => a.satirNo), [1, 2, 4]);
  assert.deepEqual(hepsi.map((a) => a.metin), ['Bir', 'İki', 'Üç']);
});

test('bos aksiyon satiri metinsiz doner (sablondaki hazir satir)', () => {
  const [a] = aksiyonSatirlari('- [ ] ', SEC);
  assert.equal(a.metin, '');
});

test('metin icindeki e-posta veya sayi tarih sanilmaz', () => {
  const [a] = aksiyonSatirlari('- [ ] Sürüm 1.2.3 notunu yaz', SEC);
  assert.equal(a.sonTarih, null);
});

// --- #Proje isareti --------------------------------------------------------

const PROJELI = {
  kisiler: [{ id: 'k1', ad: 'Deniz' }],
  projeler: [
    { id: 'p1', ad: 'Ödeme Modülü', kod: 'ODM' },
    { id: 'p2', ad: 'Raporlama', kod: 'RAP' },
  ],
  yil: 2026,
};

test('#kod ile projeyi cozer ve basliktan temizler', () => {
  const [a] = aksiyonSatirlari('- [ ] Faturayi kontrol et #ODM', PROJELI);
  assert.equal(a.projeId, 'p1');
  assert.equal(a.metin, 'Faturayi kontrol et');
});

test('#proje adinin basiyla da eslesir, buyuk/kucuk harf onemsiz', () => {
  assert.equal(aksiyonSatirlari('- [ ] X #raporlama', PROJELI)[0].projeId, 'p2');
  assert.equal(aksiyonSatirlari('- [ ] X #odm', PROJELI)[0].projeId, 'p1');
});

test('eslesmeyen #etiket basliktan silinmez', () => {
  const [a] = aksiyonSatirlari('- [ ] Sprint plani #YOKBOYLE', PROJELI);
  assert.equal(a.projeId, null);
  assert.equal(a.projeEtiketi, 'YOKBOYLE');
  assert.equal(a.metin, 'Sprint plani #YOKBOYLE', 'yazilan bilgi kaybolmamali');
});

test('eslesmeyen @kisi basliktan silinmez', () => {
  // Eskiden kosulsuz siliniyordu: ad hem basliktan uctu hem kimseye atanmadi.
  const [a] = aksiyonSatirlari('- [ ] Bir iş @Kerem', PROJELI);
  assert.equal(a.kisiId, null);
  assert.equal(a.metin, 'Bir iş @Kerem');
});

test('tum isaretler birlikte cozulur', () => {
  const [a] = aksiyonSatirlari('- [ ] Funnel raporu @Deniz #RAP %yuksek 20.08', PROJELI);
  assert.equal(a.metin, 'Funnel raporu');
  assert.equal(a.kisiId, 'k1');
  assert.equal(a.projeId, 'p2');
  assert.equal(a.oncelik, 'yuksek');
  assert.equal(a.sonTarih, '2026-08-20');
});
