#!/bin/bash
# Dagitim paketi hazirlar: PM arkadaslarina verilecek zip dosyasi.
# Kendi verini (data/) pakete KOYMAZ.

set -e
cd "$(dirname "$0")"

DAMGA=$(date +%Y-%m-%d)
CIKTI="pm-takip-$DAMGA.zip"

if [ -f "$CIKTI" ]; then
  echo "  $CIKTI zaten var. Once onu silin ya da tasiyin."
  exit 1
fi

# zip yoksa `set -e` ham bir kabuk hatasiyla duser; sebebi soyleyelim.
if ! command -v zip >/dev/null 2>&1; then
  echo "  'zip' komutu bulunamadi. macOS'ta kurulu gelir; Linux'ta:"
  echo "    sudo apt install zip"
  exit 1
fi

echo "  Testler calistiriliyor..."
# Cikti tutuluyor: basarisizlikta HANGI testin dustugunu gormeden paketlemeyi
# birakmak, "neden calismiyor" sorusunu bir tur daha uzatiyor.
if ! test_cikti=$(node --test 2>&1); then
  echo "  Testler basarisiz, paket olusturulmadi:"
  echo "$test_cikti" | grep -E '^(not ok|✖)' | head -20
  exit 1
fi

# Zip, dosya izinlerini oldugu gibi tasiyor. Baslat.command'in calistirma biti
# dusmusse (Windows'ta klonlama, bazi aktarim yollari) alici cift tiklayinca
# hicbir sey olmuyor ve sebebini anlamiyor.
chmod +x Baslat.command

zip -r -q "$CIKTI" \
  Baslat.command \
  Baslat.bat \
  README.md \
  package.json \
  server.mjs \
  src \
  public \
  test \
  arac \
  -x '*.DS_Store' '__MACOSX/*'

echo ""
echo "  Paket hazir: $CIKTI"
echo "  Icinde kimsenin verisi YOK (veri ~/PM-Takip klasorunde tutuluyor)."
echo ""
echo "  ILK KURULUM icin arkadaslarina soyle:"
echo "    1. Node.js kurulu degilse nodejs.org'dan LTS surumunu kur (en az 18)"
echo "    2. Zip'i ac, klasoru istedigin yere koy"
echo "    3. Mac'te Baslat.command, Windows'ta Baslat.bat dosyasina cift tikla"
echo "    Mac'te ilk acilista 'gelistirici dogrulanamadi' uyarisi cikarsa:"
echo "    dosyaya sag tikla -> Ac -> Ac. (Indirilen dosyalara konan karantina.)"
echo ""
echo "  GUNCELLEME icin:"
echo "    1. Uygulama aciksa terminal penceresini kapat"
echo "    2. ESKI uygulama klasorunu sil, zip'ten cikani yerine koy"
echo "    3. Baslat dosyasina cift tikla"
echo "    Verileri ~/PM-Takip klasorunde oldugu icin hicbir sey kaybolmaz."
echo "    (Mac'te zip cift tiklaninca UZERINE YAZMAZ, yanina ikinci bir klasor"
echo "     cikarir -- eskisini silmek onemli.)"
echo ""
