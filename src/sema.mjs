// Veri semasi, varsayilan degerler ve surum migrasyonu.

// 1 -> 2: gorev kodlari bagli olduklari projenin on ekini almali.
export const SURUM = 2;

export const KOLEKSIYONLAR = [
  'kisiler',
  'projeler',
  'milestonelar',
  'riskler',
  'notlar',
  'gorevler',
];

export const DURUMLAR = ['backlog', 'yapilacak', 'devam', 'blokajda', 'bitti'];
export const ONCELIKLER = ['yuksek', 'orta', 'dusuk'];
export const TEKRAR_TIPLERI = ['yok', 'gunluk', 'haftalik', 'aylik'];
export const SAGLIK_DURUMLARI = ['yesil', 'sari', 'kirmizi'];
export const RISK_TIPLERI = ['risk', 'blokaj'];
export const SIDDETLER = ['yuksek', 'orta', 'dusuk'];
export const NOT_TURLERI = ['not', 'toplanti'];

export function bosVeri() {
  return {
    surum: SURUM,
    sayaclar: {},
    kisiler: [],
    projeler: [],
    milestonelar: [],
    riskler: [],
    notlar: [],
    gorevler: [],
  };
}

// Her koleksiyon icin yeni kayitlarin varsayilan alanlari. API'den gelen
// nesne bunun uzerine yazilir; boylece eksik alan hic olusmaz.
export const VARSAYILANLAR = {
  kisiler: () => ({ ad: '' }),

  projeler: () => ({
    ad: '',
    kod: '',
    renk: '#5b7cfa',
    sira: 0,
    hedefTarih: null,
    saglik: { durum: 'yesil', gerekce: '', guncelleme: null },
    // Projenin Jira'daki karsiligi (genellikle bir epic). Anahtar gorunur,
    // url tiklanabilir olur.
    jiraEpik: { anahtar: '', url: '' },
    arsiv: false,
  }),

  milestonelar: () => ({
    projeId: null,
    ad: '',
    tarih: null,
    tamamlandi: false,
  }),

  riskler: () => ({
    projeId: null,
    tip: 'risk',
    baslik: '',
    aciklama: '',
    siddet: 'orta',
    sahipKisiId: null,
    acilis: null,
    kapanis: null,
    gorevId: null,
  }),

  notlar: () => ({
    baslik: '',
    icerik: '',
    tur: 'not',
    projeId: null,
    etiketler: [],
    linkler: [],
    toplanti: null,
    pinli: false,
    arsiv: false,
  }),

  gorevler: () => ({
    kod: '',
    baslik: '',
    aciklama: '',
    durum: 'yapilacak',
    sira: 0,
    projeId: null,
    notId: null,
    atananKisiId: null,
    oncelik: 'orta',
    sonTarih: null,
    tekrar: { tip: 'yok', haftaGunleri: [] },
    linkler: [],
    jiraAnahtari: null,
    // Disaridan (TickTick, Jira ...) aktarilan gorevin kaynaktaki kimligi.
    // Ayni dosya ikinci kez aktarilirsa mukerrer kayit olusmasin diye.
    kaynakId: null,
    blokaj: null,
    // Isi DURDURMAYAN bekleyis: "Ali'ye sordum, cevap bekliyorum".
    // Blokajdan farki bilerek keskin: blokaj isi durdurur ve gorevin DURUMUNU
    // degistirir; bekleme is devam ederken arka planda birini kovalamandir.
    // Ayni alanda tutulsalardi "bu is duruyor mu" sorusu cevapsiz kalirdi.
    //   { kim, konu, baslangic: 'YYYY-MM-DD', hatirlat: 'YYYY-MM-DD'|null }
    // `kim` bilerek serbest metin, kisi referansi degil: kovaladigin insanlarin
    // cogu senin gorevlerinde atanan degil (baska bir ekip, tedarikci, hukuk).
    // Referans olsaydi her kovalama once bir kisi kaydi acmayi gerektirirdi ve
    // ozellik kullanilmazdi. Arayuz mevcut kisileri datalist ile oneriyor.
    bekleme: null,
    // Kontrol listesi: [{ id, metin, bitti }]. Gomulu dizi, ayri koleksiyon
    // degil -- bir adim gorev degildir (atanani, tarihi, kodu, pano karti
    // yoktur) ve gercek goreve donuselerdi tablo ve pano 8 kat sisecekti.
    // Gomulu olmasinin ikinci faydasi: gorev silinince liste de gider,
    // yetim kayit ve kaskad temizligi hic olusmaz.
    altGorevler: [],
    bitis: null,
    // Son "tamamla" zamani. Bugun ekranindaki 24 saatlik "tamamlananlar"
    // listesini bu besliyor; tekrarli gorevlerde de doluyor (o gorev
    // "bitti"ye gecmedigi halde tamamlanmis sayilir).
    sonTamamlanma: null,
    // Tamamlamadan hemen onceki anlik goruntu -- "Geri al" bunu geri yazar.
    geriAlma: null,
    // Gorev su anki durumuna ne zaman girdi? "12 gundur Devam'da" sayaci
    // bundan hesaplaniyor. Bir PM'in triyajdaki asil sorusu "ne takildi";
    // aktivite gunlugunu taramak yerine tek damga tutuyoruz.
    durumDegisim: null,
    // Arsivlenen gorev silinmez, yalnizca listelerden cikar. Aylar sonra
    // panonun "Bitti" kolonu yuzlerce kartla dolmasin diye.
    arsiv: false,
  }),
};

/**
 * Sunucunun kendi hesapladigi, istemcinin GONDEREMEYECEGI alanlar.
 *
 * `depo.kaydiUygula` yalnizca `id` ve `olusturma`yi koruyordu; geri kalan her
 * anahtari kayda yaziyordu ve `dogrula` bilmedigi anahtari elemiyordu. Yani tek
 * bir PATCH gorev kodunu, geri alma anlik goruntusunu ya da yas damgasini
 * ezebiliyordu. Toplu guncellemede bunun icin zaten bir allowlist vardi
 * (`TOPLU_ALANLAR`); ayni disiplin tekil istege de uygulaniyor.
 */
const KORUNAN_ALANLAR = {
  gorevler: [
    'kod', // projeden turetiliyor, sayaci sunucu artiriyor
    'kaynakId', // yalnizca ice aktarma yaziyor
    'bitis',
    'sonTamamlanma',
    'geriAlma',
    'durumDegisim',
  ],
};

/**
 * Disaridan (HTTP) yazilabilen alanlar: semadaki her alan, korunanlar haric.
 *
 * Semadan TURETILIYOR, elle yazilmiyor. Elle bir liste daha tutulsaydi yeni bir
 * alan eklendiginde burasi unutulur ve alan sessizce reddedilirdi.
 */
export function yazilabilirAlanlar(kol) {
  const korunan = new Set(KORUNAN_ALANLAR[kol] || []);
  return Object.keys(VARSAYILANLAR[kol]()).filter((alan) => !korunan.has(alan));
}

// Aktivite gunlugune yazilacak alanlar. Burada olmayan alan degisiklikleri
// gunluge dusmez (ornegin not icerigi -- her tus vurusunda log sismesin diye).
export const IZLENEN_ALANLAR = {
  // `altGorevler` bilerek YOK: kontrol listesinde kutu isaretlemek not icerigi
  // gibi yuksek frekansli bir hareket, gunlugu sisirir ve haftalik raporda
  // hicbir soruyu cevaplamaz. `bekleme` ise girip cikmasi anlamli bir olay.
  gorevler: [
    'baslik', 'durum', 'oncelik', 'sonTarih', 'atananKisiId', 'projeId',
    'blokaj', 'bekleme', 'arsiv',
  ],
  projeler: ['ad', 'hedefTarih', 'saglik', 'jiraEpik', 'arsiv'],
  riskler: ['baslik', 'tip', 'siddet', 'sahipKisiId', 'kapanis'],
  milestonelar: ['ad', 'tarih', 'tamamlandi'],
  notlar: ['baslik', 'projeId', 'arsiv'],
  kisiler: ['ad'],
};

/**
 * Kayitlar arasi referanslarin tek kaynagi. Hem silme kaskadi hem de kopuk
 * referans temizligi buradan turetiliyor -- ikisi ayri ayri elle yazilsaydi
 * yeni bir alan eklendiginde biri guncellenip digeri unutulurdu.
 */
export const REFERANSLAR = [
  { kol: 'gorevler', alan: 'projeId', hedef: 'projeler' },
  { kol: 'gorevler', alan: 'notId', hedef: 'notlar' },
  { kol: 'gorevler', alan: 'atananKisiId', hedef: 'kisiler' },
  { kol: 'riskler', alan: 'projeId', hedef: 'projeler' },
  { kol: 'riskler', alan: 'sahipKisiId', hedef: 'kisiler' },
  { kol: 'riskler', alan: 'gorevId', hedef: 'gorevler' },
  { kol: 'milestonelar', alan: 'projeId', hedef: 'projeler' },
  { kol: 'notlar', alan: 'projeId', hedef: 'projeler' },
];

/** gorev.blokaj.riskId ic ice oldugu icin REFERANSLAR tablosuna sigmiyor. */
function blokajRiskiniTemizle(veri, gecerliMi) {
  let sayac = 0;
  for (const g of veri.gorevler || []) {
    const riskId = g.blokaj?.riskId;
    if (riskId && !gecerliMi(riskId)) {
      g.blokaj = { ...g.blokaj, riskId: null };
      sayac++;
    }
  }
  return sayac;
}

/**
 * Silinmek uzere olan bir kayda isaret eden tum alanlari bosaltir.
 * Saf: veri nesnesini yerinde degistirir, depoyu tanimaz -- boylece hem API
 * hem ornek veri temizligi ayni mantigi kullanabiliyor.
 */
export function baglariKopar(veri, silinenKol, silinenId) {
  for (const r of REFERANSLAR) {
    if (r.hedef !== silinenKol) continue;
    for (const kayit of veri[r.kol] || []) {
      if (kayit[r.alan] === silinenId) kayit[r.alan] = null;
    }
  }
  if (silinenKol === 'riskler') {
    blokajRiskiniTemizle(veri, (id) => id !== silinenId);
  }
}

/**
 * Artik var olmayan kayitlara isaret eden alanlari null'a ceker.
 *
 * Neden gerekli: PATCH bir kaydin TUM referanslarini dogruluyordu. Kayitta
 * kopuk bir projeId varsa yalnizca basligi degistiren bir istek bile
 * 400 aliyordu -- kayit arayuzden kalici olarak salt-okunur hale geliyordu.
 * Kopuk referans yedekten geri yukleme ve elle duzenleme yoluyla girebiliyor.
 */
export function kopukReferanslariTemizle(veri) {
  const kimlikler = {};
  for (const kol of KOLEKSIYONLAR) {
    kimlikler[kol] = new Set((veri[kol] || []).map((k) => k.id));
  }

  let sayac = 0;
  for (const r of REFERANSLAR) {
    for (const kayit of veri[r.kol] || []) {
      const id = kayit[r.alan];
      if (id && !kimlikler[r.hedef].has(id)) {
        kayit[r.alan] = null;
        sayac++;
      }
    }
  }
  sayac += blokajRiskiniTemizle(veri, (id) => kimlikler.riskler.has(id));
  return sayac;
}

// Eski veri dosyalarini guncel semaya tasir.
//
// Eksik koleksiyonlarin yani sira EKSIK ALANLARI da tamamliyor: yeni bir surumde
// semaya alan eklendiginde (ornegin gorevlerdeki `arsiv`), onceki surumle
// olusturulmus kayitlarda o alan hic bulunmuyor. Varsayilanlari altina serip
// mevcut degerleri ustune yaziyoruz -- boylece hicbir kullanici degeri kaybolmaz.
export function migrasyon(veri) {
  const sonuc = { ...bosVeri(), ...(veri || {}) };

  for (const kol of KOLEKSIYONLAR) {
    if (!Array.isArray(sonuc[kol])) {
      sonuc[kol] = [];
      continue;
    }
    sonuc[kol] = sonuc[kol].map((kayit) => ({ ...VARSAYILANLAR[kol](), ...kayit }));
  }

  if (!sonuc.sayaclar || typeof sonuc.sayaclar !== 'object') sonuc.sayaclar = {};

  if ((veri?.surum ?? 0) < 2) kodlariProjeyeUyarla(sonuc);

  // Durum damgasi olmayan eski kayitlar icin `guncelleme`den geri dolduruyoruz.
  // Tam dogru degil (guncelleme herhangi bir alan degisiminde tazeleniyor) ama
  // hata yonu GUVENLI: gorevi oldugundan GENC gosterir, yani var olmayan bir
  // bayatlik uydurmaz. Bos birakilsaydi ozellik mevcut verilerde hic
  // calismiyormus gibi gorunurdu.
  for (const gorev of sonuc.gorevler) {
    if (!gorev.durumDegisim) gorev.durumDegisim = gorev.guncelleme || gorev.olusturma || null;
  }

  const kopuk = kopukReferanslariTemizle(sonuc);
  if (kopuk) {
    console.error(`[uyari] ${kopuk} kopuk baglanti temizlendi (silinmis kayda isaret ediyordu).`);
  }

  sonuc.surum = SURUM;
  return sonuc;
}

/**
 * Surum 1'de gorev kodu yalnizca olusturulurken atanıyordu; gorev sonradan bir
 * projeye tasindiginda kod eski on ekiyle kaliyordu ("Personal" projesindeki
 * gorev GEN-5 gorunuyordu). Bu tek seferlik onarim kodlari projeyle hizalar.
 */
function kodlariProjeyeUyarla(veri) {
  const onEkAl = (projeId) => {
    const proje = projeId ? veri.projeler.find((p) => p.id === projeId) : null;
    return (proje?.kod || 'GEN').toUpperCase();
  };

  // Sayaclar kayitli degerin gerisinde kalmis olabilir (elle duzenleme, eski
  // surum, yedekten geri yukleme). Var olan kodlardan yeniden turetmezsek
  // onarim mevcut bir kodla CAKISIR.
  for (const gorev of veri.gorevler) {
    const [onEk, no] = String(gorev.kod || '').split('-');
    const sayi = Number(no);
    if (!onEk || !Number.isInteger(sayi)) continue;
    veri.sayaclar[onEk] = Math.max(veri.sayaclar[onEk] || 0, sayi);
  }

  for (const gorev of veri.gorevler) {
    const beklenen = onEkAl(gorev.projeId);
    const mevcut = String(gorev.kod || '').split('-')[0];
    if (mevcut === beklenen) continue;

    const sonraki = (veri.sayaclar[beklenen] || 0) + 1;
    veri.sayaclar[beklenen] = sonraki;
    gorev.kod = `${beklenen}-${sonraki}`;
  }
}
