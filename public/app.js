import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { html } from './html.js';
import { M } from './metinler.js';
import { durum, useDurum, tumunuYukle, otomatikTazele, sekmeleriIzle } from './durum.js';
import { kova, damgaBicimle } from './tarih.js';
import { Serit } from './bilesenler/ogeler.js';

import { Bugun } from './ekranlar/bugun.js';
import { Pano } from './ekranlar/pano.js';
import { Gorevler } from './ekranlar/gorevler.js';
import { Notlar } from './ekranlar/notlar.js';
import { Projeler } from './ekranlar/projeler.js';
import { Rapor } from './ekranlar/rapor.js';
import { Ayarlar } from './ekranlar/ayarlar.js';

const EKRANLAR = [
  { yol: 'bugun', ad: M.menu.bugun, ikon: '☀️', bilesen: Bugun },
  { yol: 'pano', ad: M.menu.pano, ikon: '🗂', bilesen: Pano },
  { yol: 'gorevler', ad: M.menu.gorevler, ikon: '✅', bilesen: Gorevler },
  { yol: 'notlar', ad: M.menu.notlar, ikon: '📝', bilesen: Notlar },
  { yol: 'projeler', ad: M.menu.projeler, ikon: '🎯', bilesen: Projeler },
  { yol: 'rapor', ad: M.menu.rapor, ikon: '📊', bilesen: Rapor },
  { yol: 'ayarlar', ad: M.menu.ayarlar, ikon: '⚙️', bilesen: Ayarlar },
];

const TEMALAR = [
  { deger: 'sistem', ad: 'Sistem' },
  { deger: 'acik', ad: 'Açık' },
  { deger: 'koyu', ad: 'Koyu' },
];

const TEMA_ANAHTARI = 'pm-takip-tema';

function temayiUygula(tema) {
  // "sistem" secildiginde niteligi tamamen kaldiriyoruz; boylece CSS
  // prefers-color-scheme'e geri duser.
  if (tema === 'sistem') document.documentElement.removeAttribute('data-tema');
  else document.documentElement.setAttribute('data-tema', tema);
}

function TemaSecici() {
  const [tema, temaAyarla] = useState(() => localStorage.getItem(TEMA_ANAHTARI) || 'sistem');

  useEffect(() => {
    temayiUygula(tema);
    localStorage.setItem(TEMA_ANAHTARI, tema);
  }, [tema]);

  return html`
    <div class="tema-secici">
      ${TEMALAR.map(
        (t) => html`
          <button
            key=${t.deger}
            class=${'tema-dugme' + (tema === t.deger ? ' tema-dugme--aktif' : '')}
            onClick=${() => temaAyarla(t.deger)}
          >
            ${t.ad}
          </button>
        `
      )}
    </div>
  `;
}

function aktifYol() {
  const ham = location.hash.replace(/^#\/?/, '').split('?')[0];
  return EKRANLAR.some((e) => e.yol === ham) ? ham : 'bugun';
}

function useYol() {
  const [yol, ayarla] = useState(aktifYol());
  useEffect(() => {
    const f = () => ayarla(aktifYol());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return yol;
}

function gecikenSayisi(gorevler) {
  return gorevler.filter((g) => g.durum !== 'bitti' && kova(g.sonTarih) === 'geciken').length;
}

/**
 * Veri klasoru bu aciliste tasindiysa gosterilen kalici bilgi. Toast
 * kullanmiyoruz: 6 saniyede kaybolur, bu mesajin kaybolmamasi gerekiyor.
 */
function TasimaSeridi() {
  const d = useDurum();
  const [kapatildi, kapatildiAyarla] = useState(false);
  const tasima = d.meta?.tasima;
  if (!tasima || kapatildi) return null;

  return html`
    <${Serit}
      eylemler=${html`
        <button
          class="dugme dugme--kucuk"
          onClick=${async () => {
            kapatildiAyarla(true);
            await fetch('/api/tasima', { method: 'DELETE' });
          }}
        >
          ${M.ortak.anladim}
        </button>
      `}
    >
      <strong>${M.tasima.baslik}</strong>${' '}
      <code class="satir-ici-kod">${tasima.yeniYol}</code>${' '}
      ${M.tasima.aciklama}${' '}
      <code class="satir-ici-kod">${tasima.eskiYol}</code>
    <//>
  `;
}

/**
 * Acilista veri dosyasi bozuk ya da bos bulunduysa gosterilir.
 * Bu haber toast'a birakilamaz: 6 saniyede kaybolan bir mesaj, kullanicinin
 * "verim gitti mi?" sorusunu cevaplayamaz.
 */
function AcilisSeridi() {
  const d = useDurum();
  const [kapatildi, kapatildiAyarla] = useState(false);
  const acilis = d.meta?.acilis;
  if (!acilis || kapatildi) return null;

  const kapat = async () => {
    kapatildiAyarla(true);
    await fetch('/api/acilis', { method: 'DELETE' });
    tumunuYukle();
  };

  return html`
    <${Serit}
      tip="uyari"
      eylemler=${html`
        <a class="dugme dugme--kucuk" href="#/ayarlar">${M.acilis.yedekleriGor}</a>
        <button class="dugme dugme--kucuk" onClick=${kapat}>${M.ortak.anladim}</button>
      `}
    >
      ${acilis.tip === 'kurtarildi'
        ? html`<strong>${M.acilis.kurtarildiBaslik}</strong>${' '}
            ${M.acilis.kurtarildiAciklama(acilis.sayi, damgaBicimle(acilis.tarih))}`
        : html`<strong>${M.acilis.bosBaslik}</strong>${' '} ${M.acilis.bosAciklama}`}
      ${acilis.bozukDosya
        ? html`${' '}${M.acilis.bozukDosya}${' '}
            <code class="satir-ici-kod">${acilis.bozukDosya}</code>`
        : null}
    <//>
  `;
}

/** Uygulama birden fazla sekmede acikken gosterilir. */
function CokSekmeSeridi() {
  const d = useDurum();
  const [kapatildi, kapatildiAyarla] = useState(false);
  if (!d.cokSekme || kapatildi) return null;

  return html`
    <${Serit}
      tip="uyari"
      eylemler=${html`
        <button class="dugme dugme--kucuk" onClick=${() => kapatildiAyarla(true)}>
          ${M.ortak.anladim}
        </button>
      `}
    >
      ${M.cokSekme}
    <//>
  `;
}

function Uyarilar() {
  const d = useDurum();
  if (!d.uyarilar.length) return null;
  return html`
    <div class="uyarilar">
      ${d.uyarilar.map(
        (u) => html`<div key=${u.id} class="uyari uyari--${u.tip}">${u.mesaj}</div>`
      )}
    </div>
  `;
}

function Kenar({ yol, geciken }) {
  return html`
    <nav class="kenar">
      <div class="kenar__marka">
        <img class="kenar__logo" src="/logo.svg" alt="" width="20" height="20" />
        <span class="kenar__yazi">${M.uygulamaAdi}</span>
      </div>
      <ul class="kenar__liste">
        ${EKRANLAR.map(
          (e) => html`
            <li>
              <a
                class=${'kenar__bag' + (yol === e.yol ? ' kenar__bag--aktif' : '')}
                href=${'#/' + e.yol}
                title=${e.ad}
              >
                <span class="kenar__ikon">${e.ikon}</span>
                <span class="kenar__yazi">${e.ad}</span>
                ${e.yol === 'bugun' && geciken > 0
                  ? html`<span class="rozet rozet--uyari">${geciken}</span>`
                  : null}
              </a>
            </li>
          `
        )}
      </ul>
      <div class="kenar__alt"><${TemaSecici} /></div>
    </nav>
  `;
}

function Uygulama() {
  const d = useDurum();
  const yol = useYol();

  useEffect(() => {
    tumunuYukle();
    otomatikTazele();
    sekmeleriIzle();
  }, []);

  if (!d.yuklendi) {
    return html`<div class="tam-orta">${M.ortak.yukleniyor}</div>`;
  }

  if (d.hata) {
    return html`
      <div class="tam-orta">
        <h2>${M.ortak.hataBasligi}</h2>
        <p class="soluk">${d.hata}</p>
        <button class="dugme" onClick=${() => tumunuYukle()}>${M.ortak.yenidenDene}</button>
      </div>
    `;
  }

  const Ekran = EKRANLAR.find((e) => e.yol === yol).bilesen;

  return html`
    <div class="duzen">
      <${Kenar} yol=${yol} geciken=${gecikenSayisi(d.gorevler)} />
      <main class="icerik">
        <${AcilisSeridi} />
        <${TasimaSeridi} />
        <${CokSekmeSeridi} />
        <${Ekran} />
      </main>
      <${Uyarilar} />
    </div>
  `;
}

if (!location.hash) location.hash = '#/bugun';
render(html`<${Uygulama} />`, document.getElementById('kok'));

// Gelistirirken konsoldan veriye bakabilmek icin.
globalThis.pm = { durum, tumunuYukle };
