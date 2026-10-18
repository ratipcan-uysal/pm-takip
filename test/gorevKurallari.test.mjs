import test from 'node:test';
import assert from 'node:assert/strict';
import { durumYanEtkileri, anlikGoruntu, projeDegisimindeKod } from '../src/gorevKurallari.mjs';

const gorev = (uzat = {}) => ({
  durum: 'devam',
  sonTarih: '2026-08-09',
  bitis: null,
  sonTamamlanma: null,
  geriAlma: null,
  blokaj: null,
  ...uzat,
});

test('bittiye gecince bitis, tamamlanma damgasi ve geri alma goruntusu olusur', () => {
  const g = gorev();
  const d = durumYanEtkileri(g, 'bitti', null);

  assert.equal(d.durum, 'bitti');
  assert.ok(d.bitis, 'bitis damgasi olmali');
  assert.equal(d.sonTamamlanma, d.bitis);
  assert.deepEqual(d.geriAlma, { durum: 'devam', sonTarih: '2026-08-09', bitis: null });
});

test('bittiden cikinca damgalar ve geri alma temizlenir', () => {
  const g = gorev({ durum: 'bitti', bitis: '2026-08-08T10:00:00Z', sonTamamlanma: '2026-08-08T10:00:00Z' });
  const d = durumYanEtkileri(g, 'devam', null);

  assert.equal(d.bitis, null);
  assert.equal(d.sonTamamlanma, null);
  assert.equal(d.geriAlma, null);
});

test('zaten bitti olan gorevde damga yenilenmez', () => {
  const g = gorev({ durum: 'bitti', bitis: '2026-08-01T10:00:00Z' });
  const d = durumYanEtkileri(g, 'bitti', null);

  assert.equal(d.bitis, undefined, 'mevcut bitis damgasina dokunulmamali');
  assert.equal(d.geriAlma, undefined);
});

test('blokaja gecince sebep ve baslangic yazilir', () => {
  const d = durumYanEtkileri(gorev(), 'blokajda', { sebep: 'Hukuk onayı' });
  assert.equal(d.blokaj.sebep, 'Hukuk onayı');
  assert.match(d.blokaj.baslangic, /^\d{4}-\d{2}-\d{2}$/);
});

test('zaten blokajdaki gorevde baslangic tarihi sifirlanmaz', () => {
  const g = gorev({ durum: 'blokajda', blokaj: { sebep: 'Eski sebep', baslangic: '2026-07-20' } });
  const d = durumYanEtkileri(g, 'blokajda', { sebep: 'Yeni sebep' });

  assert.equal(d.blokaj.baslangic, '2026-07-20', '"kaç gündür açık" sayaci bozulmamali');
  assert.equal(d.blokaj.sebep, 'Yeni sebep');
});

test('blokajdan cikinca blokaj bilgisi silinir', () => {
  const g = gorev({ durum: 'blokajda', blokaj: { sebep: 'x', baslangic: '2026-07-20' } });
  assert.equal(durumYanEtkileri(g, 'devam', null).blokaj, null);
});

test('anlik goruntu yalnizca geri alma icin gereken alanlari tasir', () => {
  assert.deepEqual(anlikGoruntu(gorev({ baslik: 'yok sayilmali' })), {
    durum: 'devam',
    sonTarih: '2026-08-09',
    bitis: null,
  });
});

// --- projeDegisimindeKod ---------------------------------------------------
//
// v1 -> v2 migrasyonunun tum gerekcesi bu fonksiyondu ama hic testi yoktu.

const onEkler = { p1: 'ODM', p2: 'PER' };
const onEkAl = (projeId) => (projeId ? onEkler[projeId] : 'GEN');
const kodUret = (projeId) => `${onEkAl(projeId)}-99`;

test('proje degisince kod yeni on eki alir', () => {
  const gorev = { kod: 'GEN-5', projeId: null };
  assert.equal(projeDegisimindeKod(gorev, 'p2', kodUret, onEkAl), 'PER-99');
});

test('proje alani gonderilmediyse kod degismez', () => {
  const gorev = { kod: 'ODM-3', projeId: 'p1' };
  assert.equal(projeDegisimindeKod(gorev, undefined, kodUret, onEkAl), null);
});

test('ayni projeye "tasima" kod uretmez', () => {
  const gorev = { kod: 'ODM-3', projeId: 'p1' };
  assert.equal(projeDegisimindeKod(gorev, 'p1', kodUret, onEkAl), null);
});

test('projeden cikarilan gorev GEN on ekine doner', () => {
  const gorev = { kod: 'ODM-3', projeId: 'p1' };
  assert.equal(projeDegisimindeKod(gorev, null, kodUret, onEkAl), 'GEN-99');
});

test('on ek zaten dogruysa gereksiz yere numara harcanmaz', () => {
  // Iki proje ayni on eki paylasamaz (API bunu reddeder), ama kod elle
  // duzenlenmis olabilir: on ek tutuyorsa sayaci ilerletmiyoruz.
  const gorev = { kod: 'PER-4', projeId: 'p1' };
  assert.equal(projeDegisimindeKod(gorev, 'p2', kodUret, onEkAl), null);
});

// --- Tekrarli gorev, kural katmaninda ---------------------------------------
//
// Bu kural once yalnizca `tamamla` eylemindeydi ve tabloda CAGRI YERI
// yonlendirilerek duzeltilmisti; panodan surukleme ile duzenleme modali
// atlayip gorevi kalici kapatiyordu. Artik kural burada, yani her yol icin.

const tekrarliGorev = (uzat = {}) =>
  gorev({ tekrar: { tip: 'haftalik', haftaGunleri: [1] }, ...uzat });

test('tekrarli gorev "bitti"ye gecmez, otelenir', () => {
  const g = tekrarliGorev();
  const d = durumYanEtkileri(g, 'bitti', null);

  assert.equal(d.durum, 'yapilacak', 'kapanmamali');
  assert.equal(d.bitis, undefined, 'bitis damgasi basilmamali');
  assert.notEqual(d.sonTarih, g.sonTarih, 'sonraki tarihe otelenmeli');
  assert.ok(d.geriAlma, 'geri alinabilir olmali');
  assert.ok(d.durumDegisim, 'yeni tur basliyor, yas sayaci sifirlanmali');
});

test('tekrarli gorev blokajdan tamamlaninca blokaj temizlenir', () => {
  const g = tekrarliGorev({ durum: 'blokajda', blokaj: { sebep: 'x', baslangic: '2026-08-01' } });
  assert.equal(durumYanEtkileri(g, 'bitti', null).blokaj, null);
});

test('tekrarsiz gorev tamamlaninca blokaj temizlenir ve damga tazelenir', () => {
  const g = gorev({ durum: 'blokajda', blokaj: { sebep: 'x', baslangic: '2026-08-01' } });
  const d = durumYanEtkileri(g, 'bitti', null);

  assert.equal(d.durum, 'bitti');
  assert.equal(d.blokaj, null);
  assert.ok(d.durumDegisim);
});

test('tekrarli gorev bitti DISINDA bir duruma gecerken normal davranir', () => {
  const d = durumYanEtkileri(tekrarliGorev(), 'blokajda', { sebep: 'API yok' });
  assert.equal(d.durum, 'blokajda');
  assert.equal(d.blokaj.sebep, 'API yok');
});

test('zaten bitmis tekrarli gorev yeniden otelenmez', () => {
  // Yalnizca "bitti"ye GECIS otelemeli; bitmis kayda tekrar dokunmak
  // sonTarih'i sessizce ileri atardi.
  const d = durumYanEtkileri(tekrarliGorev({ durum: 'bitti' }), 'bitti', null);
  assert.equal(d.sonTarih, undefined);
  assert.equal(d.durum, 'bitti');
});
