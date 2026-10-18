# Bekleyenler

## Yapılacak

- **`data-eski-2026-08-09/` klasörünü lokalden sil.** Ağustos'taki veri taşımasından
  kalan eski kopya; gerçek görev ve not kayıtların içinde. `.gitignore`'da, yani
  repoya girmedi ve public repoda yok. Silmeden önce `~/PM-Takip` içindeki güncel
  verinin yerinde olduğunu doğrula. (18 Eki 2026'da "lokalden silelim sonra" dendi.)

## Sıradaki tur — denetim bulguları

1.9.0'da üç denetim yapıldı; uygulanmayanlar (dosya:satır bulguları oturum
geçmişinde):

- **CSV içe aktarma satır başına bir tam dosya yazması** (`src/eylemler.mjs`).
  5.000 satırlık bir Jira export'u 5.000 tam yazma = uygulama dakikalarca donuyor.
  Ayrıca 500. satırdaki doğrulama hatası 499 kaydı yazılmış bırakıyor (kısmi içe
  aktarma). Doğru düzeltme: `toplu-guncelle`'nin üç fazlı desenine çevirmek
  (önce doğrula → sonra planla → tek yazma) + satır sınırı.
- **Riskler hiçbir alanı düzenlenemiyor** (`public/ekranlar/projeler.js`).
  7 alanın 7'si de yalnızca oluştururken giriliyor; yazım hatası = sil ve yeniden yaz.
- **Projeler ekranında arama/katlama yok.** 20 proje × 50 görev tek sayfada
  ~1000 düğme; `useGecikmeli` ve sıralama dondurma gibi Görevler'deki
  iyileştirmelerin hiçbiri yok.
- **Klavye ve erişilebilirlik sıfır.** Tüm `public/` içinde tek bir `aria-*`/`role=`
  yok (modaldekiler hariç, 1.9.0'da eklendi). Sıralama başlıkları `<th onClick>`,
  pano yalnızca sürüklemeyle çalışıyor. Kısayol yok.
- **Sabitlerin 8-9 kopyası.** `DURUMLAR` 9 yerde, `ONCELIKLER` 8 yerde, üç farklı
  durum sıralama tablosu. Mekanik ama geniş.
- **`yaz()` hatasında bellek/disk ayrışması** (`src/depo.mjs`). Önce bellek
  değişiyor, sonra yazılıyor; disk dolduğunda kullanıcı hata görüyor ama kayıt
  bellekte kalıp sonraki başarılı yazmada sessizce diske düşüyor.
