import { useState, useMemo } from 'preact/hooks';
import { html } from '../html.js';
import { M } from '../metinler.js';
import {
  useDurum, ekle, guncelle, eylem, tumunuYukle, uyar, KOLEKSIYONLAR,
  gorevGorunur, arsivliProjeMi,
} from '../durum.js';
import {
  bugun as bugunGunu,
  gunEkle,
  gunuDegistir,
  gunKismi,
  kova,
  bicimle,
  gunFarki,
  damgaBicimle,
} from '../tarih.js';
import { OncelikNoktasi, OncelikRozeti, TarihRozeti, BosDurum, Secim } from '../bilesenler/ogeler.js';
import {
  BeklemeRozeti, IlerlemeRozeti, beklemeAktif, hatirlatmaGeldiMi, beklemeGunu,
} from '../bilesenler/gorevRozet.js';
import { GorevDuzenle } from '../bilesenler/gorevDuzenle.js';
import { isaretleriCoz } from '../aksiyon.js';

const ONCELIK_SIRASI = { yuksek: 0, orta: 1, dusuk: 2 };

const KOVALAR = [
  { anahtar: 'geciken', ad: M.bugun.geciken, vurgulu: true },
  { anahtar: 'bugun', ad: M.bugun.bugun },
  { anahtar: 'buHafta', ad: M.bugun.buHafta },
  { anahtar: 'tarihsiz', ad: M.bugun.tarihsiz },
];

function GorevSatiri({ gorev, duzenle }) {
  const d = useDurum();
  const proje = d.projeler.find((p) => p.id === gorev.projeId);
  const kisi = d.kisiler.find((k) => k.id === gorev.atananKisiId);

  // Erteleme bazi: bugun ile mevcut son tarihin ILERI olani. Baz her zaman
  // bugun olsaydi, 3 hafta sonrasina kurulmus bir ise "1 hafta ertele" demek
  // onu one cekerdi -- "ertele" tam tersini vaat ediyor.
  const ertele = (gunSayisi) => {
    const buGun = bugunGunu();
    const mevcut = gunKismi(gorev.sonTarih);
    const baz = mevcut && mevcut > buGun ? mevcut : buGun;
    return guncelle('gorevler', gorev.id, {
      sonTarih: gunuDegistir(gorev.sonTarih, gunEkle(baz, gunSayisi)),
    });
  };

  return html`
    <div class="gorev-satir">
      <button
        class="onay-daire"
        title=${M.bugun.tamamla}
        onClick=${() => eylem('gorevler', gorev.id, 'tamamla')}
      ></button>

      <${OncelikNoktasi} deger=${gorev.oncelik} />

      <div class="gorev-satir__orta">
        <button class="baglanti-dugme" onClick=${() => duzenle(gorev)}>${gorev.baslik}</button>
        <div class="satir-alt">
          <span class="soluk minik">${gorev.kod}</span>
          <${OncelikRozeti} deger=${gorev.oncelik} sadeceYuksek />
          ${proje
            ? html`<span class="proje-etiket"
                ><span class="nokta" style=${{ background: proje.renk }}></span>${proje.ad}</span
              >`
            : null}
          ${kisi ? html`<span class="rozet rozet--gri">${kisi.ad}</span>` : null}
          ${gorev.durum === 'blokajda'
            ? html`<span class="rozet rozet--kirmizi"
                >⛔ ${gorev.blokaj?.sebep || M.durum.blokajda}</span
              >`
            : null}
          <${BeklemeRozeti} gorev=${gorev} />
          <${IlerlemeRozeti} gorev=${gorev} />
          ${gorev.tekrar?.tip && gorev.tekrar.tip !== 'yok'
            ? html`<span class="rozet rozet--gri">↻ ${M.tekrar[gorev.tekrar.tip]}</span>`
            : null}
        </div>
      </div>

      <div class="gorev-satir__sag">
        <${TarihRozeti} deger=${gorev.sonTarih} />
        <button class="dugme dugme--sade dugme--kucuk" onClick=${() => ertele(1)}>
          ${M.bugun.yarinaErtele}
        </button>
        <button class="dugme dugme--sade dugme--kucuk" onClick=${() => ertele(7)}>
          ${M.bugun.haftayaErtele}
        </button>
      </div>
    </div>
  `;
}

// Hizli eklemede secilen proje, ekranlar arasi gecislerde hatirlansin.
const SON_PROJE_ANAHTARI = 'pm-hizli-ekle-proje';

function HizliEkle() {
  const d = useDurum();
  const [ham, hamAyarla] = useState('');
  const [tarih, tarihAyarla] = useState(bugunGunu());
  const [projeId, projeIdAyarla] = useState(() => localStorage.getItem(SON_PROJE_ANAHTARI) || '');

  const projeler = d.projeler.filter((p) => !p.arsiv);

  // Yazarken isaretleri cozup ne olacagini onceden gosteriyoruz; notlardaki
  // aksiyon satirlariyla ayni yazim burada da gecerli.
  const cozum = useMemo(
    () => isaretleriCoz(ham, { kisiler: d.kisiler, projeler }),
    [ham, d.kisiler, d.projeler]
  );

  // Secilen proje silinmis/arsivlenmisse secime takili kalmasin.
  const gecerliProjeId = projeler.some((p) => p.id === projeId) ? projeId : '';
  const etkinProjeId = cozum.projeId || gecerliProjeId || null;
  const etkinProje = projeler.find((p) => p.id === etkinProjeId);

  function projeSec(deger) {
    projeIdAyarla(deger);
    if (deger) localStorage.setItem(SON_PROJE_ANAHTARI, deger);
    else localStorage.removeItem(SON_PROJE_ANAHTARI);
  }

  async function gonder(olay) {
    olay.preventDefault();
    if (!cozum.metin) return;
    const sonuc = await ekle('gorevler', {
      baslik: cozum.metin,
      // Metne tarih yazildiysa o kazanir, yoksa yandaki tarih secici.
      sonTarih: cozum.sonTarih || tarih || null,
      atananKisiId: cozum.kisiId || null,
      // Proje olmadan eklenen her gorev GEN- on eki alip hicbir proje
      // kartinda gorunmuyordu; bu ekran gorevlerin cogunun girildigi yer.
      projeId: etkinProjeId,
      oncelik: cozum.oncelik || 'orta',
    });
    if (sonuc) hamAyarla('');
  }

  return html`
    <form class="hizli-ekle" onSubmit=${gonder}>
      <input
        class="girdi"
        placeholder="Hızlı görev ekle ve Enter’a bas…  (@Kişi #Proje %yuksek 15.08 de yazabilirsin)"
        value=${ham}
        onInput=${(e) => hamAyarla(e.target.value)}
      />
      ${projeler.length
        ? html`
            <${Secim}
              deger=${gecerliProjeId}
              degisti=${projeSec}
              bosEtiket=${M.gorev.projesiz}
              devreDisi=${!!cozum.projeId}
              baslik=${M.gorev.proje}
              secenekler=${projeler.map((p) => ({ deger: p.id, ad: p.ad }))}
            />
          `
        : null}
      <input
        class="girdi girdi--tarih"
        type="date"
        title="Son tarih"
        value=${tarih}
        disabled=${!!cozum.sonTarih}
        onChange=${(e) => tarihAyarla(e.target.value)}
      />
      <button class="dugme dugme--ana" disabled=${!cozum.metin}>${M.ortak.ekle}</button>
      ${cozum.metin &&
      (cozum.sonTarih || cozum.kisiId || cozum.kisiAdi || cozum.oncelik || cozum.projeEtiketi)
        ? html`
            <div class="hizli-ekle__onizleme">
              <span class="soluk minik">Eklenecek:</span>
              <strong>${cozum.metin}</strong>
              ${cozum.sonTarih ? html`<span class="rozet rozet--gri">${cozum.sonTarih}</span>` : null}
              ${cozum.kisiAdi
                ? html`<span class=${'rozet ' + (cozum.kisiId ? 'rozet--gri' : 'rozet--sari')}>
                    @${cozum.kisiAdi}${cozum.kisiId ? '' : ' (kişi yok — başlıkta kalır)'}
                  </span>`
                : null}
              ${cozum.projeEtiketi
                ? html`<span class=${'rozet ' + (cozum.projeId ? 'rozet--gri' : 'rozet--sari')}>
                    #${cozum.projeEtiketi}${cozum.projeId ? '' : ' (proje yok — başlıkta kalır)'}
                  </span>`
                : null}
              ${cozum.oncelik
                ? html`<span class="rozet rozet--gri">${M.oncelik[cozum.oncelik]}</span>`
                : null}
            </div>
          `
        : etkinProje
          ? html`<div class="hizli-ekle__onizleme">
              <span class="soluk minik">
                ${M.bugun.projeyeEklenecek(etkinProje.ad, etkinProje.kod)}
              </span>
            </div>`
          : null}
    </form>
  `;
}

/**
 * Uygulama tamamen bosken gosterilir. Aksi halde yeni kullanici "Geciken veya
 * bugune ait isin yok 👌" gorup hicbir sey yapmadan cikiyor -- hic veri olmamasi
 * ile her seyin bitmis olmasi ayni ekrana dusuyordu.
 */
function Karsilama() {
  const [calisiyor, calisiyorAyarla] = useState(false);

  async function ornekEkle() {
    calisiyorAyarla(true);
    try {
      const yanit = await fetch('/api/ornek-veri', { method: 'POST' });
      if (!yanit.ok) throw new Error((await yanit.json())?.hata || 'Örnek veri eklenemedi');
      await tumunuYukle();
      uyar(M.karsilama.ornekEklendi, 'bilgi');
    } catch (hata) {
      uyar(hata.message);
    } finally {
      calisiyorAyarla(false);
    }
  }

  return html`
    <div class="karsilama">
      <h2>${M.karsilama.baslik}</h2>
      <p class="soluk">${M.karsilama.aciklama}</p>

      <ol class="karsilama__adimlar">
        ${M.karsilama.adimlar.map((adim, i) => html`<li key=${i}>${adim}</li>`)}
      </ol>

      <div class="arac-cubugu">
        <a class="dugme dugme--ana" href="#/ayarlar">${M.karsilama.projeEkle}</a>
        <button class="dugme" disabled=${calisiyor} onClick=${ornekEkle}>
          ${M.karsilama.ornekleBasla}
        </button>
      </div>
      <p class="soluk minik">${M.karsilama.ornekNot}</p>
    </div>
  `;
}

export function Bugun() {
  const d = useDurum();
  const [duzenlenen, duzenlenenAyarla] = useState(null);

  // Yerel veriden hesaplaniyor, sunucudan gelen meta.bos'tan degil: meta yalniz
  // tam tazelemede guncelleniyordu, yani ilk gorev eklendikten sonra karsilama
  // karti gorevle birlikte ekranda kaliyordu.
  const veriBos = KOLEKSIYONLAR.every((kol) => (d[kol] || []).length === 0);

  const kovalar = useMemo(() => {
    const gruplar = { geciken: [], bugun: [], buHafta: [], tarihsiz: [] };
    for (const g of d.gorevler) {
      if (g.durum === 'bitti') continue;
      // Arsivlenmis gorevler ve arsivlenmis projelerin gorevleri burada da
      // gizlenmeli; "arsivlemek listelerden cikarir" sozu Bugun icin de gecerli.
      if (!gorevGorunur(g, d.projeler)) continue;
      const k = kova(g.sonTarih);
      if (gruplar[k]) gruplar[k].push(g);
    }
    for (const liste of Object.values(gruplar)) {
      liste.sort(
        (a, b) =>
          (a.sonTarih || '9999').localeCompare(b.sonTarih || '9999') ||
          (ONCELIK_SIRASI[a.oncelik] ?? 9) - (ONCELIK_SIRASI[b.oncelik] ?? 9)
      );
    }
    return gruplar;
  }, [d.gorevler, d.projeler]);

  const acilIsVar = kovalar.geciken.length + kovalar.bugun.length > 0;

  // Onumuzdeki 30 gunun milestone'lari ve gecmis olanlar.
  const yaklasanMilestonelar = useMemo(
    () =>
      d.milestonelar
        .filter((m) => {
          if (m.tamamlandi || !m.tarih) return false;
          if (arsivliProjeMi(m.projeId, d.projeler)) return false;
          const fark = gunFarki(bugunGunu(), m.tarih);
          return fark !== null && fark <= 30;
        })
        .sort((a, b) => a.tarih.localeCompare(b.tarih)),
    [d.milestonelar, d.projeler]
  );

  // Tamamlanan is ekrandan aninda kaybolmasin: 24 saat burada durur ve geri
  // alinabilir. Tekrarli gorevler de burada gorunur (onlar "bitti"ye gecmez,
  // bir sonraki tarihe otelenir).
  const sonTamamlananlar = useMemo(() => {
    const esik = Date.now() - 24 * 60 * 60 * 1000;
    return d.gorevler
      .filter((g) => {
        if (!g.sonTamamlanma) return false;
        if (!gorevGorunur(g, d.projeler)) return false;
        const t = new Date(g.sonTamamlanma).getTime();
        return Number.isFinite(t) && t >= esik;
      })
      .sort((a, b) => b.sonTamamlanma.localeCompare(a.sonTamamlanma));
  }, [d.gorevler, d.projeler]);

  /**
   * Hatirlatma gunu gelmis (ya da gecmis) beklemeler.
   *
   * Ozelligin can damari burasi: "3 gun sonra hatirlat" sozu ancak o gun bir
   * yerde gorunuyorsa tutulmus olur. Yalnizca gorevin uzerinde bir rozet
   * olsaydi, hatirlatmayi gormek icin zaten o gorevi aramis olman gerekirdi --
   * yani hatirlatmaya hic ihtiyacin olmazdi.
   */
  const hatirlatmalar = useMemo(
    () =>
      d.gorevler
        .filter((g) => gorevGorunur(g, d.projeler) && hatirlatmaGeldiMi(g))
        .sort((a, b) => (a.bekleme.hatirlat || '').localeCompare(b.bekleme.hatirlat || '')),
    [d.gorevler, d.projeler]
  );

  const acikBlokajlar = useMemo(
    () =>
      d.riskler
        .filter((r) => !r.kapanis && !arsivliProjeMi(r.projeId, d.projeler))
        .sort((a, b) => (a.acilis || '').localeCompare(b.acilis || '')),
    [d.riskler, d.projeler]
  );

  return html`
    <div class="sayfa-basi">
      <div class="sayfa-basi__sol">
        <h1>${M.bugun.baslik}</h1>
        <span class="soluk">${bicimle(bugunGunu())}</span>
      </div>
      <button class="dugme dugme--ana" onClick=${() => duzenlenenAyarla({})}>
        + ${M.gorev.yeni}
      </button>
    </div>

    ${veriBos ? html`<${Karsilama} />` : null}

    <${HizliEkle} />

    ${!veriBos && !acilIsVar && !kovalar.buHafta.length && !kovalar.tarihsiz.length
      ? html`<${BosDurum} mesaj=${M.bugun.hepsiTamam} />`
      : null}

    ${KOVALAR.map((k) => {
      const liste = kovalar[k.anahtar];
      if (!liste.length) return null;
      return html`
        <section class="bolum" key=${k.anahtar}>
          <div class="bolum__basi">
            <h2 class=${k.vurgulu ? 'baslik--uyari' : ''}>${k.ad}</h2>
            <span class="bolum__sayi">${liste.length}</span>
          </div>
          <div class="kart kart--liste">
            ${liste.map(
              (g) => html`<${GorevSatiri} key=${g.id} gorev=${g} duzenle=${duzenlenenAyarla} />`
            )}
          </div>
        </section>
      `;
    })}

    ${hatirlatmalar.length
      ? html`
          <section class="bolum">
            <div class="bolum__basi">
              <h2 class="baslik--uyari">${M.bekleme.hatirlatmaBasligi}</h2>
              <span class="bolum__sayi">${hatirlatmalar.length}</span>
              <span class="soluk minik">${M.bekleme.hatirlatmaAciklama}</span>
            </div>
            <div class="kart kart--liste">
              ${hatirlatmalar.map((g) => {
                const gecikme = -gunFarki(bugunGunu(), g.bekleme.hatirlat);
                return html`
                  <div class="liste-satir" key=${g.id}>
                    <span class="rozet rozet--sari">⏳</span>
                    <div class="gorev-satir__orta">
                      <button class="baglanti-dugme" onClick=${() => duzenlenenAyarla(g)}>
                        ${g.bekleme.kim?.trim() || M.gorev.atanmamis}${g.bekleme.konu?.trim()
                          ? ` — ${g.bekleme.konu.trim()}`
                          : ''}
                      </button>
                      <div class="satir-alt">
                        <span class="soluk minik">${g.kod} · ${g.baslik}</span>
                        <span class="rozet rozet--gri">
                          ${M.bekleme.gundur(beklemeGunu(g))}
                        </span>
                      </div>
                    </div>
                    <div class="liste-satir__sag">
                      <span class="soluk minik">
                        ${gecikme > 0 ? M.bekleme.gecmisSorulacak(gecikme) : M.bekleme.bugunSorulacak}
                      </span>
                      <button
                        class="dugme dugme--sade dugme--kucuk"
                        onClick=${() =>
                          guncelle('gorevler', g.id, {
                            bekleme: { ...g.bekleme, hatirlat: gunEkle(bugunGunu(), 3) },
                          })}
                      >
                        ${M.bekleme.tekrarSor}
                      </button>
                      <button
                        class="dugme dugme--kucuk"
                        title=${M.bekleme.cevapGeldiIpucu}
                        onClick=${() => guncelle('gorevler', g.id, { bekleme: null })}
                      >
                        ✓ ${M.bekleme.cevapGeldi}
                      </button>
                    </div>
                  </div>
                `;
              })}
            </div>
          </section>
        `
      : null}

    ${sonTamamlananlar.length
      ? html`
          <section class="bolum">
            <div class="bolum__basi">
              <h2>${M.bugun.sonTamamlananlar}</h2>
              <span class="bolum__sayi">${sonTamamlananlar.length}</span>
              <span class="soluk minik">${M.bugun.tamamlananlarAciklama}</span>
            </div>
            <div class="kart kart--liste">
              ${sonTamamlananlar.map((g) => {
                const proje = d.projeler.find((p) => p.id === g.projeId);
                const otelendi = g.durum !== 'bitti';
                return html`
                  <div class="liste-satir liste-satir--sonuk" key=${g.id}>
                    <span class="onay-daire onay-daire--dolu">✓</span>
                    <div class="gorev-satir__orta">
                      <span class=${otelendi ? '' : 'ustu-cizili'}>${g.baslik}</span>
                      <div class="satir-alt">
                        <span class="soluk minik">${g.kod}</span>
                        ${proje
                          ? html`<span class="proje-etiket"
                              ><span class="nokta" style=${{ background: proje.renk }}></span>${proje.ad}</span
                            >`
                          : null}
                        ${otelendi
                          ? html`<span class="rozet rozet--gri">
                              ↻ ${bicimle(g.sonTarih)} tarihine ötelendi
                            </span>`
                          : null}
                      </div>
                    </div>
                    <div class="liste-satir__sag">
                      <span class="soluk minik">${damgaBicimle(g.sonTamamlanma)}</span>
                      <button
                        class="dugme dugme--kucuk"
                        onClick=${() => eylem('gorevler', g.id, 'geri-al')}
                      >
                        ↩︎ ${M.bugun.geriAl}
                      </button>
                    </div>
                  </div>
                `;
              })}
            </div>
          </section>
        `
      : null}

    ${yaklasanMilestonelar.length
      ? html`
          <section class="bolum">
            <div class="bolum__basi">
              <h2>${M.bugun.yaklasanMilestone}</h2>
              <span class="bolum__sayi">${yaklasanMilestonelar.length}</span>
            </div>
            <div class="kart kart--liste">
              ${yaklasanMilestonelar.map((m) => {
                const proje = d.projeler.find((p) => p.id === m.projeId);
                const kalan = gunFarki(bugunGunu(), m.tarih);
                return html`
                  <div class="liste-satir" key=${m.id}>
                    <span class="nokta" style=${{ background: proje?.renk || 'var(--soluk)' }}></span>
                    <strong>${m.ad}</strong>
                    <span class="soluk minik">${proje?.ad || M.gorev.projesiz}</span>
                    <div class="liste-satir__sag">
                      <span class="soluk minik">${bicimle(m.tarih)}</span>
                      <span
                        class=${'rozet ' +
                        (kalan < 0 ? 'rozet--kirmizi' : kalan <= 7 ? 'rozet--sari' : 'rozet--gri')}
                      >
                        ${kalan < 0 ? `${-kalan} gün geçti` : kalan === 0 ? 'Bugün' : `${kalan} gün`}
                      </span>
                    </div>
                  </div>
                `;
              })}
            </div>
          </section>
        `
      : null}

    ${acikBlokajlar.length
      ? html`
          <section class="bolum">
            <div class="bolum__basi">
              <h2 class="baslik--uyari">${M.bugun.acikBlokajlar}</h2>
              <span class="bolum__sayi">${acikBlokajlar.length}</span>
            </div>
            <div class="kart kart--liste">
              ${acikBlokajlar.map((r) => {
                const proje = d.projeler.find((p) => p.id === r.projeId);
                const gun = r.acilis ? gunFarki(r.acilis, bugunGunu()) : null;
                return html`
                  <div class="liste-satir" key=${r.id}>
                    <span class=${'rozet ' + (r.tip === 'blokaj' ? 'rozet--kirmizi' : 'rozet--sari')}>
                      ${M.riskTipi[r.tip]}
                    </span>
                    <strong>${r.baslik}</strong>
                    <span class="soluk minik">${proje?.ad || ''}</span>
                    <div class="liste-satir__sag">
                      ${gun > 0 ? html`<span class="soluk minik">${M.gorev.gunduracik(gun)}</span>` : null}
                      <a class="dugme dugme--sade dugme--kucuk" href="#/projeler">Projeye git</a>
                    </div>
                  </div>
                `;
              })}
            </div>
          </section>
        `
      : null}

    ${duzenlenen
      ? html`<${GorevDuzenle}
          gorev=${duzenlenen.id ? duzenlenen : null}
          onDeger=${duzenlenen.id ? {} : { sonTarih: bugunGunu() }}
          kapat=${() => duzenlenenAyarla(null)}
        />`
      : null}
  `;
}
