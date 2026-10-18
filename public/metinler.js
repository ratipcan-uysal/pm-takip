// Arayuzdeki tum Turkce metinler burada. Ekran dosyalarina metin gomulmez;
// boylece bir kelimeyi degistirmek icin tek dosyaya bakmak yeter.

export const M = {
  uygulamaAdi: 'PM Takip',

  menu: {
    bugun: 'Bugün',
    pano: 'Pano',
    gorevler: 'Görevler',
    notlar: 'Notlar',
    projeler: 'Projeler',
    rapor: 'Rapor',
    ayarlar: 'Ayarlar',
  },

  durum: {
    backlog: 'Backlog',
    yapilacak: 'Yapılacak',
    devam: 'Devam',
    blokajda: 'Blokajda',
    bitti: 'Bitti',
  },

  oncelik: {
    yuksek: 'Yüksek',
    orta: 'Orta',
    dusuk: 'Düşük',
  },

  tekrar: {
    yok: 'Tekrar yok',
    gunluk: 'Her gün',
    haftalik: 'Her hafta',
    aylik: 'Her ay',
  },

  saglik: {
    yesil: 'Yolunda',
    sari: 'Riskli',
    kirmizi: 'Sorunlu',
  },

  riskTipi: {
    risk: 'Risk',
    blokaj: 'Blokaj',
  },

  gunler: ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'],

  ortak: {
    yukleniyor: 'Yükleniyor…',
    kaydet: 'Kaydet',
    kaydedildi: 'Kaydedildi',
    iptal: 'İptal',
    sil: 'Sil',
    ekle: 'Ekle',
    duzenle: 'Düzenle',
    kapat: 'Kapat',
    ara: 'Ara…',
    tumu: 'Tümü',
    bosListe: 'Burada henüz bir kayıt yok.',
    hataBasligi: 'Bir şeyler ters gitti',
    yenidenDene: 'Yeniden dene',
    eminMisin: 'Silinsin mi? Bu işlem geri alınamaz.',
    kaydedilmemisUyari:
      'Kaydedilmemiş değişikliklerin var. Kapatırsan bunlar kaybolur. Yine de kapatılsın mı?',
    anladim: 'Anladım',
  },

  bugun: {
    baslik: 'Bugün',
    geciken: 'Geciken',
    bugun: 'Bugün',
    buHafta: 'Bu hafta',
    tarihsiz: 'Tarihsiz',
    yaklasanMilestone: 'Yaklaşan milestone’lar',
    acikBlokajlar: 'Açık blokajlar',
    hepsiTamam: 'Geciken veya bugüne ait işin yok. 👌',
    sonTamamlananlar: 'Tamamlananlar',
    tamamlananlarAciklama: 'son 24 saat',
    geriAl: 'Geri al',
    // "Yarına" degil "1 gün": erteleme bugunu degil mevcut son tarihi baz aliyor.
    yarinaErtele: '1 gün ertele',
    haftayaErtele: '1 hafta ertele',
    tamamla: 'Tamamla',
    projeyeEklenecek: (ad, kod) => `${ad} projesine eklenecek (kod: ${kod}-…)`,
  },

  gorev: {
    yeni: 'Yeni görev',
    baslik: 'Başlık',
    aciklama: 'Açıklama',
    proje: 'Proje',
    atanan: 'Atanan',
    sonTarih: 'Son tarih',
    oncelikAlan: 'Öncelik',
    durumAlan: 'Durum',
    tekrarAlan: 'Tekrar',
    linkler: 'Bağlantılar (Jira / Confluence)',
    blokajSebebi: 'Blokaj sebebi',
    atanmamis: 'Atanmamış',
    projesiz: 'Projesiz',
    arsivdenCikar: 'Arşivden çıkar',
    arsivdenCikarIpucu: 'Bu görevi arşivden çıkarıp listelere geri getirir',
    arsivle: 'Arşivle',
    arsivleIpucu: 'Silmez — kayıt durur, yalnızca listelerden çıkar',
    tamamlaSutunu: 'Tamamla / geri al',
    aciklamaGoster: 'Açıklamayı aç/kapat',
    nottanGeldi: 'Bu görev bir nottan üretildi — nota git',
    yenidenAc: 'Yeniden aç (Yapılacak’a döner)',
    geriAlIpucu: 'Tamamlamayı geri al — durum ve son tarih eski hâline döner',
    bitenlerAciklama: '7 gün sonra kendiliğinden arşive taşınır',
    kalanBitenler: (n) => `Kalan ${n} tanesini göster`,
    gunduracik: (n) => `${n} gündür açık`,
    // Durum adi hemen ustteki menude zaten yaziyor; tekrar etmek hem gereksiz
    // hem de dar sutunda satiri ikiye boluyor. Tam metni title'a birakiyoruz.
    gundur: (n) => `${n} gündür`,
    gundurIpucu: (n, durum) => `${n} gündür "${durum}" durumunda`,
    takilan: '⏳ Takılanlar',
    takilanIpucu:
      'Uzun süredir aynı durumda duran işler: 5 günden fazla “Devam”da ya da 14 günden fazla “Yapılacak”ta olanlar',
  },

  bekleme: {
    alan: 'Birinden cevap bekliyorum',
    ekle: '+ Bekleme ekle',
    kaldir: 'Beklemeyi kaldır',
    kim: 'Kimden',
    kimYer: 'Ali / Hukuk ekibi / Iyzico…',
    konu: 'Ne bekliyorsun?',
    konuYer: 'Fiyatlandırma onayı',
    hatirlat: 'Ne zaman hatırlatayım?',
    // Blokajla karistirilmasi bu ozelligin en olasi hatasi; farki bir kez ve
    // acikca yaziyoruz ki kullanici hangisini kullanacagini dusunmesin.
    aciklama:
      'İş durmuyor, sadece birinden dönüş bekliyorsun. İş tamamen durduysa durumu “Blokajda” yap.',
    rozet: (kim) => `⏳ ${kim || 'cevap'} bekleniyor`,
    gundur: (n) => `${n} gündür`,
    ipucu: (kim, konu, n) =>
      `${kim || 'Birinden'} bekleniyor${konu ? ': ' + konu : ''} — ${n} gündür`,
    filtre: '⏳ Bekleyenler',
    filtreIpucu: 'Birinden dönüş beklediğin işler',
    hatirlatmaBasligi: 'Hatırlatma zamanı',
    hatirlatmaAciklama: 'dönüşünü beklediklerin',
    cevapGeldi: 'Cevap geldi',
    cevapGeldiIpucu: 'Beklemeyi kapatır, görev olduğu gibi kalır',
    tekrarSor: '3 gün sonra tekrar',
    bugunSorulacak: 'bugün sorulacak',
    gecmisSorulacak: (n) => `${n} gün önce sorulacaktı`,
  },

  altGorev: {
    alan: 'Kontrol listesi',
    ekleYer: 'Madde ekle ve Enter’a bas…',
    sil: 'Maddeyi sil',
    ilerleme: (biten, toplam) => `${biten}/${toplam}`,
    ipucu: (biten, toplam) => `Kontrol listesi: ${toplam} maddenin ${biten} tanesi bitti`,
    hepsiBitti: 'Tüm maddeler bitti — görev hâlâ açık, durumunu sen değiştirirsin.',
  },

  karsilama: {
    baslik: 'Hoş geldin 👋',
    aciklama:
      'Burası senin kişisel takip alanın. Verin bu bilgisayarda kalır, hiçbir yere gitmez.',
    adimlar: [
      'Ayarlar’dan bir proje ekle (görev numaraların o projenin kısaltmasını alır).',
      'Bu ekrandaki kutuya ilk işini yaz ve Enter’a bas.',
      'Pano’da kartı sürükleyerek durumunu değiştir, Rapor’dan haftalık özetini al.',
    ],
    projeEkle: 'Proje ekleyerek başla',
    ornekleBasla: 'Örnek verilerle gez',
    ornekNot:
      'Örnek veri; pano, blokaj ve rapor ekranlarının dolu hâlini gösterir. Ayarlar’dan tek tıkla silinir.',
    ornekEklendi: 'Örnek veri eklendi. Ayarlar’dan silebilirsin.',
  },

  cokSekme:
    'PM Takip birden fazla sekmede açık. Aynı notu iki sekmede düzenlersen biri diğerinin yazdığını silebilir — fazla sekmeyi kapatman iyi olur.',

  acilis: {
    kurtarildiBaslik: 'Veri dosyan boştu, yedekten geri yüklendi.',
    kurtarildiAciklama: (sayi, tarih) =>
      `${tarih} tarihli otomatik yedekten ${sayi} kayıt kurtarıldı. Eksik bir şey görürsen Ayarlar’dan başka bir yedeği deneyebilirsin.`,
    bosBaslik: 'Veri dosyan okunamadı ve kurtarılacak yedek bulunamadı.',
    bosAciklama:
      'Uygulama boş açıldı. Bu oturumda otomatik yedekleme kapalı — eldeki kopyalar ezilmesin diye. Elinde bir yedek dosyası varsa Ayarlar’dan geri yükleyebilirsin.',
    bozukDosya: 'Okunamayan dosya şu adla saklandı:',
    yedekleriGor: 'Yedekleri gör',
  },

  tasima: {
    baslik: 'Verin artık şu klasörde:',
    aciklama:
      'Böylece yeni sürüme geçerken uygulama klasörünü silmen güvenli. Eski klasör dokunulmadan duruyor, içindekiler yedek — kontrol ettikten sonra silebilirsin:',
  },

  notlar: {
    taslakBulundu:
      'Bu notta kaydedilmemiş bir değişiklik bulundu — muhtemelen uygulama yazarken kapandı.',
    taslagiGeriYukle: 'Geri yükle',
    taslagiYoksay: 'Yoksay',
    yaz: 'Yaz',
    onizle: 'Önizle',
    bosOnizleme: 'Not boş. “Yaz” sekmesinden içerik ekleyebilirsin.',
    pinle: 'Pinle',
    pinli: 'Pinli',
    pinleIpucu: 'Listenin en üstünde kalsın',
    pindenCikarIpucu: 'Pini kaldır',
    arsivle: 'Arşivle',
    arsivdenCikar: 'Arşivden çıkar',
    arsivIpucu: 'Arşivlenen not silinmez, yalnızca listeden çıkar',
    // Not artik filtreye uymasa da acik kaliyor; kullanici soldaki listede
    // gormedigi bir notu duzenlediginde bunun sebebini bilmeli.
    suzulenNot: 'Bu not geçerli filtrelere uymuyor, o yüzden soldaki listede görünmüyor.',
    filtreleriTemizle: 'Filtreleri temizle',
  },

  projeler: {
    epik: 'Epic',
    epikBaslik: 'Jira epic’i',
    epikAnahtarIpucu: 'Jira anahtarı, örn. PAY-100',
    epikAciklama:
      'Bu projenin Jira’daki epic karşılığı. Bağlantıyı yapıştırırsan anahtarı kendisi çıkarır; proje başlığında tıklanabilir rozet olarak görünür.',
  },

  toplu: {
    secili: (n) => `${n} görev seçili`,
    tumunuSec: 'Görünen tüm görevleri seç',
    secimiBirak: 'Seçimi bırak',
    uygulandi: (n) => `${n} görev güncellendi.`,
    atlandi: (n) => `${n} tekrarlı görev atlandı`,
    oteleyerekTamamla: 'Bunları da öteleyerek tamamla',
    blokajBasligi: (n) => `${n} görev neden blokajda?`,
    riskKapali:
      'Toplu işlemde proje blokaj listesine ekleme kapalı — her görev için ayrı bir kayıt oluşurdu.',
  },

  rapor: {
    aciklama: 'Seçtiğin dönemin özeti. Stand-up’a ya da haftalık maile doğrudan yapıştırabilirsin.',
    kopyala: 'Panoya kopyala',
    kopyalandi: 'Rapor panoya kopyalandı.',
    kopyalanamadi: 'Panoya erişilemedi',
    yazdir: 'Yazdır',
    indir: '.md indir',
    hamMetin: 'Ham metin',
    aralikGecersiz: 'Başlangıç tarihi bitişten sonra olamaz. Tarihleri düzeltince rapor gelir.',
  },

  pano: {
    gizlenenBitti: (n) => `${n} eski görev gizli —`,
    arsivle: 'arşivle',
  },

  ayarlar: {
    baslik: 'Ayarlar',
    kisiler: 'Kişiler',
    projeler: 'Projeler',
    veriYeri: 'Veri dosyası',
    veriAciklama:
      'Tüm verin bu dosyada duruyor. Yedeklemek için dosyayı kopyalaman yeterli.',
    yedekKlasoru: 'Otomatik yedekler',
    otomatikYedekler: 'Otomatik yedekler',
    otomatikYedekleriGoster: 'Otomatik yedekleri göster',
    otomatikYedeklerAciklama:
      'Uygulama saatte bir kendiliğinden kopya alır ve son 20 tanesini tutar. Bir şeyi yanlışlıkla sildiysen ya da veri dosyan bozulduysa buradan geri dönebilirsin.',
    otomatikYedekYok: 'Henüz otomatik yedek alınmamış.',
    yedekOkunamadi: 'okunamadı',
    buYedegiYukle: 'Bunu geri yükle',
    arsivBaslik: 'Arşiv',
    arsivAciklama:
      'Bitmiş görevler zamanla panoyu ve tabloyu doldurur. Arşivlemek silmez — kayıtlar durur, sadece listelerden çıkar. Görevler ekranındaki "Arşivi de göster" ile geri bakabilirsin.',
    arsivle: 'Arşivle',
    kaynakAdi: { ticktick: 'TickTick', jira: 'Jira', csv: 'CSV' },
    semaSurumu: 'veri şeması',
    ornekVeriAciklama: 'Bu veride örnek kayıtlar var.',
    ornekVeriSil: 'Örnek veriyi sil',
    ornekVeriSilOnay:
      'Yalnızca örnek olarak eklenen kayıtlar silinecek, kendi kayıtlarına dokunulmayacak. Devam edilsin mi?',
    projeKodu: 'Kod',
    projeKoduAciklama: 'Görev numaralarının ön eki (örn. ODM → ODM-14)',
  },
};

