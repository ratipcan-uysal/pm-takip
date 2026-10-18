# PM Takip

Teknik ürün yöneticileri için **kendi bilgisayarında çalışan** proje/görev takip ve not uygulaması.
Verin bilgisayarından hiç çıkmaz: sunucu yok, hesap yok, internet bağlantısı gerekmez.

---

## Kurulum (bir kere)

**1. Node.js kur.** [nodejs.org](https://nodejs.org) adresinden **LTS** sürümünü indir ve kur.
Zaten kuruluysa bu adımı atla.

**2. Klasörü bilgisayarına kopyala.** Nereye koyduğun önemli değil (Masaüstü, Belgeler…),
ama klasörün tamamını taşı — içindeki dosyalar birbirine bağlı.

## Çalıştırma (her sefer)

| İşletim sistemi | Ne yapacaksın |
|---|---|
| **Mac** | `Baslat.command` dosyasına çift tıkla |
| **Windows** | `Baslat.bat` dosyasına çift tıkla |

Bir terminal penceresi açılır ve tarayıcın uygulamayı `http://127.0.0.1:4173` adresinde açar.

> **Terminal penceresini kapatma** — uygulama o pencerede çalışıyor. İşin bitince
> pencereyi kapatarak ya da `Ctrl+C` ile durdurabilirsin.

Mac'te ilk çift tıklamada "geliştirici doğrulanamadı" uyarısı çıkarsa: dosyaya sağ tıkla →
**Aç** → **Aç**. Bunu sadece bir kere yapman yeterli.

---

## Ekranlar

**Bugün** — Açılış ekranı. Geciken, bugüne ait ve bu haftaki işlerin; yaklaşan milestone'lar ve
açık blokajlar. Üstteki kutudan tek satırda görev eklersin: yanındaki **proje seçimi** ile
görev doğrudan bir projeye düşer. Her satırdan tek tıkla tamamlayabilir ya da
"1 gün / 1 hafta ertele" diyebilirsin — erteleme **mevcut son tarihi** baz alır, yani ileri
tarihli bir işi öne çekmez. Soldaki menüde geciken iş sayısı kırmızı rozet olarak görünür.
Tamamladığın işler kaybolmaz: **son 24 saatte tamamladıkların** ayrı bir bölümde durur ve
**Geri al** ile eski durumuna döndürülebilir (tekrarlayan görevde ötelenen tarih de geri gelir).

**Pano** — Kanban görünümü: `Backlog · Yapılacak · Devam · Blokajda · Bitti`. Kartları
sürükleyerek durum değiştirirsin. Üstteki **⚡ Yüksek öncelik** düğmesi panoyu yalnızca
yüksek öncelikli işlere daraltır. Bir kartı **Blokajda**'ya sürüklediğinde "neyi bekliyor?"
diye sorar; istersen aynı anda projenin blokaj listesine de ekler. Blokajdaki kartlarda
**kaç gündür beklediği** yazar.

**Görevler** — Aynı verinin tablo hâli ve triyaj ekranı. Proje / kişi / durum / **öncelik**
filtreleri, sütun başlığına tıklayarak sıralama; satır içinde **durum, atama, proje, son tarih
ve öncelik** değiştirme — hiçbiri için pencere açmana gerek yok.

- **Soldaki daire** görevi tek tıkla tamamlar. Tekrarlayan görev kapanmaz, bir sonraki
  tarihine ötelenir. Tamamladıktan sonra aynı yerde **↺** çıkar; geri alırsan ötelenen tarih
  de geri gelir.
- **Çoklu seçim:** kutuları işaretle (shift ile aralık seç), alttaki çubuktan durum, öncelik,
  atama, proje değiştir ya da topluca arşivle. Yüzlerce görev tek istekte, tek dosya
  yazmasıyla güncellenir. Seçime tekrarlayan görev karışırsa toplu "Bitti" onları atlar ve
  ayrıca sorar — sessizce kapatmaz.
- Satır altındaki rozetler artık **açıklama** (📄 ile açılır, Markdown olarak), **tekrar**,
  **blokajın kaç gündür açık olduğu**, **Jira anahtarı** (projenin epic bağlantısı varsa
  tıklanabilir) ve **hangi nottan geldiği** bilgisini gösteriyor.
- **Takılanlar:** bir görev uzun süredir aynı durumda duruyorsa durum hücresinin altında
  "9 gündür" yazar. Eşikler: **5 gün** "Devam"da, **14 gün** "Yapılacak"ta. Backlog'da
  beklemek zaten işi olduğu için orada uyarı çıkmaz; "Blokajda" olanların kendi gün sayacı
  vardır. Üstteki **⏳ Takılanlar** çipi sayıyı tıklamadan gösterir, tıklayınca süzer.
- **Bekleyenler:** birinden dönüş beklediğin işleri ⏳ rozetiyle ve **kaç gündür** beklediğini
  gösterir. Üstteki **⏳ Bekleyenler** çipi sayıyı verir; hatırlatma günü gelmiş bir bekleyiş
  varsa çip sarıya döner. Rozete tıklamak görevi düzenlemeye açar.
- **Kontrol listesi:** bir görevin adımları varsa satır altında **2/5** rozeti ve ince bir
  ilerleme çubuğu çıkar. Rozete tıklayınca liste satırın altında **işaretlenebilir** olarak
  açılır — bir adımı bitirmek için pencere açmana gerek yok.
- **Bitti alanı:** tamamladığın işler tablodan çıkar, tablonun **altındaki "Bitti" bölümüne**
  silik olarak düşer. En son tamamladığın en üstte. Her satırda **↺** vardır: tamamlamayı geri
  alır, durum *ve* son tarih eski hâline döner. Bölüm başlığından katlanır; 25'ten fazlaysa
  "Kalan N tanesini göster" çıkar. Arama ve filtreler bu bölüme de işler — bitmiş bir işi
  aradığında sonuç kaybolmaz. 7 gün sonra kayıtlar kendiliğinden arşive taşınır (silinmez).
- **Atanan sütunu**, hiç kişi kaydın yoksa görünmez — tek kişilik kullanımda her satırda
  "Atanmamış" yazan boş bir sütun olurdu. Ayarlar'dan ilk kişiyi eklediğin an geri gelir.
- Uzun listede tablo başlığı yukarıda kalır, yatay kaydırırken **Kod** sütunu görünür kalır.
- Durumu "Blokajda" yaptığında panodaki gibi sebebi sorar. Bitmiş satırlarda **Arşivle**,
  arşiv görünümünde **Arşivden çıkar** düğmesi vardır.

**Notlar** — Solda arama ve filtreler, ortada not listesi, sağda editör. Yazarken otomatik
kaydeder. **Yaz / Önizle** sekmeleriyle Markdown'ın nasıl göründüğünü görürsün.
"+ Toplantı notu" hazır şablon açar (Katılımcılar / Gündem / Kararlar / Aksiyonlar).
Notu **pinleyip** listenin başında tutabilir ya da **arşivleyebilirsin**; eklediğin
bağlantılar tek tıkla açılır. Arama başlık, içerik **ve etiketlerde** çalışır; liste
satırında projeyi ve etiket sayısını da görürsün.

Düzenlediğin not, arama ya da filtre yüzünden soldaki listeden düşse bile **editörde açık
kalır** — üstte neden görünmediğini söyleyen bir şerit çıkar. (Eskiden editör sessizce başka
bir nota atlıyordu.)

**Projeler** — Her proje için sağlık durumu (Yolunda / Riskli / Sorunlu) ve kısa gerekçe,
hedef tarih, milestone'lar (adı ve tarihi satır içinde düzenlenir), açık risk ve blokajlar,
görev sayacı. Kapanmış risk ve blokajlar "Kapanmış N kaydı göster" ile açılır, **Yeniden aç**
ile geri alınır.

**Rapor** — Seçtiğin dönemin hazır statü metni: bu dönem bitenler, devam edenler
(kaç gündür devam ettikleriyle birlikte),
blokajdakiler, gecikenler, yaklaşan milestone'lar, açık riskler. Ekranda biçimli görünür;
**Panoya kopyala** ile Slack/Jira'ya yapıştırılacak ham Markdown'ı alırsın, **Yazdır** ile
temiz bir çıktı, **.md indir** ile dosya olarak saklarsın. Seçtiğin aralık hatırlanır.

**Ayarlar** — Proje ve kişi yönetimi (kişi adı satır içinde düzeltilir), **arşivleme**,
yedek alma/geri yükleme, **uygulamanın kendi otomatik yedeklerinden geri dönme**, Jira/CSV
içe-dışa aktarma, sürüm bilgisi.

### Arşivleme

**Bitmiş bir görev 168 saat (7 gün) sonra kendiliğinden arşivlenir.** Uygulama her açılışta
bakıyor; arşivlenen olursa terminal penceresinde kaç tane olduğunu yazıyor. Böylece listeler
kendiliğinden temiz kalıyor, elle bir şey yapman gerekmiyor.

Silmek yerine arşivlemenin sebebi: Rapor ekranının "bu dönem bitenler" bölümü bitmiş
görevlerden okuyor. Silinselerdi 7 günden eski hiçbir dönemin raporunda tamamlanan iş
görünmezdi. Arşivlemek kalabalığı aynı şekilde kaldırıyor — kayıt Bugün, Pano, Görevler ve
proje sayaçlarından çıkıyor — ama geçmiş duruyor.

Tekrarlayan görevler etkilenmez: onlar "bitti" durumuna hiç geçmiyor, bir sonraki tarihlerine
öteleniyor. Bu kural **hangi yoldan bitirdiğine bakmaz** — tamamla düğmesi, tablodaki durum
menüsü, düzenleme penceresi, panoda Bitti kolonuna sürükleme ve toplu işlem, hepsi aynı
sonucu verir.

Kendin de arşivleyebilirsin: Ayarlar → **Arşiv**'den
"30 günden eski"leri tek tıkla, ya da Görevler tablosunda bitmiş satırdaki **Arşivle**
düğmesiyle tek tek. Arşivlemek **silmez** — kayıtlar durur,
sadece listelerden çıkar; Görevler ekranındaki "Arşivi de göster" ile geri bakabilirsin.
Pano'nun Bitti kolonu zaten yalnızca en yeni 15 kartı gösterir.

---

## İşine yarayacak birkaç şey

### Notun içinden görev üretme

Not içinde şu biçimde yazdığın satırlar otomatik tanınır ve tek tıkla göreve dönüşür:

```
- [ ] Funnel raporunu paylaş @Ece %yuksek 20.08
```

| İşaret | Anlamı |
|---|---|
| `- [ ]` | aksiyon satırı (`- [x]` yazarsan tamamlanmış sayılır) |
| `@Ece` | kişiye atar (Ayarlar'daki kişi listesiyle eşleşir) |
| `#ODM` | projeye bağlar (proje kodu ya da adının başı) |
| `%yuksek` | öncelik — `yuksek`, `orta` veya `dusuk` |
| `20.08` | son tarih — `20.08`, `20.08.2027` veya `2027-08-20` |

Aynı yazım Bugün ekranındaki hızlı ekleme kutusunda da geçerli. Bir işaret listedeki hiçbir
kişi ya da projeyle eşleşmezse **başlıkta olduğu gibi kalır** — yazdığın bilgi kaybolmaz.

Editörün altında "Bu nottaki aksiyonlar" kutusu çıkar; tek tek ya da hepsini birden
göreve çevirebilirsin. Bir kez çevrilmiş satır "✓ görev var" olarak işaretlenir.

### Birinden cevap bekleme (takip listesi)

Görev düzenleme penceresinde **"Birinden cevap bekliyorum"** bölümü var: kimden, ne ve
istersen **ne zaman hatırlatılacağı**. "Kimden" serbest metindir — kayıtlı kişiler öneri
olarak çıkar ama zorunlu değil, çünkü kovaladığın kişilerin çoğu senin görevlerinde atanan
değildir (hukuk, tedarikçi, başka bir ekip).

**Blokajdan farkı bilerek keskin:** blokaj işi durdurur ve görevin durumunu değiştirir;
bekleme, iş sürerken arka planda birini kovalamandır. Bekleme hiçbir zaman görevin durumunu
değiştirmez.

Hatırlatma günü geldiğinde (ya da geçtiğinde) **Bugün** ekranında **"Hatırlatma zamanı"**
bölümü çıkar. Oradan tek tıkla **✓ Cevap geldi** deyip beklemeyi kapatabilir ya da
**3 gün sonra tekrar** ile erteleyebilirsin — erteleme "kaç gündür bekliyorum" sayacını
sıfırlamaz. Haftalık raporda **Beklenenler** başlığı altında kimden ne beklediğin, kaç
gündür beklediğiyle birlikte listelenir.

### Kontrol listesi (alt görevler)

Bir görevin içine işaretlenebilir adımlar ekleyebilirsin. Görev düzenleme penceresinde
madde yazıp Enter'a basman yeterli. Alt görevler ayrı birer görev değildir: kodları,
atananları, son tarihleri yoktur ve tabloyu, panoyu kalabalıklaştırmazlar.

Tüm maddeleri bitirmek görevi **kendiliğinden kapatmaz** — durumu ne zaman değiştireceğine
sen karar verirsin. En fazla 100 madde.

### Tekrarlayan görevler

Bir göreve "Her hafta" deyip Pazartesi'yi seçersen, tamamladığında silinmez —
**bir sonraki Pazartesi'ye** taşınır. Uzun süre atlamış olsan bile geçmişte kalmaz,
bugünden sonraki ilk tekrarına atlar.

### Görev kodları

Her görev projesinin kısaltmasıyla numaralanır: `ODM-14`. Kısaltmayı Ayarlar'da proje
başına belirlersin. Projesiz görevler `GEN-` ön ekini alır (GEN = genel). Numara artarak
devam eder ve silinen görevin numarası tekrar kullanılmaz — konuşurken karışıklık olmasın
diye. Bir görevi başka bir projeye taşırsan kodu da yeni projenin ön ekini alır.

### Var olan görevlerini taşıma (TickTick, Jira, Excel)

Ayarlar → **Jira / CSV içe aktarma**. Kaynağın CSV'sini seçersin; uygulama dosyayı tanır,
önce ne olacağını gösterir (hangi sütun neye eşlendi, tanımadığı durumlar hangileri, kaç
satır eklenecek), sen onaylayınca aktarır. Aynı kayıt ikinci kez eklenmez — dosyayı tekrar
yüklemek güvenlidir.

**TickTick'ten:** uygulamada Ayarlar → Yedekle/Dışa Aktar → CSV. Dosyanın başındaki künye
satırları otomatik atlanır. Öncelik (0/1/3/5) ve durum (0/2) sayıları çevrilir, son tarih
alınır. TickTick'teki etiketler ve liste adı görevde ayrı alan olmadığı için kaybolmasın
diye açıklamanın altına not olarak eklenir. Alt görevler düz görev olarak gelir.

**Jira'dan:** Issue Navigator → Export → CSV. `Issue key`, `Summary`, `Status`, `Assignee`,
`Due date`, `Priority` sütunları tanınır.

**Excel'den:** başlık satırında `Başlık`, `Durum`, `Son tarih`, `Öncelik` gibi adlar
kullanman yeterli; Türkçe ve İngilizce başlıklar tanınır.

İçe aktarırken hepsini hangi projeye koyacağını seçersin. Sonra Görevler ekranından
tek tek başka projelere taşıyabilirsin.

---

## Verin nerede?

Ana klasöründe, uygulamanın **dışında**:

- **Mac:** `~/PM-Takip/` (Finder'da Git → Ana Klasör)
- **Windows:** `C:\Users\<kullanıcı adın>\PM-Takip\`

Her şey oradaki `veriler.json` dosyasında. Yedeklemek için bu dosyayı kopyalaman yeterli.
Uygulama ayrıca `PM-Takip/yedek/` klasöründe saatlik otomatik kopyalar tutar (son 20 tanesi);
bunlara **Ayarlar → Otomatik yedekleri göster** ile uygulamanın içinden ulaşıp tek tıkla
geri dönebilirsin.

Veri dosyası bir şekilde bozulur ya da boşalırsa (elektrik kesintisi, disk hatası) uygulama
açılışta **en yeni sağlam yedeği kendisi yükler** ve üstte bunu söyleyen bir şerit gösterir.
Kurtarılacak yedek bulunamazsa o oturumda otomatik yedekleme durur — eldeki iyi kopyalar
boş dosyayla ezilmesin diye.

Verinin uygulama klasörünün dışında olmasının sebebi: yeni sürüme geçerken eski uygulama
klasörünü gönül rahatlığıyla silebilesin. Uygulamayı ilk kez bu sürümle açtığında, eski
sürümden kalan `data/` klasörün varsa otomatik olarak taşınır ve eskisi
`data-eski-<tarih>` adıyla yedek olarak bırakılır.

Ayarlar ekranından **Yedek al** ile tek dosya indirebilir, **Yedekten geri yükle** ile
geri dönebilirsin. Geri yükleme öncesi mevcut verin otomatik olarak yedek klasörüne kopyalanır.

**Başka bir bilgisayara taşırken** `PM-Takip` klasörünü yeni bilgisayarın ana klasörüne
kopyala — uygulama klasörünü ayrıca taşımana gerek yok, onu zip'ten yeniden çıkarabilirsin.

---

## Güncelleme

Yeni bir sürüm aldığında:

1. Uygulama açıksa terminal penceresini kapatarak durdur.
2. Yeni zip'i aç.
3. **Eski uygulama klasörünü sil**, yerine yenisini koy.
4. `Baslat` dosyasına çift tıkla.

Verin `PM-Takip` klasöründe olduğu için 3. adım güvenlidir — hiçbir şeyini kaybetmezsin.

> **Mac'te dikkat:** zip'e çift tıklamak var olan klasörün üzerine yazmaz, yanına
> `pm-takip-2` gibi **ikinci bir klasör** çıkarır. Eski klasörü silmezsen yanlışlıkla eski
> sürümü çalıştırmaya devam edebilirsin. Hangi sürümde olduğunu Ayarlar ekranının en altından
> görebilirsin.

---

## Sık karşılaşılanlar

**"Node.js bulunamadı" diyor.**
Node kurulu değil ya da kurulum yarım kalmış. [nodejs.org](https://nodejs.org) → LTS sürümünü
kurup dosyaya tekrar çift tıkla.

**Tarayıcı açılmadı.**
Terminal penceresindeki adresi (`http://127.0.0.1:4173`) elle tarayıcıya yapıştır.

**Baslat'a ikinci kez tıkladım, hiçbir şey açılmadı gibi.**
Açıldı — sadece ikinci bir kopya değil, zaten çalışan kopya. Uygulama aynı anda iki kopya
çalışmasına izin vermez: ikisi de aynı dosyaya yazacağı için biri diğerinin değişikliklerini
silerdi. İkinci pencere "PM Takip zaten çalışıyor" yazıp tarayıcıyı mevcut adrese götürür.

**Bilgisayar kapandı / uygulama çöktü, şimdi açılmıyor mu?**
Açılır. Düzgün kapanmamış kopyanın kilidi otomatik devralınır; terminalde
"Onceki kopya duzgun kapanmamis" satırını görürsün, uygulama normal çalışmaya devam eder.

**Değişikliğim kaydolmadı mı?**
Notlar yazmayı bıraktıktan ~1 saniye sonra kendiliğinden kaydolur; sağ üstte "Kaydedildi"
yazar. Diğer ekranlarda değişiklik anında kaydedilir. Hata olursa sağ altta kırmızı bir
uyarı çıkar — çıkmadıysa kaydedilmiştir.

**Ekip arkadaşımla aynı veriyi görebilir miyiz?**
Hayır, bu uygulama tek kişilik. Herkes kendi bilgisayarında kendi verisiyle çalışır.
Paylaşmak istersen Rapor ekranındaki metni ya da CSV çıktısını gönderebilirsin.

---

## Teknik notlar

- Sunucu yalnızca `127.0.0.1` adresine bağlanır; aynı ağdaki başka bilgisayarlar erişemez.
- Tarayıcıda açtığın başka bir sitenin bu adrese veri yazması engellenir: durum değiştiren
  istekler `Origin` / `Sec-Fetch-Site` başlıklarıyla doğrulanır.
- Node.js **18 ve üzeri** gerekir; başlatıcılar sürümü kontrol edip eskiyse uyarır.
- Hiçbir bağımlılık indirilmez — `npm install` gerekmez, `node_modules` yoktur.
  Arayüz kütüphaneleri (Preact + htm, ~16 KB) `public/vendor/` içinde dosya olarak durur.
- Testler: `node --test`
- Veriyi başka bir klasörde tutmak için: `PM_DATA=/başka/klasör node server.mjs`
  (portu değiştirmek için `PM_PORT=4200`). Deneme kopyası çalıştırmak için de kullanışlı.
- Dağıtım paketi hazırlamak için: `./paketle.sh` (kendi verini içermez).
- Ölçüm için sahte veri: `node arac/tohumla.mjs /tmp/pm-olcum 500 10 10`, sonra
  `PM_DATA=/tmp/pm-olcum PM_PORT=4199 node server.mjs`. 500 görevde satır içi düzenleme
  ~44 ms, arama tuş vuruşu ~48 ms ölçüldü (eşik 100/50 ms).
