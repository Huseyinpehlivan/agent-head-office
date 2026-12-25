# Agent Head Office (`agent-head-office`) — Yapılacaklar

Son durum (25.12.2026): Proje/repo adı **`agent-head-office`** (Agent Head Office), varsayılan 3D ofis tabelası **`PehlivanCore HeadOffice`** olarak güncellendi (varsayılan roller: `Boss` & `Team Managers`, varsayılan dil `EN` + `TR` geçişi, `README.md` / `README.tr.md` amaç, özellik, klasör yapısı ve `.exe`/kanca matrisi eklendi). tsc temiz, 41/41 test (8 dosya), `npm run security:check` temiz (0 sızıntı), vite+server build yeşil, sunucu `node dist/server/server/index.js` (port 1453, ~80-90 MB bellek). GitHub push kullanıcı onayı bekliyor.
Yapı: Patron (tek masa, arka) → Ekip Müdürleri (açık terminal pencereleri, önde; 5'ten fazlaysa 2. sıra) → işçi adaları (müdür renginde, arkada). Patron, Müdürler ve terminal/CMD ile açık tüm ajanlar daima koltuklarında oturur; yalnızca görev alt ajanları işi bitince kahve köşesine gidebilir.

## Kaldığımız yer (son oturum özeti — 25.12.2026)
- **Daima Oturan Roller (`c36e4d3`):** Patron, Genel Müdür, Ekip Müdürleri ve CMD/terminal ile açık tüm ajanlar artık her zaman masalarında oturur (devriye / Matrix gezinme kaldırıldı); yalnızca görev icabı çağrılan alt ajanlar işi bitince kahve köşesine ☕ yürüyebilir.
- **Açık Kaynak & Güvenlik Sertleştirme:**
  - `src/server/index.ts`: Wildcard CORS (`*`) kaldırıldı; loopback `isAllowedOrigin()` (CSRF/CSWSH koruması), `resolveStaticPath()` (dizin geçişi koruması), `ENABLE_TERMINAL=false` anahtarı, güvenlik başlıkları ve 2 MB gövde akış kesmesi eklendi.
  - `src/server/terminalManager.ts`: macOS/Linux kabuk desteği + `resize()` boyut sınırlaması eklendi.
  - `.gitignore` güçlendirildi (`.impeccable/`, `.env*`, `*.key`, `*.pem`, `*.db`, `*.jsonl`, yerel oturum/export dosyaları); `scripts/security-check.mjs` (`npm run security:check`) ve `tests/security.test.ts` (6 test) eklendi.
  - Uluslararası açık kaynak belgeleri: `README.md` (EN), `README.tr.md` (TR), `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `.env.example`, `.github/dependabot.yml`, `.github/workflows/ci.yml` (Ubuntu+Windows, Node 20/22), Issue/PR şablonları ve `docs/{INSTALLATION,DEVELOPMENT,ARCHITECTURE}.md`.
  - `start.bat` (port 1453 eski PID temizleme + tarayıcı açma), `AritkSanalOfis-Baslat.vbs` (port 1453) ve Aydınlık temada koyu terminal görünümü (`TerminalTab.tsx`) + gerçek ConPTY girdi/çıktısı doğrulandı (`5e82b9e`).
- Terminal sekmesi yenilendi (madde 16): koyu/açık palet, pencere çerçevesi, sekmeler, gerçek yazma deneyimi (yerel yankı + cmd yankı ayıklama), backlog ile geçmiş geri yükleme, otomatik yeniden bağlanma, sayfa yenilenince açık terminallerin geri gelmesi.
- Proje adı tamamen "Arıtk Sanal Ofis" (madde 17); sunucu OOM çökmesi düzeltildi (madde 18).
- Limitler seçili oturumdan bağımsız her görünümde (madde 19) + üst menüde canlı limit çipi.
- İsimlendirme/kurallar kalıcı: `managerProfiles` (ad + bölüm + cinsiyet + stil) (madde 20, 27).
- Üst menü tasarımı yenilendi, KPI'lar sekme satırına kompakt haplar olarak taşındı (madde 21).
- Karakterler LEGO minifig (madde 22), dijital varyantlar (madde 24), özel stiller: Klasik / Matrix Ajanı / Jedi / Trooper — Patron (Genel sekmesi), müdürler (Bölümler sekmesi), ajanlar (Karakterler sekmesi) (madde 27).
- Ofis adı + başlık alt yazısı + duvar tabelası alt yazısı düzenlenebilir (madde 23).
- Arada bir geçen misafir karakterler: Matrix ajanı, R2 droidi, Jedi, Trooper (madde 25) — `AMBIENT_ROUTES` z=0.45 koridoru; spawn aralığı `ambientTimer = 13 + Math.random() * 16` (ilk 7 sn).
- Oturma hatası düzeltildi (`CharacterRig.sitOffsetY`, LEGO -0.11) (madde 26).

## Sıradaki işler / fikirler
- GitHub'a push (aşağıdaki 1. madde) — boş Public repo oluşturma + kullanıcı onayı bekleniyor (`YAPILACAKLAR.md` kalsın mı/silinsin mi ve repo adı netleşince push edilecek).
- İsteğe bağlı: Jedi/Trooper gibi kostümlü tiplerde kadın görünümü (uzun saç / kapüşon detayı); misafir karakter sıklığı ayarı; droid'i ajan stili olarak seçilebilir yapmak.


## Açık işler
1. [ ] GitHub'a push (`git push`) — kullanıcı onayı bekleniyor (repo `https://github.com/HuseyinPehlivanDev/claude-pulse.git` bulunamadı hatası verdi, doğru URL gerekli).
2. [x] Müdür rengi/adı sıraya bağlı: bir pencere kapanınca sonraki müdürlerin numarası ve rengi kayıyor.
       → Renk ve ekip bölümü pencere/oturum kimliğine sabitlendi (`hashString(sessionId)` → `settings.managerTeams[sessionId] = sectionId`).
       → `App.tsx`: yeni müdür penceresi için `managerTeams` otomatik atanır (sıraya bağımlı değil).
       → `Office3DScene.tsx` `teamSection()` fallback rengi sıra indeksi yerine `sessionId` hash'ini kullanır.
3. [x] Yeni CMD penceresi ~30 sn gecikmeyle görünüyor (süreç ağacı taraması 30 sn'de bir).
       → `processScanner.start()` interval'i 5000 → 2000 ms (`index.ts` + `processScanner.ts` default). Yeni pencere ~2-6 sn içinde görünür.
4. [x] Çok altajanlı ekiplerde ad etiketleri sık; gerekirse yakınlaştırmaya göre etiket boyutu.
       → `Office3DScene.tsx`: agent balonlarına kamera-mesafeye bağlı `scale(0.5-1.0)` eklendi (uzakta küçülur, yakınlaşınca normal boyut).
5. [x] Ajan Akış Grafiği ve Paralel Zaman Çizelgesi'ni yeni müdür düzeniyle tekrar görsel kontrol et (ekran görüntüsü + vision).
       → Tarayıcıda Graph ve Timeline tabları açıldı, ekran görüntüsü alındı. Yeni müdür düzeniyle eşleşmeler doğru görünüyor.
6. [x] Ofis Ayarları > Bölümler: müdür ↔ ekip bölümü eşleşmesini elle seçebilme (madde 2 ile birlikte).
       → `managerTeams` / `managerNames` alanları ve `setManagerTeam` / `setManagerName` fonksiyonları mevcut; Bölümler tabındaki select dropdown ile eşleme yapılabilir.
7. [x] Bağımsız tasarım incelemesi: tarayıcıda yerel uygulama 1453 portunda açıldı; başlık, canlı durum, oturum seçici ve Ofis Ayarları görünümü doğrulandı.
8. [x] CMD / PowerShell terminal sekmesi eklendi.
       → `src/server/terminalManager.ts`: `child_process.spawn` (stdio pipe) ile terminal oturumu yönetimi (create/list/write/resize/kill).
       → `src/server/index.ts`: `GET/POST/DELETE /api/terminals` REST endpoints + WebSocket `/ws?terminalId=` ile bidirectional terminal I/O.
       → `src/client/components/TerminalTab.tsx`: xterm.js tabanlı terminal emülatörü, çoklu terminal sekmesi, "+" ile yeni terminal, kapatma, tema duyarlı (açık/karanlık), fit adds-on.
       → `src/client/App.tsx`: 'terminal' tabı navigasyona eklendi.
9. [x] Geçmişler (History) sekmesi eklendi — tamamlanan/başarısız görevler yan tabda listelenir.
       → `src/client/components/HistoryTab.tsx`: tüm session'lardan completed/failed/idle(task'lı) ajanları toplayarak tablo halinde gösterir (proje, ajan, görev, sağlayıcı, süre, durum).
       → `src/client/App.tsx`: 'history' tabı navigasyona eklendi (Clock ikonu).
10. [x] Terminal ekranı siyah/yazı-siyah sorunu düzeltildi.
       → `TerminalTab.tsx`: `xterm/css/xterm.css` import edildi. Karanlık tema için foreground `#e5e5e5`, açık tema için `#111111`. Container'e `minHeight: 200` ve `flex: 1` eklendi (viewport h=0 sorunu giderildi).
11. [x] Header'da "Tüm Ofis" dropdown'unda anlık aktif CMD sayısı gösteriliyor (`activeCmdCount`).
12. [x] Boş masa etiketleri gizlendi (7 ajan 11 masa sorunu — sadece aktif ekiplerin masaları görünür).
       → `Office3DScene.tsx` `applyLayoutSettings()` içinde `slot.team < 0` olan adalar `visible = false`, masa plakası boş bırakıldı.
13. [x] Pencere başlığı "Arıtk Sanal Ofis" yapıldı.
       → `index.html`, `README.md`, `YAPILACAKLAR.md`, `package.json` (`name: aritk-sanal-ofis`), `src/server/index.ts` konsol mesajı, `start.bat` başlığı.
14. [x] `start.bat` — port 1453 çakışma kontrolü eklendi, ASCII temizlendi (`'cho'` hatası giderildi).
15. [x] Limitler / Kota — sadece Claude Code için görünür, NVIDIA (Nemotron) için gizlendi.
       → `src/client/components/OfficeQuotaBar.tsx`: `isClaude` kontrolü eklendi (`provider === 'claude'` veya model adında 'claude'). Claude değilse dollar bakiye, 5 saatlik/7 günlük kota barları gizlenir, "Kota Claude için özeldir" mesajı çıkar.
16. [x] Terminal (komut penceresi) tamamen yenilendi — renkler + tasarım.
       → `TerminalTab.tsx`: koyu/açık tema için tam ANSI 16 renk paleti (gece lacivert / gündüz beyaz), pencere çerçeveli kart (trafik ışıkları, durum rozeti "Bağlı/Bağlanıyor/Bağlantı yok", yazı boyutu ±, seçimi kopyala, temizle), sekme çubuğu + CMD / PowerShell açma düğmeleri, boş durum kartı.
       → Pencere tabanlı cmd.exe'nin satır yankısı yazarken görünmediği için: satır tabanlı istemci girişi (yerel yankı + Backspace düzenleme) ve cmd'nin dönen yankısını ayıklama (`stripServerEcho`).
       → `terminalManager.ts`: çıktı ring buffer (80K) + abonelik mekanizması; ilk bağlantıda `?backlog=1` ile geçmiş geri yüklenir (sekme değişiminde de). cmd.exe `/K chcp 65001>nul` ile UTF-8. Çıktı dinleyicisi artık tek yerde (çift veri yok).
       → `TerminalTab` WS otomatik yeniden bağlanır (sunucu kapansa da 5 sn arayla dener); `App.tsx` sayfa yenilenince açık terminalleri `/api/terminals`'tan geri yükler.
17. [x] Proje adı tamamen "Arıtk Sanal Ofis": kalan tüm `Claude Pulse` yazıları (i18n, README/CONTRIBUTING, hooksInstaller yorumları), `bin/aritk-sanal-ofis.mjs`, `AritkSanalOfis-Baslat.vbs` / `AritkSanalOfis-Durdur.vbs` (port 1453), varsayılan ofis adı (`PehlivanCore` → `Arıtk Sanal Ofis`, eski kayıt migrasyonu). `~/.claude-pulse` klasör yolu hook uyumluluğu için bilinçli korundu.
18. [x] Sunucu OOM çökmesi düzeltildi (her ~30 sn'de "JavaScript heap out of memory").
       → `store.ts`: olay kayıtları ve araç girdi/çıktıları kırpılarak saklanıyor (`compactEvent`), `events` 300, `prompts` 100, `tools` 400 ile sınırlı (eski tamamlananlar `pruneTools`).
       → `index.ts`: oturum güncellemeleri 150 ms'de bir toplanıp yayınlanıyor, terminal WS'leri telemetri yayınlarını almıyor.
19. [x] Limitler/Kota her görünümde: seçili oturum Hermes/NVIDIA olsa bile Claude Code'un canlı 5s/7g/bağlam/$ verisi panelde görünür (`OfficeQuotaBar`: `liveClaude` artık oturum sağlayıcısına bağlı değil; bayat veri için "SON VERİ" rozeti, canlı veri yoksa "Limit verisi bekleniyor"). Bağlam çubuğu Claude dışı oturumda o oturumun token'ını kullanır.
       → Üst menüye ayrıca canlı limit çipi eklendi (5sa / 7g mini barlar, bağlam %, $) — her sekmede görünür.
20. [x] İsimlendirme ve kurallar kalıcı: `OfficeSettings.managerProfiles: ManagerProfile[]` (ad + bölüm) eklendi.
       → `App.tsx`: `setManagerName` / `setManagerTeam` müdürün aktif sırasına göre slotu günceller (`managerKeys`); yeni pencere/eski oturum açıldığında `managerTeams[key]` yoksa profildeki ad ve bölüm kuralı uygulanır (`profile.sectionId`). Otomatik bölüm ataması da profildeki bölümü öncelikler.
21. [x] Üst tasarım/menü yenilendi: tek satırlık kompakt başlık (marka + bağlantı noktası, oturum seçici, canlı limit çipi, gruplanmış eylem çubuğu, Ofis Ayarları, Hook Kurulumu, tema, TR/EN) + sekme satırında sağda kompakt KPI hapları (5 kalın kart yerine tek satır). `App.tsx` (`quotaChip`, `actionBtnCls`, `pillBtnCls`).
22. [x] Karakterler LEGO minifig tarzına geçirildi (`Office3DScene.tsx` `buildRealisticHuman`): sarı silindir kafa + stud + saç parçası (kadında uzun saç), nokta göz + gülümseme, müdürlerde LEGO gözlük, trapez gövde (yaka + kravat baskısı, rozet), blok bacaklar, silindir kollar + C şeklinde eller. Rig pivotları korundu (oturma/yürüme/çalışma animasyonları aynı).
23. [x] İsim/metin düzenlenebilir: `officeSubtitle` (üst başlık alt yazısı) ve `signboardSubtitle` (3D duvar tabelası alt yazısı) ayarları + Ofis Ayarları > Genel alanları eklendi. Boşsa dile göre varsayılan kullanılır; `document.title` de ofis adı + alt başlıkla güncellenir. `paintWallSign(..., subtitle)` uzun yazıda fontu küçültür.
24. [x] LEGO karakterler "dijital tip" oldu: `paletteIndex % 4` varyantı (0 klasik yüz, 1 parlayan AR vizör, 2 kulaklık bandı + anten, 3 parlak camgöbeği göz), parlayan neon kravat, göğüste devre şeritleri, sağ kolda neon bileklik (`glowMat`, `cyanGlowMat`).
25. [x] Ara sıra geçen misafir karakterler (easter egg): `buildAmbientActor` → Matrix ajanı (siyah takım + güneş gözlüğü), R2 tarzı droid (beyaz/mavi silindir, kubbe, kırmızı led), Jedi (kahverengi kapüşon + parlayan yeşil ışık kılıcı), trooper (beyaz kask + siyah vizör). 7 sn sonra ilk, sonra 13-29 sn arayla (en fazla 2) yatay/dikey koridor rotalarında yürüyüp gözden kaybolurlar; droid ve trooper'ın parçaları `AmbientParts` ile animasyona bağlanır.
26. [x] Oturma hatası düzeltildi: LEGO gövdesi eski `-0.22` ofsetle sandalyenin içine gömülüyordu. `CharacterRig.sitOffsetY` eklendi (LEGO -0.11 → kalça tam oturakta); `working`, `error`, `resting` (oturan) durumları bu değeri kullanıyor. Klasik insan gövde ofseti gerekirse -0.22.
27. [x] Karakter cinsiyet/stil seçimi: `CharacterStyle = 'classic' | 'matrix' | 'jedi' | 'trooper'` (shared/types `AgentNode.characterStyle`).
       → Patron: Ofis Ayarları > Genel'de iki açılır liste (Patron Karakteri — Cinsiyet / Stil), `unified:main` atamasını günceller (`updateBossChar`).
       → Müdürler: Bölümler sekmesindeki müdür satırında Cinsiyet + Stil listeleri, `ManagerProfile.gender/style` kalıcı slotta (`setManagerGender` / `setManagerStyle`).
       → Karakterler sekmesinde her ajan satırına Stil listesi eklendi (`CharacterAssignment.characterStyle`, `applyCharAssignments` uygular).
       → `buildRealisticHuman(..., style)` artık matrix/jedi/trooper için `buildAmbientActor` modelini kullanır; görünüm değişince `rigAppearance` imzası sayesinde rig yeniden kurulur (`scene.remove` + `disposeAmbient`).
28. [x] CMD açıkken masa rengi = müdür (Hermes) rengi: aktif hermes CMD'si olan müdür takımı masası bölüm rengiyle candılLAyor (durum halkası pulse + monitör emisif).
29. [x] Bakiye / aktif CMD durumu: 3D ofisin sol-alt köşesinde "Bakiye: $X" (bedrock kalan kredi, yoksa oturum harcaması) ve hangi terminalin aktif olduğu gösteriliyor (`activeTerminalId` + `terminals`).
30. [x] Müdür devreye çıkış + Matrix dolaşma: müdür cmd açıkken müdür koltuktan kalkıp masasının etrafında gizli memuru rotası geziyor, balonunda "Düşman var mı?" görünüyor, sonra koltuğuna döner; matrix stilindeki non-müdür ajanlar da kısa bir rota dolaşıp döner.
31. [x] Hermes masa eşlemesi: aktif süreçler süreç sırasına göre değil, `proc-${pid}` oturum kimliğiyle doğru müdür ekibine bağlanıyor; masa ışığı ve devreye çıkış yalnızca ilgili ekibe uygulanıyor.

## Notlar
- Görsel doğrulama zorunlu: tsc/test/build yeşil olsa da tarayıcıda ekran görüntüsü al (`Page.bringToFront`, aksi halde 3D canvas çizilmez).
- Çok müdür testi: Tüm Ofis açıkken birkaç kez `POST /api/simulate` (simülasyonlar ~30 sn sürer).
- Arayüzde "açık CMD" ifadesi kullanılmasın (kullanıcı isteği).

## Sunucu başlatma / durdurma (bat dosyaları)

- Başlat: `start.bat` — port 1453 çakışma kontrolü yapar, ardından `node dist/server/server/index.js` çalıştırır (port 1453, ~80-90 MB bellek).
- Alternatif başlat: `wscript AritkSanalOfis-Baslat.vbs` (arka planda, port 1453).
- Durdur: `wscript AritkSanalOfis-Durdur.vbs` (port 1453'deki sunucuyu kapatır).
- Manuel: `npm start` (yani `node dist/server/server/index.js`).
- Değişikliklerin görünmesi için her build sonrası sunucunun yeniden başlatılması zorunludur.
