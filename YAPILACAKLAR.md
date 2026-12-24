# ClaudePulse — Yapılacaklar

Son durum (24.12.2026): son commit `c7cccda`, tsc temiz, 24/24 test, sunucu `node dist/server/server/index.js` (port 4318).
Yapı: Patron (tek masa, arka) → Ekip Müdürleri (açık terminal pencereleri, önde; 5'ten fazlaysa 2. sıra) → işçi adaları (müdür renginde, arkada).

## Açık işler
1. [ ] GitHub'a push (`git push`) — kullanıcı onayı bekleniyor.
2. [ ] Müdür rengi/adı sıraya bağlı: bir pencere kapanınca sonraki müdürlerin numarası ve rengi kayıyor.
       → Renk ve ekip bölümünü pencere/oturum kimliğine sabitle (ör. `settings.managerTeams[sessionId] = sectionId`).
3. [ ] Yeni CMD penceresi ~30 sn gecikmeyle görünüyor (süreç ağacı taraması 30 sn'de bir).
       → Tarama aralığını kısalt veya hook olayı gelince anında yeniden tara.
4. [ ] Çok alt ajanlı ekiplerde ad etiketleri hâlâ sık; gerekirse yakınlaştırmaya göre etiket boyutu.
5. [ ] Ajan Akış Grafiği ve Paralel Zaman Çizelgesi'ni yeni müdür düzeniyle tekrar görsel kontrol et (ekran görüntüsü + vision).
6. [ ] Ofis Ayarları > Bölümler: müdür ↔ ekip bölümü eşleşmesini elle seçebilme (madde 2 ile birlikte).
7. [ ] Bağımsız tasarım incelemesi (önceki inceleme ajanları sonuç vermeden durdu).

## Notlar
- Görsel doğrulama zorunlu: tsc/test/build yeşil olsa da tarayıcıda ekran görüntüsü al (`Page.bringToFront`, aksi halde 3D canvas çizilmez).
- Çok müdür testi: Tüm Ofis açıkken birkaç kez `POST /api/simulate` (simülasyonlar ~30 sn sürer).
- Arayüzde "açık CMD" ifadesi kullanılmasın (kullanıcı isteği).
