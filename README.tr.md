<div align="center">

# ⚡ Agent Head Office (`agent-head-office`)

**AI Kodlama Ajanları İçin %100 Yerel 3D Sanal Ofis ve Gerçek Zamanlı Çoklu-Ajan Gözlem Merkezi**

[🇬🇧 **English**](README.md) · [🇹🇷 **Türkçe**](README.tr.md) · [Kurulum Rehberi](docs/INSTALLATION.md) · [Mimari](docs/ARCHITECTURE.md) · [Geliştirici Rehberi](docs/DEVELOPMENT.md) · [İlk Katkı Önerileri](docs/GOOD_FIRST_ISSUES.md) · [Sürüm Rehberi](docs/RELEASING.md) · [Katkı Rehberi](CONTRIBUTING.md)

[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-06b6d4.svg)](LICENSE)
[![Sürüm](https://img.shields.io/github/v/release/Huseyinpehlivan/agent-head-office?color=10b981)](https://github.com/Huseyinpehlivan/agent-head-office/releases)
[![CI](https://github.com/Huseyinpehlivan/agent-head-office/actions/workflows/ci.yml/badge.svg)](https://github.com/Huseyinpehlivan/agent-head-office/actions/workflows/ci.yml)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20.0.0-10b981.svg)](https://nodejs.org)
[![Three.js WebGL](https://img.shields.io/badge/3D-Three.js%20WebGL-6366f1.svg)](https://threejs.org)
[![%100 Yerel](https://img.shields.io/badge/Gizlilik-%25100%20Yerel-14b8a6.svg)](SECURITY.md)

[30 saniyelik demoyu izle](docs/screenshots/agent-head-office.mp4) · [Simülasyonu dene (İngilizce)](docs/DEMO.md)

<br /><br />

<table>
  <tr>
    <td align="center">
      <img src="docs/screenshots/office-dark.png" alt="Agent Head Office — 3D Sanal Ofis (Karanlık Mod)" width="100%" />
      <br /><sub><b>🌙 Karanlık Mod — Canlı 3D Ajan Ofisi</b></sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/office-light.png" alt="Agent Head Office — 3D Sanal Ofis (Aydınlık Mod)" width="100%" />
      <br /><sub><b>☀️ Aydınlık Mod — Canlı 3D Ajan Ofisi</b></sub>
    </td>
  </tr>
</table>

</div>

---

## 🎯 Amacı Ne? — Neden Agent Head Office?

Günümüzde AI destekli yazılım geliştirme tek bir sohbet penceresiyle sınırlı değil; geliştiriciler aynı anda birden fazla terminalde **Claude Code**, **OpenAI Codex CLI**, **Hermes Agent** ve paralel **alt ajanlar (subagents)** çalıştırıyor.

Sadece ham terminal loglarına bakarak şu sorulara anında yanıt bulmak zordur:
- *Bilgisayarımda şu an hangi AI ajanları aktif?*
- *Hangi alt ajan hangi dosya veya araç üzerinde çalışıyor, nerede hata oluştu?*
- *5 saatlik kota, 7 günlük kota, bağlam penceresi ve tahmini `$` maliyet durumum nedir?*

**Agent Head Office**, arka planda görünmeden çalışan tüm AI CLI ve `.exe` ajanlarını tek bakışta anlaşılır, **%100 yerel bir 3D mühendislik ofisine** ve canlı gözlem merkezine dönüştürür — **Docker ve bulut sunucusu gerektirmez**.

---

## ⚙️ Ne İş Yapar?

1. **AI Ajanlarını Canlı 3D Mühendislik Ekibi Olarak Görselleştirir:**
   - **Boss** yönetim masasından koordine eder, terminalde açık her AI süreci kendi **Team Manager** masasında oturur; görev icabı çağrılan **alt ajanlar** ise ekip masalarına yürüyüp monitörlerinde kod yazar, işi bitince **Kahve Köşesine ☕** dinlenmeye gider.
   - Monitörler çalışan araca göre renk değiştirir (`Read/Grep` camgöbeği, `Edit/Write` mor, `Bash` kehribar, hata kırmızı alarm); terminal komutlarında **Sunucu Rafı LED’leri** hızlanır.
2. **Çoklu Görünümlerle Derin Gözlemlenebilirlik Sunar:**
   - **3D Ajan Ofisi (Three.js WebGL):** Aydınlık & Karanlık tema, özelleştirilebilir ofis tabelası (varsayılan `PehlivanCore HeadOffice`), Boss & Team Manager profilleri, dijital LEGO karakter stilleri (`Classic`, `Matrix`, `Jedi`, `Trooper`), ülke bayrağı, 2 renkli HEX bayrak ve 4 kamera modu.
   - **2D Ajan Ofisi (WebGL'siz Sade Kat Planı):** Three.js/WebGL yüklemeden Boss, Team Managers, 4 ekip bölümü, canlı 8 LED'li Sunucu Rafı ve Kahve Köşesini gösteren hafif, yüksek kontrastlı mimari kat planı sekmesi.
   - **Ajan Akış Grafı (DAG):** Boss → Team Managers → Alt Ajanlar → Araç Çağrıları canlı akış ağı.
   - **Paralel Zaman Çizelgesi (Gantt):** Eşzamanlı ajan kulvarları, süreler ve hata işaretleri.
   - **Analizler, Canlı Kota Çubuğu & Görev Geçmişi:** Araç dağılımı, başarı oranı, token/maliyet hesabı, 5sa/7g/bağlam göstergeleri ve tamamlanan görev geçmişi.
   - **Gömülü PTY Terminal:** Panel içinde çok sekmeli `xterm.js` + `node-pty` terminali (isteğe bağlı; `ENABLE_TERMINAL=false` ile tamamen kapatılabilir).
3. **%100 Yerel ve Güvenli Çalışır:**
   - Yalnızca `127.0.0.1` üzerinde dinler; buluta veri göndermez ve **hiçbir AI API anahtarı istemez**.

---

## 🔌 Desteklenen AI CLI, `.exe` ve Kanca (Hook) Matrisi

| AI Sağlayıcı / İkili | Yaşam Döngüsü Kancası (Hook) | Canlı Log / DB İzleyici | Canlı Kota (`5sa`/`7g`/`$`) | OS Süreç Radarı (`.exe` / CLI) |
| :--- | :---: | :---: | :---: | :---: |
| **Claude Code** (`claude.exe` / `claude`) | ✅ `~/.claude/settings.json` (10 olay) | ✅ `~/.claude/projects/**/*.jsonl` | ✅ `statusLine` aktarıcı | ✅ Otomatik algılanır |
| **OpenAI Codex CLI** (`codex.exe` / `codex`) | ✅ `~/.codex/config.toml` (`notify`) | ✅ `~/.codex/sessions/**/*.jsonl` | — | ✅ Otomatik algılanır |
| **Hermes Agent** (`hermes.exe` / Python) | ⚡ Webhook (`POST /api/events?provider=hermes`) | ✅ Salt okunur SQLite `state.db` + `~/.hermes/sessions/` | — | ✅ Otomatik algılanır |
| **Antigravity** (`Antigravity.exe` / `agy.exe`) | ⚡ Webhook (`POST /api/events`) | — | — | ✅ Otomatik (Ofis Müdürü) |
| **ChatGPT / Copilot / Cursor / Windsurf / LM Studio** (`.exe`) | ⚡ Webhook (`POST /api/events`) | — | — | ✅ Otomatik (Ofis Müdürü) |
| **Gemini CLI** (`gemini.exe` / `gemini`) | 🔜 Planlandı | 🔜 Planlandı | — | ✅ Otomatik algılanır |
| **Aider / OpenCode / Ollama** (`.exe` / CLI) | 🔜 Planlandı | 🔜 Planlandı | — | ✅ Otomatik algılanır |
| **Özel Yerel AI `.exe` / Program** (herhangi bir yol) | ⚡ Webhook (`POST /api/events`) | — | — | ✅ **Hook Kurulumu** içinden yol eklenebilir |

---

## 📁 Proje Klasör Yapısı

```text
agent-head-office/
├── .github/
│   ├── ISSUE_TEMPLATE/             # Yapılandırılmış Hata ve Özellik İsteği formları
│   ├── workflows/                  # Çoklu platform CI (Linux/macOS/Windows) + Etiket Release
│   ├── PULL_REQUEST_TEMPLATE.md    # PR doğrulama listesi
│   └── dependabot.yml              # Otomatik bağımlılık & Actions güncellemeleri
├── assets/
│   └── headoffice.ico              # Masaüstü kısayolu ve pencere simgesi
├── bin/
│   └── agent-head-office.mjs       # CLI (`start`, `init`, `status`, `uninstall`, `--version`)
├── docs/
│   ├── ARCHITECTURE.md             # Sistem tasarımı, veri akışı ve güvenlik modeli
│   ├── DEVELOPMENT.md              # Geliştirici rehberi ve kod haritası
│   ├── GOOD_FIRST_ISSUES.md        # 15 başlangıç katkı adayı
│   ├── INSTALLATION.md             # Windows/macOS/Linux kurulum ve kanca rehberi
│   └── RELEASING.md                # Etiket tabanlı sürüm ve paketleme rehberi
├── launchers/
│   ├── Agent-Head-Office.vbs       # Windows Start / Stop kontrol penceresi
│   ├── Agent-Head-Office-Start.vbs # Windows penceresiz arka plan başlatıcı
│   ├── Agent-Head-Office-Stop.vbs  # Windows arka plan durdurucu
│   ├── Create-Desktop-Shortcut.bat # Tek tıkla masaüstü kısayolu oluşturucu
│   └── start.bat                   # Windows etkileşimli başlatıcı
├── scripts/
│   ├── control-panel.ps1           # Windows Start / Stop GUI
│   ├── install-shortcut.mjs        # Çapraz platform masaüstü kısayol kurucu
│   ├── package-smoke.mjs           # İzole npm paket ve CLI duman testi
│   └── security-check.mjs          # Otomatik sır ve dosya hijyeni tarayıcısı
├── src/
│   ├── shared/types.ts             # Ortak TypeScript tipleri
│   ├── server/                     # Yerel HTTP/WS sunucusu, izleyiciler, süreç radarı, PTY
│   └── client/                     # React 19 + lazy 3D/2D ofis, DAG, Gantt, Terminal
├── tests/                          # Vitest birim, düzen, süreç ve güvenlik testleri
├── .env.example                    # İsteğe bağlı ortam değişkeni şablonu
├── CHANGELOG.md                    # Sürüm geçmişi
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── LICENSE                         # MIT Lisansı
├── README.md                       # İngilizce dokümantasyon
├── README.tr.md                    # Türkçe dokümantasyon
└── SECURITY.md                     # Yerel güvenlik ve bildirim politikası
```

---

## 🏗️ Mimari Özet

```mermaid
flowchart LR
    CLI["AI CLI & .exe Araçları<br/>Claude · Codex · Hermes · Gemini"] -->|"Bloklamayan Hooklar"| Relay["~/.claude-pulse/*-relay.mjs"]
    CLI -->|"JSONL / SQLite Kayıtları"| Watchers["Transcript, SQLite & Kota İzleyicileri"]
    OS["İşletim Sistemi Süreçleri"] -->|"tasklist / CIM / ps"| Radar["LiveProcessScanner"]
    Relay -->|"HTTP POST /api/events"| Server["Yerel Sunucu (127.0.0.1:1453)"]
    Watchers --> Server
    Radar --> Server
    Server <-->|"WebSocket /ws"| UI["React 19 + Three.js Arayüzü"]
    UI --> Office["3D Sanal Ofis"]
    UI --> Viz["DAG Graf · Gantt · Analiz · Geçmiş"]
    UI <-->|"node-pty"| Term["Gömülü xterm.js Terminali"]
```

Detaylı sistem tasarımı için [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) dosyasına bakın.

---

## 🚀 Hızlı Kurulum

### Gereksinimler

- **Node.js `>= 20.0.0`** (Hermes `node:sqlite` desteği için Node.js `>= 22.5` önerilir)
- **npm** (Node.js ile birlikte gelir)

### 1. Tek komutla dene

Boş bir klasörde çalıştırın. npm onay isterse paket adını ve sürümünü kontrol edin. İlk çalıştırmada internet bağlantısı gerekir.

```bash
npx --package=https://github.com/Huseyinpehlivan/agent-head-office/releases/download/v1.1.1/huseyinpehlivan-agent-head-office-1.1.1.tgz agent-head-office start
```

**http://127.0.0.1:1453** adresini açın. Durdurmak için terminalde Ctrl+C tuşlarına basın. Paket hazır derlenmiştir. [GitHub Packages ile kalıcı kurulum](docs/INSTALLATION.md#github-packages) için ayrı yönergeyi izleyin.

### 2. Kaynak koddan çalıştır (geliştiriciler için)

Kodu değiştirecekseniz ilk adımı atlayıp şu komutları kullanın.

```bash
git clone https://github.com/Huseyinpehlivan/agent-head-office.git
cd agent-head-office
npm ci
npm run build
npm start
```

Tarayıcıda **http://127.0.0.1:1453** adresini açın. Aşağıdaki npm betikleri ve başlatıcılar depo klasöründe çalışır.

- **Örnek verilerle dene:** Üst çubuktaki **Office Simulation** butonuna tıklayarak 9 ajanın (Claude + Codex + Hermes) 3D ofiste birlikte çalışmasını izleyin.
- **Geliştirme modu (Hot Reload):** `npm run dev` çalıştırıp **http://localhost:5173** adresini açın.
- **Dil geçişi:** Üst çubuktaki **`🇬🇧 EN | 🇹🇷 TR`** düğmesiyle dilediğiniz zaman Türkçe ve İngilizce arasında geçiş yapın.
- **Masaüstü Başlat / Durdur Kısayolu (`HeadOffice`):** `npm run shortcut:install` çalıştırın (veya `launchers/Create-Desktop-Shortcut.bat` dosyasına çift tıklayın / **Hook Kurulumu** içinden **Kısayol Oluştur**’a basın); masaüstünüzde **Start / Stop / Panel Aç** butonlu pencereyi açan **HeadOffice** kısayolu oluşur.
- **Windows başlatıcıları (`launchers/`):**
  - `launchers/Agent-Head-Office.vbs` — Doğrudan Start / Stop kontrol penceresini (`HeadOffice Control`) açar.
  - `launchers/start.bat` — Eksikse bağımlılık/derleme yapar, eski `1453` sürecini temizler, sunucuyu başlatır ve tarayıcıyı açar.
  - `launchers/Agent-Head-Office-Start.vbs` / `launchers/Agent-Head-Office-Stop.vbs` — CMD penceresi açmadan arka planda başlatır/durdurur (`npm run start:bg` / `npm run stop:bg`).

### 3. Yerel AI Araçlarını Bağla

Arayüzdeki **Hooks Setup** penceresinden tek tıkla veya depo klasöründe şu komutları çalıştırarak bağlanın.

```bash
npm run hooks:install   # Claude Code hooklarını güvenle kurar (önce .bak yedeği alır)
npm run hooks:status    # Hook kurulum durumunu denetler
npm run hooks:uninstall # Yalnızca Agent Head Office hooklarını temiz şekilde kaldırır
```

Tüm işletim sistemleri, Codex CLI, Hermes Agent ve sorun giderme için **[docs/INSTALLATION.md](docs/INSTALLATION.md)** rehberine göz atın.

---

## ⚙️ Ortam Değişkenleri

Varsayılanları değiştirmek için [`.env.example`](.env.example) dosyasını örnek alabilirsiniz (hiçbir API anahtarı gerekmez):

| Değişken | Varsayılan | Açıklama |
| :--- | :--- | :--- |
| `PORT` | `1453` | Yerel HTTP & WebSocket sunucu portu |
| `HOST` | `127.0.0.1` | Dinlenecek ağ arayüzü (yerel güvenlik için `127.0.0.1` bırakın) |
| `ENABLE_TERMINAL` | `true` | `false` yapıldığında gömülü PTY terminal uç noktaları tamamen kapanır |
| `ALLOWED_ORIGINS` | *(boş)* | İsteğe bağlı virgülle ayrılmış ek izinli tarayıcı origin listesi |

---

## 🛠️ Komutlar

| Komut | Açıklama |
| :--- | :--- |
| `npm run dev` | Yerel sunucuyu (`:1453`) ve Vite geliştirme arayüzünü (`:5173`) birlikte başlatır |
| `npm run build` | İstemci (`dist/client`) ve sunucu (`dist/server`) üretim derlemesini alır |
| `npm start` | Derlenmiş uygulamayı `http://127.0.0.1:1453` üzerinde başlatır |
| `npm run typecheck` | TypeScript tip denetimini çalıştırır (`tsc --noEmit`) |
| `npm test` | Vitest birim ve güvenlik testlerini çalıştırır |
| `npm run test:package` | npm paketini oluşturup izole ortamda CLI + sunucu açılışını doğrular |
| `npm run security:check` | Depodaki dosyalarda sızmış anahtar, `.env` veya yerel veri taraması yapar |
| `npm run hooks:install` | Claude Code hooklarını ve `statusLine` aktarıcısını güvenle kurar |
| `npm run hooks:status` | Claude Code / Codex / Hermes durumunu gösterir |
| `npm run hooks:uninstall` | Kurulan hookları kaldırır ve orijinal `statusLine` ayarını geri yükler |
| `npm run shortcut:install` | Masaüstüne **HeadOffice** Start / Stop kısayolu oluşturur (Win / macOS / Linux) |
| `npm run shortcut:uninstall` | Masaüstündeki **HeadOffice** kısayolunu kaldırır |

---

## 🔒 Gizlilik ve Güvenlik

- **%100 Localhost:** Sunucu varsayılan olarak yalnızca `127.0.0.1` üzerinde dinler.
- **Origin Doğrulaması (CSRF / CSWSH Koruması):** Harici web sitelerinden gelen çapraz kaynaklı HTTP ve WebSocket istekleri engellenir.
- **Dizin Geçişi ve Gövde Sınırı Koruması:** Statik dosyalarda `path.relative` kontrolü, 2 MB JSON üst sınırı ve standart güvenlik başlıkları uygulanır.
- **Otomatik Güvenlik Taraması:** `npm run security:check` her GitHub Actions CI çalıştırmasında otomatik denetlenir.

Güvenlik bildirimleri ve yerel güvenlik modeli için [SECURITY.md](SECURITY.md) dosyasını inceleyin.

---

## 🤝 Katkıda Bulunma

Tüm geliştiricilerin katkılarına açığız!

- [CONTRIBUTING.md](CONTRIBUTING.md), [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) ve [docs/GOOD_FIRST_ISSUES.md](docs/GOOD_FIRST_ISSUES.md) rehberlerini okuyun
- Sürüm ve etiketleme süreci için [docs/RELEASING.md](docs/RELEASING.md) dosyasına bakın
- [Davranış Kurallarına (Code of Conduct)](CODE_OF_CONDUCT.md) uyun
- Yeni bir [Hata Bildirimi](.github/ISSUE_TEMPLATE/bug_report.yml) veya [Özellik İsteği](.github/ISSUE_TEMPLATE/feature_request.yml) açın

---

## 📄 Lisans

**MIT Lisansı** ile dağıtılmaktadır. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.

Telif Hakkı © 2026 [huseyinpehlivan](https://github.com/huseyinpehlivan)
