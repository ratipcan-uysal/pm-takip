import test from 'node:test';
import assert from 'node:assert/strict';
import {
  csvCozumle,
  csvYaz,
  ayiriciTahmin,
  sutunlariEsle,
  tarihCozumle,
  jiradanCozumle,
  gorevleriCsvSatirlari,
} from '../src/csv.mjs';

test('duz csv cozumlenir', () => {
  assert.deepEqual(csvCozumle('a,b\n1,2'), [['a', 'b'], ['1', '2']]);
});

test('tirnak icindeki virgul ve satir sonu korunur', () => {
  const metin = 'baslik,aciklama\n"Ödeme, iade","İlk satır\nİkinci satır"';
  assert.deepEqual(csvCozumle(metin), [
    ['baslik', 'aciklama'],
    ['Ödeme, iade', 'İlk satır\nİkinci satır'],
  ]);
});

test('kacisli tirnak cozulur', () => {
  assert.deepEqual(csvCozumle('a\n"3"" ekran"'), [['a'], ['3" ekran']]);
});

test('BOM ve CRLF sorun cikarmaz', () => {
  assert.deepEqual(csvCozumle('﻿a,b\r\n1,2\r\n'), [['a', 'b'], ['1', '2']]);
});

test('tamamen bos satirlar atilir', () => {
  assert.deepEqual(csvCozumle('a,b\n\n1,2\n,\n'), [['a', 'b'], ['1', '2']]);
});

test('ayirici tahmini noktali virgulu yakalar', () => {
  assert.equal(ayiriciTahmin('a;b;c\n1;2;3'), ';');
  assert.equal(ayiriciTahmin('a,b,c'), ',');
});

test('csv yazarken ozel karakterler kacirilir', () => {
  const cikti = csvYaz(['a', 'b'], [['x,y', 'tırnak"lı']]);
  assert.equal(cikti, 'a,b\r\n"x,y","tırnak""lı"\r\n');
});

test('yazilan csv geri okundugunda ayni veriyi verir', () => {
  const satirlar = [['Ödeme, iade', 'İki\nsatır', 'düz']];
  const geri = csvCozumle(csvYaz(['a', 'b', 'c'], satirlar));
  assert.deepEqual(geri[1], satirlar[0]);
});

test('sutun eslemesi Ingilizce ve Turkce basliklari tanir', () => {
  assert.deepEqual(sutunlariEsle(['Issue key', 'Summary', 'Status', 'Assignee', 'Due date']), {
    jiraAnahtari: 0,
    baslik: 1,
    durum: 2,
    atanan: 3,
    sonTarih: 4,
  });
  assert.deepEqual(sutunlariEsle(['Anahtar', 'Özet', 'Durum']), {
    jiraAnahtari: 0,
    baslik: 1,
    durum: 2,
  });
});

test('tarih bicimleri cozulur', () => {
  assert.equal(tarihCozumle('2026-08-15'), '2026-08-15');
  assert.equal(tarihCozumle('15/Aug/26'), '2026-08-15');
  assert.equal(tarihCozumle('15/Aug/26 10:30 AM'), '2026-08-15');
  assert.equal(tarihCozumle('15.08.2026'), '2026-08-15');
  assert.equal(tarihCozumle(''), null);
  assert.equal(tarihCozumle('yok'), null);
});

test('jira ciktisi gorev taslaklarina cevrilir', () => {
  const csv = [
    'Issue key,Summary,Status,Assignee,Due date,Priority',
    'PAY-341,3DS akışını doğrula,In Progress,Deniz Arslan,15/Aug/26,High',
    'PAY-342,İade akışı,Done,Ece Kaya,,Low',
  ].join('\n');

  const { kayitlar, bilinmeyenDurumlar } = jiradanCozumle(csv);
  assert.equal(bilinmeyenDurumlar.length, 0);
  assert.deepEqual(kayitlar[0], {
    jiraAnahtari: 'PAY-341',
    kaynakId: null,
    baslik: '3DS akışını doğrula',
    aciklama: '',
    durum: 'devam',
    hamDurum: 'In Progress',
    atananAdi: 'Deniz Arslan',
    sonTarih: '2026-08-15',
    oncelik: 'yuksek',
  });
  assert.equal(kayitlar[1].durum, 'bitti');
  assert.equal(kayitlar[1].oncelik, 'dusuk');
  assert.equal(kayitlar[1].sonTarih, null);
});

test('taninmayan durum bildirilir, kullanicinin eslemesi uygulanir', () => {
  const csv = 'Issue key,Summary,Status\nX-1,İş,Waiting for QA';

  const ilk = jiradanCozumle(csv);
  assert.deepEqual(ilk.bilinmeyenDurumlar, ['Waiting for QA']);
  assert.equal(ilk.kayitlar[0].durum, 'yapilacak'); // varsayilan

  const ikinci = jiradanCozumle(csv, { durumEslemesi: { 'Waiting for QA': 'blokajda' } });
  assert.deepEqual(ikinci.bilinmeyenDurumlar, []);
  assert.equal(ikinci.kayitlar[0].durum, 'blokajda');
});

test('ozet sutunu yoksa anahtar baslik olarak kullanilir', () => {
  const { kayitlar } = jiradanCozumle('Issue key,Status\nPAY-9,Done');
  assert.equal(kayitlar[0].baslik, 'PAY-9');
});

test('gorevler csv satirlarina cevrilir', () => {
  const satirlar = gorevleriCsvSatirlari(
    [
      {
        kod: 'ODM-1',
        baslik: 'İş',
        aciklama: '',
        durum: 'devam',
        oncelik: 'yuksek',
        projeId: 'p1',
        atananKisiId: 'k1',
        sonTarih: '2026-08-15',
        blokaj: null,
        jiraAnahtari: null,
        olusturma: '2026-08-01T10:00:00Z',
        bitis: null,
      },
    ],
    {
      projeler: [{ id: 'p1', ad: 'Ödeme' }],
      kisiler: [{ id: 'k1', ad: 'Deniz' }],
      etiketler: { durum: { devam: 'Devam' }, oncelik: { yuksek: 'Yüksek' } },
    }
  );

  assert.deepEqual(satirlar[0], [
    'ODM-1', 'İş', '', 'Devam', 'Yüksek', 'Ödeme', 'Deniz', '2026-08-15', '', '', '', '2026-08-01', '',
  ]);
});

// --- TickTick ---------------------------------------------------------------

// TickTick disa aktarimi: once kunye satirlari, sonra tablo. Oncelik ve durum
// sayisal; tarihler saat dilimli ISO.
const TICKTICK_CSV = [
  '"Date: 2026-08-09+0000"',
  '"Version: 7.1"',
  '"Status: 0 Normal 1 Completed 2 Archived"',
  '',
  '"Folder Name","List Name","Title","Tags","Content","Due Date","Priority","Status","taskId"',
  '"","Kişisel","Vergi beyannamesi","ev;resmi","Muhasebeciyi ara","2026-08-20T09:00:00+0000","5","0","tt-1"',
  '"İş","Ürün","Rakip analizi","","","2026-09-01T00:00:00+0000","1","0","tt-2"',
  '"","Kişisel","Biten iş","","","","0","2","tt-3"',
].join('\n');

test('ticktick ciktisindaki kunye satirlari atlanir, tablo bulunur', () => {
  const { basliklar, kaynak, kayitlar } = jiradanCozumle(TICKTICK_CSV);
  assert.equal(kaynak, 'ticktick');
  assert.ok(basliklar.includes('Title'), 'gercek baslik satiri bulunmali');
  assert.equal(kayitlar.length, 3);
});

test('ticktick sayisal oncelik ve durum degerleri cozulur', () => {
  const { kayitlar, bilinmeyenDurumlar } = jiradanCozumle(TICKTICK_CSV);

  assert.deepEqual(bilinmeyenDurumlar, [], 'sayisal durumlar taninmali');
  assert.equal(kayitlar[0].oncelik, 'yuksek'); // 5
  assert.equal(kayitlar[1].oncelik, 'dusuk'); // 1
  assert.equal(kayitlar[0].durum, 'yapilacak'); // 0
  assert.equal(kayitlar[2].durum, 'bitti'); // 2
});

test('ticktick tarihi ve kimligi alinir', () => {
  const { kayitlar } = jiradanCozumle(TICKTICK_CSV);
  assert.equal(kayitlar[0].sonTarih, '2026-08-20');
  assert.equal(kayitlar[0].kaynakId, 'tt-1');
  assert.equal(kayitlar[2].sonTarih, null);
});

test('ticktick etiketi ve liste adi aciklamada korunur', () => {
  const { kayitlar } = jiradanCozumle(TICKTICK_CSV);
  assert.match(kayitlar[0].aciklama, /Muhasebeciyi ara/);
  assert.match(kayitlar[0].aciklama, /Etiketler: ev, resmi/);
  assert.match(kayitlar[0].aciklama, /Kaynak liste: Kişisel/);
});

test('jira dosyasi ticktick sanilmaz', () => {
  const { kaynak } = jiradanCozumle('Issue key,Summary,Status\nPAY-1,İş,Done');
  assert.equal(kaynak, 'jira');
});
