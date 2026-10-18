import { useState, useEffect } from 'preact/hooks';
import { html } from '../html.js';
import { M } from '../metinler.js';
import { uyar } from '../durum.js';
import { bugun as bugunGunu, gunEkle, haftaBasiGunu, gunFarki } from '../tarih.js';
import { Markdown } from '../bilesenler/markdown.js';
import { BosDurum } from '../bilesenler/ogeler.js';

// Secilen aralik ekranlar arasi gecislerde ve yeniden aciliste hatirlansin.
const ARALIK_ANAHTARI = 'pm-rapor-araligi';

function aralikOku(varsayilan) {
  try {
    const kayit = JSON.parse(localStorage.getItem(ARALIK_ANAHTARI) || 'null');
    if (kayit?.bas && kayit?.bit) return kayit;
  } catch {
    /* bozuksa varsayilanla devam */
  }
  return varsayilan;
}

async function raporGetir(bas, bit) {
  const yanit = await fetch(`/api/rapor?bas=${bas}&bit=${bit}`);
  const govde = await yanit.json();
  if (!yanit.ok) throw new Error(govde?.hata || 'Rapor alınamadı');
  return govde;
}

export function Rapor() {
  const bugun = bugunGunu();
  const varsayilan = { bas: gunEkle(bugun, -6), bit: bugun };
  const [aralik, aralikAyarla] = useState(() => aralikOku(varsayilan));
  const [metin, metinAyarla] = useState('');
  const [hata, hataAyarla] = useState(null);
  const [yukleniyor, yukleniyorAyarla] = useState(true);
  const [hamGoster, hamGosterAyarla] = useState(false);
  // "Yeniden dene" sayaci. Efektin bagimliliklari yalnizca ilkel degerlerdi
  // (bas, bit, aralikGecersiz); dugme `araligiDegistir({ ...aralik })` ile YENI
  // BIR NESNE uretiyordu ama dizeler degismedigi icin efekt hic yeniden
  // calismiyordu -- rapor bir kez hata verdiyse sayfa yenilenmeden duzelmiyordu.
  const [deneme, denemeAyarla] = useState(0);

  const { bas, bit } = aralik;
  // Sunucu bas > bit'i sessizce kabul edip kendi araligini uyduruyordu;
  // kullanici hangi araliga baktigini bilmeden bos rapor goruyordu.
  const aralikGecersiz = !bas || !bit || (gunFarki(bas, bit) ?? -1) < 0;

  function araligiDegistir(yeni) {
    aralikAyarla(yeni);
    try {
      localStorage.setItem(ARALIK_ANAHTARI, JSON.stringify(yeni));
    } catch {
      /* depolama kapaliysa yalnizca hatirlanmaz */
    }
  }

  useEffect(() => {
    if (aralikGecersiz) {
      yukleniyorAyarla(false);
      return;
    }
    let iptal = false;
    yukleniyorAyarla(true);
    hataAyarla(null);
    raporGetir(bas, bit)
      .then((d) => !iptal && metinAyarla(d.metin))
      // Hata artik 6 saniyede kaybolan bir balonda degil: panelin kendisinde,
      // yeniden deneme dugmesiyle duruyor.
      .catch((h) => !iptal && hataAyarla(h.message))
      .finally(() => !iptal && yukleniyorAyarla(false));
    return () => {
      iptal = true;
    };
  }, [bas, bit, aralikGecersiz, deneme]);

  function aralikSec(tur) {
    if (tur === 'buHafta') {
      araligiDegistir({ bas: haftaBasiGunu(bugun), bit: bugun });
    } else if (tur === 'gecenHafta') {
      const buHaftaBasi = haftaBasiGunu(bugun);
      araligiDegistir({ bas: gunEkle(buHaftaBasi, -7), bit: gunEkle(buHaftaBasi, -1) });
    } else if (tur === 'son30') {
      araligiDegistir({ bas: gunEkle(bugun, -29), bit: bugun });
    }
  }

  async function panoyaKopyala() {
    try {
      await navigator.clipboard.writeText(metin);
      uyar(M.rapor.kopyalandi, 'bilgi');
    } catch (h) {
      uyar(`${M.rapor.kopyalanamadi} (${h.message})`);
    }
  }

  function indir() {
    // Ayarlar'daki JSON/CSV indirmeleriyle ayni desen; rapor dosyalanabilsin.
    const blob = new Blob([metin], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pm-rapor-${bas}_${bit}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return html`
    <div class="sayfa-basi yazdirma-gizli">
      <div class="sayfa-basi__sol">
        <h1>${M.menu.rapor}</h1>
        <span class="soluk">${M.rapor.aciklama}</span>
      </div>
      <div class="arac-cubugu">
        <button class="dugme" onClick=${() => print()} disabled=${!metin}>
          ${M.rapor.yazdir}
        </button>
        <button class="dugme" onClick=${indir} disabled=${!metin}>${M.rapor.indir}</button>
        <button class="dugme dugme--ana" onClick=${panoyaKopyala} disabled=${!metin}>
          ${M.rapor.kopyala}
        </button>
      </div>
    </div>

    <div class="arac-cubugu arac-cubugu--filtre yazdirma-gizli">
      <label class="etiketli">
        <span>Başlangıç</span>
        <input
          class="girdi"
          type="date"
          value=${bas}
          onChange=${(e) => araligiDegistir({ ...aralik, bas: e.target.value })}
        />
      </label>
      <label class="etiketli">
        <span>Bitiş</span>
        <input
          class="girdi"
          type="date"
          value=${bit}
          onChange=${(e) => araligiDegistir({ ...aralik, bit: e.target.value })}
        />
      </label>
      <button class="dugme dugme--kucuk" onClick=${() => aralikSec('buHafta')}>Bu hafta</button>
      <button class="dugme dugme--kucuk" onClick=${() => aralikSec('gecenHafta')}>Geçen hafta</button>
      <button class="dugme dugme--kucuk" onClick=${() => aralikSec('son30')}>Son 30 gün</button>
      <label class="onay">
        <input
          type="checkbox"
          checked=${hamGoster}
          onChange=${(e) => hamGosterAyarla(e.target.checked)}
        />
        ${M.rapor.hamMetin}
      </label>
    </div>

    <div class="kart rapor">
      ${aralikGecersiz
        ? html`<${BosDurum} mesaj=${M.rapor.aralikGecersiz} />`
        : hata
          ? html`
              <div class="hata-kutusu">
                <strong>${M.ortak.hataBasligi}</strong>
                <p class="soluk">${hata}</p>
                <button class="dugme dugme--kucuk" onClick=${() => denemeAyarla((n) => n + 1)}>
                  ${M.ortak.yenidenDene}
                </button>
              </div>
            `
          : yukleniyor
            ? html`<div class="soluk">${M.ortak.yukleniyor}</div>`
            : // "Bos donem" dali kaldirildi: `raporUret` her cagrida baslik
              // yaziyor, yani `!metin.trim()` hicbir zaman dogru olmuyordu.
              // Bos donemi zaten bolum basliklarindaki "(0)" sayilari soyluyor.
              hamGoster
                ? html`<pre class="rapor__metin">${metin}</pre>`
                : html`<${Markdown} metin=${metin} sinif="rapor__cizim" />`}
    </div>
  `;
}
