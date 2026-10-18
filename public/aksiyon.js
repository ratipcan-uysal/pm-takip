// Not icindeki aksiyon satirlarini cozumler.
//
// Bicim:  - [ ] Metrikleri cikar @Deniz #ODM %yuksek 15.08
//   @Ad      -> kisiye atar (kisi listesindeki adla eslesir)
//   #Kod     -> projeye baglar (proje kodu ya da adinin basi)
//   %oncelik -> yuksek | orta | dusuk
//   tarih    -> 15.08 / 15.08.2026 / 2026-08-15
//
// Bilincli olarak DOM'suz ve bagimsiz: hem arayuzden hem testten cagriliyor.

const SATIR_KALIBI = /^(\s*)-\s*\[( |x|X)\]\s*(.*)$/;
const ONCELIK_KALIBI = /(?:^|\s)%(yuksek|yüksek|orta|dusuk|düşük)(?=\s|$)/iu;
const TARIH_NOKTALI = /(?:^|\s)(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?(?=\s|$)/;
const TARIH_ISO = /(?:^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/;
const KISI_KALIBI = /(?:^|\s)@([\p{L}]+)/u;
const PROJE_KALIBI = /(?:^|\s)#([\p{L}\p{N}_-]+)/u;

const ONCELIK_ESLEME = {
  yuksek: 'yuksek',
  yüksek: 'yuksek',
  orta: 'orta',
  dusuk: 'dusuk',
  düşük: 'dusuk',
};

function ikiHane(n) {
  return String(n).padStart(2, '0');
}

/** "15.08" -> icinde bulunulan yil; gecmis kaldiysa gelecek yila tasimaz. */
function tarihCozumle(metin, bugunYili) {
  const iso = metin.match(TARIH_ISO);
  if (iso) return iso[1];

  const noktali = metin.match(TARIH_NOKTALI);
  if (!noktali) return null;

  const [, gun, ay, yilHam] = noktali;
  let yil = bugunYili;
  if (yilHam) yil = yilHam.length === 2 ? 2000 + Number(yilHam) : Number(yilHam);

  const g = Number(gun);
  const a = Number(ay);
  if (a < 1 || a > 12 || g < 1 || g > 31) return null;
  return `${yil}-${ikiHane(a)}-${ikiHane(g)}`;
}

/**
 * Tek bir metindeki isaretleri (@kisi, %oncelik, tarih) cozer ve temizlenmis
 * basligi dondurur. Hem not icindeki aksiyon satirlari hem de hizli gorev
 * ekleme kutusu bunu kullanir -- boylece iki yerde ayni yazim gecerli.
 *
 * @param {string} govde
 * @param {{kisiler?: {id:string, ad:string}[],
 *          projeler?: {id:string, ad:string, kod:string}[], yil?: number}} secenekler
 * @returns {{metin:string, kisiId:string|null, kisiAdi:string|null,
 *            projeId:string|null, projeEtiketi:string|null,
 *            oncelik:string|null, sonTarih:string|null}}
 */
export function isaretleriCoz(govde, secenekler = {}) {
  const kisiler = secenekler.kisiler || [];
  const projeler = secenekler.projeler || [];
  const yil = secenekler.yil || new Date().getFullYear();
  let metin = govde || '';

  const oncelikEslesme = metin.match(ONCELIK_KALIBI);
  const oncelik = oncelikEslesme
    ? ONCELIK_ESLEME[oncelikEslesme[1].toLocaleLowerCase('tr')]
    : null;

  const sonTarih = tarihCozumle(metin, yil);

  const kisiEslesme = metin.match(KISI_KALIBI);
  const kisiAdi = kisiEslesme ? kisiEslesme[1] : null;
  // "@Deniz" ile "Deniz Arslan" eslesebilsin diye ad basindan karsilastiriyoruz.
  const kisi = kisiAdi
    ? kisiler.find((k) =>
        k.ad.toLocaleLowerCase('tr').startsWith(kisiAdi.toLocaleLowerCase('tr'))
      )
    : null;

  const projeEslesme = metin.match(PROJE_KALIBI);
  const projeEtiketi = projeEslesme ? projeEslesme[1] : null;
  // Once kod ile tam eslesme (#ODM), sonra proje adinin basi (#Odeme).
  const kucuk = (s) => String(s || '').toLocaleLowerCase('tr');
  const proje = projeEtiketi
    ? projeler.find((p) => kucuk(p.kod) === kucuk(projeEtiketi)) ||
      projeler.find((p) => kucuk(p.ad).startsWith(kucuk(projeEtiketi)))
    : null;

  // Isaretleri metinden temizle; gorev basligi temiz kalsin.
  //
  // @ ve # yalnizca ESLESTIYSE temizleniyor. Eskiden kosulsuz siliniyordu:
  // listede olmayan "@Kerem" hem basliktan ucuyor hem kimseye atanmiyordu,
  // yani yazilan bilgi sessizce kayboluyordu.
  if (oncelikEslesme) metin = metin.replace(ONCELIK_KALIBI, ' ');
  if (kisi) metin = metin.replace(KISI_KALIBI, ' ');
  if (proje) metin = metin.replace(PROJE_KALIBI, ' ');
  if (sonTarih) metin = metin.replace(TARIH_ISO, ' ').replace(TARIH_NOKTALI, ' ');

  return {
    metin: metin.replace(/\s{2,}/g, ' ').trim(),
    kisiId: kisi?.id || null,
    kisiAdi,
    projeId: proje?.id || null,
    projeEtiketi,
    oncelik,
    sonTarih,
  };
}

/**
 * @param {string} icerik  notun tam metni
 * @param {{kisiler?: {id:string, ad:string}[], yil?: number}} secenekler
 * @returns {{satirNo:number, tamSatir:string, metin:string, tamamlandi:boolean,
 *            kisiId:string|null, kisiAdi:string|null, oncelik:string|null,
 *            sonTarih:string|null}[]}
 */
export function aksiyonSatirlari(icerik, secenekler = {}) {
  const sonuc = [];

  (icerik || '').split('\n').forEach((satir, i) => {
    const eslesme = satir.match(SATIR_KALIBI);
    if (!eslesme) return;

    const [, , isaret, govde] = eslesme;
    sonuc.push({
      satirNo: i,
      tamSatir: satir,
      tamamlandi: isaret.toLowerCase() === 'x',
      ...isaretleriCoz(govde, secenekler),
    });
  });

  return sonuc;
}

/** Toplanti notu sablonu. */
export function toplantiSablonu() {
  return [
    '## Katılımcılar',
    '- ',
    '',
    '## Gündem',
    '- ',
    '',
    '## Kararlar',
    '- ',
    '',
    '## Aksiyonlar',
    '- [ ] ',
    '',
  ].join('\n');
}
