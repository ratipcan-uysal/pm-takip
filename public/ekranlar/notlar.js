import { useState, useMemo, useEffect, useRef } from 'preact/hooks';
import { html } from '../html.js';
import { M } from '../metinler.js';
import { useDurum, aktifProjeler, ekle, guncelle, sil, uyar } from '../durum.js';
import { damgaBicimle, bugun as bugunGunu } from '../tarih.js';
import { aksiyonSatirlari, toplantiSablonu } from '../aksiyon.js';
import { BosDurum, Secim, Serit, guvenliUrl } from '../bilesenler/ogeler.js';
import { Markdown } from '../bilesenler/markdown.js';
import { useGecikmeli, useEslesenGirdi } from '../kancalar.js';

/** "planlama, ödeme" -> ['planlama', 'ödeme'] */
function etiketleriCoz(metin) {
  return metin
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Etiket girdisi.
 *
 * Kendi bileseni, cunku kontrollu bir input olarak yazilamiyordu: deger her
 * cizimde diziden turetilirse ("a, b".split -> filter(Boolean) -> join) VIRGUL
 * yazildigi anda siliniyor ve ikinci etikete hic baslanamiyordu. Ham metin
 * yerelde duruyor, diziye yalnizca odak cikinca cevriliyor.
 */
function EtiketGirdisi({ etiketler, degisti }) {
  const alan = useEslesenGirdi((etiketler || []).join(', '));

  return html`
    <input
      class="girdi"
      placeholder="etiketler, virgülle"
      value=${alan.deger}
      onInput=${(e) => alan.ayarla(e.target.value)}
      ...${alan.odakOlaylari}
      onBlur=${(e) => {
        alan.odakOlaylari.onBlur(e);
        const yeni = etiketleriCoz(alan.deger);
        if (yeni.join(',') !== (etiketler || []).join(',')) degisti(yeni);
      }}
    />
  `;
}

const KAYIT_GECIKMESI = 800; // ms -- yazarken her tusa istek atmamak icin

const taslakAnahtari = (notId) => `pm-taslak-${notId}`;

/** "#/notlar?not=abc" adresinden acilacak notu okur. */
function hashtenNot() {
  const sorguParcasi = location.hash.split('?')[1];
  return sorguParcasi ? new URLSearchParams(sorguParcasi).get('not') : null;
}

/** Sunucuya gonderilecek alanlar. Notun tum alanlarini gondermiyoruz. */
function kaydedilecekAlanlar(n) {
  return {
    baslik: n.baslik,
    icerik: n.icerik,
    projeId: n.projeId,
    etiketler: n.etiketler,
    linkler: n.linkler,
  };
}

function taslakYaz(notId, veri) {
  try {
    localStorage.setItem(taslakAnahtari(notId), JSON.stringify(kaydedilecekAlanlar(veri)));
  } catch {
    // Kota dolduysa taslak tutulamaz; asil kayit yolu yine de calisiyor.
  }
}

function taslakSil(notId) {
  try {
    localStorage.removeItem(taslakAnahtari(notId));
  } catch {
    /* yok say */
  }
}

function Editor({ not }) {
  const d = useDurum();
  const [taslak, taslakAyarla] = useState(not);
  const [kayitDurumu, kayitDurumuAyarla] = useState('bos'); // bos | bekliyor | kaydedildi
  const [kurtarilan, kurtarilanAyarla] = useState(null); // localStorage'da bulunan taslak
  const [onizleme, onizlemeAyarla] = useState(false);
  const zamanlayici = useRef(null);
  const bekleyen = useRef(null); // { notId, govde } -- henuz gonderilmemis kayit
  const bosaltRef = useRef(null);

  async function gonder(notId, govde) {
    const sonuc = await guncelle('notlar', notId, govde);
    if (sonuc) {
      taslakSil(notId);
      return true;
    }
    return false;
  }

  /**
   * Bekleyen kaydi beklemeden gonderir. Nottan nota gecerken ve editor
   * ekrandan kalkarken cagriliyor; aksi halde 800 ms'lik gecikme dolmadan
   * yapilan gecisler son yazilani sessizce yok ediyordu.
   */
  function bosalt() {
    if (!bekleyen.current) return;
    clearTimeout(zamanlayici.current);
    zamanlayici.current = null;
    const { notId, govde } = bekleyen.current;
    bekleyen.current = null;
    // Beklemiyoruz: bileşen kalkmış olabilir ama sayfa ayakta, istek tamamlanır.
    gonder(notId, govde);
  }
  bosaltRef.current = bosalt;

  // Editor ekrandan kalkarken (baska nota gecis, baska ekrana gidis) boşalt.
  useEffect(() => () => bosaltRef.current(), []);

  useEffect(() => {
    taslakAyarla(not);
    kayitDurumuAyarla('bos');
    bekleyen.current = null;
    clearTimeout(zamanlayici.current);

    // Onceki oturumdan kalmis kaydedilmemis bir taslak var mi?
    let kayitli = null;
    try {
      const ham = localStorage.getItem(taslakAnahtari(not.id));
      if (ham) kayitli = JSON.parse(ham);
    } catch {
      kayitli = null;
    }

    if (!kayitli) {
      kurtarilanAyarla(null);
    } else if (kayitli.baslik === not.baslik && kayitli.icerik === not.icerik) {
      // Taslak sunucudaki halle ayni -- bayat, sormaya gerek yok.
      taslakSil(not.id);
      kurtarilanAyarla(null);
    } else {
      kurtarilanAyarla(kayitli);
    }
  }, [not.id]);

  function degistir(degisiklikler) {
    const yeni = { ...taslak, ...degisiklikler };
    taslakAyarla(yeni);
    kayitDurumuAyarla('bekliyor');

    // Once yerele yaz: tarayici kapansa/cokse bile metin kaybolmasin.
    taslakYaz(not.id, yeni);
    bekleyen.current = { notId: not.id, govde: kaydedilecekAlanlar(yeni) };

    clearTimeout(zamanlayici.current);
    zamanlayici.current = setTimeout(async () => {
      const istek = bekleyen.current;
      bekleyen.current = null;
      if (!istek) return;
      if (await gonder(istek.notId, istek.govde)) kayitDurumuAyarla('kaydedildi');
    }, KAYIT_GECIKMESI);
  }

  // Aksiyon ayristirmasi her tus vurusunda TUM notu bastan tariyordu; uzun bir
  // toplanti notunda yazarken hissediliyor. Aksiyon kutusunun anlik olmasi
  // gerekmiyor, kisa bir sessizlik yeter.
  const icerikGecikmeli = useGecikmeli(taslak.icerik, 300);
  const aksiyonlar = useMemo(
    () =>
      aksiyonSatirlari(icerikGecikmeli, { kisiler: d.kisiler, projeler: d.projeler }).filter(
        (a) => a.metin
      ),
    [icerikGecikmeli, d.kisiler, d.projeler]
  );

  // Ayni nottan daha once uretilmis gorevler tekrar uretilmesin.
  const uretilmisBasliklar = useMemo(
    () => new Set(d.gorevler.filter((g) => g.notId === not.id).map((g) => g.baslik)),
    [d.gorevler, not.id]
  );

  async function aksiyonaCevir(aksiyon) {
    const sonuc = await ekle('gorevler', {
      baslik: aksiyon.metin,
      notId: not.id,
      // Satirda #Proje yazildiysa o kazanir, yoksa notun projesi.
      projeId: aksiyon.projeId || taslak.projeId || null,
      atananKisiId: aksiyon.kisiId || null,
      oncelik: aksiyon.oncelik || 'orta',
      sonTarih: aksiyon.sonTarih || null,
      durum: aksiyon.tamamlandi ? 'bitti' : 'yapilacak',
    });
    if (sonuc) uyar(`"${sonuc.kod}" görevi oluşturuldu.`, 'bilgi');
  }

  const cevrilebilir = aksiyonlar.filter((a) => !uretilmisBasliklar.has(a.metin));

  return html`
    <div class="editor">
      ${kurtarilan
        ? html`
            <${Serit}
              tip="uyari"
              eylemler=${html`
                <button
                  class="dugme dugme--ana dugme--kucuk"
                  onClick=${() => {
                    const yeni = { ...taslak, ...kurtarilan };
                    taslakAyarla(yeni);
                    kurtarilanAyarla(null);
                    gonder(not.id, kaydedilecekAlanlar(yeni));
                    kayitDurumuAyarla('kaydedildi');
                  }}
                >
                  ${M.notlar.taslagiGeriYukle}
                </button>
                <button
                  class="dugme dugme--kucuk"
                  onClick=${() => {
                    taslakSil(not.id);
                    kurtarilanAyarla(null);
                  }}
                >
                  ${M.notlar.taslagiYoksay}
                </button>
              `}
            >
              ${M.notlar.taslakBulundu}
            <//>
          `
        : null}

      <div class="editor__basi">
        <input
          class="girdi editor__baslik"
          placeholder="Not başlığı"
          value=${taslak.baslik}
          onInput=${(e) => degistir({ baslik: e.target.value })}
        />
        <span class="soluk minik editor__durum">
          ${kayitDurumu === 'bekliyor' ? '…' : kayitDurumu === 'kaydedildi' ? M.ortak.kaydedildi : ''}
        </span>
        <!-- pinli ve arsiv alanlari semada ve siralamada vardi ama onlari
             degistirecek hicbir dugme yoktu: girilemeyen bir duruma gore
             filtreleniyordu. -->
        <button
          class=${'dugme dugme--kucuk' + (not.pinli ? ' dugme--ana' : '')}
          title=${not.pinli ? M.notlar.pindenCikarIpucu : M.notlar.pinleIpucu}
          onClick=${() => guncelle('notlar', not.id, { pinli: !not.pinli })}
        >
          ${not.pinli ? '📌 ' + M.notlar.pinli : '📌 ' + M.notlar.pinle}
        </button>
        <button
          class="dugme dugme--kucuk"
          title=${M.notlar.arsivIpucu}
          onClick=${() => guncelle('notlar', not.id, { arsiv: !not.arsiv })}
        >
          ${not.arsiv ? M.notlar.arsivdenCikar : M.notlar.arsivle}
        </button>
        <button
          class="dugme dugme--tehlike dugme--kucuk"
          onClick=${async () => {
            if (!confirm(`"${not.baslik || 'Başlıksız not'}" silinecek. Bu işlem geri alınamaz.`)) return;
            // Bekleyen kaydi iptal et: 800 ms'lik zamanlayici silinen notu
            // yeniden yazmaya calisirdi.
            bekleyen.current = null;
            clearTimeout(zamanlayici.current);
            if (await sil('notlar', not.id)) {
              // Taslak anahtari silinmezse localStorage'da sonsuza kadar kalir.
              // Notun kendisi gittigi icin bir daha hicbir zaman okunmaz ama
              // kotayi doldurur -- taslak yazmasindaki "kota doldu" dalinin
              // besledigi sizinti tam olarak buydu.
              taslakSil(not.id);
            }
          }}
        >
          ${M.ortak.sil}
        </button>
      </div>

      <div class="editor__ustBilgi">
        <${Secim}
          deger=${taslak.projeId}
          degisti=${(v) => degistir({ projeId: v })}
          bosEtiket=${M.gorev.projesiz}
          secenekler=${aktifProjeler().map((p) => ({ deger: p.id, ad: p.ad }))}
        />
        <${EtiketGirdisi}
          etiketler=${taslak.etiketler}
          degisti=${(etiketler) => degistir({ etiketler })}
        />
        <span class="soluk minik">${damgaBicimle(taslak.guncelleme)}</span>
      </div>

      <div class="editor__sekmeler">
        <button
          class=${'sekme' + (!onizleme ? ' sekme--aktif' : '')}
          onClick=${() => onizlemeAyarla(false)}
        >
          ${M.notlar.yaz}
        </button>
        <button
          class=${'sekme' + (onizleme ? ' sekme--aktif' : '')}
          onClick=${() => onizlemeAyarla(true)}
        >
          ${M.notlar.onizle}
        </button>
      </div>

      ${onizleme
        ? html`<div class="alan editor__metin editor__onizleme">
            ${taslak.icerik.trim()
              ? html`<${Markdown} metin=${taslak.icerik} />`
              : html`<span class="soluk">${M.notlar.bosOnizleme}</span>`}
          </div>`
        : html`<textarea
            class="alan editor__metin"
            placeholder="Notunu buraya yaz. Aksiyon için: - [ ] iş @Kişi #Proje %yuksek 15.08"
            value=${taslak.icerik}
            onInput=${(e) => degistir({ icerik: e.target.value })}
          ></textarea>`}

      <div class="editor__linkler">
        <span class="soluk minik">${M.gorev.linkler}</span>
        ${(taslak.linkler || []).map(
          (l, i) => html`
            <div class="link-liste__satir" key=${i}>
              <input
                class="girdi"
                placeholder="Etiket"
                value=${l.etiket || ''}
                onInput=${(e) => {
                  const kopya = [...taslak.linkler];
                  kopya[i] = { ...kopya[i], etiket: e.target.value };
                  degistir({ linkler: kopya });
                }}
              />
              <input
                class="girdi"
                placeholder="https://…"
                value=${l.url || ''}
                onInput=${(e) => {
                  const kopya = [...taslak.linkler];
                  kopya[i] = { ...kopya[i], url: e.target.value };
                  degistir({ linkler: kopya });
                }}
              />
              <!-- Baglantiyi kaydedip sonra metin kutusundan kopyalamak
                   gerekiyordu; Gorevler tablosundaki gibi acilabilir olsun. -->
              ${guvenliUrl(l.url)
                ? html`<a
                    class="dugme dugme--kucuk"
                    href=${guvenliUrl(l.url)}
                    target="_blank"
                    rel="noreferrer"
                    title=${l.url}
                    >Aç ↗</a
                  >`
                : null}
              <button
                class="dugme dugme--sade dugme--kucuk"
                title=${M.ortak.sil}
                onClick=${() => degistir({ linkler: taslak.linkler.filter((_, j) => j !== i) })}
              >
                ✕
              </button>
            </div>
          `
        )}
        <button
          class="dugme dugme--kucuk"
          onClick=${() => degistir({ linkler: [...(taslak.linkler || []), { etiket: '', url: '' }] })}
        >
          + Bağlantı ekle
        </button>
      </div>

      ${aksiyonlar.length
        ? html`
            <div class="aksiyon-kutusu">
              <div class="bolum__basi">
                <h2>Bu nottaki aksiyonlar</h2>
                <span class="bolum__sayi">${aksiyonlar.length}</span>
                ${cevrilebilir.length > 1
                  ? html`<button
                      class="dugme dugme--kucuk"
                      style="margin-left:auto"
                      onClick=${() => cevrilebilir.forEach(aksiyonaCevir)}
                    >
                      Tümünü göreve çevir (${cevrilebilir.length})
                    </button>`
                  : null}
              </div>
              ${aksiyonlar.map((a) => {
                const uretilmis = uretilmisBasliklar.has(a.metin);
                return html`
                  <div class="aksiyon-satir" key=${a.satirNo}>
                    <span class=${a.tamamlandi ? 'ustu-cizili' : ''}>${a.metin}</span>
                    ${a.kisiAdi
                      ? html`<span class=${'rozet ' + (a.kisiId ? 'rozet--gri' : 'rozet--sari')}
                          >@${a.kisiAdi}${a.kisiId ? '' : ' (kişi yok)'}</span
                        >`
                      : null}
                    ${a.oncelik ? html`<span class="rozet rozet--gri">${M.oncelik[a.oncelik]}</span>` : null}
                    ${a.sonTarih ? html`<span class="rozet rozet--gri">${a.sonTarih}</span>` : null}
                    ${uretilmis
                      ? html`<span class="rozet rozet--yesil" style="margin-left:auto">✓ görev var</span>`
                      : html`<button
                          class="dugme dugme--kucuk"
                          style="margin-left:auto"
                          onClick=${() => aksiyonaCevir(a)}
                        >
                          Göreve çevir
                        </button>`}
                  </div>
                `;
              })}
            </div>
          `
        : null}
    </div>
  `;
}

export function Notlar() {
  const d = useDurum();
  const [arama, aramaAyarla] = useState('');
  const [projeFiltre, projeFiltreAyarla] = useState(null);
  const [etiketFiltre, etiketFiltreAyarla] = useState(null);
  // "#/notlar?not=abc" -- Gorevler tablosundaki "nottan geldi" rozeti buraya
  // boyle geliyor. Panodaki "?proje=" ile ayni desen.
  const [secilenId, secilenIdAyarla] = useState(hashtenNot);
  const [arsiviGoster, arsiviGosterAyarla] = useState(false);

  const etiketler = useMemo(() => {
    const kume = new Set();
    for (const n of d.notlar) for (const e of n.etiketler || []) kume.add(e);
    return [...kume].sort((a, b) => a.localeCompare(b, 'tr'));
  }, [d.notlar]);

  // Her tus vurusu TUM notlarin tam icerigini tariyordu. Not icerikleri gorev
  // basliklarindan kat kat uzun, yani gecikme asil burada gerekiyordu --
  // Gorevler ekraninda olculup eklenmisti, buraya uygulanmamisti.
  const aramaGecikmeli = useGecikmeli(arama.trim().toLocaleLowerCase('tr'), 200);

  const liste = useMemo(() => {
    return d.notlar
      .filter((n) => {
        if (!arsiviGoster && n.arsiv) return false;
        if (projeFiltre && n.projeId !== projeFiltre) return false;
        if (etiketFiltre && !(n.etiketler || []).includes(etiketFiltre)) return false;
        if (aramaGecikmeli) {
          // Etiketler de havuzda: etiketlediginde onunla aramak dogal beklenti.
          const havuz = `${n.baslik} ${n.icerik} ${(n.etiketler || []).join(' ')}`;
          if (!havuz.toLocaleLowerCase('tr').includes(aramaGecikmeli)) return false;
        }
        return true;
      })
      .sort(
        (a, b) => Number(b.pinli) - Number(a.pinli) || b.guncelleme.localeCompare(a.guncelleme)
      );
  }, [d.notlar, aramaGecikmeli, projeFiltre, etiketFiltre, arsiviGoster]);

  /**
   * Secili not, FILTREYE UYMASA BILE secili kalir.
   *
   * Eskiden `liste.find(...) || liste[0]` idi: bir notu duzenlerken aramaya
   * harf yazdiginda not listeden duserse editor sessizce BASKA bir notu
   * aciyordu. Metin kayboluyor degildi (unmount'ta bosaltiliyor) ama farkinda
   * olmadan baska bir notun icinde yazmaya devam ediyordun. Ayni sey acik notu
   * arsivlerken de oluyordu -- ustelik geri alma dugmesi de ekrandan gidiyordu.
   */
  const secilen = d.notlar.find((n) => n.id === secilenId) || liste[0] || null;
  const secilenSuzuldu = !!secilen && !liste.some((n) => n.id === secilen.id);

  // Kendiliginden secilen notu (ilk acilis, secili not silinmis) KIMLIGIYLE
  // sabitliyoruz. Aksi halde `secilenId` null kalir, secim her cizimde yeniden
  // `liste[0]`dan turetilir ve yukaridaki yapiskanlik hicbir ise yaramaz --
  // arama yazinca editor yine baska nota atlar.
  useEffect(() => {
    if (secilen && secilen.id !== secilenId) secilenIdAyarla(secilen.id);
  }, [secilen?.id]);

  async function yeniNot(tur) {
    const sonuc = await ekle('notlar', {
      baslik: tur === 'toplanti' ? `Toplantı — ${bugunGunu()}` : 'Yeni not',
      icerik: tur === 'toplanti' ? toplantiSablonu() : '',
      tur,
      projeId: projeFiltre || null,
      toplanti: tur === 'toplanti' ? { tarih: bugunGunu(), katilimcilar: [] } : null,
    });
    if (sonuc) secilenIdAyarla(sonuc.id);
  }

  return html`
    <div class="sayfa-basi">
      <div class="sayfa-basi__sol">
        <h1>${M.menu.notlar}</h1>
        <span class="soluk">${liste.length} not</span>
      </div>
      <div class="arac-cubugu">
        <button class="dugme" onClick=${() => yeniNot('not')}>+ Not</button>
        <button class="dugme dugme--ana" onClick=${() => yeniNot('toplanti')}>
          + Toplantı notu
        </button>
      </div>
    </div>

    <div class="notlar">
      <aside class="notlar__kenar">
        <input
          class="girdi"
          placeholder=${M.ortak.ara}
          value=${arama}
          onInput=${(e) => aramaAyarla(e.target.value)}
        />
        <${Secim}
          deger=${projeFiltre}
          degisti=${projeFiltreAyarla}
          bosEtiket=${'Proje: ' + M.ortak.tumu}
          secenekler=${aktifProjeler().map((p) => ({ deger: p.id, ad: p.ad }))}
        />
        ${etiketler.length
          ? html`
              <div class="etiket-bulutu">
                ${etiketler.map(
                  (e) => html`
                    <button
                      key=${e}
                      class=${'rozet ' + (etiketFiltre === e ? '' : 'rozet--gri')}
                      onClick=${() => etiketFiltreAyarla(etiketFiltre === e ? null : e)}
                    >
                      ${e}
                    </button>
                  `
                )}
              </div>
            `
          : null}
        <label class="onay">
          <input
            type="checkbox"
            checked=${arsiviGoster}
            onChange=${(e) => arsiviGosterAyarla(e.target.checked)}
          />
          Arşivi de göster
        </label>
      </aside>

      <div class="notlar__liste kart">
        ${liste.length === 0
          ? html`<${BosDurum}
              mesaj=${d.notlar.length === 0
                ? 'Henüz not yok. Yukarıdaki “+ Not” ile başlayabilirsin.'
                : 'Bu filtrelere uyan not yok.'}
            />`
          : liste.map((n) => {
              const proje = d.projeler.find((p) => p.id === n.projeId);
              return html`
                <button
                  key=${n.id}
                  class=${'not-satir' + (secilen?.id === n.id ? ' not-satir--aktif' : '')}
                  onClick=${() => secilenIdAyarla(n.id)}
                >
                  <span class="not-satir__baslik">
                    ${n.pinli ? '📌 ' : ''}${n.tur === 'toplanti' ? '🗓 ' : ''}${n.baslik ||
                    '(başlıksız)'}
                  </span>
                  <!-- Satirda yalnizca baslik + tarih vardi; 300 notta goz
                       taramasi imkansizdi. Proje ve etiket sayisi eklendi. -->
                  <span class="not-satir__alt soluk minik">
                    ${proje
                      ? html`<span class="proje-etiket"
                          ><span class="nokta" style=${{ background: proje.renk }}></span>${proje.ad}</span
                        >`
                      : null}
                    ${(n.etiketler || []).length
                      ? html`<span class="rozet rozet--gri">🏷 ${n.etiketler.length}</span>`
                      : null}
                    <span>${n.arsiv ? '🗄 · ' : ''}${damgaBicimle(n.guncelleme)}</span>
                  </span>
                </button>
              `;
            })}
      </div>

      <div class="notlar__editor kart">
        ${secilen
          ? html`
              ${secilenSuzuldu
                ? html`<${Serit}
                    tip="bilgi"
                    eylemler=${html`<button
                      class="dugme dugme--kucuk"
                      onClick=${() => {
                        aramaAyarla('');
                        projeFiltreAyarla(null);
                        etiketFiltreAyarla(null);
                        arsiviGosterAyarla(true);
                      }}
                    >
                      ${M.notlar.filtreleriTemizle}
                    </button>`}
                  >
                    ${M.notlar.suzulenNot}
                  <//>`
                : null}
              <${Editor} key=${secilen.id} not=${secilen} />
            `
          : html`<${BosDurum} mesaj="Soldan bir not seç ya da yeni not oluştur." />`}
      </div>
    </div>
  `;
}
