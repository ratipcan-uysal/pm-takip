// Koleksiyona ozel API eylemleri.

import {
  eylemEkle, koleksiyonEylemEkle, yolEkle, ApiHatasi, dogrula, gorevPlanAraclari,
} from './api.mjs';
import * as depo from './depo.mjs';
import * as aktivite from './aktivite.mjs';
import { DURUMLAR } from './sema.mjs';
import { tekrarliMi } from './tekrar.mjs';
import { durumYanEtkileri, gorevDegisimPlani, tekrarliTamamlamaPlani } from './gorevKurallari.mjs';
import { gunAnahtari, simdiISO, gunEkle } from './tarih.mjs';
import { raporUret } from './rapor.mjs';
import { jiradanCozumle, csvYaz, CSV_BASLIKLARI, gorevleriCsvSatirlari } from './csv.mjs';
import * as ornekVeri from './ornekVeri.mjs';

// POST /api/gorevler/:id/tamamla
//
// Tekrarli gorev "bitti"ye gecmez: bir sonraki tarihine otelenir ve tekrar
// yapilacak listesine doner. Tekrarsiz gorev normal sekilde kapanir.
eylemEkle('gorevler', 'tamamla', ({ kayit }) => {
  if (tekrarliMi(kayit)) {
    // Degisim kumesi `durumYanEtkileri` ile ayni yerden geliyor; buradaki fark
    // yalnizca gunluge dusen "_tamamla" satiri.
    const { degisiklikler, gunluk } = tekrarliTamamlamaPlani(kayit);
    aktivite.yazCoklu(gunluk);
    return depo.guncelle('gorevler', kayit.id, degisiklikler);
  }

  // Yan etkileri elle yazmak yerine ortak kuraldan geciyoruz. Elle yazilan
  // hali iki seyi atliyordu: `durumDegisim` damgasi basilmiyordu ve blokaj
  // temizlenmiyordu -- blokajdaki bir gorev tamamlandiginda panodaki karti
  // "Bitti" kolonunda hala kirmizi sebep rozetiyle duruyordu.
  return depo.guncelle('gorevler', kayit.id, durumYanEtkileri(kayit, 'bitti', null));
});

// POST /api/gorevler/:id/geri-al
// Son tamamlamayi geri alir: gorev tamamlamadan onceki durumuna ve tarihine
// doner. Tekrarli gorevlerde otelenen tarih de geri gelir.
eylemEkle('gorevler', 'geri-al', ({ kayit }) => {
  if (!kayit.geriAlma) {
    throw new ApiHatasi(400, 'Bu görevde geri alınacak bir tamamlama yok.');
  }

  aktivite.yaz({
    varlik: 'gorevler',
    id: kayit.id,
    etiket: kayit.kod,
    alan: '_geri_al',
    eski: kayit.durum,
    yeni: kayit.geriAlma.durum,
  });

  return depo.guncelle('gorevler', kayit.id, {
    durum: kayit.geriAlma.durum || 'yapilacak',
    sonTarih: kayit.geriAlma.sonTarih ?? null,
    bitis: kayit.geriAlma.bitis ?? null,
    sonTamamlanma: null,
    geriAlma: null,
  });
});

// Toplu guncellemede disaridan degistirilmesine izin verilen alanlar.
// Allowlist sart: aksi halde `kod`, `geriAlma`, `sonTamamlanma` gibi
// turetilmis alanlar tek istekle toplu olarak ezilebilirdi.
const TOPLU_ALANLAR = ['durum', 'oncelik', 'atananKisiId', 'projeId', 'arsiv'];
const TOPLU_EN_FAZLA = 1000;

// POST /api/gorevler/toplu-guncelle
//   { idler, degisiklikler, blokaj?, tekrarliDavranis? }
//
// Uc sirali faz: once dogrula (hicbir seye dokunmadan), sonra bellekte planla,
// en sonda tek yazmayla uygula. Hepsi-ya-da-hic garantisi bu siradan geliyor.
koleksiyonEylemEkle('gorevler', 'toplu-guncelle', ({ govde }) => {
  const { idler, degisiklikler = {}, blokaj = null, tekrarliDavranis = 'atla' } = govde;

  // --- Faz 1: dogrulama --------------------------------------------------
  if (!Array.isArray(idler) || !idler.length) {
    throw new ApiHatasi(400, 'idler bos olamaz');
  }
  if (idler.length > TOPLU_EN_FAZLA) {
    throw new ApiHatasi(400, `Tek seferde en fazla ${TOPLU_EN_FAZLA} görev güncellenebilir`);
  }
  if (!['atla', 'otele'].includes(tekrarliDavranis)) {
    throw new ApiHatasi(400, 'tekrarliDavranis "atla" ya da "otele" olmali');
  }

  const alanlar = Object.keys(degisiklikler);
  if (!alanlar.length) throw new ApiHatasi(400, 'degisiklikler bos olamaz');
  for (const alan of alanlar) {
    if (!TOPLU_ALANLAR.includes(alan)) {
      throw new ApiHatasi(400, `Toplu değiştirilemeyen alan: "${alan}"`);
    }
  }

  // Ayni id iki kez gelirse durumYanEtkileri bayat bir anlik goruntuye karsi
  // iki kez calisir ve geriAlma bozulur.
  const benzersiz = [...new Set(idler)];

  // Ortak yamayi bir kez dogrula; referansKontrol '' -> null normallestirmesini
  // de burada yapiyor, yani plan fazina temiz giriyor.
  dogrula('gorevler', degisiklikler);

  const kayitlar = benzersiz.map((id) => {
    const kayit = depo.getir('gorevler', id);
    if (!kayit) throw new ApiHatasi(400, `Görev bulunamadı: ${id}`);
    return kayit;
  });

  // --- Faz 2: planlama (bellek) ------------------------------------------
  const plan = [];
  const atlanan = [];
  const bittiYapiliyor = degisiklikler.durum === 'bitti';

  for (const kayit of kayitlar) {
    if (bittiYapiliyor && kayit.durum !== 'bitti' && tekrarliMi(kayit)) {
      // "bitti" yazmak tekrarli gorevi sessizce yok eder; 200 gorevi
      // kendiliginden otelemek de kullanicinin kastettigi sey degil.
      // Ikisi de sessizce secilemez -> varsayilan atla, kullanici isterse 'otele'.
      if (tekrarliDavranis === 'atla') {
        atlanan.push({ id: kayit.id, kod: kayit.kod, sebep: 'tekrarli' });
        continue;
      }
      const { degisiklikler: tekrarPlani, gunluk } = tekrarliTamamlamaPlani(kayit);
      // Tekrarli gorevde durum disindaki alanlar yine uygulanmali.
      const { durum, ...digerleri } = degisiklikler;
      plan.push({
        id: kayit.id,
        degisiklikler: { ...digerleri, ...tekrarPlani },
        gunluk,
      });
      continue;
    }

    plan.push({
      id: kayit.id,
      degisiklikler: gorevDegisimPlani(kayit, degisiklikler, gorevPlanAraclari(blokaj)),
    });
  }

  // --- Faz 3: uygulama (tek yazma) ---------------------------------------
  const { kayitlar: guncellenenler } = depo.topluGuncelle('gorevler', plan);

  return {
    guncellenen: guncellenenler.length,
    atlanan,
    gorevler: depo.listele('gorevler'),
  };
});

// POST /api/gorevler/siralama  { durum, sirali: [id...], tasinanId?, blokaj? }
//
// Pano'da surukle-birak. Hedef kolonun tamami tek istekte 1000'er artan
// sayilarla yeniden numaralanir; boylece kartlar arasina sikistirirken
// kesirli sira degerleri birikmez.
koleksiyonEylemEkle('gorevler', 'siralama', ({ govde }) => {
  const { durum, sirali, tasinanId, blokaj } = govde;

  if (!DURUMLAR.includes(durum)) {
    throw new ApiHatasi(400, `Gorev durumu gecersiz: "${durum}"`);
  }
  if (!Array.isArray(sirali)) {
    throw new ApiHatasi(400, '"sirali" bir id dizisi olmali');
  }

  const bilinmeyen = sirali.find((id) => !depo.getir('gorevler', id));
  if (bilinmeyen) throw new ApiHatasi(400, `Gorev bulunamadi: ${bilinmeyen}`);

  // Tek yazma: eskiden kolon basina bir `depo.guncelle` donuyordu, yani 40
  // kartli bir kolonda tek surukleme 40 tam dosya yazmasi + 40 fsync demekti.
  // Ayrica dongu ortasinda bir hata yarim numaralanmis kolon birakiyordu.
  const plan = sirali.map((id, i) => {
    const kayit = depo.getir('gorevler', id);
    const degisiklikler = { sira: (i + 1) * 1000 };
    if (kayit.durum !== durum || id === tasinanId) {
      Object.assign(degisiklikler, durumYanEtkileri(kayit, durum, id === tasinanId ? blokaj : null));
    }
    return { id, degisiklikler };
  });

  depo.topluGuncelle('gorevler', plan);
  return depo.listele('gorevler');
});

// --- Rapor -----------------------------------------------------------------

// GET /api/rapor?bas=YYYY-MM-DD&bit=YYYY-MM-DD
// Varsayilan aralik: son 7 gun (bugun dahil).
yolEkle('GET', 'rapor', ({ sorgu }) => {
  const bugun = gunAnahtari();
  const bit = sorgu.get('bit') || bugun;
  const bas = sorgu.get('bas') || gunEkle(bit, -6);

  return {
    bas,
    bit,
    metin: raporUret({
      veri: depo.tumVeri(),
      aktiviteler: aktivite.oku({ bas, bit }),
      bas,
      bit,
      bugun,
    }),
  };
});

// --- CSV -------------------------------------------------------------------

const DURUM_ETIKET = {
  backlog: 'Backlog',
  yapilacak: 'Yapılacak',
  devam: 'Devam',
  blokajda: 'Blokajda',
  bitti: 'Bitti',
};
const ONCELIK_ETIKET = { yuksek: 'Yüksek', orta: 'Orta', dusuk: 'Düşük' };

// GET /api/disa-aktar/csv -- gorevleri Excel'de acilabilir CSV olarak verir.
yolEkle('GET', 'disa-aktar/csv', () => {
  const veri = depo.tumVeri();
  const satirlar = gorevleriCsvSatirlari(veri.gorevler, {
    projeler: veri.projeler,
    kisiler: veri.kisiler,
    etiketler: { durum: DURUM_ETIKET, oncelik: ONCELIK_ETIKET },
  });
  return {
    __ham: true,
    // BOM: Excel'in Turkce karakterleri dogru okumasi icin gerekli.
    icerik: '﻿' + csvYaz(CSV_BASLIKLARI, satirlar),
    tip: 'text/csv; charset=utf-8',
    dosyaAdi: `gorevler-${gunAnahtari()}.csv`,
  };
});

// POST /api/ice-aktar/csv  { csv, onayla?, durumEslemesi?, projeId?, kisiOlustur? }
//
// onayla=false (varsayilan) sadece onizleme dondurur: hangi sutun neye
// eslendi, hangi durumlar taninmadi, ilk kayitlar nasil gorunuyor. Kullanici
// onayladiktan sonra ayni istek onayla=true ile tekrar gonderilir.
yolEkle('POST', 'ice-aktar/csv', ({ govde }) => {
  const { csv, onayla = false, durumEslemesi = {}, projeId = null, kisiOlustur = false } = govde;
  if (!csv || !String(csv).trim()) throw new ApiHatasi(400, 'CSV içeriği boş');
  if (projeId && !depo.getir('projeler', projeId)) {
    throw new ApiHatasi(400, `Proje bulunamadi: ${projeId}`);
  }

  // Durum eslemesi istemciden geliyor ve dogrudan kayda yaziliyordu; enum
  // kontrolu olmadigi icin keyfi bir durum degeri girip hicbir pano kolonuna
  // dusmeyen gorevler uretmek mumkundu.
  for (const [kaynakDurum, hedef] of Object.entries(durumEslemesi)) {
    if (hedef === null || hedef === '' || DURUMLAR.includes(hedef)) continue;
    throw new ApiHatasi(
      400,
      `"${kaynakDurum}" icin gecersiz durum: "${hedef}". Beklenen: ${DURUMLAR.join(', ')}`
    );
  }

  const { basliklar, sutunEslemesi, kayitlar, bilinmeyenDurumlar, kaynak } = jiradanCozumle(csv, {
    durumEslemesi,
  });
  if (!kayitlar.length) throw new ApiHatasi(400, 'CSV içinde satır bulunamadı');

  const veri = depo.tumVeri();
  const kisiBul = (ad) =>
    veri.kisiler.find((k) => k.ad.trim().toLowerCase() === String(ad).trim().toLowerCase());

  // Ayni kayit iki kez ice aktarilmasin. Jira'da anahtar, TickTick'te taskId
  // benzersiz kimlik islevi goruyor; ikisini de ayni kumede tutuyoruz.
  const mevcutAnahtarlar = new Set(
    veri.gorevler.flatMap((g) => [g.jiraAnahtari, g.kaynakId].filter(Boolean))
  );
  const kimlik = (k) => k.jiraAnahtari || k.kaynakId;
  const yeniler = kayitlar.filter((k) => !kimlik(k) || !mevcutAnahtarlar.has(kimlik(k)));
  const atlananlar = kayitlar.length - yeniler.length;

  if (!onayla) {
    return {
      onizleme: true,
      kaynak,
      basliklar,
      sutunEslemesi,
      bilinmeyenDurumlar,
      toplam: kayitlar.length,
      eklenecek: yeniler.length,
      atlanacak: atlananlar,
      eksikKisiler: [
        ...new Set(yeniler.map((k) => k.atananAdi).filter((ad) => ad && !kisiBul(ad))),
      ],
      ornekler: yeniler.slice(0, 5),
    };
  }

  let eklenen = 0;
  for (const k of yeniler) {
    let kisiId = k.atananAdi ? kisiBul(k.atananAdi)?.id || null : null;
    if (!kisiId && k.atananAdi && kisiOlustur) {
      kisiId = depo.ekle('kisiler', { ad: k.atananAdi.trim() }).id;
    }

    // Ice aktarma `dogrula`yi atliyordu: disaridan gelen her bozuk deger
    // (tanimsiz durum, gecersiz tarih, nesne tipinde baslik) bu kapidan
    // dogrudan depoya giriyordu.
    const yeni = {
      baslik: k.baslik,
      aciklama: k.aciklama,
      durum: k.durum,
      oncelik: k.oncelik,
      sonTarih: k.sonTarih,
      projeId,
      atananKisiId: kisiId,
      jiraAnahtari: k.jiraAnahtari,
      kaynakId: k.kaynakId,
      bitis: k.durum === 'bitti' ? simdiISO() : null,
    };
    // Bos alanlar semanin varsayilanina dussun (dogrulama null'lari gecirir).
    for (const [alan, deger] of Object.entries(yeni)) {
      if (deger === undefined) delete yeni[alan];
    }
    dogrula('gorevler', yeni);
    depo.ekle('gorevler', yeni);
    eklenen++;
  }

  return { onizleme: false, eklenen, atlanan: atlananlar, gorevler: depo.listele('gorevler') };
});

// --- Yedek -----------------------------------------------------------------

// GET /api/yedek -- tum veriyi tek JSON dosyasi olarak indirir.
yolEkle('GET', 'yedek', () => ({
  __ham: true,
  icerik: JSON.stringify(depo.tumVeri(), null, 2),
  tip: 'application/json; charset=utf-8',
  dosyaAdi: `pm-takip-yedek-${gunAnahtari()}.json`,
}));

// POST /api/yedek  { veri }  -- yedekten geri yukler.
// Mevcut veri once yedek klasorune kopyalanir, yani geri alinabilir.
yolEkle('POST', 'yedek', ({ govde }) => {
  const yeni = govde?.veri ?? govde;
  if (!yeni || typeof yeni !== 'object' || !Array.isArray(yeni.gorevler)) {
    throw new ApiHatasi(400, 'Geçerli bir yedek dosyası değil (gorevler alanı bulunamadı).');
  }
  depo.tumVeriyiDegistir(yeni);
  return { geriYuklendi: true, sayilar: { gorevler: depo.listele('gorevler').length } };
});

// GET /api/yedekler -- otomatik rotasyon kopyalarini listeler.
// Bu 20 kopyaya daha once yalnizca Finder/Explorer'dan elle ulasilabiliyordu;
// uygulamanin kendi ic yedeklerine kendi icinden erisilememesi bir eksikti.
yolEkle('GET', 'yedekler', () => ({ yedekler: depo.yedekListesi() }));

// POST /api/yedekler/geri-yukle  { dosya }
yolEkle('POST', 'yedekler/geri-yukle', ({ govde }) => {
  const dosya = String(govde?.dosya || '');
  if (!dosya) throw new ApiHatasi(400, 'dosya alanı gerekli');
  try {
    depo.yedektenGeriYukle(dosya);
  } catch (hata) {
    throw new ApiHatasi(400, `Yedek geri yüklenemedi: ${hata.message}`);
  }
  return {
    geriYuklendi: true,
    sayilar: Object.fromEntries(
      ['projeler', 'gorevler', 'notlar'].map((k) => [k, depo.listele(k).length])
    ),
  };
});

// --- Ornek veri ------------------------------------------------------------

// POST /api/ornek-veri -- yalnizca uygulama tamamen bosken.
yolEkle('POST', 'ornek-veri', () => {
  if (!ornekVeri.bosMu()) {
    throw new ApiHatasi(409, 'Örnek veri yalnızca hiç kayıt yokken eklenebilir.');
  }
  ornekVeri.olustur();
  return { eklendi: true };
});

// DELETE /api/ornek-veri -- yalnizca ornek olarak isaretlenmis kayitlari siler.
yolEkle('DELETE', 'ornek-veri', () => ornekVeri.sil());

// --- Arsivleme -------------------------------------------------------------

// POST /api/gorevler/arsivle  { gunSayisi }
// Belirtilen gunden eski bitmis gorevleri arsivler. Silme degil: kayitlar
// durur, yalnizca listelerden cikar. Pano'nun "Bitti" kolonu ve veri dosyasi
// aylar icinde sisince ise yariyor.
koleksiyonEylemEkle('gorevler', 'arsivle', ({ govde }) => {
  const gunSayisi = Number(govde.gunSayisi ?? 30);
  if (!Number.isFinite(gunSayisi) || gunSayisi < 0) {
    throw new ApiHatasi(400, 'gunSayisi 0 veya daha buyuk bir sayi olmali');
  }

  const esik = gunEkle(gunAnahtari(), -gunSayisi);

  const plan = depo
    .listele('gorevler')
    .filter((gorev) => {
      if (gorev.durum !== 'bitti' || gorev.arsiv) return false;
      // Bitis damgasi yoksa (eski kayit) son guncelleme tarihine bakiyoruz.
      const bitisGunu = (gorev.bitis || gorev.guncelleme || '').slice(0, 10);
      return bitisGunu && bitisGunu <= esik;
    })
    .map((gorev) => ({ id: gorev.id, degisiklikler: { arsiv: true } }));

  // Yuzlerce gorev arsivlenirken yuzlerce dosya yazmasi yerine tek yazma.
  depo.topluGuncelle('gorevler', plan);

  return { arsivlenen: plan.length, gorevler: depo.listele('gorevler') };
});
