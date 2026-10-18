// CSV okuma/yazma (RFC 4180) ve Jira disa aktarimini gorev alanlarina esleme.
// Kutuphane kullanmiyoruz; ihtiyac duyulan kisim bu kadar.

const AY_KISALTMA = {
  jan: 1, oca: 1, feb: 2, şub: 2, sub: 2, mar: 3, apr: 4, nis: 4,
  may: 5, jun: 6, haz: 6, jul: 7, tem: 7, aug: 8, ağu: 8, agu: 8,
  sep: 9, eyl: 9, oct: 10, eki: 10, nov: 11, kas: 11, dec: 12, ara: 12,
};

/** CSV metnini satir dizisine cevirir. Tirnak icindeki ayirici ve satir sonu korunur. */
export function csvCozumle(metin, ayirici = ',') {
  const temiz = String(metin).replace(/^﻿/, ''); // Excel'in BOM'u
  const satirlar = [];
  let satir = [];
  let hucre = '';
  let tirnakta = false;

  for (let i = 0; i < temiz.length; i++) {
    const c = temiz[i];

    if (tirnakta) {
      if (c === '"') {
        if (temiz[i + 1] === '"') {
          hucre += '"'; // kacisli tirnak
          i++;
        } else {
          tirnakta = false;
        }
      } else {
        hucre += c;
      }
      continue;
    }

    if (c === '"') {
      tirnakta = true;
    } else if (c === ayirici) {
      satir.push(hucre);
      hucre = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && temiz[i + 1] === '\n') i++;
      satir.push(hucre);
      satirlar.push(satir);
      satir = [];
      hucre = '';
    } else {
      hucre += c;
    }
  }

  if (hucre !== '' || satir.length) {
    satir.push(hucre);
    satirlar.push(satir);
  }

  return satirlar.filter((s) => s.some((h) => h.trim() !== ''));
}

/** Ayiriciyi ilk satira bakarak tahmin eder (Excel bazen ; kullanir). */
export function ayiriciTahmin(metin) {
  const ilkSatir = String(metin).split(/\r?\n/)[0] || '';
  const noktaliVirgul = (ilkSatir.match(/;/g) || []).length;
  const virgul = (ilkSatir.match(/,/g) || []).length;
  const sekme = (ilkSatir.match(/\t/g) || []).length;
  if (sekme > virgul && sekme > noktaliVirgul) return '\t';
  return noktaliVirgul > virgul ? ';' : ',';
}

function hucreKacir(deger) {
  const metin = deger === null || deger === undefined ? '' : String(deger);
  return /[",\n\r]/.test(metin) ? `"${metin.replace(/"/g, '""')}"` : metin;
}

export function csvYaz(basliklar, satirlar) {
  const tumu = [basliklar, ...satirlar];
  return tumu.map((s) => s.map(hucreKacir).join(',')).join('\r\n') + '\r\n';
}

// --- Jira eslemesi ---------------------------------------------------------

// Basliktan gorev alanina esleme. Jira, TickTick ve elle hazirlanmis
// Excel dosyalarinin yaygin baslik adlari kapsanir.
const SUTUN_ADAYLARI = {
  jiraAnahtari: ['issue key', 'key', 'anahtar', 'issue id'],
  kaynakId: ['taskid', 'task id', 'id'],
  baslik: ['summary', 'özet', 'ozet', 'title', 'başlık', 'baslik', 'görev', 'gorev'],
  aciklama: ['description', 'açıklama', 'aciklama', 'content', 'notes', 'not'],
  durum: ['status', 'durum'],
  atanan: ['assignee', 'atanan', 'assigned to'],
  sonTarih: [
    'due date', 'duedate', 'bitiş tarihi', 'bitis tarihi', 'son tarih',
    'due', 'deadline',
  ],
  oncelik: ['priority', 'öncelik', 'oncelik'],
  liste: ['list name', 'folder name', 'liste', 'project', 'proje'],
  etiketler: ['tags', 'etiketler', 'labels'],
};

// TickTick sayilarla calisiyor: oncelik 0/1/3/5, durum 0/2/-1.
const TICKTICK_ONCELIK = { 0: 'orta', 1: 'dusuk', 3: 'orta', 5: 'yuksek' };
const TICKTICK_DURUM = { '0': 'yapilacak', '1': 'devam', '2': 'bitti', '-1': 'bitti' };

const DURUM_ADAYLARI = {
  backlog: ['backlog', 'yeni', 'new', 'open', 'açık', 'acik', 'to be groomed'],
  yapilacak: ['to do', 'todo', 'yapılacak', 'yapilacak', 'selected for development', 'ready'],
  devam: ['in progress', 'in-progress', 'devam', 'devam ediyor', 'in review', 'review'],
  blokajda: ['blocked', 'blokaj', 'blokajda', 'on hold', 'beklemede', 'impediment'],
  bitti: ['done', 'closed', 'resolved', 'bitti', 'tamamlandı', 'tamamlandi', 'complete', 'completed'],
};

const ONCELIK_ADAYLARI = {
  yuksek: ['highest', 'high', 'critical', 'blocker', 'yüksek', 'yuksek', 'kritik'],
  orta: ['medium', 'normal', 'orta'],
  dusuk: ['low', 'lowest', 'minor', 'trivial', 'düşük', 'dusuk'],
};

// Basliklari ve durum degerlerini karsilastirmak icin normalize eder.
//
// Turkce yerel ayariyla kucultmek burada YANLIS olur: 'I'.toLocaleLowerCase('tr')
// 'ı' verir, boylece "Issue key" ve "In Progress" gibi Ingilizce Jira basliklari
// hicbir zaman eslesmez. Bu yuzden noktali/noktasiz i ayrimini tumden kaldirip
// duz kucultme yapiyoruz -- hem Ingilizce hem Turkce ciktilar eslesiyor.
function normalize(metin) {
  return String(metin || '')
    .trim()
    .replace(/[İIı]/g, 'i')
    .toLowerCase();
}

function adaylardanBul(deger, sozluk) {
  const n = normalize(deger);
  if (!n) return null;
  for (const [anahtar, adaylar] of Object.entries(sozluk)) {
    if (adaylar.some((aday) => normalize(aday) === n)) return anahtar;
  }
  return null;
}

/**
 * Baslik satirini bulur. TickTick disa aktarimi dosyanin basina "Date: ...",
 * "Version: ..." gibi bir kunye blogu koyuyor; gercek tablo daha asagida
 * basliyor. Tanidigimiz bir sutun adi iceren ilk satiri baslik kabul ediyoruz.
 */
export function baslikSatiriniBul(satirlar) {
  const tumAdaylar = Object.values(SUTUN_ADAYLARI).flat().map(normalize);
  for (let i = 0; i < Math.min(satirlar.length, 25); i++) {
    const eslesen = satirlar[i].filter((h) => tumAdaylar.includes(normalize(h))).length;
    // En az iki tanidik sutun: tek kelimelik kunye satirlarina takilmayalim.
    if (eslesen >= 2) return i;
  }
  return 0;
}

/**
 * Baslik satirindan sutun -> alan eslemesi cikarir.
 *
 * Adaylar SIRAYLA deneniyor, sutun sirasina gore degil: TickTick dosyasinda hem
 * "Folder Name" hem "List Name" var ve dogru olan "List Name". Sutun sirasina
 * bakan bir esleme, once gelen "Folder Name"i secip yanlis veriyi aliyordu.
 */
export function sutunlariEsle(basliklar) {
  const normalBasliklar = basliklar.map(normalize);
  const esleme = {};

  for (const [alan, adaylar] of Object.entries(SUTUN_ADAYLARI)) {
    for (const aday of adaylar) {
      const i = normalBasliklar.indexOf(normalize(aday));
      if (i !== -1) {
        esleme[alan] = i;
        break;
      }
    }
  }
  return esleme;
}

/** "2026-08-15", "15/Aug/26", "15.08.2026" -> "2026-08-15" */
export function tarihCozumle(ham) {
  const metin = String(ham || '').trim();
  if (!metin) return null;

  const iso = metin.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // 15/Aug/26 10:30  (Jira'nin varsayilan bicimi)
  const jira = metin.match(/^(\d{1,2})[/\-\s]([A-Za-zÇĞİÖŞÜçğıöşü]{3,})[/\-\s](\d{2,4})/);
  if (jira) {
    const ay = AY_KISALTMA[normalize(jira[2]).slice(0, 3)];
    if (ay) {
      const yil = jira[3].length === 2 ? 2000 + Number(jira[3]) : Number(jira[3]);
      return `${yil}-${String(ay).padStart(2, '0')}-${String(jira[1]).padStart(2, '0')}`;
    }
  }

  // 15.08.2026 veya 15/08/2026
  const noktali = metin.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);
  if (noktali) {
    const yil = noktali[3].length === 2 ? 2000 + Number(noktali[3]) : Number(noktali[3]);
    const ay = Number(noktali[2]);
    const gun = Number(noktali[1]);
    if (ay >= 1 && ay <= 12 && gun >= 1 && gun <= 31) {
      return `${yil}-${String(ay).padStart(2, '0')}-${String(gun).padStart(2, '0')}`;
    }
  }

  return null;
}

/**
 * CSV metnini ice aktarilabilir gorev taslaklarina cevirir.
 * Eslesmeyen durum degerleri `bilinmeyenDurumlar`da doner; arayuz bunlari
 * kullaniciya sorup `durumEslemesi` ile geri gonderir.
 */
export function jiradanCozumle(metin, { durumEslemesi = {}, varsayilanDurum = 'yapilacak' } = {}) {
  const tumSatirlar = csvCozumle(metin, ayiriciTahmin(metin));
  if (!tumSatirlar.length) {
    return { basliklar: [], sutunEslemesi: {}, kayitlar: [], bilinmeyenDurumlar: [], kaynak: null };
  }

  // TickTick gibi araclar tablonun ustune kunye satirlari koyuyor.
  const baslikIndeksi = baslikSatiriniBul(tumSatirlar);
  const basliklar = tumSatirlar[baslikIndeksi];
  const govde = tumSatirlar.slice(baslikIndeksi + 1);
  const esleme = sutunlariEsle(basliklar);
  const bilinmeyenler = new Set();

  // TickTick'i sayisal oncelik/durum degerlerinden taniyoruz; oradaki "3"
  // Jira'daki "3"ten farkli bir sey demek.
  const ticktickMi = basliklar.some((h) => ['taskid', 'list name', 'is check list'].includes(normalize(h)));

  const kayitlar = govde.map((satir) => {
    const al = (alan) => (esleme[alan] === undefined ? '' : (satir[esleme[alan]] || '').trim());

    const hamDurum = al('durum');
    let durum = adaylardanBul(hamDurum, DURUM_ADAYLARI);
    if (!durum && ticktickMi && TICKTICK_DURUM[hamDurum]) durum = TICKTICK_DURUM[hamDurum];
    if (!durum && hamDurum) {
      durum = durumEslemesi[hamDurum] || null;
      if (!durum) bilinmeyenler.add(hamDurum);
    }

    const hamOncelik = al('oncelik');
    let oncelik = adaylardanBul(hamOncelik, ONCELIK_ADAYLARI);
    if (!oncelik && ticktickMi && TICKTICK_ONCELIK[hamOncelik]) oncelik = TICKTICK_ONCELIK[hamOncelik];

    const etiketler = al('etiketler')
      .split(/[,;]/)
      .map((e) => e.trim())
      .filter(Boolean);

    return {
      jiraAnahtari: al('jiraAnahtari') || null,
      kaynakId: al('kaynakId') || null,
      baslik: al('baslik') || al('jiraAnahtari') || '(başlıksız)',
      // TickTick'te etiket ve liste adi gorevde ayri alan degil; kaybolmasin
      // diye aciklamanin altina not olarak ekliyoruz.
      aciklama: [
        al('aciklama'),
        etiketler.length ? `Etiketler: ${etiketler.join(', ')}` : '',
        al('liste') ? `Kaynak liste: ${al('liste')}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      durum: durum || varsayilanDurum,
      hamDurum: hamDurum || null,
      atananAdi: al('atanan') || null,
      sonTarih: tarihCozumle(al('sonTarih')),
      oncelik: oncelik || 'orta',
    };
  });

  return {
    basliklar,
    sutunEslemesi: esleme,
    kayitlar,
    bilinmeyenDurumlar: [...bilinmeyenler],
    kaynak: ticktickMi ? 'ticktick' : esleme.jiraAnahtari !== undefined ? 'jira' : 'csv',
  };
}

export const CSV_BASLIKLARI = [
  'Kod',
  'Başlık',
  'Açıklama',
  'Durum',
  'Öncelik',
  'Proje',
  'Atanan',
  'Son tarih',
  'Blokaj sebebi',
  'Jira anahtarı',
  'Kaynak kimliği',
  'Oluşturma',
  'Bitiş',
];

/** Gorevleri disa aktarilabilir CSV satirlarina cevirir. */
export function gorevleriCsvSatirlari(gorevler, { projeler = [], kisiler = [], etiketler = {} } = {}) {
  const projeAdi = (id) => projeler.find((p) => p.id === id)?.ad || '';
  const kisiAdi = (id) => kisiler.find((k) => k.id === id)?.ad || '';

  return gorevler.map((g) => [
    g.kod,
    g.baslik,
    g.aciklama || '',
    etiketler.durum?.[g.durum] || g.durum,
    etiketler.oncelik?.[g.oncelik] || g.oncelik,
    projeAdi(g.projeId),
    kisiAdi(g.atananKisiId),
    g.sonTarih || '',
    g.blokaj?.sebep || '',
    g.jiraAnahtari || '',
    g.kaynakId || '',
    (g.olusturma || '').slice(0, 10),
    (g.bitis || '').slice(0, 10),
  ]);
}
