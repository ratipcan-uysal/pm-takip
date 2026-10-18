// Veri klasorunun nerede duracagina karar verir ve gerekiyorsa eski
// yerlesimden guvenli sekilde tasir.
//
// Neden: veri uygulama klasorunun ICINDE (<proje>/data) durdugu surece
// "eski klasoru sil, yeni surumu koy" talimati veri siler. Veriyi disari
// alinca o talimat her zaman guvenli hale geliyor -- birden fazla surum
// dagitilacaksa bu sart.

import fs from 'node:fs';
import path from 'node:path';
import { KILIT_DOSYASI } from './kilit.mjs';

export const KLASOR_ADI = 'PM-Takip';
const TASIMA_BAYRAGI = '.tasima.json';

// Tasima sirasinda kopyalanmayacaklar: gecici yazma dosyalari, bozuk yedekler
// ve kilit (yeni klasorde yeni bir kilit alinacak). Kilit adini kilit.mjs'ten
// aliyoruz -- elle yazilsaydi dosya adi degistiginde bu filtre sessizce
// islevsiz kalirdi.
const KOPYALANMAZ = [/\.tmp$/, /^veriler\.bozuk-/, new RegExp(`^${KILIT_DOSYASI}$`)];

function kopyalanirMi(dosyaAdi) {
  return !KOPYALANMAZ.some((kalip) => kalip.test(dosyaAdi));
}

function veriVarMi(klasor) {
  try {
    return fs.statSync(path.join(klasor, 'veriler.json')).size > 0;
  } catch {
    return false;
  }
}

function yazilabilirMi(klasor) {
  try {
    fs.mkdirSync(klasor, { recursive: true });
    const deneme = path.join(klasor, `.yazma-denemesi-${process.pid}`);
    fs.writeFileSync(deneme, 'x');
    fs.unlinkSync(deneme);
    return true;
  } catch {
    return false;
  }
}

/**
 * Hangi klasorun kullanilacagina ve tasima gerekip gerekmedigine karar verir.
 * Saf tutuldu (os.homedir() iceride cagrilmiyor) ki testten butun kenar
 * durumlar surulebilsin.
 *
 * @param {{ev:string, kok:string, env?:object}} girdi
 *   ev  = kullanicinin ana dizini, kok = proje kok klasoru
 * @returns {{klasor:string, tasinacak:boolean, kaynak:string|null, sebep:string}}
 */
export function veriYeriCoz({ ev, kok, env = {} }) {
  const eski = path.join(kok, 'data');

  // Acikca belirtilmisse hicbir tasima mantigi calismaz -- deneme kopyalari
  // ve veriyi baska yerde tutmak isteyenler etkilenmesin.
  if (env.PM_DATA) {
    return { klasor: env.PM_DATA, tasinacak: false, kaynak: null, sebep: 'PM_DATA' };
  }

  const yeni = path.join(ev, KLASOR_ADI);

  if (!yazilabilirMi(yeni)) {
    // Ana dizin yazilamiyor (salt okunur profil, olagandisi kurulum):
    // eski yerlesimde devam et, cokme.
    return { klasor: eski, tasinacak: false, kaynak: null, sebep: 'ana-dizin-yazilamiyor' };
  }

  if (veriVarMi(yeni)) {
    // Yeni yer zaten dolu. Eski klasorde de veri olabilir ama ASLA
    // birlestirmiyoruz: id'ler rastgele, sayaclar ve gorev kodlari cakisir.
    return {
      klasor: yeni,
      tasinacak: false,
      kaynak: veriVarMi(eski) ? eski : null,
      sebep: veriVarMi(eski) ? 'iki-klasorde-de-veri-var' : 'yeni-yerde-veri-var',
    };
  }

  if (veriVarMi(eski)) {
    return { klasor: yeni, tasinacak: true, kaynak: eski, sebep: 'tasima-gerekli' };
  }

  return { klasor: yeni, tasinacak: false, kaynak: null, sebep: 'temiz-kurulum' };
}

/** Yarim kalmis onceki tasima denemelerinden artan klasorleri temizler. */
function artiklariTemizle(ev) {
  try {
    for (const ad of fs.readdirSync(ev)) {
      if (ad.startsWith(`${KLASOR_ADI}.tasiniyor-`)) {
        fs.rmSync(path.join(ev, ad), { recursive: true, force: true });
      }
    }
  } catch {
    /* okunamazsa sorun degil */
  }
}

function koleksiyonSayilari(veriDosyasi) {
  const veri = JSON.parse(fs.readFileSync(veriDosyasi, 'utf8'));
  const sayilar = {};
  for (const [anahtar, deger] of Object.entries(veri)) {
    if (Array.isArray(deger)) sayilar[anahtar] = deger.length;
  }
  return sayilar;
}

/**
 * Eski klasoru yeni yere KOPYALAR (tasimaz), dogrular, sonra tek rename ile
 * yerine oturtur. Kaynak asla silinmez -- yalnizca yeniden adlandirilir.
 *
 * @returns {{basarili:boolean, hedef:string, eskiAd?:string, hata?:string}}
 */
export function tasi({ ev, kaynak, hedef }) {
  artiklariTemizle(ev);
  const gecici = path.join(ev, `${KLASOR_ADI}.tasiniyor-${process.pid}`);

  try {
    fs.rmSync(gecici, { recursive: true, force: true });
    fs.cpSync(kaynak, gecici, {
      recursive: true,
      filter: (kaynakYolu) => kopyalanirMi(path.basename(kaynakYolu)),
    });

    // Dogrula: hedefteki veri kaynakla ayni mi?
    const beklenen = koleksiyonSayilari(path.join(kaynak, 'veriler.json'));
    const gelen = koleksiyonSayilari(path.join(gecici, 'veriler.json'));
    for (const [anahtar, sayi] of Object.entries(beklenen)) {
      if (gelen[anahtar] !== sayi) {
        throw new Error(`"${anahtar}" kopyalanamadi (${sayi} yerine ${gelen[anahtar]})`);
      }
    }

    // Klasor seviyesinde tek islem: yarida kesilme yarim dolu hedef birakamaz.
    fs.rmSync(hedef, { recursive: true, force: true });
    fs.renameSync(gecici, hedef);
  } catch (hata) {
    fs.rmSync(gecici, { recursive: true, force: true });
    return { basarili: false, hedef, hata: hata.message };
  }

  // Kaynagi yeniden adlandir: ileride eski bir kopya calistirilirsa BOS acilsin
  // ve kullanici bunu hemen fark etsin. Sessizce eski veriyle devam edip iki
  // kopyanin ayrismasindan iyidir.
  let eskiAd;
  try {
    const damga = new Date().toISOString().slice(0, 10);
    eskiAd = `${kaynak}-eski-${damga}`;
    fs.renameSync(kaynak, eskiAd);
    fs.writeFileSync(
      path.join(eskiAd, 'OKU-BENI.txt'),
      [
        'Bu klasor artik kullanilmiyor.',
        '',
        `Verilerin su klasore tasindi: ${hedef}`,
        '',
        'Bu klasor bir yedek olarak dokunulmadan birakildi. Yeni klasorde',
        'her seyin yerinde oldugunu gordukten sonra bunu silebilirsin.',
        '',
      ].join('\n')
    );
  } catch {
    // Yeniden adlandirilamadiysa (kilit, izin) en azindan bir not birakalim.
    try {
      fs.writeFileSync(
        path.join(kaynak, 'OKU-BENI.txt'),
        `Bu klasor artik kullanilmiyor. Verilerin burada: ${hedef}\n`
      );
    } catch {
      /* o da olmazsa gecelim */
    }
    eskiAd = undefined;
  }

  return { basarili: true, hedef, eskiAd };
}

/** Kullaniciya gosterilecek tasima bilgisini kalici olarak isaretler. */
export function bayrakYaz(klasor, bilgi) {
  try {
    fs.writeFileSync(path.join(klasor, TASIMA_BAYRAGI), JSON.stringify(bilgi, null, 2));
  } catch {
    /* yazilamazsa yalnizca bildirim kaybolur, veri etkilenmez */
  }
}

export function bayrakOku(klasor) {
  try {
    return JSON.parse(fs.readFileSync(path.join(klasor, TASIMA_BAYRAGI), 'utf8'));
  } catch {
    return null;
  }
}

export function bayrakSil(klasor) {
  try {
    fs.unlinkSync(path.join(klasor, TASIMA_BAYRAGI));
  } catch {
    /* yok say */
  }
}

/**
 * Sunucunun cagirdigi tek giris noktasi: yeri coz, gerekiyorsa tasi,
 * kullanilacak klasoru dondur.
 */
export function hazirla({ ev, kok, env = {} }) {
  const karar = veriYeriCoz({ ev, kok, env });

  if (karar.sebep === 'iki-klasorde-de-veri-var') {
    console.log(`  [bilgi] Eski klasorde de veri var, kullanilmiyor: ${karar.kaynak}`);
  }
  if (karar.sebep === 'ana-dizin-yazilamiyor') {
    console.log('  [uyari] Ana dizine yazilamadi, veri uygulama klasorunde tutuluyor.');
  }

  if (!karar.tasinacak) return karar.klasor;

  const sonuc = tasi({ ev, kaynak: karar.kaynak, hedef: karar.klasor });
  if (!sonuc.basarili) {
    console.log(`  [uyari] Veri tasinamadi (${sonuc.hata}); eski klasorde devam ediliyor.`);
    return karar.kaynak;
  }

  bayrakYaz(karar.klasor, {
    eskiYol: sonuc.eskiAd || karar.kaynak,
    yeniYol: karar.klasor,
    tarih: new Date().toISOString(),
  });
  console.log(`  Verin ${karar.klasor} klasorune tasindi.`);
  return karar.klasor;
}
