// Ilk aciliste "ornek verilerle basla" secenegi.
//
// Bos bir uygulamada hicbir ekran ne ise yaradigini anlatmiyor. Ornek veri,
// PM'in kendi verisini girmeden once panoyu, blokaj rozetini, toplanti notu
// akisini ve raporu gercek haliyle gormesini sagliyor.
//
// Olusturulan kayitlarin id'leri veri klasorunde ayri bir dosyada tutuluyor;
// boylece "ornek veriyi sil" tam olarak bunlari siliyor, kullanicinin kendi
// kayitlarina dokunmuyor. Sema degistirmeye gerek kalmiyor.

import fs from 'node:fs';
import path from 'node:path';
import * as depo from './depo.mjs';
import { gunAnahtari, gunEkle, simdiISO } from './tarih.mjs';
import { baglariKopar } from './sema.mjs';

const DOSYA = 'ornek-kayitlar.json';

function dosyaYolu() {
  return path.join(depo.veriKlasoru(), DOSYA);
}

function izlemeOku() {
  try {
    return JSON.parse(fs.readFileSync(dosyaYolu(), 'utf8'));
  } catch {
    return null;
  }
}

function izlemeYaz(kayitlar) {
  try {
    fs.writeFileSync(dosyaYolu(), JSON.stringify(kayitlar, null, 2));
  } catch {
    /* yazilamazsa yalnizca toplu silme kaybolur, veri etkilenmez */
  }
}

function izlemeSil() {
  try {
    fs.unlinkSync(dosyaYolu());
  } catch {
    /* yok say */
  }
}

export function ornekVarMi() {
  return !!izlemeOku();
}

/** Uygulama tamamen bos mu? Ornek veri yalnizca o zaman sunuluyor. */
export function bosMu() {
  const veri = depo.tumVeri();
  return (
    veri.projeler.length === 0 &&
    veri.gorevler.length === 0 &&
    veri.notlar.length === 0 &&
    veri.kisiler.length === 0
  );
}

export function olustur() {
  const bugun = gunAnahtari();
  const izleme = { projeler: [], kisiler: [], gorevler: [], notlar: [], milestonelar: [], riskler: [] };
  const kaydet = (kol, kayit) => {
    izleme[kol].push(kayit.id);
    return kayit;
  };

  const proje = kaydet(
    'projeler',
    depo.ekle('projeler', {
      ad: 'Örnek Proje',
      kod: 'ORN',
      renk: '#5257d9',
      hedefTarih: gunEkle(bugun, 45),
      saglik: { durum: 'sari', gerekce: 'Örnek: bir bağımlılık gecikiyor', guncelleme: simdiISO() },
    })
  );

  const ece = kaydet('kisiler', depo.ekle('kisiler', { ad: 'Ece (örnek)' }));
  const deniz = kaydet('kisiler', depo.ekle('kisiler', { ad: 'Deniz (örnek)' }));

  kaydet(
    'gorevler',
    depo.ekle('gorevler', {
      baslik: 'Bu görev gecikmiş görünüyor — Bugün ekranında kırmızı çıkar',
      projeId: proje.id,
      atananKisiId: deniz.id,
      durum: 'devam',
      oncelik: 'yuksek',
      sonTarih: gunEkle(bugun, -2),
    })
  );

  kaydet(
    'gorevler',
    depo.ekle('gorevler', {
      baslik: 'Bugüne ait bir iş',
      projeId: proje.id,
      durum: 'yapilacak',
      sonTarih: bugun,
    })
  );

  kaydet(
    'gorevler',
    depo.ekle('gorevler', {
      baslik: 'Bir şeyi bekleyen iş — panoda "Blokajda" kolonunda',
      projeId: proje.id,
      atananKisiId: ece.id,
      durum: 'blokajda',
      oncelik: 'yuksek',
      blokaj: { sebep: 'Örnek: hukuk onayı bekliyor', baslangic: gunEkle(bugun, -6), riskId: null },
    })
  );

  kaydet(
    'gorevler',
    depo.ekle('gorevler', {
      baslik: 'Her Pazartesi tekrarlayan iş — tamamlayınca haftaya öteler',
      projeId: proje.id,
      durum: 'yapilacak',
      sonTarih: gunEkle(bugun, 3),
      tekrar: { tip: 'haftalik', haftaGunleri: [1] },
    })
  );

  kaydet(
    'gorevler',
    depo.ekle('gorevler', {
      baslik: 'Biten bir iş',
      projeId: proje.id,
      durum: 'bitti',
      bitis: simdiISO(),
    })
  );

  kaydet(
    'milestonelar',
    depo.ekle('milestonelar', {
      projeId: proje.id,
      ad: 'Örnek milestone',
      tarih: gunEkle(bugun, 12),
    })
  );

  kaydet(
    'riskler',
    depo.ekle('riskler', {
      projeId: proje.id,
      tip: 'risk',
      baslik: 'Örnek risk: kapasite yetmeyebilir',
      siddet: 'orta',
      sahipKisiId: ece.id,
      acilis: gunEkle(bugun, -8),
    })
  );

  kaydet(
    'notlar',
    depo.ekle('notlar', {
      baslik: `Örnek toplantı — ${bugun}`,
      tur: 'toplanti',
      projeId: proje.id,
      toplanti: { tarih: bugun, katilimcilar: [] },
      etiketler: ['örnek'],
      icerik: [
        '## Katılımcılar',
        '- Ece, Deniz',
        '',
        '## Gündem',
        '- Örnek gündem maddesi',
        '',
        '## Kararlar',
        '- Örnek karar',
        '',
        '## Aksiyonlar',
        '- [ ] Bu satırı göreve çevirebilirsin @Ece %yuksek ' + gunEkle(bugun, 5).slice(8) + '.' + gunEkle(bugun, 5).slice(5, 7),
        '- [ ] İşaretleri silersen düz bir madde olur',
        '',
        '_Bu not örnek veridir. Ayarlar ekranından örnek veriyi tek tıkla silebilirsin._',
      ].join('\n'),
    })
  );

  izlemeYaz(izleme);
  return izleme;
}

/** Yalnizca ornek veriyle olusturulmus kayitlari siler. */
export function sil() {
  const izleme = izlemeOku();
  if (!izleme) return { silindi: 0 };

  let sayac = 0;
  // Once bagimli kayitlar, sonra projeler: silme sirasi iliskileri bozmasin.
  for (const kol of ['gorevler', 'notlar', 'milestonelar', 'riskler', 'kisiler', 'projeler']) {
    for (const id of izleme[kol] || []) {
      // API'deki silme kaskadini atlamiyoruz: kullanici ornek projeye KENDI
      // gorevini baglamis olabilir. Kaskadsiz silme onu kopuk projeId ile
      // birakiyor ve o gorev bir daha duzenlenemiyordu.
      depo.toplu((veri) => baglariKopar(veri, kol, id));
      if (depo.sil(kol, id)) sayac++;
    }
  }

  izlemeSil();
  return { silindi: sayac };
}
