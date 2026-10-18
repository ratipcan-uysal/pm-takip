// src/tarih.mjs -- dogrudan testi yoktu, yalnizca tekrar/rapor uzerinden
// dolayli kapsaniyordu. Saat dilimi kaymalari ve ay sonu kirpmasi burada.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  gunAnahtari, gunKismi, guneCevir, gunFarki, gunEkle, ayEkle,
  gunuDegistir, haftaGunu, haftaBasi,
} from '../src/tarih.mjs';

test('gunAnahtari yerel saate gore bicimlendirir', () => {
  assert.equal(gunAnahtari(new Date(2026, 7, 9)), '2026-08-09');
  // Gecenin son dakikasi: UTC'ye cevrilseydi ertesi gune kayabilirdi.
  assert.equal(gunAnahtari(new Date(2026, 0, 1, 23, 59)), '2026-01-01');
});

test('gunKismi saat kismini atar', () => {
  assert.equal(gunKismi('2026-08-15T14:30'), '2026-08-15');
  assert.equal(gunKismi('2026-08-15'), '2026-08-15');
  assert.equal(gunKismi(null), null);
  assert.equal(gunKismi(''), null);
});

test('guneCevir gecersiz girdide null doner', () => {
  assert.equal(guneCevir('yarın'), null);
  assert.equal(guneCevir('15.08.2026'), null);
  assert.equal(guneCevir(null), null);
  assert.ok(guneCevir('2026-08-15') instanceof Date);
});

test('gunFarki iki yon ve null yollari', () => {
  assert.equal(gunFarki('2026-08-01', '2026-08-09'), 8);
  assert.equal(gunFarki('2026-08-09', '2026-08-01'), -8);
  assert.equal(gunFarki('2026-08-09', '2026-08-09'), 0);
  assert.equal(gunFarki('bozuk', '2026-08-09'), null);
  assert.equal(gunFarki('2026-08-09', null), null);
});

test('gunFarki yaz saati gecisinde tam gun sayar', () => {
  // Avrupa'da saat 26 Ekim 2026'da geri aliniyor; ham ms bolmesi 0.96 gun verir.
  assert.equal(gunFarki('2026-10-25', '2026-10-26'), 1);
});

test('gunEkle ay ve yil sinirini gecer', () => {
  assert.equal(gunEkle('2026-08-30', 3), '2026-09-02');
  assert.equal(gunEkle('2026-12-31', 1), '2027-01-01');
  assert.equal(gunEkle('2026-01-01', -1), '2025-12-31');
  assert.equal(gunEkle('bozuk', 1), null);
});

test('ayEkle ayin son gunune tasarken kirpar', () => {
  assert.equal(ayEkle('2026-01-31', 1), '2026-02-28', 'Subat 31 cekmiyor');
  assert.equal(ayEkle('2028-01-31', 1), '2028-02-29', 'artik yil');
  assert.equal(ayEkle('2026-03-31', 1), '2026-04-30');
  assert.equal(ayEkle('2026-01-15', 1), '2026-02-15', 'kirpma gerekmeyince aynen');
  assert.equal(ayEkle('2026-12-15', 1), '2027-01-15', 'yil sinirini gecer');
});

test('gunuDegistir saat kismini korur', () => {
  assert.equal(gunuDegistir('2026-08-15T14:30', '2026-08-20'), '2026-08-20T14:30');
  assert.equal(gunuDegistir('2026-08-15', '2026-08-20'), '2026-08-20');
  assert.equal(gunuDegistir(null, '2026-08-20'), '2026-08-20');
});

test('haftaGunu ISO sirasini kullanir (Pazartesi=1)', () => {
  assert.equal(haftaGunu('2026-08-10'), 1); // Pazartesi
  assert.equal(haftaGunu('2026-08-16'), 7); // Pazar
  assert.equal(haftaGunu('bozuk'), null);
});

test('haftaBasi haftanin pazartesisini bulur', () => {
  assert.equal(haftaBasi('2026-08-13'), '2026-08-10');
  assert.equal(haftaBasi('2026-08-10'), '2026-08-10', 'pazartesi kendisi');
  assert.equal(haftaBasi('2026-08-16'), '2026-08-10', 'pazar ayni haftaya ait');
});
