import test from 'node:test';
import assert from 'node:assert/strict';
import { sonrakiTarih } from '../src/tekrar.mjs';

// 2026-08-09 bir Pazar. Pazartesi = 1 ... Pazar = 7.
const BUGUN = '2026-08-09';

test('tekrar yoksa null doner', () => {
  assert.equal(sonrakiTarih({ tip: 'yok' }, '2026-08-09', BUGUN), null);
  assert.equal(sonrakiTarih(null, '2026-08-09', BUGUN), null);
});

test('gunluk: bir sonraki gune atar', () => {
  assert.equal(sonrakiTarih({ tip: 'gunluk' }, '2026-08-09', BUGUN), '2026-08-10');
});

test('gunluk: cok gecikmis gorev bugunun ilerisine atlar, gecikmis kalmaz', () => {
  assert.equal(sonrakiTarih({ tip: 'gunluk' }, '2026-07-01', BUGUN), '2026-08-10');
});

test('haftalik: gun secilmemisse 7 gun sonrasi', () => {
  assert.equal(sonrakiTarih({ tip: 'haftalik' }, '2026-08-09', BUGUN), '2026-08-16');
});

test('haftalik: gecikmis gorevde 7 gunluk ritim korunur ve ileri atlar', () => {
  // 26 Temmuz Pazar -> +7 = 2 Agustos (hala gecmis) -> +7 = 9 Agustos (bugun,
  // gecerli degil) -> +7 = 16 Agustos
  assert.equal(sonrakiTarih({ tip: 'haftalik' }, '2026-07-26', BUGUN), '2026-08-16');
});

test('haftalik: secili gunlerde bir sonraki eslesen gune gider', () => {
  // Pazartesi(1) ve Persembe(4). Bugun Pazar -> sonraki Pazartesi 10 Agustos.
  assert.equal(
    sonrakiTarih({ tip: 'haftalik', haftaGunleri: [1, 4] }, '2026-08-06', BUGUN),
    '2026-08-10'
  );
});

test('haftalik: ayni hafta icinde bir sonraki secili gune gecer', () => {
  // Bugun Pazartesi 10 Agustos, gunler Pzt+Per -> sonraki Persembe 13 Agustos.
  assert.equal(
    sonrakiTarih({ tip: 'haftalik', haftaGunleri: [1, 4] }, '2026-08-10', '2026-08-10'),
    '2026-08-13'
  );
});

test('aylik: bir sonraki aya tasir', () => {
  assert.equal(sonrakiTarih({ tip: 'aylik' }, '2026-08-15', BUGUN), '2026-09-15');
});

test('aylik: kisa aylarda ayin son gunune kirpilir', () => {
  // 31 Ocak + 1 ay -> 28 Subat (2026 arti yil degil)
  assert.equal(sonrakiTarih({ tip: 'aylik' }, '2026-01-31', '2026-01-31'), '2026-02-28');
});

test('saat kismi korunur', () => {
  assert.equal(
    sonrakiTarih({ tip: 'gunluk' }, '2026-08-09T09:30', BUGUN),
    '2026-08-10T09:30'
  );
});

test('tarihsiz tekrarli gorev bugunden ilerler', () => {
  assert.equal(sonrakiTarih({ tip: 'gunluk' }, null, BUGUN), '2026-08-10');
});

test('gelecekteki tarih ritmi bozmadan ilerler', () => {
  assert.equal(sonrakiTarih({ tip: 'gunluk' }, '2026-08-20', BUGUN), '2026-08-21');
});
