#!/bin/bash
# PM Takip - macOS baslatici. Bu dosyaya cift tiklamak yeterlidir.

cd "$(dirname "$0")" || exit 1

# Cift tiklanarak acilan pencerede PATH bazen eksik olur; Node'un yaygin
# kurulum yerlerini elle ekliyoruz.
#
# nvm surumunu SIRALAYARAK seciyoruz: `ls | tail -1` sozluk sirasi kullaniyor
# ve "v9.11.2" > "v20.11.0" cikiyor. Homebrew/sistem Node'u olmayan bir
# kullanicida uygulama Node 9 ile acilmaya calisiyordu.
nvm_kok="$HOME/.nvm/versions/node"
if [ -d "$nvm_kok" ]; then
  nvm_son="$(ls "$nvm_kok" 2>/dev/null | sed 's/^v//' | sort -t. -k1,1n -k2,2n -k3,3n | tail -1)"
  [ -n "$nvm_son" ] && export PATH="$nvm_kok/v$nvm_son/bin:$PATH"
fi
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

bekle_ve_cik() {
  echo ""
  echo "  Kapatmak icin bu pencereyi kapatabilirsin."
  read -r -n 1 -s
  exit "$1"
}

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "  Node.js bulunamadi."
  echo ""
  echo "  Bu uygulamayi calistirmak icin bilgisayarinda Node.js olmali."
  echo "  https://nodejs.org adresinden 'LTS' surumunu indirip kurabilirsin."
  echo "  Kurulum bittikten sonra bu dosyaya tekrar cift tikla."
  bekle_ve_cik 1
fi

# Surum kontrolu. package.json'daki "engines" alanini HICBIR SEY uygulamiyor
# (npm install adimi yok), o yuzden burada bakiyoruz. Uygulama fs.cpSync
# kullaniyor -> en az Node 18 (LTS) gerekiyor.
EN_AZ=18
surum="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null)"
if [ -z "$surum" ] || [ "$surum" -lt "$EN_AZ" ] 2>/dev/null; then
  echo ""
  echo "  Node.js surumun cok eski: $(node -v 2>/dev/null)"
  echo ""
  echo "  PM Takip icin en az Node $EN_AZ gerekiyor."
  echo "  https://nodejs.org adresinden 'LTS' surumunu kurup tekrar dene."
  bekle_ve_cik 1
fi

node server.mjs
cikis=$?

# Sunucu bir hatayla kapanirsa pencere aninda kapanmasin, mesaj okunabilsin.
echo ""
if [ "$cikis" -ne 0 ]; then
  echo "  Uygulama bir hatayla kapandi (kod: $cikis). Yukaridaki mesaja bakabilirsin."
else
  echo "  Uygulama kapandi. Bu pencereyi kapatabilirsin."
fi
read -r -n 1 -s
