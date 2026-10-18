// Haftalik statu metnini uretir. Saf fonksiyon: veri ve aktivite kayitlari
// disaridan gelir, dosya/tarih okumaz. Ciktisi Markdown -- stand-up notuna,
// e-postaya ya da Slack'e dogrudan yapistirilabilir.

import { gunFarki } from './tarih.mjs';

const AY_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function gunBicimle(gunAnahtari) {
  if (!gunAnahtari) return '—';
  const [y, a, g] = String(gunAnahtari).slice(0, 10).split('-').map(Number);
  if (!y || !a || !g) return String(gunAnahtari);
  return `${g} ${AY_KISA[a - 1]} ${y}`;
}

/**
 * Arsivlenmis kayitlari suzen yardimcilar.
 *
 * Ikizleri istemcide: `public/durum.js` -> `gorevGorunur` / `arsivliProjeMi`.
 * Ikisi ayri dosyada cunku biri tarayiciya servis ediliyor, digeri Node'da
 * calisiyor (`src/tarih.mjs` ile `public/tarih.js` ayrimiyla ayni sebep).
 * Sunucu tarafinda karsiligi HIC YOKTU: bir projeyi arsivlemek Bugun ekranini
 * temizliyor ama haftalik raporda hersey duruyordu ve proje sayaci
 * ("12/40 gorev bitti") Projeler ekranindakinden farkli bir sayi veriyordu --
 * yani disariya gonderilen sayi yanlisti.
 */
function arsivliProjeMi(projeId, projeler) {
  if (!projeId) return false;
  return !!(projeler || []).find((p) => p.id === projeId)?.arsiv;
}

function gorevGorunur(gorev, projeler) {
  if (gorev.arsiv) return false;
  return !arsivliProjeMi(gorev.projeId, projeler);
}

const SAGLIK_ETIKET = { yesil: 'Yolunda', sari: 'Riskli', kirmizi: 'Sorunlu' };
const SAGLIK_ISARET = { yesil: '🟢', sari: '🟡', kirmizi: '🔴' };

function projeAdi(veri, projeId) {
  return veri.projeler.find((p) => p.id === projeId)?.ad || 'Projesiz';
}

function kisiAdi(veri, kisiId) {
  return veri.kisiler.find((k) => k.id === kisiId)?.ad || null;
}

/** "ODM-4 Iyzico dokümanı (Deniz Arslan)" bicimi. */
function gorevSatiri(veri, gorev, ek = '') {
  const kisi = kisiAdi(veri, gorev.atananKisiId);
  const parcalar = [`**${gorev.kod}** ${gorev.baslik}`];
  if (kisi) parcalar.push(`(${kisi})`);
  if (ek) parcalar.push(ek);
  return `- ${parcalar.join(' ')}`;
}

/** Gorevleri proje adina gore gruplar; tek proje varsa gruplamaya gerek kalmaz. */
function projeyeGoreYaz(veri, gorevler, ekBicimi) {
  if (!gorevler.length) return ['- _yok_'];

  const gruplar = new Map();
  for (const g of gorevler) {
    const ad = projeAdi(veri, g.projeId);
    if (!gruplar.has(ad)) gruplar.set(ad, []);
    gruplar.get(ad).push(g);
  }

  const satirlar = [];
  const tekProje = gruplar.size === 1;
  for (const [ad, liste] of [...gruplar].sort((a, b) => a[0].localeCompare(b[0], 'tr'))) {
    if (!tekProje) satirlar.push(`- **${ad}**`);
    for (const g of liste) {
      const satir = gorevSatiri(veri, g, ekBicimi ? ekBicimi(g) : '');
      satirlar.push(tekProje ? satir : '  ' + satir);
    }
  }
  return satirlar;
}

/**
 * @param {object} girdi
 * @param {object} girdi.veri        tum veri (projeler, gorevler, ...)
 * @param {object[]} girdi.aktiviteler  donem icindeki aktivite kayitlari
 * @param {string} girdi.bas         "YYYY-MM-DD"
 * @param {string} girdi.bit         "YYYY-MM-DD" (dahil)
 * @param {string} girdi.bugun       "YYYY-MM-DD"
 * @returns {string} Markdown
 */
export function raporUret({ veri, aktiviteler, bas, bit, bugun }) {
  const gorevler = veri.gorevler || [];

  // Donem icinde "bitti"ye gecenler. Aktivite gunlugu asil kaynak; gunluk
  // silinmis/eksikse gorevin bitis damgasina duseriz.
  const bitenIdler = new Set(
    (aktiviteler || [])
      .filter((k) => k.varlik === 'gorevler' && k.alan === 'durum' && k.yeni === 'bitti')
      .map((k) => k.id)
  );
  for (const g of gorevler) {
    const bitisGunu = g.bitis ? g.bitis.slice(0, 10) : null;
    if (g.durum === 'bitti' && bitisGunu && bitisGunu >= bas && bitisGunu <= bit) {
      bitenIdler.add(g.id);
    }
  }
  // Sonradan yeniden acilanlari sayma.
  //
  // "Bu donem bitenler" BILEREK arsiv suzgecinden gecmiyor: bitmis gorevler 168
  // saat sonra kendiliginden arsivleniyor (bakim.mjs), yani suzseydik 7 gunden
  // eski hicbir donemin raporunda tamamlanan is gorunmezdi. Gecmis kalmali.
  const bitenler = gorevler.filter((g) => bitenIdler.has(g.id) && g.durum === 'bitti');

  // Asagidakiler ise "su anki durum" listeleri; arsivlenmis kayit orada
  // gorunmemeli -- kullanici onu listelerinden bilerek kaldirdi.
  const acik = gorevler.filter((g) => gorevGorunur(g, veri.projeler));

  const devam = acik.filter((g) => g.durum === 'devam');
  const blokajda = acik.filter((g) => g.durum === 'blokajda');
  const gecikenler = acik.filter(
    (g) => g.durum !== 'bitti' && g.sonTarih && g.sonTarih.slice(0, 10) < bugun
  );

  // Birinden donus beklenen isler. Blokajdan ayri tutuluyor: blokaj "is durdu"
  // demek, bekleme "is suruyor ama birini kovaliyorum" demek -- statuyu okuyan
  // icin ikisi cok farkli iki cumle. Bitmis is beklemez.
  const bekleyenler = acik
    .filter((g) => g.bekleme && g.durum !== 'bitti')
    .sort((a, b) => (a.bekleme.baslangic || '').localeCompare(b.bekleme.baslangic || ''));

  const yaklasanMilestonelar = (veri.milestonelar || [])
    .filter((m) => {
      if (m.tamamlandi || !m.tarih) return false;
      if (arsivliProjeMi(m.projeId, veri.projeler)) return false;
      const fark = gunFarki(bugun, m.tarih);
      return fark !== null && fark <= 30;
    })
    .sort((a, b) => a.tarih.localeCompare(b.tarih));

  const acikRiskler = (veri.riskler || [])
    .filter((r) => !r.kapanis && !arsivliProjeMi(r.projeId, veri.projeler))
    .sort((a, b) => (a.acilis || '').localeCompare(b.acilis || ''));

  const s = [];
  s.push(`# Haftalık Statü — ${gunBicimle(bas)} – ${gunBicimle(bit)}`);
  s.push('');

  // --- Proje sagligi ---
  const aktifProjeler = (veri.projeler || []).filter((p) => !p.arsiv);
  if (aktifProjeler.length) {
    s.push('## Projeler');
    for (const p of aktifProjeler) {
      const durum = p.saglik?.durum || 'yesil';
      const parcalar = [`${SAGLIK_ISARET[durum]} **${p.ad}** — ${SAGLIK_ETIKET[durum]}`];
      if (p.saglik?.gerekce) parcalar.push(`· ${p.saglik.gerekce}`);
      if (p.hedefTarih) {
        const kalan = gunFarki(bugun, p.hedefTarih);
        const kalanMetin =
          kalan < 0 ? `${-kalan} gün geçti` : kalan === 0 ? 'bugün' : `${kalan} gün kaldı`;
        parcalar.push(`· hedef ${gunBicimle(p.hedefTarih)} (${kalanMetin})`);
      }
      // Arsivlenmis gorevler sayacin DISINDA -- Projeler ekraniyla ayni kural
      // (projeler.js). Ayrisik olduklarinda ayni projeye orada "12/40", burada
      // "12/95" yaziyordu ve disariya gonderilen sayi bu ikincisiydi.
      const projeGorevleri = acik.filter((g) => g.projeId === p.id);
      const bitmis = projeGorevleri.filter((g) => g.durum === 'bitti').length;
      parcalar.push(`· ${bitmis}/${projeGorevleri.length} görev bitti`);
      s.push(`- ${parcalar.join(' ')}`);
    }
    s.push('');
  }

  s.push(`## Bu dönem bitenler (${bitenler.length})`);
  s.push(...projeyeGoreYaz(veri, bitenler));
  s.push('');

  s.push(`## Devam edenler (${devam.length})`);
  s.push(
    ...projeyeGoreYaz(veri, devam, (g) => {
      const tarih = g.sonTarih ? `— ${gunBicimle(g.sonTarih)}` : '';
      // Kac gundur devam ettigi, statuyu okuyanin sordugu ilk sey. Uzun
      // suredir ayni yerde duran is, aslinda devam etmiyordur.
      const gun = g.durumDegisim ? gunFarki(g.durumDegisim.slice(0, 10), bugun) : null;
      return gun > 0 ? `${tarih} (${gun} gündür devam ediyor)`.trim() : tarih;
    })
  );
  s.push('');

  s.push(`## Blokajdakiler (${blokajda.length})`);
  s.push(
    ...projeyeGoreYaz(veri, blokajda, (g) => {
      const sebep = g.blokaj?.sebep ? `— ${g.blokaj.sebep}` : '';
      const gun = g.blokaj?.baslangic ? gunFarki(g.blokaj.baslangic, bugun) : null;
      return gun > 0 ? `${sebep} (${gun} gündür)` : sebep;
    })
  );
  s.push('');

  s.push(`## Beklenenler (${bekleyenler.length})`);
  s.push(
    ...projeyeGoreYaz(veri, bekleyenler, (g) => {
      const kim = g.bekleme.kim?.trim();
      const konu = g.bekleme.konu?.trim();
      const gun = g.bekleme.baslangic ? gunFarki(g.bekleme.baslangic, bugun) : null;
      const parcalar = [];
      // "Kimden" en one geciyor: bu bolumu okuyanin ilk sorusu kimi
      // durtmesi gerektigi, ne bekledigin degil.
      if (kim) parcalar.push(`— **${kim}**`);
      if (konu) parcalar.push(kim ? `· ${konu}` : `— ${konu}`);
      if (gun > 0) parcalar.push(`(${gun} gündür)`);
      return parcalar.join(' ');
    })
  );
  s.push('');

  s.push(`## Gecikenler (${gecikenler.length})`);
  s.push(
    ...projeyeGoreYaz(veri, gecikenler, (g) => {
      const gun = gunFarki(g.sonTarih, bugun);
      return `— ${gun} gün gecikti`;
    })
  );
  s.push('');

  s.push(`## Yaklaşan milestone’lar (${yaklasanMilestonelar.length})`);
  if (!yaklasanMilestonelar.length) {
    s.push('- _yok_');
  } else {
    for (const m of yaklasanMilestonelar) {
      const kalan = gunFarki(bugun, m.tarih);
      const kalanMetin = kalan < 0 ? `${-kalan} gün geçti` : kalan === 0 ? 'bugün' : `${kalan} gün`;
      s.push(`- **${m.ad}** (${projeAdi(veri, m.projeId)}) — ${gunBicimle(m.tarih)}, ${kalanMetin}`);
    }
  }
  s.push('');

  s.push(`## Açık risk ve blokajlar (${acikRiskler.length})`);
  if (!acikRiskler.length) {
    s.push('- _yok_');
  } else {
    for (const r of acikRiskler) {
      const gun = r.acilis ? gunFarki(r.acilis, bugun) : null;
      const parcalar = [
        `**${r.tip === 'blokaj' ? 'Blokaj' : 'Risk'}** ${r.baslik}`,
        `(${projeAdi(veri, r.projeId)})`,
      ];
      const sahip = kisiAdi(veri, r.sahipKisiId);
      if (sahip) parcalar.push(`· ${sahip}`);
      if (gun > 0) parcalar.push(`· ${gun} gündür açık`);
      s.push(`- ${parcalar.join(' ')}`);
    }
  }

  return s.join('\n');
}
