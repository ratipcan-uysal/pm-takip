import { useState } from 'preact/hooks';
import { html } from '../html.js';
import { M } from '../metinler.js';
import { useDurum, ekle, guncelle, sil } from '../durum.js';
import { bugun as bugunGunu, gunFarki, bicimle, simdiISO, kova, yakinlik } from '../tarih.js';
import { BosDurum, Secim, guvenliUrl } from '../bilesenler/ogeler.js';
import { useEslesenGirdi } from '../kancalar.js';
import { GorevDuzenle } from '../bilesenler/gorevDuzenle.js';

const SAGLIKLAR = ['yesil', 'sari', 'kirmizi'];
const SIDDETLER = ['yuksek', 'orta', 'dusuk'];

function SaglikRozeti({ deger }) {
  const sinif =
    deger === 'yesil' ? 'rozet--yesil' : deger === 'sari' ? 'rozet--sari' : 'rozet--kirmizi';
  return html`<span class=${'rozet ' + sinif}>${M.saglik[deger]}</span>`;
}

function HedefTarih({ tarih }) {
  if (!tarih) return html`<span class="soluk minik">Hedef tarih yok</span>`;
  const kalan = gunFarki(bugunGunu(), tarih);
  const sinif = kalan < 0 ? 'rozet--kirmizi' : kalan <= 14 ? 'rozet--sari' : 'rozet--gri';
  const metin =
    kalan < 0 ? `${-kalan} gün geçti` : kalan === 0 ? 'Bugün' : `${kalan} gün kaldı`;
  return html`
    <span class="minik soluk">Hedef: ${bicimle(tarih)}</span>
    <span class=${'rozet ' + sinif}>${metin}</span>
  `;
}

/** Satir icinde duzenlenebilen milestone adi. */
function MilestoneAdi({ milestone }) {
  const alan = useEslesenGirdi(milestone.ad);
  return html`<input
    class=${'girdi' + (milestone.tamamlandi ? ' ustu-cizili' : '')}
    value=${alan.deger}
    onInput=${(e) => alan.ayarla(e.target.value)}
    ...${alan.odakOlaylari}
    onBlur=${() => {
      alan.odakOlaylari.onBlur();
      if (alan.degisti() && alan.deger.trim()) {
        guncelle('milestonelar', milestone.id, { ad: alan.deger.trim() });
      }
    }}
  />`;
}

function Milestonelar({ proje, liste }) {
  const [ad, adAyarla] = useState('');
  const [tarih, tarihAyarla] = useState('');

  async function gonder(olay) {
    olay.preventDefault();
    if (!ad.trim() || !tarih) return;
    if (await ekle('milestonelar', { projeId: proje.id, ad: ad.trim(), tarih })) {
      adAyarla('');
      tarihAyarla('');
    }
  }

  const sirali = [...liste].sort((a, b) => (a.tarih || '').localeCompare(b.tarih || ''));

  return html`
    <div class="alt-bolum">
      <h3>Milestone’lar</h3>
      ${sirali.map((m) => {
        const kalan = m.tarih ? gunFarki(bugunGunu(), m.tarih) : null;
        return html`
          <div class="mini-satir" key=${m.id}>
            <input
              type="checkbox"
              checked=${m.tamamlandi}
              onChange=${(e) => guncelle('milestonelar', m.id, { tamamlandi: e.target.checked })}
            />
            <!-- Ad ve tarih duzenlenebilir: tarihi kayan bir milestone'u
                 eskiden silip yeniden yazmak gerekiyordu. -->
            <${MilestoneAdi} milestone=${m} />
            <input
              class="girdi girdi--tarih"
              type="date"
              value=${m.tarih || ''}
              title=${bicimle(m.tarih) || 'Tarih'}
              onChange=${(e) => guncelle('milestonelar', m.id, { tarih: e.target.value || null })}
            />
            ${!m.tamamlandi && kalan !== null && kalan < 0
              ? html`<span class="rozet rozet--kirmizi">${-kalan} gün geçti</span>`
              : null}
            <button
              class="dugme dugme--sade dugme--kucuk mini-satir__sag"
              title=${M.ortak.sil}
              onClick=${() =>
                confirm(`"${m.ad}" milestone’u silinecek. Bu işlem geri alınamaz.`) &&
                sil('milestonelar', m.id)}
            >
              ✕
            </button>
          </div>
        `;
      })}
      <form class="mini-satir" onSubmit=${gonder}>
        <input
          class="girdi"
          placeholder="Milestone adı"
          value=${ad}
          onInput=${(e) => adAyarla(e.target.value)}
        />
        <input class="girdi" type="date" value=${tarih} onInput=${(e) => tarihAyarla(e.target.value)} />
        <button class="dugme dugme--kucuk" disabled=${!ad.trim() || !tarih}>${M.ortak.ekle}</button>
      </form>
    </div>
  `;
}

function Riskler({ proje, liste, kisiler }) {
  const [baslik, baslikAyarla] = useState('');
  const [tip, tipAyarla] = useState('blokaj');
  const [siddet, siddetAyarla] = useState('orta');
  const [sahip, sahipAyarla] = useState(null);
  const [kapaliGoster, kapaliGosterAyarla] = useState(false);

  async function gonder(olay) {
    olay.preventDefault();
    if (!baslik.trim()) return;
    const sonuc = await ekle('riskler', {
      projeId: proje.id,
      tip,
      siddet,
      baslik: baslik.trim(),
      sahipKisiId: sahip,
      acilis: bugunGunu(),
    });
    if (sonuc) baslikAyarla('');
  }

  const acik = liste.filter((r) => !r.kapanis);
  const kapali = liste.filter((r) => r.kapanis);

  // Kapanmis kayitlar eskiden ERISILEMEZDI: "N kapanmis kayit gizli" yaziyor,
  // acacak dugme ve yeniden acma yolu bulunmuyordu.
  const satir = (r) => {
    const gun = r.acilis ? gunFarki(r.acilis, r.kapanis || bugunGunu()) : null;
    return html`
      <div class=${'mini-satir' + (r.kapanis ? ' mini-satir--soluk' : '')} key=${r.id}>
        <span class=${'rozet ' + (r.tip === 'blokaj' ? 'rozet--kirmizi' : 'rozet--sari')}>
          ${M.riskTipi[r.tip]}
        </span>
        <span class=${r.kapanis ? 'ustu-cizili' : ''}>${r.baslik}</span>
        ${r.siddet && r.siddet !== 'orta'
          ? html`<span class=${'rozet ' + (r.siddet === 'yuksek' ? 'rozet--kirmizi' : 'rozet--gri')}>
              ${M.oncelik[r.siddet]}
            </span>`
          : null}
        ${r.sahipKisiId
          ? html`<span class="rozet rozet--gri">${kisiler.find((k) => k.id === r.sahipKisiId)?.ad}</span>`
          : null}
        ${r.aciklama ? html`<span class="soluk minik">${r.aciklama}</span>` : null}
        ${gun > 0
          ? html`<span class="soluk minik">
              ${r.kapanis ? `${gun} günde kapandı` : M.gorev.gunduracik(gun)}
            </span>`
          : null}
        <div class="mini-satir__sag">
          <button
            class="dugme dugme--kucuk"
            onClick=${() => guncelle('riskler', r.id, { kapanis: r.kapanis ? null : bugunGunu() })}
          >
            ${r.kapanis ? 'Yeniden aç' : 'Kapat'}
          </button>
          <button
            class="dugme dugme--sade dugme--kucuk"
            title=${M.ortak.sil}
            onClick=${() =>
              confirm(`"${r.baslik}" kaydı silinecek. Bu işlem geri alınamaz.`) &&
              sil('riskler', r.id)}
          >
            ✕
          </button>
        </div>
      </div>
    `;
  };

  return html`
    <div class="alt-bolum">
      <h3>Risk ve blokajlar ${acik.length ? html`<span class="bolum__sayi">${acik.length} açık</span>` : null}</h3>
      ${acik.map(satir)}
      ${kapali.length
        ? html`
            <button
              class="dugme dugme--sade dugme--kucuk"
              onClick=${() => kapaliGosterAyarla(!kapaliGoster)}
            >
              ${kapaliGoster
                ? `Kapanmışları gizle (${kapali.length})`
                : `Kapanmış ${kapali.length} kaydı göster`}
            </button>
          `
        : null}
      ${kapaliGoster ? kapali.map(satir) : null}
      <form class="mini-satir" onSubmit=${gonder}>
        <${Secim}
          deger=${tip}
          degisti=${tipAyarla}
          secenekler=${[
            { deger: 'blokaj', ad: M.riskTipi.blokaj },
            { deger: 'risk', ad: M.riskTipi.risk },
          ]}
        />
        <input
          class="girdi"
          placeholder="Ne engelliyor / ne riskli?"
          value=${baslik}
          onInput=${(e) => baslikAyarla(e.target.value)}
        />
        <${Secim}
          deger=${siddet}
          degisti=${siddetAyarla}
          secenekler=${SIDDETLER.map((s) => ({ deger: s, ad: M.oncelik[s] }))}
        />
        <${Secim}
          deger=${sahip}
          degisti=${sahipAyarla}
          bosEtiket="Sahipsiz"
          secenekler=${kisiler.map((k) => ({ deger: k.id, ad: k.ad }))}
        />
        <button class="dugme dugme--kucuk" disabled=${!baslik.trim()}>${M.ortak.ekle}</button>
      </form>
    </div>
  `;
}

const DURUM_SIRASI = ['blokajda', 'devam', 'yapilacak', 'backlog', 'bitti'];

function DurumCubugu({ dagilim, toplam }) {
  if (!toplam) return null;
  return html`
    <div>
      <div class="ilerleme">
        ${['bitti', 'devam', 'blokajda', 'yapilacak', 'backlog'].map((d) =>
          dagilim[d]
            ? html`<div
                key=${d}
                class=${'ilerleme__parca ilerleme__parca--' + d}
                style=${{ width: (dagilim[d] / toplam) * 100 + '%' }}
                title=${`${M.durum[d]}: ${dagilim[d]}`}
              ></div>`
            : null
        )}
      </div>
      <div class="ilerleme-anahtar">
        ${['bitti', 'devam', 'blokajda', 'yapilacak', 'backlog'].map((d) =>
          dagilim[d]
            ? html`<span key=${d}>
                <span class=${'nokta ilerleme__parca--' + d}></span>${M.durum[d]} ${dagilim[d]}
              </span>`
            : null
        )}
      </div>
    </div>
  `;
}

function ProjeGorevleri({ gorevler, kisiler, duzenle }) {
  const [bitenleriGoster, bitenleriGosterAyarla] = useState(false);

  const gruplar = DURUM_SIRASI.filter((d) => d !== 'bitti' || bitenleriGoster)
    .map((durum) => ({
      durum,
      liste: gorevler
        .filter((g) => g.durum === durum)
        .sort(
          (a, b) =>
            (a.sonTarih || '9999').localeCompare(b.sonTarih || '9999') || a.sira - b.sira
        ),
    }))
    .filter((g) => g.liste.length);

  const bitenSayisi = gorevler.filter((g) => g.durum === 'bitti').length;

  return html`
    <div class="alt-bolum">
      <h3>
        Görevler
        ${bitenSayisi
          ? html`<button
              class="dugme dugme--sade dugme--kucuk"
              onClick=${() => bitenleriGosterAyarla(!bitenleriGoster)}
            >
              ${bitenleriGoster ? 'Bitenleri gizle' : `${bitenSayisi} biteni göster`}
            </button>`
          : null}
      </h3>

      ${!gruplar.length
        ? html`<span class="soluk minik">Bu projede henüz açık görev yok.</span>`
        : gruplar.map(
            (grup) => html`
              <div class="gorev-grubu" key=${grup.durum}>
                <div class="gorev-grubu__basi">
                  <span class=${'nokta ilerleme__parca--' + grup.durum}></span>
                  ${M.durum[grup.durum]}
                  <span class="bolum__sayi">${grup.liste.length}</span>
                </div>
                <div class="proje-gorevler">
                  ${grup.liste.map((g) => {
                    const kisi = kisiler.find((k) => k.id === g.atananKisiId);
                    const kovaAdi = kova(g.sonTarih);
                    return html`
                      <button class="gorev-mini" key=${g.id} onClick=${() => duzenle(g)}>
                        <span class="gorev-mini__kod">${g.kod}</span>
                        <span class=${'gorev-mini__baslik' + (g.durum === 'bitti' ? ' ustu-cizili' : '')}>
                          ${g.baslik}
                        </span>
                        <span class="gorev-mini__sag">
                          ${g.blokaj?.sebep
                            ? html`<span class="rozet rozet--kirmizi">⛔ ${g.blokaj.sebep}</span>`
                            : null}
                          ${kisi ? html`<span class="rozet rozet--gri">${kisi.ad}</span>` : null}
                          ${g.sonTarih
                            ? html`<span
                                class=${'rozet ' +
                                (g.durum === 'bitti'
                                  ? 'rozet--gri'
                                  : kovaAdi === 'geciken'
                                    ? 'rozet--kirmizi'
                                    : kovaAdi === 'bugun'
                                      ? 'rozet--sari'
                                      : 'rozet--gri')}
                                >${yakinlik(g.sonTarih)}</span
                              >`
                            : null}
                        </span>
                      </button>
                    `;
                  })}
                </div>
              </div>
            `
          )}
    </div>
  `;
}

/**
 * Projenin Jira'daki epic karsiligi. Anahtar yazilinca, bilinen Jira adres
 * bicimlerinden URL otomatik cikariliyor; kullanici isterse elle degistirir.
 */
function EpikAlani({ proje }) {
  const anahtarAlan = useEslesenGirdi(proje.jiraEpik?.anahtar || '');
  const urlAlan = useEslesenGirdi(proje.jiraEpik?.url || '');
  const { deger: anahtar, ayarla: anahtarAyarla } = anahtarAlan;
  const { deger: url, ayarla: urlAyarla } = urlAlan;

  function kaydet(yeniAnahtar, yeniUrl) {
    guncelle('projeler', proje.id, {
      jiraEpik: { anahtar: yeniAnahtar.trim(), url: yeniUrl.trim() },
    });
  }

  // Yapistirilan tam bir Jira adresinden anahtari cikar: .../browse/PAY-100
  function urlDegisti(deger) {
    urlAyarla(deger);
    const eslesme = deger.match(/\/browse\/([A-Za-z][A-Za-z0-9_]*-\d+)/);
    const yeniAnahtar = eslesme && !anahtar.trim() ? eslesme[1] : anahtar;
    if (eslesme && !anahtar.trim()) anahtarAyarla(eslesme[1]);
    kaydet(yeniAnahtar, deger);
  }

  return html`
    <div class="alt-bolum">
      <h3>${M.projeler.epikBaslik}</h3>
      <div class="epik-satir">
        <input
          class="girdi girdi--cokDar"
          placeholder="PAY-100"
          value=${anahtar}
          title=${M.projeler.epikAnahtarIpucu}
          onInput=${(e) => anahtarAyarla(e.target.value)}
          ...${anahtarAlan.odakOlaylari}
          onBlur=${(e) => {
            anahtarAlan.odakOlaylari.onBlur();
            // Dokunulmamis alan yazma tetiklemesin: aksi halde arka plan
            // tazelemesinden sonraki ilk odak kaybi eski degeri geri yazar.
            if (anahtarAlan.degisti()) kaydet(e.target.value, url);
          }}
        />
        <input
          class="girdi"
          placeholder="https://sirket.atlassian.net/browse/PAY-100"
          value=${url}
          onInput=${(e) => urlAyarla(e.target.value)}
          ...${urlAlan.odakOlaylari}
          onBlur=${(e) => {
            urlAlan.odakOlaylari.onBlur();
            if (urlAlan.degisti()) urlDegisti(e.target.value);
          }}
        />
        ${guvenliUrl(url)
          ? html`<a class="dugme dugme--kucuk" href=${guvenliUrl(url)} target="_blank" rel="noreferrer"
              >Aç ↗</a
            >`
          : null}
      </div>
      <span class="soluk minik">${M.projeler.epikAciklama}</span>
    </div>
  `;
}

function ProjeKarti({ proje, gorevler, milestonelar, riskler, kisiler, duzenle }) {
  const gerekceAlan = useEslesenGirdi(proje.saglik?.gerekce || '');
  const gerekce = gerekceAlan.deger;
  const bitenler = gorevler.filter((g) => g.durum === 'bitti').length;
  const blokajdakiler = gorevler.filter((g) => g.durum === 'blokajda').length;
  const dagilim = gorevler.reduce((acc, g) => {
    acc[g.durum] = (acc[g.durum] || 0) + 1;
    return acc;
  }, {});

  function saglikDegistir(yeniDurum, yeniGerekce) {
    guncelle('projeler', proje.id, {
      saglik: {
        durum: yeniDurum ?? proje.saglik?.durum ?? 'yesil',
        gerekce: yeniGerekce ?? gerekce,
        guncelleme: simdiISO(),
      },
    });
  }

  return html`
    <section class="kart proje-karti" style=${{ '--proje-renk': proje.renk }}>
     <div class="proje-karti__ic">
      <div class="proje-karti__basi">
        <span class="nokta nokta--buyuk" style=${{ background: proje.renk }}></span>
        <h2>${proje.ad}</h2>
        <span class="rozet rozet--gri">${proje.kod}</span>
        <${SaglikRozeti} deger=${proje.saglik?.durum || 'yesil'} />
        ${proje.jiraEpik?.anahtar
          ? guvenliUrl(proje.jiraEpik.url)
            ? html`<a
                class="rozet epik-rozet"
                href=${guvenliUrl(proje.jiraEpik.url)}
                target="_blank"
                rel="noreferrer"
                title=${proje.jiraEpik.url}
                >${M.projeler.epik} ${proje.jiraEpik.anahtar} ↗</a
              >`
            : html`<span class="rozet epik-rozet">${M.projeler.epik} ${proje.jiraEpik.anahtar}</span>`
          : null}
        <div class="proje-karti__sag">
          <${HedefTarih} tarih=${proje.hedefTarih} />
          <a class="dugme dugme--kucuk" href=${'#/pano?proje=' + proje.id}>Panoda aç</a>
        </div>
      </div>

      <div class="proje-karti__olcumler">
        <span class="olcum"><strong>${bitenler}/${gorevler.length}</strong> görev bitti</span>
        ${blokajdakiler
          ? html`<span class="olcum olcum--uyari"><strong>${blokajdakiler}</strong> görev blokajda</span>`
          : null}
      </div>

      <${DurumCubugu} dagilim=${dagilim} toplam=${gorevler.length} />

      <${ProjeGorevleri} gorevler=${gorevler} kisiler=${kisiler} duzenle=${duzenle} />

      <div class="alt-bolum">
        <h3>Durum</h3>
        <div class="mini-satir">
          <${Secim}
            deger=${proje.saglik?.durum || 'yesil'}
            degisti=${(v) => saglikDegistir(v)}
            secenekler=${SAGLIKLAR.map((s) => ({ deger: s, ad: M.saglik[s] }))}
          />
          <input
            class="girdi"
            placeholder="Kısa gerekçe (haftalık statüde bu metin çıkar)"
            value=${gerekce}
            onInput=${(e) => gerekceAlan.ayarla(e.target.value)}
            ...${gerekceAlan.odakOlaylari}
            onBlur=${() => {
              gerekceAlan.odakOlaylari.onBlur();
              if (gerekceAlan.degisti()) saglikDegistir(null, gerekce);
            }}
          />
          <input
            class="girdi"
            type="date"
            value=${proje.hedefTarih || ''}
            title="Hedef tarih"
            onChange=${(e) => guncelle('projeler', proje.id, { hedefTarih: e.target.value || null })}
          />
        </div>
      </div>

      <${EpikAlani} proje=${proje} />

      <${Milestonelar} proje=${proje} liste=${milestonelar} />
      <${Riskler} proje=${proje} liste=${riskler} kisiler=${kisiler} />
     </div>
    </section>
  `;
}

export function Projeler() {
  const d = useDurum();
  const [duzenlenen, duzenlenenAyarla] = useState(null);
  const projeler = d.projeler
    .filter((p) => !p.arsiv)
    .sort((a, b) => a.sira - b.sira || a.ad.localeCompare(b.ad, 'tr'));

  // Arsivlenmis gorevler sayaclara ve listelere girmemeli: "12/40 gorev bitti"
  // kullanicinin kaldirdigini sandigi kayitlari da sayiyordu.
  const acikGorevler = d.gorevler.filter((g) => !g.arsiv);
  const projesizler = acikGorevler.filter((g) => !g.projeId);

  return html`
    <div class="sayfa-basi">
      <div class="sayfa-basi__sol">
        <h1>${M.menu.projeler}</h1>
        <span class="soluk">${projeler.length} aktif proje</span>
      </div>
      <a class="dugme" href="#/ayarlar">Proje ekle / düzenle</a>
    </div>

    ${projeler.length === 0
      ? html`<${BosDurum} mesaj="Henüz proje yok. Ayarlar ekranından ekleyebilirsin." />`
      : projeler.map(
          (p) => html`
            <${ProjeKarti}
              key=${p.id}
              proje=${p}
              gorevler=${acikGorevler.filter((g) => g.projeId === p.id)}
              milestonelar=${d.milestonelar.filter((m) => m.projeId === p.id)}
              riskler=${d.riskler.filter((r) => r.projeId === p.id)}
              kisiler=${d.kisiler}
              duzenle=${duzenlenenAyarla}
            />
          `
        )}

    ${projesizler.length
      ? html`
          <section class="kart proje-karti" style=${{ '--proje-renk': 'var(--soluk)' }}>
            <div class="proje-karti__ic">
              <div class="proje-karti__basi">
                <h2 class="soluk">${M.gorev.projesiz}</h2>
                <span class="bolum__sayi">${projesizler.length} görev</span>
                <span class="soluk minik proje-karti__sag">
                  Bu görevleri bir projeye bağlarsan burada değil, o projenin altında görünürler.
                </span>
              </div>
              <${ProjeGorevleri}
                gorevler=${projesizler}
                kisiler=${d.kisiler}
                duzenle=${duzenlenenAyarla}
              />
            </div>
          </section>
        `
      : null}

    ${duzenlenen
      ? html`<${GorevDuzenle} gorev=${duzenlenen} kapat=${() => duzenlenenAyarla(null)} />`
      : null}
  `;
}
