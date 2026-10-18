// REFERANSLAR tablosundan turetilen silme kaskadi ve kopuk referans temizligi.
import test from 'node:test';
import assert from 'node:assert/strict';

import { baglariKopar, kopukReferanslariTemizle, migrasyon } from '../src/sema.mjs';

function ornekVeri() {
  return {
    surum: 2,
    sayaclar: {},
    kisiler: [{ id: 'k1', ad: 'Ece' }],
    projeler: [{ id: 'p1', ad: 'Odeme', kod: 'ODM' }],
    milestonelar: [{ id: 'm1', projeId: 'p1', ad: 'Beta' }],
    riskler: [{ id: 'r1', projeId: 'p1', sahipKisiId: 'k1', gorevId: 'g1', baslik: 'Risk' }],
    notlar: [{ id: 'n1', projeId: 'p1', baslik: 'Not' }],
    gorevler: [
      {
        id: 'g1',
        kod: 'ODM-1',
        baslik: 'Is',
        projeId: 'p1',
        notId: 'n1',
        atananKisiId: 'k1',
        blokaj: { sebep: 'QA bekliyor', riskId: 'r1' },
      },
    ],
  };
}

test('kisi silinince gorev ve risk atamalari bosalir', () => {
  const veri = ornekVeri();
  baglariKopar(veri, 'kisiler', 'k1');
  assert.equal(veri.gorevler[0].atananKisiId, null);
  assert.equal(veri.riskler[0].sahipKisiId, null);
  assert.equal(veri.gorevler[0].projeId, 'p1', 'ilgisiz alanlara dokunulmamali');
});

test('risk silinince gorevin blokaj.riskId baglantisi kopar', () => {
  const veri = ornekVeri();
  baglariKopar(veri, 'riskler', 'r1');
  assert.equal(veri.gorevler[0].blokaj.riskId, null);
  assert.equal(veri.gorevler[0].blokaj.sebep, 'QA bekliyor', 'sebep metni korunmali');
});

test('gorev silinince riskin gorevId baglantisi kopar', () => {
  const veri = ornekVeri();
  baglariKopar(veri, 'gorevler', 'g1');
  assert.equal(veri.riskler[0].gorevId, null);
});

test('proje silinince gorev, not, milestone ve risk baglari kopar', () => {
  const veri = ornekVeri();
  baglariKopar(veri, 'projeler', 'p1');
  assert.equal(veri.gorevler[0].projeId, null);
  assert.equal(veri.notlar[0].projeId, null);
  assert.equal(veri.milestonelar[0].projeId, null);
  assert.equal(veri.riskler[0].projeId, null);
});

test('kopuk referanslar temizlenir, gecerliler korunur', () => {
  const veri = ornekVeri();
  veri.gorevler[0].projeId = 'yok-boyle-bir-proje';
  veri.gorevler[0].blokaj.riskId = 'yok-boyle-bir-risk';
  veri.riskler[0].sahipKisiId = 'yok-boyle-bir-kisi';

  const sayac = kopukReferanslariTemizle(veri);

  assert.equal(sayac, 3);
  assert.equal(veri.gorevler[0].projeId, null);
  assert.equal(veri.gorevler[0].blokaj.riskId, null);
  assert.equal(veri.riskler[0].sahipKisiId, null);
  assert.equal(veri.gorevler[0].notId, 'n1', 'gecerli referans korunmali');
  assert.equal(veri.gorevler[0].atananKisiId, 'k1');
});

test('migrasyon kopuk referanslari kendisi temizler', () => {
  const veri = ornekVeri();
  veri.notlar = []; // gorev.notId artik kopuk
  const sonuc = migrasyon(veri);
  assert.equal(sonuc.gorevler[0].notId, null);
});
