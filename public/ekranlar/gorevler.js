import { useState, useMemo, useRef, useEffect } from 'preact/hooks';
import { html } from '../html.js';
import { M } from '../metinler.js';
import { useDurum, durum, guncelle, eylem } from '../durum.js';
import {
  bicimle, gunKismi, gunuDegistir, kova, yakinlik, gunFarki, bugun as bugunGunu,
} from '../tarih.js';
import { Markdown } from '../bilesenler/markdown.js';
import {
  BosDurum, Secim, CipGrubu, ONCELIK_RENK, oncelikSinifi, guvenliUrl,
} from '../bilesenler/ogeler.js';
import {
  BeklemeRozeti, IlerlemeRozeti, beklemeAktif, hatirlatmaGeldiMi,
} from '../bilesenler/gorevRozet.js';
import { GorevDuzenle } from '../bilesenler/gorevDuzenle.js';
import { useBlokajSorusu, blokajRiskiEkle } from '../bilesenler/blokajModali.js';
import { useGecikmeli } from '../kancalar.js';
import { TopluCubuk } from '../bilesenler/topluCubuk.js';

const DURUMLAR = ['backlog', 'yapilacak', 'devam', 'blokajda', 'bitti'];
const ONCELIKLER = ['yuksek', 'orta', 'dusuk'];
const ONCELIK_SIRASI = { yuksek: 0, orta: 1, dusuk: 2 };
const DURUM_SIRASI = { blokajda: 0, devam: 1, yapilacak: 2, backlog: 3, bitti: 4 };

const SUTUNLAR = [
  { anahtar: 'kod', ad: 'Kod', genislik: '92px' },
  { anahtar: 'baslik', ad: 'Başlık' },
  { anahtar: 'durum', ad: M.gorev.durumAlan, genislik: '132px' },
  // Kisi kaydi yoksa bu sutun her satirda "Atanmamis" yazan, hicbir sey
  // secilemeyen 150 piksel demek. Tek kisilik kullanimda tam olarak boyle
  // oluyor; ilk kisi eklendigi anda kendiliginden geri geliyor.
  { anahtar: 'atananKisiId', ad: M.gorev.atanan, genislik: '150px', kisiGerekir: true },
  { anahtar: 'sonTarih', ad: M.gorev.sonTarih, genislik: '150px' },
  // Satir ici acilir menu sigsin diye rozet donemindeki 92px'ten genis.
  { anahtar: 'oncelik', ad: M.gorev.oncelikAlan, genislik: '118px' },
];

// "Bitti" filtre cipleri arasinda YOK: bitmis isler tablonun altindaki kendi
// bolumunde duruyor, tabloda hic gorunmuyorlar. Cip birakilsaydi tiklayinca
// bos tablo verirdi.
const FILTRE_DURUMLARI = DURUMLAR.filter((s) => s !== 'bitti');

/** Blokaj kac gundur acik? Panodaki kartla ayni hesap. */
function blokajGunu(gorev) {
  return gorev.blokaj?.baslangic ? gunFarki(gorev.blokaj.baslangic, bugunGunu()) : 0;
}

/**
 * Bir gorev su anki durumunda kac gundur duruyor?
 *
 * Yalnizca "aktif" durumlarda anlamli:
 *  - backlog  : orada beklemek zaten isi, yas bir sey anlatmiyor
 *  - bitti    : kapanmis, ilgisiz
 *  - blokajda : kendi sayaci var (blokaj.baslangic), tekrarlamayalim
 */
const YAS_ESIKLERI = {
  // "Devam"da olan bir is kimildiyor olmali; bir is haftasi sinirimiz.
  devam: 5,
  // "Yapilacak" soz verilmis ama baslanmamis is; iki hafta sonra soru isareti.
  yapilacak: 14,
};

function durumYasi(gorev) {
  if (!gorev.durumDegisim) return 0;
  return gunFarki(gorev.durumDegisim.slice(0, 10), bugunGunu()) ?? 0;
}

/** Gorev "takilmis" sayilir mi? Cip filtresi ve satirdaki rozet bunu kullaniyor. */
function takildiMi(gorev) {
  const esik = YAS_ESIKLERI[gorev.durum];
  return esik !== undefined && durumYasi(gorev) >= esik;
}

/**
 * Gorevin Jira adresi. Anahtar CSV ile geliyor ama temel adres hicbir yerde
 * saklanmiyor; projenin epic baglantisindan cikariyoruz.
 * ".../browse/PAY-100" -> ".../browse/" + gorevin anahtari
 */
function jiraAdresi(gorev, proje) {
  const epikUrl = proje?.jiraEpik?.url;
  if (!gorev.jiraAnahtari || !epikUrl) return null;
  const eslesme = epikUrl.match(/^(https?:\/\/[^\s]*\/browse\/)/);
  return eslesme ? eslesme[1] + gorev.jiraAnahtari : null;
}

function siralamaDegeri(gorev, alan, kisiAdlari) {
  if (alan === 'durum') return DURUM_SIRASI[gorev.durum] ?? 9;
  if (alan === 'oncelik') return ONCELIK_SIRASI[gorev.oncelik] ?? 9;
  if (alan === 'atananKisiId') return (kisiAdlari[gorev.atananKisiId] || 'zzz').toLocaleLowerCase('tr');
  if (alan === 'sonTarih') return gorev.sonTarih || '9999-12-31'; // tarihsizler sona
  if (alan === 'kod') {
    // ODM-10, ODM-2 dogru siralansin diye sayi kismini ayirip dolduruyoruz.
    const [onEk, no] = String(gorev.kod || '').split('-');
    return `${onEk}-${String(no || '').padStart(6, '0')}`;
  }
  return String(gorev[alan] || '').toLocaleLowerCase('tr');
}

export function Gorevler() {
  const d = useDurum();
  const [arama, aramaAyarla] = useState('');
  // Girdi anlik, suzme 200 ms sonra: her tus vurusu 500 satiri yeniden
  // suzup siraliyordu (olculen 40 ms).
  const aramaGecikmeli = useGecikmeli(arama.trim().toLocaleLowerCase('tr'), 200);
  const [projeId, projeIdAyarla] = useState(null);
  const [kisiId, kisiIdAyarla] = useState(null);
  const [durumFiltre, durumFiltreAyarla] = useState(null);
  const [oncelikFiltre, oncelikFiltreAyarla] = useState(null);
  // Bitmis isler icin ayri bir onay kutusu YOK: kendi bolumleri var. Iki ayri
  // yuzey ayni kaydi gosterseydi biri digerinden ayrisirdi.
  const [bitenlerAcik, bitenlerAcikAyarla] = useState(true);
  const [hepsiniGoster, hepsiniGosterAyarla] = useState(false);
  const [arsiv, arsivAyarla] = useState(false);
  const [takilan, takilanAyarla] = useState(false);
  const [bekleyen, bekleyenAyarla] = useState(false);
  const [siralama, siralamaAyarla] = useState({ alan: 'sonTarih', yon: 1 });
  const [duzenlenen, duzenlenenAyarla] = useState(null);
  const [secili, seciliAyarla] = useState(() => new Set());
  // Aciklamasi acilmis satirlar. Aciklama daha once HIC gorunmuyordu:
  // aranabiliyordu ama okumak icin modali acip kapatmak gerekiyordu ve hangi
  // satirda aciklama oldugu belli olmadigi icin tarama kor tiklama demekti.
  const [acik, acikAyarla] = useState(() => new Set());
  // Kontrol listesi acilmis satirlar. Aciklamadan AYRI bir kume: ikisi ayni
  // anda acik olabilmeli, biri acilinca digeri kapanmamali.
  const [listeAcik, listeAcikAyarla] = useState(() => new Set());
  const sonTiklanan = useRef(null); // shift+tik araligi icin
  const sarmalRef = useRef(null);
  const blokajSorusu = useBlokajSorusu();

  /**
   * Tablonun yuksekligini pencereye gore olcer.
   *
   * Yapiskan baslik icin `.tablo-sarmal`in dikey kaydirma kutusu olmasi, yani
   * bir max-height'i olmasi gerekiyor. Sabit bir sayi yazilamaz: ustteki filtre
   * blogu proje sayisina gore satir kaydiriyor (cip gruplari sariyor), sabit
   * deger senkrondan cikar. Efekt hic calismazsa CSS'teki 60dvh'ye dusuyor.
   */
  useEffect(() => {
    const olc = () => {
      const kutu = sarmalRef.current;
      if (!kutu) return;
      const ust = kutu.getBoundingClientRect().top;
      kutu.style.setProperty('--tablo-yukseklik', `${Math.max(240, innerHeight - ust - 28)}px`);
    };
    olc();
    const gozlemci = new ResizeObserver(olc);
    if (sarmalRef.current?.parentElement) gozlemci.observe(sarmalRef.current.parentElement);
    addEventListener('resize', olc);
    return () => {
      gozlemci.disconnect();
      removeEventListener('resize', olc);
    };
  });

  const kisiAdlari = useMemo(
    () => Object.fromEntries(d.kisiler.map((k) => [k.id, k.ad])),
    [d.kisiler]
  );

  /**
   * Bu ekranda gecen projeler: aktif olanlar + arsivlenmis ama uzerinde hala
   * gorev bulunanlar.
   *
   * Hem satir ici proje secimi hem ustteki filtre cipleri AYNI listeyi
   * kullaniyor. Ayri listeler oldugunda arsivlenmis bir projenin gorevleri
   * tabloda duruyor ama onlari suzecek cip bulunmuyordu -- filtrelenemeyen
   * satirlar.
   */
  const ekranProjeleri = useMemo(
    () =>
      d.projeler
        .filter((p) => !p.arsiv || d.gorevler.some((g) => g.projeId === p.id))
        .sort((a, b) => a.sira - b.sira || a.ad.localeCompare(b.ad, 'tr')),
    [d.projeler, d.gorevler]
  );

  const projeSecenekleri = useMemo(
    () => ekranProjeleri.map((p) => ({ deger: p.id, ad: p.arsiv ? `${p.ad} (arşiv)` : p.ad })),
    [ekranProjeleri]
  );

  /**
   * Duruma BAKMAYAN suzgecler. Hem tablo hem alttaki "Bitti" bolumu bunu
   * kullaniyor: ayri yazilsalardi "newsletter" aramasi bitmis bir gorevi
   * sessizce kaybederdi -- arama sonucu ekranda hicbir yerde gorunmezdi.
   */
  const ortakUygun = (g) => {
    if (!arsiv && g.arsiv) return false;
    if (oncelikFiltre && g.oncelik !== oncelikFiltre) return false;
    if (projeId && g.projeId !== projeId) return false;
    if (kisiId && g.atananKisiId !== kisiId) return false;
    if (takilan && !takildiMi(g)) return false;
    if (bekleyen && !beklemeAktif(g)) return false;
    if (aramaGecikmeli) {
      const havuz = `${g.kod} ${g.baslik} ${g.aciklama} ${g.jiraAnahtari || ''}`.toLocaleLowerCase('tr');
      if (!havuz.includes(aramaGecikmeli)) return false;
    }
    return true;
  };

  const uygunMu = (g) => {
    // Bitmis is tabloda HIC gorunmuyor; yeri alttaki bolum.
    if (g.durum === 'bitti') return false;
    if (durumFiltre && g.durum !== durumFiltre) return false;
    return ortakUygun(g);
  };

  // Sira "cagi": yalnizca siralama ayarlari ve filtreler degisince ilerler.
  const siraCagi = [
    siralama.alan, siralama.yon, aramaGecikmeli, projeId, kisiId,
    durumFiltre, oncelikFiltre, arsiv, takilan, bekleyen,
  ].join('|');

  /**
   * Cagin dondurdugu sira: id -> yer.
   *
   * `d.gorevler` BILEREK bagimlilik degil. Her iyimser guncelleme diziyi
   * degistirdigi icin, bagimli olsaydi liste her duzenlemede yeniden
   * siralanirdi ve siralama anahtari duzenlenen alansa satir imlecin altindan
   * kayardi. Kayit degil YER donduruluyor; boylece odakta tazeleme koleksiyonu
   * tumden degistirdiginde de sira hayatta kaliyor.
   */
  const siraYerleri = useMemo(() => {
    const uygun = durum.gorevler.filter(uygunMu);
    uygun.sort((a, b) => {
      const av = siralamaDegeri(a, siralama.alan, kisiAdlari);
      const bv = siralamaDegeri(b, siralama.alan, kisiAdlari);
      if (av < bv) return -siralama.yon;
      if (av > bv) return siralama.yon;
      // Ikincil anahtar. Olmadiginda "Oncelik"e gore siralayinca "Yuksek"
      // blogunun ici eklenme sirasinda kaliyordu, yani rastgele gorunuyordu --
      // oysa oradaki ikinci soru her zaman "hangisi daha acil".
      return (
        (a.sonTarih || '9999-12-31').localeCompare(b.sonTarih || '9999-12-31') ||
        String(a.kod).localeCompare(String(b.kod), 'tr')
      );
    });
    return new Map(uygun.map((g, i) => [g.id, i]));
  }, [siraCagi, kisiAdlari]);

  // Suzme CANLI (yeni gorev hemen gorunsun), sira caga bagli. Cagdan sonra
  // eklenen kayit sona duser; kullanici baslige tiklayinca yerine oturur.
  const satirlar = useMemo(
    () =>
      d.gorevler
        .filter(uygunMu)
        .sort((a, b) => (siraYerleri.get(a.id) ?? Infinity) - (siraYerleri.get(b.id) ?? Infinity)),
    [d.gorevler, siraYerleri, siraCagi]
  );

  // Cip uzerindeki sayilar: diger filtrelerden bagimsiz, "acik is" sayisi.
  // Filtreye tiklamadan once nerede is oldugunu gormeyi sagliyor.
  const sayimlar = useMemo(() => {
    // Yerel adlar modul seviyesindeki `durum` deposunu golgelemeyecek sekilde.
    const projeSayilari = {};
    const durumSayilari = {};
    const oncelikSayilari = {};
    let takilanSayisi = 0;
    let bekleyenSayisi = 0;
    let hatirlatmaSayisi = 0;
    for (const g of d.gorevler) {
      if (g.arsiv && !arsiv) continue;
      durumSayilari[g.durum] = (durumSayilari[g.durum] || 0) + 1;
      if (takildiMi(g)) takilanSayisi++;
      if (beklemeAktif(g)) {
        bekleyenSayisi++;
        if (hatirlatmaGeldiMi(g)) hatirlatmaSayisi++;
      }
      if (g.durum === 'bitti') continue;
      if (g.projeId) projeSayilari[g.projeId] = (projeSayilari[g.projeId] || 0) + 1;
      // Oncelik sayimi bilerek "bitti"den sonra: kac YUKSEK oncelikli isin
      // acik oldugu soruluyor, kac tanesinin bir zamanlar yuksek oldugu degil.
      oncelikSayilari[g.oncelik] = (oncelikSayilari[g.oncelik] || 0) + 1;
    }
    return {
      proje: projeSayilari,
      durum: durumSayilari,
      oncelik: oncelikSayilari,
      takilan: takilanSayisi,
      bekleyen: bekleyenSayisi,
      hatirlatma: hatirlatmaSayisi,
    };
  }, [d.gorevler, arsiv]);

  /**
   * Tablonun altindaki "Bitti" bolumu.
   *
   * Tablodakiyle AYNI suzgeclerden geciyor (`ortakUygun`): aksi halde bitmis
   * bir gorevi arayan kullanici hicbir sonuc goremezdi. En son tamamlanan
   * basta -- geri almak istedigin sey neredeyse her zaman en son yaptigindir.
   */
  const bitenSatirlar = useMemo(
    () =>
      d.gorevler
        .filter((g) => g.durum === 'bitti' && ortakUygun(g))
        .sort((a, b) =>
          String(b.sonTamamlanma || b.bitis || '').localeCompare(
            String(a.sonTamamlanma || a.bitis || '')
          )
        ),
    [d.gorevler, siraCagi]
  );

  // Uzun listede bolum sayfayi bogmasin; "hepsini goster" ile aciliyor.
  const BITEN_SINIRI = 25;
  const gosterilenBitenler = hepsiniGoster
    ? bitenSatirlar
    : bitenSatirlar.slice(0, BITEN_SINIRI);

  /**
   * Gorunen sutunlar.
   *
   * Hic kisi kaydi yoksa "Atanan" sutunu her satirda "Atanmamis" yazan, hicbir
   * sey secilemeyen 150 piksel oluyor -- tek kisilik kullanimda tam olarak
   * boyle. Ilk kisi eklendigi anda sutun kendiliginden geri geliyor; ozellik
   * silinmis degil, yalnizca anlamsizken gizli.
   */
  const sutunlar = useMemo(
    () => SUTUNLAR.filter((s) => !s.kisiGerekir || d.kisiler.length > 0),
    [d.kisiler.length]
  );

  /**
   * Tablodan durum degistirme.
   *
   * Iki yol ozel:
   *  - "Blokajda": sebebi panodaki suruklemeyle AYNI sekilde soruyoruz;
   *    eskiden bu yoldan sebepsiz blokaj uretiliyordu.
   *  - "Bitti": duz PATCH yerine `tamamla` eylemi. PATCH tekrarlayan gorevi
   *    KALICI olarak kapatiyordu, oysa Bugun ekranindaki tamamla dugmesi onu
   *    bir sonraki tarihine oteliyor. Ayni niyet, iki farkli sonuc -- ve
   *    yikici olani sessizdi.
   */
  function durumDegistir(gorev, yeniDurum) {
    if (yeniDurum === 'bitti' && gorev.durum !== 'bitti') {
      tamamla(gorev);
      return;
    }
    if (yeniDurum === 'blokajda' && gorev.durum !== 'blokajda') {
      blokajSorusu.sor(gorev, (blokaj, riskeEkle) => {
        guncelle('gorevler', gorev.id, { durum: yeniDurum, blokaj });
        if (riskeEkle) blokajRiskiEkle(gorev, blokaj);
      });
      return;
    }
    guncelle('gorevler', gorev.id, { durum: yeniDurum });
  }

  const tamamla = (gorev) => eylem('gorevler', gorev.id, 'tamamla');

  /**
   * Secim TURETILIYOR, senkronlanmiyor: uygulanacak kume her zaman su anda
   * GORUNEN satirlarla kesisim. Boylece filtre degisince islem kendiliginden
   * daraliyor; seciimi budayan bir useEffect'e ve "gormedigim satiri toplu
   * duzenledim" penceresine gerek kalmiyor.
   */
  const seciliGorunur = satirlar.filter((g) => secili.has(g.id));
  const hepsiSecili = satirlar.length > 0 && seciliGorunur.length === satirlar.length;

  function secimiDegistir(gorev, dizin, shiftBasili) {
    seciliAyarla((onceki) => {
      const yeni = new Set(onceki);
      const ekleniyor = !yeni.has(gorev.id);

      // Shift+tik: son tiklanandan buraya kadarki gorunur satirlarin tamami.
      if (shiftBasili && sonTiklanan.current !== null) {
        const [bas, bit] = [sonTiklanan.current, dizin].sort((a, b) => a - b);
        for (let i = bas; i <= bit; i++) {
          if (ekleniyor) yeni.add(satirlar[i].id);
          else yeni.delete(satirlar[i].id);
        }
      } else if (ekleniyor) {
        yeni.add(gorev.id);
      } else {
        yeni.delete(gorev.id);
      }

      sonTiklanan.current = dizin;
      return yeni;
    });
  }

  /** Set icinde ac/kapa -- aciklama ve kontrol listesi ayni deseni kullaniyor. */
  const acKapa = (ayarla) => (id) =>
    ayarla((onceki) => {
      const yeni = new Set(onceki);
      if (!yeni.delete(id)) yeni.add(id);
      return yeni;
    });

  const aciklamaAcKapa = acKapa(acikAyarla);
  const listeAcKapa = acKapa(listeAcikAyarla);

  /**
   * Kontrol listesi maddesini tablodan isaretler.
   *
   * Tum diziyi geri gonderiyoruz: sunucuda madde bazli bir uc nokta yok ve
   * olsaydi da tek maddelik yazma ile tum listeyi kaydeden modal arasinda iki
   * ayri yol olurdu. Dizi kucuk (en fazla 100 madde), maliyeti onemsiz.
   */
  function maddeIsaretle(gorev, maddeId, bitti) {
    guncelle('gorevler', gorev.id, {
      altGorevler: (gorev.altGorevler || []).map((m) => (m.id === maddeId ? { ...m, bitti } : m)),
    });
  }

  function tumunuSec() {
    seciliAyarla(hepsiSecili ? new Set() : new Set(satirlar.map((g) => g.id)));
    sonTiklanan.current = null;
  }

  /**
   * Tamamlamayi geri sarar. Durum menusunden eski duruma donmek `bitis`i
   * temizler ama tamamlama oncesi SON TARIHI geri getirmez; tekrarlayan
   * gorevde otelenen tarih orada kaybolur. `geri-al` ikisini de geri alir.
   */
  const geriAl = (gorev) => eylem('gorevler', gorev.id, 'geri-al');

  function sutunaTikla(anahtar) {
    siralamaAyarla((s) => (s.alan === anahtar ? { alan: anahtar, yon: -s.yon } : { alan: anahtar, yon: 1 }));
  }

  // "Arsiv" de bir filtre: temizle dugmesi onu da sifirlamali, yoksa
  // "hicbir sey gozukmuyor ama filtre de yok" durumu cikiyor.
  const filtreVar = !!(
    arama || projeId || kisiId || durumFiltre || oncelikFiltre || arsiv || takilan || bekleyen
  );
  const hicGorevYok = d.gorevler.length === 0;

  function filtreleriTemizle() {
    aramaAyarla('');
    projeIdAyarla(null);
    kisiIdAyarla(null);
    durumFiltreAyarla(null);
    oncelikFiltreAyarla(null);
    arsivAyarla(false);
    takilanAyarla(false);
    bekleyenAyarla(false);
  }

  return html`
    <div class="sayfa-basi">
      <div class="sayfa-basi__sol">
        <h1>${M.menu.gorevler}</h1>
        <span class="soluk">${satirlar.length} görev listeleniyor</span>
      </div>
      <button class="dugme dugme--ana" onClick=${() => duzenlenenAyarla({})}>
        + ${M.gorev.yeni}
      </button>
    </div>

    <div class="filtreler">
      <div class="filtreler__satir">
        <input
          class="girdi girdi--dar"
          placeholder=${M.ortak.ara}
          value=${arama}
          onInput=${(e) => aramaAyarla(e.target.value)}
        />
        ${d.kisiler.length
          ? html`<${Secim}
              deger=${kisiId}
              degisti=${kisiIdAyarla}
              bosEtiket=${'Kişi: ' + M.ortak.tumu}
              secenekler=${d.kisiler.map((k) => ({ deger: k.id, ad: k.ad }))}
            />`
          : null}
        <label class="onay">
          <input type="checkbox" checked=${arsiv} onChange=${(e) => arsivAyarla(e.target.checked)} />
          Arşiv
        </label>
        <!-- Sayiyi tikladan ONCE gostermek onemli: sorun olup olmadigini
             filtreye girmeden anliyorsun. -->
        ${sayimlar.takilan
          ? html`<button
              class=${'cip cip--uyari' + (takilan ? ' cip--aktif' : '')}
              title=${M.gorev.takilanIpucu}
              onClick=${() => takilanAyarla(!takilan)}
            >
              ${M.gorev.takilan}
              <span class="cip__sayi">${sayimlar.takilan}</span>
            </button>`
          : null}
        <!-- Cip yalnizca hatirlatma vakti gelmisse uyari rengine geciyor.
             Bekliyor olmak tek basina sorun degil; VAKTI GELMIS bekleyis
             sorun. Her bekleyisi kirmiziya boyamak cipin anlamini oldururdu. -->
        ${sayimlar.bekleyen
          ? html`<button
              class=${'cip' +
              (sayimlar.hatirlatma ? ' cip--uyari' : '') +
              (bekleyen ? ' cip--aktif' : '')}
              title=${M.bekleme.filtreIpucu}
              onClick=${() => bekleyenAyarla(!bekleyen)}
            >
              ${M.bekleme.filtre}
              <span class="cip__sayi">${sayimlar.bekleyen}</span>
            </button>`
          : null}
        ${filtreVar
          ? html`<button class="dugme dugme--sade dugme--kucuk" onClick=${filtreleriTemizle}>
              Filtreleri temizle
            </button>`
          : null}
      </div>

      <${CipGrubu}
        deger=${projeId}
        degisti=${projeIdAyarla}
        bosEtiket=${M.ortak.tumu}
        secenekler=${ekranProjeleri.map((p) => ({
          deger: p.id,
          ad: p.arsiv ? `${p.ad} (arşiv)` : p.ad,
          renk: p.renk,
          sayi: sayimlar.proje[p.id] || 0,
        }))}
      />

      <div class="filtreler__satir">
        <${CipGrubu}
          deger=${durumFiltre}
          degisti=${durumFiltreAyarla}
          bosEtiket="Her durum"
          secenekler=${FILTRE_DURUMLARI.map((s) => ({
            deger: s,
            ad: M.durum[s],
            sayi: sayimlar.durum[s] || 0,
          }))}
        />
        <!-- Cipteki nokta ayni zamanda tablonun renk lejandi: hangi rengin
             hangi seviye oldugu ayri bir aciklama gerektirmesin. -->
        <${CipGrubu}
          deger=${oncelikFiltre}
          degisti=${oncelikFiltreAyarla}
          bosEtiket="Her öncelik"
          secenekler=${ONCELIKLER.map((o) => ({
            deger: o,
            ad: M.oncelik[o],
            renk: ONCELIK_RENK[o],
            sayi: sayimlar.oncelik[o] || 0,
          }))}
        />
      </div>
    </div>

    ${satirlar.length === 0
      ? html`<${BosDurum}
          mesaj=${hicGorevYok
            ? 'Henüz görev yok. Sağ üstten ekleyebilirsin.'
            : filtreVar
              ? 'Bu filtrelere uyan açık görev yok.'
              : 'Açık görevin yok. 👌'}
        />`
      : html`
          <div class="kart tablo-sarmal" ref=${sarmalRef}>
            <table class="tablo">
              <thead>
                <tr>
                  <th class="tablo__secim">
                    <input
                      type="checkbox"
                      checked=${hepsiSecili}
                      title=${M.toplu.tumunuSec}
                      onChange=${tumunuSec}
                    />
                  </th>
                  <th class="tablo__eylem" title=${M.gorev.tamamlaSutunu}></th>
                  ${sutunlar.map(
                    (s) => html`
                      <th
                        key=${s.anahtar}
                        style=${s.genislik ? { width: s.genislik } : null}
                        onClick=${() => sutunaTikla(s.anahtar)}
                        class=${'tablo__basi' + (s.anahtar === 'kod' ? ' tablo__donmus' : '')}
                      >
                        ${s.ad}
                        ${siralama.alan === s.anahtar
                          ? html`<span class="tablo__ok">${siralama.yon === 1 ? '▲' : '▼'}</span>`
                          : null}
                      </th>
                    `
                  )}
                </tr>
              </thead>
              <tbody>
                ${satirlar.map((g, dizin) => {
                  const proje = d.projeler.find((p) => p.id === g.projeId);
                  const isaretli = secili.has(g.id);
                  return html`
                    <tr
                      key=${g.id}
                      class=${(g.durum === 'bitti' ? 'tablo__satir--bitti' : '') +
                      (isaretli ? ' tablo__satir--secili' : '')}
                    >
                      <td class="tablo__secim">
                        <input
                          type="checkbox"
                          checked=${isaretli}
                          onClick=${(e) => secimiDegistir(g, dizin, e.shiftKey)}
                        />
                      </td>
                      <td class="tablo__eylem">
                        <!-- Tek tikla tamamlama. Tamamlandiktan sonra ayni
                             hucre "geri al"a donusuyor: menuden eski duruma
                             donmek otelenen tarihi geri getirmiyor, geri-al
                             getiriyor. -->
                        ${g.geriAlma
                          ? html`<button
                              class="dugme dugme--sade dugme--kucuk"
                              title=${M.bugun.geriAl}
                              onClick=${() => geriAl(g)}
                            >
                              ↺
                            </button>`
                          : g.durum === 'bitti'
                            ? html`<button
                                class="onay-daire onay-daire--dolu"
                                title=${M.gorev.yenidenAc}
                                onClick=${() => guncelle('gorevler', g.id, { durum: 'yapilacak' })}
                              ></button>`
                            : html`<button
                                class="onay-daire"
                                title=${M.bugun.tamamla}
                                onClick=${() => tamamla(g)}
                              ></button>`}
                      </td>
                      <td class="soluk minik tablo__donmus">${g.kod}</td>
                      <td>
                        <button class="baglanti-dugme" onClick=${() => duzenlenenAyarla(g)}>
                          ${g.baslik}
                        </button>
                        <div class="satir-alt">
                          ${projeSecenekleri.length
                            ? html`
                                <span class="proje-secim">
                                  <span
                                    class="nokta"
                                    style=${{ background: proje?.renk || 'var(--soluk)' }}
                                  ></span>
                                  <${Secim}
                                    deger=${g.projeId}
                                    degisti=${(v) => guncelle('gorevler', g.id, { projeId: v })}
                                    bosEtiket=${M.gorev.projesiz}
                                    baslik=${M.gorev.proje}
                                    secenekler=${projeSecenekleri}
                                  />
                                </span>
                              `
                            : null}
                          <!-- Arsivleme tek yonluydu: cikarma vardi, koyma
                               yoktu. Yalnizca bitmis gorevde anlamli. -->
                          ${g.arsiv
                            ? html`<button
                                class="rozet rozet--gri rozet--dugme"
                                title=${M.gorev.arsivdenCikarIpucu}
                                onClick=${() => guncelle('gorevler', g.id, { arsiv: false })}
                              >
                                🗄 ${M.gorev.arsivdenCikar}
                              </button>`
                            : g.durum === 'bitti'
                              ? html`<button
                                  class="rozet rozet--gri rozet--dugme"
                                  title=${M.gorev.arsivleIpucu}
                                  onClick=${() => guncelle('gorevler', g.id, { arsiv: true })}
                                >
                                  🗄 ${M.gorev.arsivle}
                                </button>`
                              : null}
                          <!-- Blokajin YASI da yaziyor. Panodaki kartta vardi,
                               tabloda yoktu: "bir haftadir blokajda olanlar"
                               sorusu bu ekranda cevaplanamiyordu. -->
                          ${g.blokaj?.sebep
                            ? html`<span class="rozet rozet--kirmizi">
                                ⛔ ${g.blokaj.sebep}${blokajGunu(g) > 0
                                  ? html`<span class="soluk">
                                      ${' · '}${M.gorev.gunduracik(blokajGunu(g))}
                                    </span>`
                                  : null}
                              </span>`
                            : null}
                          <!-- Bekleme blokajin hemen ardindan: ikisi ayni
                               soruyu farkli siddette cevapliyor ("is durdu mu"
                               / "sadece birini mi bekliyorum"), yan yana
                               durunca ayrim kendiliginden okunuyor. -->
                          <${BeklemeRozeti} gorev=${g} tikla=${() => duzenlenenAyarla(g)} />
                          <${IlerlemeRozeti}
                            gorev=${g}
                            acik=${listeAcik.has(g.id)}
                            tikla=${() => listeAcKapa(g.id)}
                          />
                          ${g.tekrar?.tip && g.tekrar.tip !== 'yok'
                            ? html`<span class="rozet rozet--gri">↻ ${M.tekrar[g.tekrar.tip]}</span>`
                            : null}
                          <!-- jiraAnahtari aranabiliyordu ama hicbir yerde
                               gorunmuyordu: PAY-341 yazip bulup sonra PAY-341'i
                               satirda goremiyordun. -->
                          ${g.jiraAnahtari
                            ? (() => {
                                const url = jiraAdresi(g, proje);
                                return url
                                  ? html`<a
                                      class="rozet epik-rozet"
                                      href=${url}
                                      target="_blank"
                                      rel="noreferrer"
                                      >${g.jiraAnahtari} ↗</a
                                    >`
                                  : html`<span class="rozet rozet--gri">${g.jiraAnahtari}</span>`;
                              })()
                            : null}
                          ${g.notId && d.notlar.some((n) => n.id === g.notId)
                            ? html`<a
                                class="rozet rozet--gri"
                                title=${M.gorev.nottanGeldi}
                                href=${'#/notlar?not=' + g.notId}
                                >🗒</a
                              >`
                            : null}
                          ${g.aciklama?.trim()
                            ? html`<button
                                class=${'rozet rozet--dugme' + (acik.has(g.id) ? ' rozet--mor' : ' rozet--gri')}
                                title=${M.gorev.aciklamaGoster}
                                onClick=${() => aciklamaAcKapa(g.id)}
                              >
                                📄
                              </button>`
                            : null}
                          ${(g.linkler || []).map((l) => {
                            const url = guvenliUrl(l.url);
                            return url
                              ? html`<a class="dis-link" href=${url} target="_blank" rel="noreferrer"
                                  >${l.etiket || 'bağlantı'} ↗</a
                                >`
                              : null;
                          })}
                        </div>
                      </td>
                      <td>
                        <${Secim}
                          deger=${g.durum}
                          degisti=${(v) => durumDegistir(g, v)}
                          secenekler=${DURUMLAR.map((s) => ({ deger: s, ad: M.durum[s] }))}
                        />
                        <!-- Yas yalnizca ESIGI ASINCA yaziliyor. Her satirda
                             "0 gundur" gostermek bilgi degil gurultu olurdu;
                             burada gorunen her sey bir soru isareti demek.
                             Yeri de rastgele degil: son tarih hucresinin
                             altindaki "yakinlik" ile ayni desen. -->
                        ${takildiMi(g)
                          ? html`<div
                              class="soluk minik tablo__yas"
                              title=${M.gorev.gundurIpucu(durumYasi(g), M.durum[g.durum])}
                            >
                              ${M.gorev.gundur(durumYasi(g))}
                            </div>`
                          : null}
                      </td>
                      ${d.kisiler.length
                        ? html`<td>
                            <${Secim}
                              deger=${g.atananKisiId}
                              degisti=${(v) => guncelle('gorevler', g.id, { atananKisiId: v })}
                              bosEtiket=${M.gorev.atanmamis}
                              secenekler=${d.kisiler.map((k) => ({ deger: k.id, ad: k.ad }))}
                            />
                          </td>`
                        : null}
                      <td>
                        <input
                          class=${'girdi girdi--tarih girdi--tarih--' +
                          // Bitmis gorev "geciken" diye kirmizi boyanmasin.
                          (g.durum === 'bitti' ? 'ileri' : kova(g.sonTarih))}
                          type="date"
                          title=${bicimle(g.sonTarih) || 'Son tarih'}
                          value=${gunKismi(g.sonTarih) || ''}
                          onChange=${(e) =>
                            guncelle('gorevler', g.id, {
                              // Saat girilmisse korunur; sadece gun degisir.
                              sonTarih: e.target.value
                                ? gunuDegistir(g.sonTarih, e.target.value)
                                : null,
                            })}
                        />
                        ${g.sonTarih && g.durum !== 'bitti'
                          ? html`<div class="soluk minik">${yakinlik(g.sonTarih)}</div>`
                          : null}
                      </td>
                      <td>
                        <${Secim}
                          deger=${g.oncelik}
                          degisti=${(v) => guncelle('gorevler', g.id, { oncelik: v })}
                          baslik=${M.gorev.oncelikAlan}
                          sinif=${'secim--oncelik ' + oncelikSinifi(g.oncelik)}
                          secenekler=${ONCELIKLER.map((o) => ({ deger: o, ad: M.oncelik[o] }))}
                        />
                      </td>
                    </tr>
                    ${acik.has(g.id)
                      ? html`
                          <tr key=${g.id + '-aciklama'} class="tablo__aciklama">
                            <td colspan=${sutunlar.length + 2}>
                              <${Markdown} metin=${g.aciklama} />
                            </td>
                          </tr>
                        `
                      : null}
                    <!-- Kontrol listesi satir altinda ISARETLENEBILIR aciliyor,
                         salt okunur degil: bir adimi bitirmek icin modali acip
                         kapatmak, ozelligin gunluk kullanimini oldururdu. -->
                    ${listeAcik.has(g.id)
                      ? html`
                          <tr key=${g.id + '-liste'} class="tablo__aciklama">
                            <td colspan=${sutunlar.length + 2}>
                              <div class="alt-gorev alt-gorev--satir">
                                ${(g.altGorevler || []).map(
                                  (m) => html`
                                    <label class="alt-gorev__oku" key=${m.id}>
                                      <input
                                        type="checkbox"
                                        checked=${!!m.bitti}
                                        onChange=${(e) => maddeIsaretle(g, m.id, e.target.checked)}
                                      />
                                      <span class=${m.bitti ? 'ustu-cizili soluk' : ''}>${m.metin}</span>
                                    </label>
                                  `
                                )}
                              </div>
                            </td>
                          </tr>
                        `
                      : null}
                  `;
                })}
              </tbody>
            </table>
          </div>
        `}

    <!-- Bitmis isler: tablonun altinda, silik, geri alinabilir.
         Ayri bir bolum olmasinin sebebi tablodaki satirla ayni sey OLMAMASI.
         Burada durum/atama/tarih degistirmek istemezsin; yalnizca "yanlislikla
         mi kapattim" sorusunu cevaplamak ve gerekirse geri almak istersin. -->
    ${bitenSatirlar.length
      ? html`
          <section class="bolum bolum--bitti">
            <div class="bolum__basi">
              <button
                class="baglanti-dugme bolum__ac"
                onClick=${() => bitenlerAcikAyarla(!bitenlerAcik)}
              >
                ${bitenlerAcik ? '▾' : '▸'} ${M.durum.bitti}
              </button>
              <span class="bolum__sayi">${bitenSatirlar.length}</span>
              <span class="soluk minik">${M.gorev.bitenlerAciklama}</span>
            </div>

            ${bitenlerAcik
              ? html`
                  <div class="kart kart--liste">
                    ${gosterilenBitenler.map((g) => {
                      const proje = d.projeler.find((p) => p.id === g.projeId);
                      return html`
                        <div class="liste-satir liste-satir--sonuk" key=${g.id}>
                          <!-- Geri alma her satirda ve TEK tik. "geri-al"
                               eylemi tamamlama oncesi son tarihi de geri
                               getiriyor; durumu menuden degistirmek
                               getirmiyor. Backtick kullanilmiyor: bu yorum bir
                               sablon dizesinin ICINDE, backtick dizeyi kapatir
                               ve dosya parse edilemez hale gelir. -->
                          ${g.geriAlma
                            ? html`<button
                                class="dugme dugme--sade dugme--kucuk"
                                title=${M.gorev.geriAlIpucu}
                                onClick=${() => geriAl(g)}
                              >
                                ↺
                              </button>`
                            : html`<button
                                class="onay-daire onay-daire--dolu"
                                title=${M.gorev.yenidenAc}
                                onClick=${() => guncelle('gorevler', g.id, { durum: 'yapilacak' })}
                              >
                                ✓
                              </button>`}

                          <div class="gorev-satir__orta">
                            <button
                              class="baglanti-dugme ustu-cizili"
                              onClick=${() => duzenlenenAyarla(g)}
                            >
                              ${g.baslik}
                            </button>
                            <div class="satir-alt">
                              <span class="soluk minik">${g.kod}</span>
                              ${proje
                                ? html`<span class="proje-etiket"
                                    ><span
                                      class="nokta"
                                      style=${{ background: proje.renk }}
                                    ></span>${proje.ad}</span
                                  >`
                                : null}
                              <${IlerlemeRozeti} gorev=${g} />
                            </div>
                          </div>

                          <div class="liste-satir__sag">
                            ${g.bitis || g.sonTamamlanma
                              ? html`<span class="soluk minik"
                                  >${bicimle((g.bitis || g.sonTamamlanma).slice(0, 10))}</span
                                >`
                              : null}
                            ${g.arsiv
                              ? html`<button
                                  class="dugme dugme--sade dugme--kucuk"
                                  title=${M.gorev.arsivdenCikarIpucu}
                                  onClick=${() => guncelle('gorevler', g.id, { arsiv: false })}
                                >
                                  🗄 ${M.gorev.arsivdenCikar}
                                </button>`
                              : html`<button
                                  class="dugme dugme--sade dugme--kucuk"
                                  title=${M.gorev.arsivleIpucu}
                                  onClick=${() => guncelle('gorevler', g.id, { arsiv: true })}
                                >
                                  🗄 ${M.gorev.arsivle}
                                </button>`}
                          </div>
                        </div>
                      `;
                    })}
                  </div>

                  ${bitenSatirlar.length > gosterilenBitenler.length
                    ? html`<button
                        class="dugme dugme--sade dugme--kucuk"
                        onClick=${() => hepsiniGosterAyarla(true)}
                      >
                        ${M.gorev.kalanBitenler(bitenSatirlar.length - gosterilenBitenler.length)}
                      </button>`
                    : null}
                `
              : null}
          </section>
        `
      : null}

    <${TopluCubuk}
      idler=${seciliGorunur.map((g) => g.id)}
      kisiler=${d.kisiler}
      projeSecenekleri=${projeSecenekleri}
      temizle=${() => seciliAyarla(new Set())}
      blokajSor=${blokajSorusu.topluSor}
    />

    ${blokajSorusu.modal}

    ${duzenlenen
      ? html`<${GorevDuzenle}
          gorev=${duzenlenen.id ? duzenlenen : null}
          onDeger=${duzenlenen.id ? {} : { projeId, atananKisiId: kisiId }}
          kapat=${() => duzenlenenAyarla(null)}
        />`
      : null}
  `;
}
