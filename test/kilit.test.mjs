import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  kilitAl, kilidiBirak, kilidiOku, kilidePortYaz, kilidiTazele, surecYasiyorMu, kilitYolu,
} from '../src/kilit.mjs';

const geciciKlasor = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pm-kilit-'));

test('bos klasorde kilit alinir ve dosya olusur', () => {
  const klasor = geciciKlasor();
  const sonuc = kilitAl(klasor, 4173);

  assert.equal(sonuc.alindi, true);
  assert.equal(sonuc.devralindi, false);
  assert.ok(fs.existsSync(kilitYolu(klasor)));
  assert.equal(kilidiOku(klasor).pid, process.pid);
  assert.equal(kilidiOku(klasor).port, 4173);
});

test('klasor yoksa olusturulur', () => {
  const klasor = path.join(geciciKlasor(), 'henuz', 'yok');
  assert.equal(kilitAl(klasor).alindi, true);
  assert.ok(fs.existsSync(kilitYolu(klasor)));
});

test('yasayan bir surecin kilidi devralinmaz', () => {
  const klasor = geciciKlasor();
  // Kendi pid'imizi baskasinin kilidi gibi yaziyoruz: kesinlikle yasiyor.
  fs.writeFileSync(kilitYolu(klasor), JSON.stringify({ pid: process.pid, port: 4173 }));

  const sonuc = kilitAl(klasor, 4174);
  assert.equal(sonuc.alindi, false);
  assert.equal(sonuc.sahip.port, 4173, 'calisan kopyanin portu bildirilmeli');
});

test('olmus surecin kilidi devralinir', () => {
  const klasor = geciciKlasor();
  // Var olmasi cok dusuk ihtimalli, kullanilmayan bir pid.
  fs.writeFileSync(kilitYolu(klasor), JSON.stringify({ pid: 999999, port: 4173 }));

  const sonuc = kilitAl(klasor, 4173);
  assert.equal(sonuc.alindi, true);
  assert.equal(sonuc.devralindi, true, 'devralma kullaniciya bildirilebilmeli');
  assert.equal(kilidiOku(klasor).pid, process.pid);
});

test('bozuk kilit dosyasi acilisi engellemez', () => {
  const klasor = geciciKlasor();
  fs.writeFileSync(kilitYolu(klasor), 'bu gecerli json degil');
  assert.equal(kilitAl(klasor).alindi, true);
});

test('port sonradan yazilabilir', () => {
  const klasor = geciciKlasor();
  kilitAl(klasor, null);
  kilidePortYaz(klasor, 4175);
  assert.equal(kilidiOku(klasor).port, 4175);
});

test('baskasinin kilidi birakilmaz, kendi kilidimiz birakilir', () => {
  const klasor = geciciKlasor();

  fs.writeFileSync(kilitYolu(klasor), JSON.stringify({ pid: 999999, port: 4173 }));
  kilidiBirak(klasor);
  assert.ok(fs.existsSync(kilitYolu(klasor)), 'bize ait olmayan kilit silinmemeli');

  kilitAl(klasor, 4173);
  kilidiBirak(klasor);
  assert.equal(fs.existsSync(kilitYolu(klasor)), false);
});

test('surecYasiyorMu gecersiz pid degerlerine dayanikli', () => {
  assert.equal(surecYasiyorMu(process.pid), true);
  assert.equal(surecYasiyorMu(999999), false);
  assert.equal(surecYasiyorMu(0), false);
  assert.equal(surecYasiyorMu(-1), false);
  assert.equal(surecYasiyorMu(undefined), false);
  assert.equal(surecYasiyorMu('abc'), false);
});

test('bayat damgali kilit devralinir (geri donusturulmus pid)', () => {
  const klasor = geciciKlasor();
  // Pid yasiyor (kendi pid'imiz) ama damga cok eski: yeniden baslatmadan
  // sonra ayni pid baska bir surece verilmis olabilir.
  fs.writeFileSync(
    kilitYolu(klasor),
    JSON.stringify({ pid: process.pid, port: 4173, ts: '2020-01-01T00:00:00.000Z' })
  );

  const sonuc = kilitAl(klasor, 4174);
  assert.equal(sonuc.alindi, true);
  assert.equal(sonuc.devralindi, true);
});

test('taze damgali yasayan kilit devralinmaz', () => {
  const klasor = geciciKlasor();
  fs.writeFileSync(
    kilitYolu(klasor),
    JSON.stringify({ pid: process.pid, port: 4173, ts: new Date().toISOString() })
  );

  assert.equal(kilitAl(klasor, 4174).alindi, false);
});

test('kilit atomik olusturulur, var olan canli kilit ezilmez', () => {
  const klasor = geciciKlasor();
  const ilk = kilitAl(klasor, 4173);
  assert.equal(ilk.alindi, true);
  assert.equal(ilk.devralindi, false, 'temiz klasorde devralma olmamali');

  // Ikinci cagri canli kilidi gorup geri adim atmali. Eski oku-sonra-yaz
  // kurgusunda iki es zamanli cagri ikisi de "kilit yok" gorebiliyordu.
  const ikinci = kilitAl(klasor, 4174);
  assert.equal(ikinci.alindi, false);
  assert.equal(ikinci.sahip.port, 4173, 'ilk kopyanin portu korunmali');
});

test('yarim yazilmis kilit dosyasi calisan kopyayi gizlemez', () => {
  const klasor = geciciKlasor();
  fs.writeFileSync(kilitYolu(klasor), '{"pid": 999'); // ayristirilamaz
  // Okunamayan kilit olu sayilir; devralinir ve saglam sekilde yeniden yazilir.
  const sonuc = kilitAl(klasor, 4173);
  assert.equal(sonuc.alindi, true);
  assert.equal(JSON.parse(fs.readFileSync(kilitYolu(klasor), 'utf8')).pid, process.pid);
});

test('kilidiTazele tasima sonrasi kilidi geri koyar', () => {
  const klasor = geciciKlasor();
  kilitAl(klasor, 4173);
  fs.rmSync(kilitYolu(klasor)); // tasima klasoru komple degistirdi
  kilidiTazele(klasor, 4173);
  const kayit = JSON.parse(fs.readFileSync(kilitYolu(klasor), 'utf8'));
  assert.equal(kayit.pid, process.pid);
  assert.equal(kayit.port, 4173);
});
