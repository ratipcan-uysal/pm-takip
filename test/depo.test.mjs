import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import * as depo from '../src/depo.mjs';
import * as aktivite from '../src/aktivite.mjs';

function geciciKlasor() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pm-depo-'));
}

test('bos klasorde temiz veri olusturur ve diske yazar', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  assert.ok(fs.existsSync(path.join(klasor, 'veriler.json')));
  assert.deepEqual(depo.listele('gorevler'), []);
});

test('ekle/guncelle/sil calisir ve kayitlar kalicidir', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);

  const proje = depo.ekle('projeler', { ad: 'Odeme', kod: 'ODM' });
  const gorev = depo.ekle('gorevler', { baslik: 'Ilk is', projeId: proje.id });
  assert.equal(gorev.kod, 'ODM-1');
  assert.equal(gorev.durum, 'yapilacak'); // varsayilan semadan geldi

  depo.guncelle('gorevler', gorev.id, { durum: 'devam' });
  assert.equal(depo.getir('gorevler', gorev.id).durum, 'devam');

  // Yeniden yukleyince ayni veri gelmeli.
  depo.baslat(klasor);
  assert.equal(depo.getir('gorevler', gorev.id).durum, 'devam');

  assert.equal(depo.sil('gorevler', gorev.id), true);
  assert.equal(depo.getir('gorevler', gorev.id), null);
});

test('gorev kodu sayaci silinen kaydin numarasini tekrar kullanmaz', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  const proje = depo.ekle('projeler', { ad: 'Odeme', kod: 'ODM' });

  const bir = depo.ekle('gorevler', { baslik: 'a', projeId: proje.id });
  depo.sil('gorevler', bir.id);
  const iki = depo.ekle('gorevler', { baslik: 'b', projeId: proje.id });

  assert.equal(bir.kod, 'ODM-1');
  assert.equal(iki.kod, 'ODM-2');
});

test('projesiz gorevler GEN on ekini alir', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  assert.equal(depo.ekle('gorevler', { baslik: 'serbest' }).kod, 'GEN-1');
});

test('izlenen alan degisikligi aktivite gunlugune duser, izlenmeyen dusmez', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  const not = depo.ekle('notlar', { baslik: 'Toplanti' });

  depo.guncelle('notlar', not.id, { baslik: 'Yeni baslik' }); // izlenen
  depo.guncelle('notlar', not.id, { icerik: 'uzun metin' }); // izlenmeyen

  const kayitlar = aktivite.oku({ id: not.id });
  const alanlar = kayitlar.map((k) => k.alan);
  assert.deepEqual(alanlar, ['_olustur', 'baslik']);
  assert.equal(kayitlar[1].eski, 'Toplanti');
  assert.equal(kayitlar[1].yeni, 'Yeni baslik');
});

test('ayni degere guncelleme gunluge kayit dusurmez', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  const gorev = depo.ekle('gorevler', { baslik: 'a', oncelik: 'orta' });
  depo.guncelle('gorevler', gorev.id, { oncelik: 'orta' });
  assert.deepEqual(aktivite.oku({ id: gorev.id }).map((k) => k.alan), ['_olustur']);
});

test('bozuk veri dosyasi silinmez, kenara alinir', () => {
  const klasor = geciciKlasor();
  fs.mkdirSync(path.join(klasor, 'yedek'), { recursive: true });
  fs.writeFileSync(path.join(klasor, 'veriler.json'), '{ bu gecerli json degil');

  depo.baslat(klasor);

  const bozuklar = fs.readdirSync(klasor).filter((a) => a.startsWith('veriler.bozuk-'));
  assert.equal(bozuklar.length, 1);
  assert.deepEqual(depo.listele('projeler'), []);
});

test('eksik koleksiyonlu eski dosya migrasyondan gecer', () => {
  const klasor = geciciKlasor();
  fs.mkdirSync(klasor, { recursive: true });
  fs.writeFileSync(
    path.join(klasor, 'veriler.json'),
    JSON.stringify({ surum: 0, gorevler: [{ id: 'x', baslik: 'eski' }] })
  );

  depo.baslat(klasor);
  assert.equal(depo.listele('gorevler').length, 1);
  assert.deepEqual(depo.listele('riskler'), []); // eksik alan tamamlandi
  assert.equal(depo.tumVeri().surum, 2);
});

test('semaya sonradan eklenen alanlar eski kayitlarda tamamlanir', () => {
  const klasor = geciciKlasor();
  fs.mkdirSync(klasor, { recursive: true });
  // Eski surumle yazilmis bir kayit: arsiv/sonTamamlanma/geriAlma alanlari yok.
  fs.writeFileSync(
    path.join(klasor, 'veriler.json'),
    JSON.stringify({
      surum: 1,
      gorevler: [{ id: 'g1', kod: 'ESK-1', baslik: 'Eski kayit', durum: 'bitti' }],
    })
  );

  depo.baslat(klasor);
  const gorev = depo.getir('gorevler', 'g1');

  assert.equal(gorev.arsiv, false, 'yeni alan varsayilaniyla gelmeli');
  assert.equal(gorev.sonTamamlanma, null);
  assert.equal(gorev.geriAlma, null);
  assert.equal(gorev.baslik, 'Eski kayit', 'mevcut degerler korunmali');
  assert.equal(gorev.durum, 'bitti', 'mevcut degerler varsayilanla ezilmemeli');
});

test('surum 1 verisinde gorev kodlari projeye gore duzeltilir', () => {
  const klasor = geciciKlasor();
  fs.mkdirSync(klasor, { recursive: true });
  fs.writeFileSync(
    path.join(klasor, 'veriler.json'),
    JSON.stringify({
      surum: 1,
      sayaclar: { GEN: 5, PER: 0 },
      projeler: [{ id: 'p1', ad: 'Personal', kod: 'PER' }],
      gorevler: [
        // Projeye tasinmis ama kodu GEN kalmis (surum 1 hatasi)
        { id: 'g1', kod: 'GEN-5', baslik: 'tatil al', projeId: 'p1' },
        // Projesiz: GEN dogru, dokunulmamali
        { id: 'g2', kod: 'GEN-2', baslik: 'projesiz is', projeId: null },
        // Zaten dogru on ek: dokunulmamali
        { id: 'g3', kod: 'PER-1', baslik: 'dogru kod', projeId: 'p1' },
      ],
    })
  );

  depo.baslat(klasor);

  assert.equal(depo.getir('gorevler', 'g1').kod, 'PER-2', 'proje on ekini almali');
  assert.equal(depo.getir('gorevler', 'g2').kod, 'GEN-2', 'projesiz gorev degismemeli');
  assert.equal(depo.getir('gorevler', 'g3').kod, 'PER-1', 'dogru kod degismemeli');
  assert.equal(depo.tumVeri().surum, 2);
});

test('kod onarimi yalnizca bir kez calisir', () => {
  const klasor = geciciKlasor();
  fs.mkdirSync(klasor, { recursive: true });
  fs.writeFileSync(
    path.join(klasor, 'veriler.json'),
    JSON.stringify({
      surum: 1,
      sayaclar: { GEN: 1 },
      projeler: [{ id: 'p1', ad: 'Personal', kod: 'PER' }],
      gorevler: [{ id: 'g1', kod: 'GEN-1', baslik: 'x', projeId: 'p1' }],
    })
  );

  depo.baslat(klasor);
  const ilkKod = depo.getir('gorevler', 'g1').kod;

  depo.baslat(klasor); // ikinci acilis
  assert.equal(depo.getir('gorevler', 'g1').kod, ilkKod, 'her aciliste yeniden numaralanmamali');
});

// --- Bozuk / bos veri dosyasindan kurtarma ---------------------------------

/** Icinde belirtilen sayida gorev olan bir rotasyon yedegi yazar. */
function yedekYaz(klasor, damga, gorevSayisi) {
  const yedekKlasoru = path.join(klasor, 'yedek');
  fs.mkdirSync(yedekKlasoru, { recursive: true });
  fs.writeFileSync(
    path.join(yedekKlasoru, `veriler-${damga}.json`),
    JSON.stringify({
      surum: 2,
      sayaclar: {},
      kisiler: [],
      projeler: [],
      milestonelar: [],
      riskler: [],
      notlar: [],
      gorevler: Array.from({ length: gorevSayisi }, (_, i) => ({
        id: `g${damga}-${i}`,
        kod: `GEN-${i + 1}`,
        baslik: `is ${i}`,
      })),
    })
  );
}

test('bozuk veriler.json en yeni gecerli yedekten kurtarilir', () => {
  const klasor = geciciKlasor();
  yedekYaz(klasor, '2026-01-01', 2);
  yedekYaz(klasor, '2026-02-02', 5); // en yenisi
  fs.writeFileSync(path.join(klasor, 'veriler.json'), '{ bozuk');

  depo.baslat(klasor);

  assert.equal(depo.listele('gorevler').length, 5, 'en yeni yedekten yuklenmeli');
  const rapor = depo.acilisDurumu();
  assert.equal(rapor.tip, 'kurtarildi');
  assert.equal(rapor.sayi, 5);
  assert.ok(rapor.bozukDosya.startsWith('veriler.bozuk-'));
  assert.ok(
    fs.readdirSync(klasor).some((a) => a.startsWith('veriler.bozuk-')),
    'bozuk dosya kenara alinmali'
  );
});

test('ayristirilabilir ama icerigi ucmus dosya da kurtarilir', () => {
  const klasor = geciciKlasor();
  yedekYaz(klasor, '2026-03-03', 4);
  // Gecerli JSON, ama bizim yazdigimiz bicimde degil (surum damgasi yok).
  fs.writeFileSync(path.join(klasor, 'veriler.json'), '{}');

  depo.baslat(klasor);

  assert.equal(depo.listele('gorevler').length, 4);
  assert.equal(depo.acilisDurumu().tip, 'kurtarildi');
});

test('kullanicinin kendi bosalttigi veriye dokunulmaz', () => {
  const klasor = geciciKlasor();
  yedekYaz(klasor, '2026-04-04', 3);
  // surum damgali ve bos: bunu biz yazdik, kullanici her seyi silmis demektir.
  fs.writeFileSync(
    path.join(klasor, 'veriler.json'),
    JSON.stringify({ surum: 2, sayaclar: {}, gorevler: [], projeler: [] })
  );

  depo.baslat(klasor);

  assert.equal(depo.listele('gorevler').length, 0, 'yedekten geri getirilmemeli');
  assert.equal(depo.acilisDurumu(), null);
});

test('kurtarilacak yedek yoksa rotasyon durur (yedek zehirlenmesi)', () => {
  const klasor = geciciKlasor();
  yedekYaz(klasor, '2026-05-05', 0); // gecerli ama bos -> kurtarilamaz
  fs.writeFileSync(path.join(klasor, 'veriler.json'), 'bozuk');

  depo.baslat(klasor);
  assert.equal(depo.acilisDurumu().tip, 'bos');

  // Yazma tetikle: bos dosya yedek klasorune KOPYALANMAMALI.
  depo.ekle('gorevler', { baslik: 'yeni' });
  const yedekler = fs.readdirSync(path.join(klasor, 'yedek'));
  assert.equal(yedekler.length, 1, 'yeni yedek alinmamali');
  assert.equal(yedekler[0], 'veriler-2026-05-05.json');

  // Kullanici uyariyi kapatinca rotasyon yeniden acilir.
  depo.acilisRaporunuKapat();
  assert.equal(depo.acilisDurumu(), null);
});

test('yedekListesi kayit sayisini ve bozuk kopyalari bildirir', () => {
  const klasor = geciciKlasor();
  yedekYaz(klasor, '2026-06-06', 2);
  fs.writeFileSync(path.join(klasor, 'yedek', 'veriler-2026-07-07.json'), 'yarim{');
  depo.baslat(klasor);

  const liste = depo.yedekListesi();
  assert.equal(liste.length, 2);
  assert.equal(liste[0].dosya, 'veriler-2026-07-07.json', 'yeniden eskiye siralanmali');
  assert.equal(liste[0].gecerli, false);
  assert.equal(liste[1].sayi, 2);
});

test('yedektenGeriYukle secilen kopyayi yukler, yol gezinmesini reddeder', () => {
  const klasor = geciciKlasor();
  yedekYaz(klasor, '2026-08-08', 3);
  // Saglikli bir veriler.json: kurtarma tetiklenmesin, yalnizca elle geri
  // yukleme sinansin.
  fs.writeFileSync(
    path.join(klasor, 'veriler.json'),
    JSON.stringify({ surum: 2, sayaclar: {}, gorevler: [], projeler: [] })
  );
  depo.baslat(klasor);
  depo.ekle('gorevler', { baslik: 'sonradan eklenen' });
  assert.equal(depo.listele('gorevler').length, 1);

  depo.yedektenGeriYukle('veriler-2026-08-08.json');
  assert.equal(depo.listele('gorevler').length, 3);

  assert.throws(() => depo.yedektenGeriYukle('../veriler.json'), /yedek bulunamadi/);
});

test('yedek rotasyonu 60 dakikadan once yeni kopya almaz', () => {
  const klasor = geciciKlasor();
  depo.baslat(klasor);
  depo.ekle('gorevler', { baslik: 'bir' });
  const ilk = fs.readdirSync(path.join(klasor, 'yedek'));
  assert.equal(ilk.length, 1, 'ilk yazmada bir yedek alinir');

  depo.ekle('gorevler', { baslik: 'iki' });
  depo.ekle('gorevler', { baslik: 'uc' });
  assert.deepEqual(fs.readdirSync(path.join(klasor, 'yedek')), ilk, 'ayni saatte ikincisi alinmaz');
});

test('yedek rotasyonu en fazla 20 kopya tutar', () => {
  const klasor = geciciKlasor();
  const yedekKlasoru = path.join(klasor, 'yedek');
  fs.mkdirSync(yedekKlasoru, { recursive: true });
  // 25 eski kopya + hepsini bayat goster ki rotasyon tetiklensin.
  for (let i = 1; i <= 25; i++) {
    const ad = `veriler-2020-01-${String(i).padStart(2, '0')}.json`;
    fs.writeFileSync(path.join(yedekKlasoru, ad), JSON.stringify({ surum: 2, gorevler: [] }));
    fs.utimesSync(path.join(yedekKlasoru, ad), new Date('2020-01-01'), new Date('2020-01-01'));
  }

  depo.baslat(klasor);
  depo.ekle('gorevler', { baslik: 'yeni' });

  const kalan = fs.readdirSync(yedekKlasoru).sort();
  assert.equal(kalan.length, 20, 'en fazla 20 kopya kalmali');
  assert.ok(!kalan.includes('veriler-2020-01-01.json'), 'en eskiler silinmeli');
});
