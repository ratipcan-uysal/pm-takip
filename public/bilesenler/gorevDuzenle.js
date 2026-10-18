// Gorev olusturma / duzenleme modali. Bugun, Gorevler ve Pano ekranlarinin
// hepsi bunu kullanir.

import { useState } from 'preact/hooks';
import { html } from '../html.js';
import { M } from '../metinler.js';
import { durum, aktifProjeler, ekle, guncelle, sil } from '../durum.js';
import { gunKismi, saatKismi, bugun as bugunGunu } from '../tarih.js';
import { Modal, Alan, Secim, oncelikSinifi } from './ogeler.js';

const DURUMLAR = ['backlog', 'yapilacak', 'devam', 'blokajda', 'bitti'];
const ONCELIKLER = ['yuksek', 'orta', 'dusuk'];
const TEKRARLAR = ['yok', 'gunluk', 'haftalik', 'aylik'];

function bosGorev(onDeger = {}) {
  return {
    baslik: '',
    aciklama: '',
    durum: 'yapilacak',
    oncelik: 'orta',
    projeId: null,
    atananKisiId: null,
    sonTarih: null,
    tekrar: { tip: 'yok', haftaGunleri: [] },
    linkler: [],
    blokaj: null,
    bekleme: null,
    altGorevler: [],
    ...onDeger,
  };
}

/** Kontrol listesi editoru. Kayit modalin "Kaydet"ine bagli, satir bazinda degil. */
function AltGorevListesi({ liste, degisti }) {
  const [yeni, yeniAyarla] = useState('');

  const maddeDegistir = (i, yama) =>
    degisti(liste.map((m, j) => (j === i ? { ...m, ...yama } : m)));

  function ekle() {
    const metin = yeni.trim();
    if (!metin) return;
    degisti([...liste, { metin, bitti: false }]);
    // Girdi bosalir ama odak kalir: kontrol listesi genelde tek oturumda
    // arka arkaya yazilir, her madde icin fareye gitmek akisi kirardi.
    yeniAyarla('');
  }

  const biten = liste.filter((m) => m.bitti).length;

  return html`
    <div class="alt-gorev">
      ${liste.map(
        (m, i) => html`
          <div class="alt-gorev__satir" key=${m.id || i}>
            <input
              type="checkbox"
              checked=${!!m.bitti}
              onChange=${(e) => maddeDegistir(i, { bitti: e.target.checked })}
            />
            <input
              class=${'girdi' + (m.bitti ? ' ustu-cizili' : '')}
              value=${m.metin}
              onInput=${(e) => maddeDegistir(i, { metin: e.target.value })}
            />
            <button
              type="button"
              class="dugme dugme--sade dugme--kucuk"
              title=${M.altGorev.sil}
              onClick=${() => degisti(liste.filter((_, j) => j !== i))}
            >
              ✕
            </button>
          </div>
        `
      )}

      <div class="alt-gorev__satir alt-gorev__satir--yeni">
        <span class="alt-gorev__yer"></span>
        <input
          class="girdi"
          placeholder=${M.altGorev.ekleYer}
          value=${yeni}
          onInput=${(e) => yeniAyarla(e.target.value)}
          onKeyDown=${(e) => {
            // Enter formu gondermesin: kullanici madde ekliyor, gorevi
            // kaydetmiyor. Kaydetme her zaman alttaki dugmeden.
            if (e.key !== 'Enter') return;
            e.preventDefault();
            ekle();
          }}
        />
        <button type="button" class="dugme dugme--kucuk" onClick=${ekle} disabled=${!yeni.trim()}>
          ${M.ortak.ekle}
        </button>
      </div>

      ${liste.length && biten === liste.length
        ? html`<span class="soluk minik">${M.altGorev.hepsiBitti}</span>`
        : null}
    </div>
  `;
}

export function GorevDuzenle({ gorev, onDeger, kapat }) {
  const yeniMi = !gorev?.id;
  const [form, formAyarla] = useState(() => ({ ...bosGorev(onDeger), ...(gorev || {}) }));
  const [kaydediliyor, kaydediliyorAyarla] = useState(false);
  // Acilistaki hali: modal "kaydedilmemis degisiklik var mi" sorusunu buna
  // gore cevapliyor. `useRef` degil `useState(() => ...)`: ilk cizimde bir kez
  // hesaplanip sabit kalmali, sonraki cizimlerde tazelenmemeli.
  const [ilkHali] = useState(() => JSON.stringify({ ...bosGorev(onDeger), ...(gorev || {}) }));
  const kirliMi = () => !kaydediliyor && JSON.stringify(form) !== ilkHali;

  const degistir = (alan, deger) => formAyarla((f) => ({ ...f, [alan]: deger }));

  const tarihDegistir = (gun, saat) => {
    if (!gun) return degistir('sonTarih', null);
    degistir('sonTarih', saat ? `${gun}T${saat}` : gun);
  };

  const haftaGunuDegistir = (g) => {
    const mevcut = form.tekrar?.haftaGunleri || [];
    const yeni = mevcut.includes(g) ? mevcut.filter((x) => x !== g) : [...mevcut, g].sort();
    degistir('tekrar', { ...form.tekrar, haftaGunleri: yeni });
  };

  async function kaydet(olay) {
    olay.preventDefault();
    if (!form.baslik.trim()) return;
    kaydediliyorAyarla(true);

    const govde = {
      baslik: form.baslik.trim(),
      aciklama: form.aciklama,
      durum: form.durum,
      oncelik: form.oncelik,
      projeId: form.projeId || null,
      atananKisiId: form.atananKisiId || null,
      sonTarih: form.sonTarih || null,
      tekrar: form.tekrar,
      linkler: (form.linkler || []).filter((l) => l.url?.trim()),
      notId: form.notId || null,
      blokaj:
        form.durum === 'blokajda'
          ? { sebep: form.blokaj?.sebep || '', baslangic: form.blokaj?.baslangic || bugunGunu() }
          : null,
      // Kimi de konusu da bos birakilmis bekleme kaydi tutmuyoruz: rozetin
      // gosterecegi hicbir sey olmaz, yalnizca filtreleri kirletir.
      bekleme:
        form.bekleme && (form.bekleme.kim?.trim() || form.bekleme.konu?.trim())
          ? {
              kim: form.bekleme.kim?.trim() || '',
              konu: form.bekleme.konu?.trim() || '',
              baslangic: form.bekleme.baslangic || bugunGunu(),
              hatirlat: form.bekleme.hatirlat || null,
            }
          : null,
      altGorevler: (form.altGorevler || []).filter((m) => m.metin?.trim()),
    };

    const sonuc = yeniMi ? await ekle('gorevler', govde) : await guncelle('gorevler', gorev.id, govde);
    kaydediliyorAyarla(false);
    if (sonuc) kapat();
  }

  async function silmeyiOnayla() {
    if (!confirm(M.ortak.eminMisin)) return;
    if (await sil('gorevler', gorev.id)) kapat();
  }

  return html`
    <${Modal}
      baslik=${yeniMi ? M.gorev.yeni : form.kod || M.ortak.duzenle}
      kapat=${kapat}
      kirliMi=${kirliMi}
      genis
    >
      <form onSubmit=${kaydet} class="form">
        <${Alan} etiket=${M.gorev.baslik} genis>
          <input
            class="girdi"
            autofocus
            value=${form.baslik}
            onInput=${(e) => degistir('baslik', e.target.value)}
            placeholder="Ne yapılacak?"
          />
        <//>

        <${Alan} etiket=${M.gorev.aciklama} genis>
          <textarea
            class="alan"
            value=${form.aciklama}
            onInput=${(e) => degistir('aciklama', e.target.value)}
          ></textarea>
        <//>

        <div class="form__satir">
          <${Alan} etiket=${M.gorev.proje}>
            <${Secim}
              deger=${form.projeId}
              degisti=${(v) => degistir('projeId', v)}
              bosEtiket=${M.gorev.projesiz}
              secenekler=${aktifProjeler().map((p) => ({ deger: p.id, ad: p.ad }))}
            />
          <//>
          <!-- Hic kisi kaydi yoksa bu alan yalnizca "Atanmamis" secenegi olan
               bir menu; tek kisilik kullanimda gurultu. Ilk kisi eklendiginde
               kendiliginden geri geliyor. -->
          ${durum.kisiler.length
            ? html`<${Alan} etiket=${M.gorev.atanan}>
                <${Secim}
                  deger=${form.atananKisiId}
                  degisti=${(v) => degistir('atananKisiId', v)}
                  bosEtiket=${M.gorev.atanmamis}
                  secenekler=${durum.kisiler.map((k) => ({ deger: k.id, ad: k.ad }))}
                />
              <//>`
            : null}
        </div>

        <div class="form__satir">
          <${Alan} etiket=${M.gorev.durumAlan}>
            <${Secim}
              deger=${form.durum}
              degisti=${(v) => degistir('durum', v)}
              secenekler=${DURUMLAR.map((d) => ({ deger: d, ad: M.durum[d] }))}
            />
          <//>
          <${Alan} etiket=${M.gorev.oncelikAlan}>
            <${Secim}
              deger=${form.oncelik}
              degisti=${(v) => degistir('oncelik', v)}
              sinif=${'secim--oncelik ' + oncelikSinifi(form.oncelik)}
              secenekler=${ONCELIKLER.map((o) => ({ deger: o, ad: M.oncelik[o] }))}
            />
          <//>
        </div>

        <div class="form__satir">
          <${Alan} etiket=${M.gorev.sonTarih}>
            <input
              class="girdi"
              type="date"
              value=${gunKismi(form.sonTarih) || ''}
              onChange=${(e) => tarihDegistir(e.target.value, saatKismi(form.sonTarih))}
            />
          <//>
          <${Alan} etiket="Saat (opsiyonel)">
            <input
              class="girdi"
              type="time"
              value=${saatKismi(form.sonTarih)}
              disabled=${!form.sonTarih}
              onInput=${(e) => tarihDegistir(gunKismi(form.sonTarih), e.target.value)}
            />
          <//>
        </div>

        <${Alan} etiket=${M.gorev.tekrarAlan} genis>
          <${Secim}
            deger=${form.tekrar?.tip || 'yok'}
            degisti=${(v) => degistir('tekrar', { ...form.tekrar, tip: v })}
            secenekler=${TEKRARLAR.map((t) => ({ deger: t, ad: M.tekrar[t] }))}
          />
        <//>

        ${form.tekrar?.tip === 'haftalik'
          ? html`
              <div class="gun-secici">
                ${M.gunler.map(
                  (ad, i) => html`
                    <button
                      key=${ad}
                      type="button"
                      class=${'gun-secici__gun' +
                      ((form.tekrar.haftaGunleri || []).includes(i + 1)
                        ? ' gun-secici__gun--aktif'
                        : '')}
                      onClick=${() => haftaGunuDegistir(i + 1)}
                    >
                      ${ad}
                    </button>
                  `
                )}
                <span class="soluk" style="align-self:center">
                  Hiçbiri seçili değilse 7 gün sonrasına atar.
                </span>
              </div>
            `
          : null}

        ${form.durum === 'blokajda'
          ? html`
              <${Alan} etiket=${M.gorev.blokajSebebi} genis>
                <input
                  class="girdi"
                  value=${form.blokaj?.sebep || ''}
                  placeholder="Neyi/kimi bekliyor?"
                  onInput=${(e) =>
                    degistir('blokaj', { ...(form.blokaj || {}), sebep: e.target.value })}
                />
              <//>
            `
          : null}

        <${Alan} etiket=${M.altGorev.alan} genis>
          <${AltGorevListesi}
            liste=${form.altGorevler || []}
            degisti=${(v) => degistir('altGorevler', v)}
          />
        <//>

        <!-- Bekleme blokajin YANINDA, altinda degil: ikisi ayni soruya
             ("bu is neyi bekliyor") iki farkli cevap ve kullanicinin dogru
             olani secmesi icin ayrimi ayni yerde gormesi gerekiyor. -->
        <${Alan} etiket=${M.bekleme.alan} genis>
          ${!form.bekleme
            ? html`<div>
                <button
                  type="button"
                  class="dugme dugme--kucuk"
                  onClick=${() =>
                    degistir('bekleme', { kim: '', konu: '', baslangic: bugunGunu(), hatirlat: '' })}
                >
                  ${M.bekleme.ekle}
                </button>
                <div class="soluk minik">${M.bekleme.aciklama}</div>
              </div>`
            : html`
                <div class="bekleme-form">
                  <div class="form__satir">
                    <${Alan} etiket=${M.bekleme.kim}>
                      <input
                        class="girdi"
                        list="bekleme-kisiler"
                        placeholder=${M.bekleme.kimYer}
                        value=${form.bekleme.kim || ''}
                        onInput=${(e) =>
                          degistir('bekleme', { ...form.bekleme, kim: e.target.value })}
                      />
                      <!-- Kayitli kisiler oneri olarak sunuluyor ama zorunlu
                           degil: kovaladigin kisilerin cogu senin gorevlerinde
                           atanan degil (hukuk, tedarikci, baska ekip). -->
                      <datalist id="bekleme-kisiler">
                        ${durum.kisiler.map((k) => html`<option key=${k.id} value=${k.ad}></option>`)}
                      </datalist>
                    <//>
                    <${Alan} etiket=${M.bekleme.hatirlat}>
                      <input
                        class="girdi"
                        type="date"
                        value=${form.bekleme.hatirlat || ''}
                        onChange=${(e) =>
                          degistir('bekleme', { ...form.bekleme, hatirlat: e.target.value })}
                      />
                    <//>
                  </div>
                  <${Alan} etiket=${M.bekleme.konu} genis>
                    <input
                      class="girdi"
                      placeholder=${M.bekleme.konuYer}
                      value=${form.bekleme.konu || ''}
                      onInput=${(e) => degistir('bekleme', { ...form.bekleme, konu: e.target.value })}
                    />
                  <//>
                  <div class="arac-cubugu">
                    <span class="soluk minik">${M.bekleme.aciklama}</span>
                    <button
                      type="button"
                      class="dugme dugme--sade dugme--kucuk"
                      onClick=${() => degistir('bekleme', null)}
                    >
                      ${M.bekleme.kaldir}
                    </button>
                  </div>
                </div>
              `}
        <//>

        <${Alan} etiket=${M.gorev.linkler} genis>
          <div class="link-liste">
            ${(form.linkler || []).map(
              (l, i) => html`
                <div class="link-liste__satir" key=${i}>
                  <input
                    class="girdi"
                    placeholder="Etiket (örn. PAY-341)"
                    value=${l.etiket || ''}
                    onInput=${(e) => {
                      const kopya = [...form.linkler];
                      kopya[i] = { ...kopya[i], etiket: e.target.value };
                      degistir('linkler', kopya);
                    }}
                  />
                  <input
                    class="girdi"
                    placeholder="https://…"
                    value=${l.url || ''}
                    onInput=${(e) => {
                      const kopya = [...form.linkler];
                      kopya[i] = { ...kopya[i], url: e.target.value };
                      degistir('linkler', kopya);
                    }}
                  />
                  <button
                    type="button"
                    class="dugme dugme--sade dugme--kucuk"
                    onClick=${() => degistir('linkler', form.linkler.filter((_, j) => j !== i))}
                  >
                    ✕
                  </button>
                </div>
              `
            )}
            <button
              type="button"
              class="dugme dugme--kucuk"
              onClick=${() => degistir('linkler', [...(form.linkler || []), { etiket: '', url: '' }])}
            >
              + Bağlantı ekle
            </button>
          </div>
        <//>

        <div class="modal__ayak">
          ${!yeniMi
            ? html`<button type="button" class="dugme dugme--tehlike" onClick=${silmeyiOnayla}>
                ${M.ortak.sil}
              </button>`
            : html`<span></span>`}
          <div class="arac-cubugu">
            <button type="button" class="dugme" onClick=${kapat}>${M.ortak.iptal}</button>
            <button
              type="submit"
              class="dugme dugme--ana"
              disabled=${kaydediliyor || !form.baslik.trim()}
            >
              ${M.ortak.kaydet}
            </button>
          </div>
        </div>
      </form>
    <//>
  `;
}
