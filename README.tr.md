<div align="center">

# ⚡ PehlivanCore-Office

**AI Kodlama Ajanları İçin %100 Yerel 3D Sanal Ofis ve Gerçek Zamanlı Çoklu-Ajan Gözlem Merkezi**

[🇬🇧 **English**](README.md) · [🇹🇷 **Türkçe**](README.tr.md) · [Kurulum Rehberi](docs/INSTALLATION.md) · [Mimari](docs/ARCHITECTURE.md) · [Geliştirici Rehberi](docs/DEVELOPMENT.md) · [Katkı Rehberi](CONTRIBUTING.md)

[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-06b6d4.svg)](LICENSE)
[![CI](https://github.com/HuseyinPehlivanDev/PehlivanCore-Office/actions/workflows/ci.yml/badge.svg)](https://github.com/HuseyinPehlivanDev/PehlivanCore-Office/actions/workflows/ci.yml)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20.0.0-10b981.svg)](https://nodejs.org)
[![Three.js WebGL](https://img.shields.io/badge/3D-Three.js%20WebGL-6366f1.svg)](https://threejs.org)
[![%100 Yerel](https://img.shields.io/badge/Gizlilik-%25100%20Yerel-14b8a6.svg)](SECURITY.md)

</div>

---

## 🎯 Amacı Ne? — Neden PehlivanCore-Office?

Günümüzde AI destekli yazılım geliştirme tek bir sohbet penceresiyle sınırlı değil; geliştiriciler aynı anda birden fazla terminalde **Claude Code**, **OpenAI Codex CLI**, **Hermes Agent** ve paralel **alt ajanlar (subagents)** çalıştırıyor.

Sadece ham terminal loglarına bakarak şu sorulara anında yanıt bulmak zordur:
- *Bilgisayarımda şu an hangi AI ajanları aktif?*
- *Hangi alt ajan hangi dosya veya araç üzerinde çalışıyor, nerede hata oluştu?*
- *5 saatlik kota, 7 günlük kota, bağlam penceresi ve tahmini `$` maliyet durumum nedir?*

**PehlivanCore-Office**, arka planda görünmeden çalışan tüm AI CLI ajanlarını tek bakışta anlaşılır, **%100 yerel bir 3D yazılım ofisine** ve canlı gözlem paneline dönüştürür.

---

## ⚙️ Ne İş Yapar?

1. **AI Ajanlarını Canlı 3D Mühendislik Ekibi Olarak Görselleştirir:**
   - **Boss** yönetim masasından koordine eder, terminalde açık her AI süreci kendi **Team Manager** masasında oturur; görev icabı çağrılan **alt ajanlar** ise ekip masalarına yürüyüp monitörlerinde kod yazar, işi bitince **Kahve Köşesine ☕** dinlenmeye gider.
   - Monitörler çalışan araca göre renk değiştirir (`Read/Grep` camgöbeği, `Edit/Write` mor, `Bash` kehribar, hata kırmızı alarm); terminal komutlarında **Sunucu Rafı LED’leri** hızlanır.
2. **Birden Fazla AI Sağlayıcısını Otomatik Algılar ve Bağlar:**
   - **Claude Code:** Bloklamayan yaşam döngüsü hook’ları (`~/.claude/settings.json`), canlı JSONL izleyici (`~/.claude/projects/`) ve gerçek 5sa/7g kota, bağlam `%` ve `$` maliyeti için şeffaf `statusLine` aktarıcısı.
   - **OpenAI Codex CLI:** `notify` hook kurulumu (`~/.codex/config.toml`) ve canlı rollout JSONL izleyicisi (`~/.codex/sessions/`).
   - **Hermes Agent:** Node’un yerleşik `node:sqlite` modülüyle salt okunur canlı SQLite izleyicisi (`state.db`), oturum dosyası izleyicisi (`~/.hermes/sessions/`) ve webhook desteği (`POST /api/events?provider=hermes`).
   - **Sıfır Kurulumlu OS Süreç Radarı:** Bilgisayarda çalışan Claude Code, Codex CLI, Hermes Agent, Gemini CLI, Aider, OpenCode ve Ollama süreçlerini otomatik yakalar.
3. **Çoklu Görünümlerle Derin Gözlemlenebilirlik Sunar:**
   - **3D Ajan Ofisi (Three.js WebGL):** Aydınlık & Karanlık tema, özelleştirilebilir ofis adı, Boss & Team Manager profilleri, dijital LEGO karakter stilleri (`Classic`, `Matrix`, `Jedi`, `Trooper`), ülke bayrağı, 2 renkli HEX bayrak ve 4 kamera modu.
   - **Ajan Akış Grafı (DAG):** Boss → Team Managers → Alt Ajanlar → Araç Çağrıları canlı akış ağı.
   - **Paralel Zaman Çizelgesi (Gantt):** Eşzamanlı ajan kulvarları, süreler ve hata işaretleri.
   - **Analizler, Canlı Kota Çubuğu & Görev Geçmişi:** Araç dağılımı, başarı oranı, token/maliyet hesabı, 5sa/7g/bağlam göstergeleri ve tamamlanan görev geçmişi.
   - **Gömülü PTY Terminal:** Panel içinde çok sekmeli `xterm.js` + `node-pty` terminali (isteğe bağlı; `ENABLE_TERMINAL=false` ile tamamen kapatılabilir).
4. **%100 Yerel ve Güvenli Çalışır:**
   - Yalnızca `127.0.0.1` üzerinde dinler; buluta veri göndermez ve **hiçbir AI API anahtarı istemez**.

---

## 🏗️ Mimari Özet

```mermaid
flowchart LR
    CLI["AI CLI Araçları<br/>Claude · Codex · Hermes"] -->|"Bloklamayan Hooklar"| Relay["~/.claude-pulse/*-relay.mjs"]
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

### 1. Klonla ve Bağımlılıkları Kur

```bash
git clone https://github.com/HuseyinPehlivanDev/PehlivanCore-Office.git
cd PehlivanCore-Office
npm install
```

### 2. Derle ve Başlat

```bash
npm run build
npm start
```

Tarayıcıda **http://localhost:1453** adresini açın.

- **Kurulumsuz hemen dene:** Üst çubuktaki **Office Simulation** butonuna tıklayarak 9 ajanın (Claude + Codex + Hermes) 3D ofiste birlikte çalışmasını izleyin.
- **Geliştirme modu (Hot Reload):** `npm run dev` çalıştırıp **http://localhost:5173** adresini açın.
- **Dil geçişi:** Üst çubuktaki **`🇬🇧 EN | 🇹🇷 TR`** düğmesiyle dilediğiniz zaman Türkçe ve İngilizce arasında geçiş yapın.
- **Windows başlatıcıları:**
  - `start.bat` — Eksikse bağımlılık/derleme yapar, eski `1453` sürecini temizler, sunucuyu başlatır ve tarayıcıyı açar.
  - `PehlivanCore-Office-Start.vbs` / `PehlivanCore-Office-Stop.vbs` — CMD penceresi açmadan arka planda başlatır/durdurur (`npm run start:bg` / `npm run stop:bg`).

### 3. Yerel AI Araçlarını Bağla

Arayüzdeki **Hooks Setup** penceresinden tek tıkla veya terminalden:

```bash
npm run hooks:install   # Claude Code hooklarını güvenle kurar (önce .bak yedeği alır)
npm run hooks:status    # Hook kurulum durumunu denetler
npm run hooks:uninstall # Yalnızca PehlivanCore-Office hooklarını temiz şekilde kaldırır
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
| `npm run security:check` | Depodaki dosyalarda sızmış anahtar, `.env` veya yerel veri taraması yapar |
| `npm run hooks:install` | Claude Code hooklarını ve `statusLine` aktarıcısını güvenle kurar |
| `npm run hooks:status` | Claude Code / Codex / Hermes durumunu gösterir |
| `npm run hooks:uninstall` | Kurulan hookları kaldırır ve orijinal `statusLine` ayarını geri yükler |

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

- [CONTRIBUTING.md](CONTRIBUTING.md) ve [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) rehberlerini okuyun
- [Davranış Kurallarına (Code of Conduct)](CODE_OF_CONDUCT.md) uyun
- Yeni bir [Hata Bildirimi](.github/ISSUE_TEMPLATE/bug_report.yml) veya [Özellik İsteği](.github/ISSUE_TEMPLATE/feature_request.yml) açın

---

## 📄 Lisans

**MIT Lisansı** ile dağıtılmaktadır. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.

Telif Hakkı © 2026 [HuseyinPehlivanDev](https://github.com/HuseyinPehlivanDev)
