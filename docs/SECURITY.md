# Güvenlik ve gizlilik modeli

PM Takip neyi, neye karşı korur ve neyi kabul eder. Sunucuya, veri dosyalarına, içe aktarmaya, yedeklere, bağlantılara ya da paketlemeye dokunmadan önce oku.

## En önemliler

1. **Görev ve not verisi kaybolmaz.** Tek kopya kullanıcının diskindedir.
2. **Veri makineden çıkmaz.** İçinde iş notları, kişi adları ve blokaj sebepleri vardır.
3. **Tarayıcıdaki başka bir sayfa veriyi okuyamaz, değiştiremez ya da silemez.**
4. **Veri depoya ya da dağıtım paketine girmez.** Depo herkese açıktır.

## Makineden ne çıkar

- Kendiliğinden hiçbir şey. Uygulamada dış sunucuya istek, analitik ya da hesap yok.
- Kullanıcı bir bağlantıya (Jira, not bağlantısı) tıklarsa adres tarayıcıda açılır.
- Yedek (`.json`) ve CSV dışa aktarımı kullanıcı istediğinde dosya olarak iner.

Veri varsayılan olarak `~/PM-Takip` altında düz dosyadır (`PM_DATA` ile değişir).

## Güvenilmeyen girdi

- **HTTP istekleri:** her istekte `Host`, uygulamanın kendi adresi (`127.0.0.1` ya da `localhost`, dinlenen port) olmak zorundadır; DNS rebinding'i bu keser. GET/HEAD dışındaki isteklerde `Origin` ve `Sec-Fetch-Site` denetlenir (`server.mjs`); gövdeli istek `application/json` olmak zorundadır, sınır 20 MB (`src/api.mjs`).
- **Statik dosya yolu:** `public/` dışına çıkan istek reddedilir (`server.mjs`).
- **Markdown:** HTML'e çevirmeden önce kaçırılır, yalnız `http(s)` ve `mailto` bağlantı olur (`public/markdown.js`; testi `test/markdown.test.mjs`).
- **Bağlantı alanları:** API `http(s)` dışını reddeder (`src/api.mjs`), arayüz `guvenliUrl` ile süzer.
- **CSV içe aktarma:** her satır kayda girmeden doğrulanır (`src/eylemler.mjs`).
- **Geri yüklenen yedek** yalnız kabaca denetlenir; içindeki her alanı güvenilmez say.

## Kurallar

- Sunucu yalnız `127.0.0.1`'e bağlanır. Ağa açmak, kimlik doğrulama gerektiren ayrı bir karardır.
- Veriyi değiştiren işlem GET ile yapılmaz; yoksa kaynak denetimi atlanır.
- `dangerouslySetInnerHTML` yalnız `markdownaHtml` çıktısıyla kullanılır.
- Kullanıcı verisinden gelen adres `href`'e `guvenliUrl` ya da eşdeğer `http(s)` denetiminden geçmeden yazılmaz.
- Bağımlılık eklenmez; arayüz kütüphaneleri `public/vendor/` içindedir.
- Veri klasörleri ve zip `.gitignore`'da kalır; `paketle.sh` yalnız saydığı dosyaları paketler.

## Kabul edilenler (koddan çıkarıldı, sahibi onaylayacak)

- Kimlik doğrulama yok: makinedeki her süreç API'yi okuyup yazabilir.
- Veri ve yedekler şifresizdir; koruma işletim sistemi hesabı kadardır.
- `Origin` ve `Sec-Fetch-Site` göndermeyen istemciler (ör. `curl`) kabul edilir.

## Sorun bildirme

Bir GitHub issue açıp yalnız bir güvenlik sorunu olduğunu yazın, ayrıntı vermeyin. Depo sahibi özel bir kanalla dönecektir.
