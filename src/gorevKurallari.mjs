// Gorev durumu degistiginde uygulanan ortak kurallar.
//
// Ayri dosyada olmasinin sebebi: bir gorev uc ayri yoldan durum degistirebiliyor
// (tablodaki acilir menu -> PATCH, panoda surukleme -> tasi/siralama, tamamla
// dugmesi -> tamamla). Kural tek yerde durmazsa bu yollar birbirinden ayrisir;
// nitekim once oyle olmustu: PATCH ile "bitti" yapilan gorev bitis damgasi
// almiyordu.

import { simdiISO, gunAnahtari } from './tarih.mjs';
import { sonrakiTarih, tekrarliMi } from './tekrar.mjs';

/**
 * Tekrarli bir gorevi "tamamlamanin" degisim kumesi: kapatmak yerine bir
 * sonraki tarihine otelemek.
 *
 * Burada -- cagri yerinde degil. Once `eylemler.mjs`teydi ve yalnizca
 * `tamamla` eylemi ile toplu guncellemenin 'otele' dali kullaniyordu; panodan
 * surukleme ve duzenleme modali bu kurali ATLAYIP gorevi kalici kapatiyordu.
 * Kural `durumYanEtkileri`nin icine girdigi icin artik hangi yoldan gelirse
 * gelsin ayni sonuc cikiyor.
 *
 * @returns {{degisiklikler:object, gunluk:object[]}}
 */
export function tekrarliTamamlamaPlani(kayit) {
  const yeniTarih = sonrakiTarih(kayit.tekrar, kayit.sonTarih, gunAnahtari());
  return {
    degisiklikler: {
      sonTarih: yeniTarih,
      durum: 'yapilacak',
      blokaj: null,
      sonTamamlanma: simdiISO(),
      geriAlma: anlikGoruntu(kayit),
      // Tekrarli gorev yeni bir tura basliyor: yas sayaci sifirlanmali,
      // yoksa aylardir "yapilacak"ta duruyormus gibi gorunur.
      durumDegisim: simdiISO(),
    },
    gunluk: [
      {
        varlik: 'gorevler',
        id: kayit.id,
        etiket: kayit.kod,
        alan: '_tamamla',
        eski: kayit.sonTarih,
        yeni: yeniTarih,
      },
    ],
  };
}

/**
 * Gorev baska bir projeye tasindiginda kodu da yeni projenin on ekini almali.
 * Aksi halde "Personal" projesindeki gorev GEN-5 olarak kaliyor ve kod hicbir
 * sey anlatmiyor. Kodun degismesi kabul edilebilir: bu kisisel bir arac,
 * kodlar disariya verilmiyor.
 *
 * @param {object} kayit          gorevin mevcut hali
 * @param {string|null} yeniProjeId
 * @param {(projeId:string|null)=>string} kodUret  depo.yeniGorevKodu
 * @param {(projeId:string|null)=>string} onEkAl   projenin kod on eki
 * @returns {string|null} yeni kod, gerekmiyorsa null
 */
export function projeDegisimindeKod(kayit, yeniProjeId, kodUret, onEkAl) {
  if (yeniProjeId === undefined || yeniProjeId === kayit.projeId) return null;

  const mevcutOnEk = String(kayit.kod || '').split('-')[0];
  const yeniOnEk = onEkAl(yeniProjeId);
  if (!yeniOnEk || mevcutOnEk === yeniOnEk) return null;

  return kodUret(yeniProjeId);
}

/**
 * Bir goreve uygulanacak degisikliklerin TAMAMINI hesaplar: gelen alanlar +
 * durum yan etkileri + proje degisiminde yeni kod.
 *
 * Neden ayri: PATCH bu ucluyu satir icinde kuruyordu. Toplu guncelleme bunu
 * tekrarlasaydi ayrisabilir DORDUNCU yol olurdu -- bu dosyanin baslik yorumu
 * tam olarak o hatanin bir kez yasandigini anlatiyor.
 *
 * Kaydi DEGISTIRMEZ, yalnizca degisiklik nesnesi doner. Tek yan etkisi
 * kodUret()'in kalici sayaci artirmasi.
 *
 * @param {object} kayit          gorevin mevcut hali
 * @param {object} govde          dogrulanmis, yalnizca gelen alanlar
 * @param {{blokaj?:object|null, kodUret:Function, onEkAl:Function}} sec
 * @returns {object} uygulanacak degisiklikler
 */
export function gorevDegisimPlani(kayit, govde, { blokaj = null, kodUret, onEkAl }) {
  const degisiklikler = { ...govde };
  const hedefDurum = degisiklikler.durum ?? kayit.durum;
  const gelenBlokaj = blokaj ?? degisiklikler.blokaj;

  // Yan etkiler iki durumda hesaplanir:
  //  1) Durum gercekten degisiyorsa -- bitis damgasi, tamamlanma zamani, geri
  //     alma anlik goruntusu. Hangi yoldan gelirse gelsin ayni: tablodaki
  //     acilir menu de panodaki surukleme kadar "tamamlandi" saymali.
  //  2) Durum ayni ama blokaj bilgisi guncelleniyorsa. Bu dal olmadan, zaten
  //     blokajdaki bir gorevin SEBEBINI duzenlemek blokaj nesnesini butun
  //     olarak eziyor ve `baslangic` damgasi kayboluyordu -- yani "kac gundur
  //     acik" sayaci her sebep duzeltmesinde sifirlaniyordu.
  if (
    (degisiklikler.durum !== undefined && hedefDurum !== kayit.durum) ||
    (hedefDurum === 'blokajda' && gelenBlokaj)
  ) {
    Object.assign(degisiklikler, durumYanEtkileri(kayit, hedefDurum, gelenBlokaj));
  }

  const yeniKod = projeDegisimindeKod(kayit, degisiklikler.projeId, kodUret, onEkAl);
  if (yeniKod) degisiklikler.kod = yeniKod;

  return degisiklikler;
}

/** Tamamlamadan onceki hali; "Geri al" bunu aynen geri yazar. */
export function anlikGoruntu(kayit) {
  return { durum: kayit.durum, sonTarih: kayit.sonTarih, bitis: kayit.bitis };
}

/**
 * Durum degisiminin yan etkileri: bitis damgasi, tamamlanma zamani, geri alma
 * anlik goruntusu ve blokaj bilgisi.
 *
 * @param {object} kayit      gorevin mevcut hali
 * @param {string} yeniDurum
 * @param {object|null} blokaj  blokaja tasiniyorsa sebep bilgisi
 */
export function durumYanEtkileri(kayit, yeniDurum, blokaj) {
  // Tekrarli gorev "bitti"ye GECMEZ: bir sonraki tarihine otelenir. Bu kontrol
  // en basta, cunku asagidaki hicbir yan etki (bitis damgasi, geriAlma) o gorev
  // icin dogru degil.
  //
  // Kontrolun burada olmasinin sebebi: daha once yalnizca `tamamla` eyleminde
  // vardi ve tabloda cagri yeri yonlendirilerek duzeltilmisti. Panodan
  // surukleme ile duzenleme modali kurali atlayip gorevi KALICI kapatiyordu --
  // haftalik tekrarlayan bir is bir daha hic geri gelmiyordu.
  if (yeniDurum === 'bitti' && kayit.durum !== 'bitti' && tekrarliMi(kayit)) {
    return tekrarliTamamlamaPlani(kayit).degisiklikler;
  }

  const degisiklikler = { durum: yeniDurum };

  // "Kac gundur bu durumda" sayaci. YALNIZCA durum gercekten degisince
  // damgalaniyor: bu fonksiyon blokaj sebebi duzenlenirken de cagriliyor
  // (durum ayni kalarak) ve orada damgayi tazelemek yasi sifirlardi.
  if (yeniDurum !== kayit.durum) degisiklikler.durumDegisim = simdiISO();

  if (yeniDurum === 'bitti' && kayit.durum !== 'bitti') {
    const simdi = simdiISO();
    degisiklikler.bitis = simdi;
    degisiklikler.sonTamamlanma = simdi;
    degisiklikler.geriAlma = anlikGoruntu(kayit);
  } else if (yeniDurum !== 'bitti' && kayit.durum === 'bitti') {
    degisiklikler.bitis = null;
    degisiklikler.sonTamamlanma = null;
    degisiklikler.geriAlma = null;
  }

  if (yeniDurum === 'blokajda') {
    // Zaten blokajdaysa baslangic tarihini sifirlamayalim; "kac gundur acik"
    // sayaci bozulmasin.
    degisiklikler.blokaj = {
      sebep: blokaj?.sebep ?? kayit.blokaj?.sebep ?? '',
      baslangic: kayit.blokaj?.baslangic || blokaj?.baslangic || gunAnahtari(),
      riskId: blokaj?.riskId ?? kayit.blokaj?.riskId ?? null,
    };
  } else if (kayit.blokaj) {
    degisiklikler.blokaj = null;
  }

  return degisiklikler;
}
