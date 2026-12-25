<div align="center">

# ⚡ Arıtk Sanal Ofis — 3D Canlı Ajan Sanal Ofisi

**Claude Code, OpenAI Codex CLI ve Hermes Agent İçin %100 Yerel 3D Sanal Ofis ve Gerçek Zamanlı Çoklu-Ajan Gözlem Paneli**

[🇬🇧 **English**](README.md) · [🇹🇷 **Türkçe**](README.tr.md) · [Kurulum Rehberi](docs/INSTALLATION.md) · [Mimari](docs/ARCHITECTURE.md) · [Geliştirici Rehberi](docs/DEVELOPMENT.md) · [Katkı Rehberi](CONTRIBUTING.md)

[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-06b6d4.svg)](LICENSE)
[![CI](https://github.com/HuseyinPehlivanDev/claude-pulse/actions/workflows/ci.yml/badge.svg)](https://github.com/HuseyinPehlivanDev/claude-pulse/actions/workflows/ci.yml)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20.0.0-10b981.svg)](https://nodejs.org)
[![Three.js WebGL](https://img.shields.io/badge/3D-Three.js%20WebGL-6366f1.svg)](https://threejs.org)
[![%100 Yerel](https://img.shields.io/badge/Gizlilik-%25100%20Yerel-14b8a6.svg)](SECURITY.md)

</div>

---

**Arıtk Sanal Ofis**, bilgisayarınızda yerel olarak çalışan **Claude Code**, **OpenAI Codex CLI**, **Hermes Agent** ve paralel **alt ajanlarınızı (subagents)** canlı bir **3D yazılım ofisi** ortamında görselleştirir.

Masalarında oturan ekip müdürleri, görev icabı çağrıldığında masasına yürüyüp kod yazan ve işi bitince kahve molasına çıkan alt ajanlar, araç türüne göre parlayan monitörler, canlı kota/bağlam göstergeleri, **Ajan Akış Grafı (DAG)**, **Paralel Zaman Çizelgesi (Gantt)**, **Analiz Grafikleri** ve **Gömülü Terminal** tek bir yerel panelde birleşir.

> 🔒 **%100 Yerel (`127.0.0.1`):** Hiçbir bulut sunucusuna veri göndermez, harici telemetri içermez ve API anahtarı istemez.

---

## ✨ Öne Çıkan Özellikler

- **🏢 İnteraktif 3D Sanal Ofis (Three.js WebGL):**
  - **Gerçekçi Ofis Atmosferi & Aydınlık/Karanlık Tema:** Meşe parke zemin, panoramik şehir manzaralı cam pencere, canlı duvar saati, aktiviteye göre hızlanan sunucu rafı LED’leri, kahve köşesi ve özelleştirilebilir duvar tabelası ile ülke/2-renkli HEX bayrakları.
  - **Role Duyarlı Ajan Davranışı:** Patron, Ekip Müdürleri ve terminal üzerinden açık olan tüm ajanlar daima masalarında oturur; yalnızca görev icabı çağrılan alt ajanlar masalarına yürür, işi bitince sevinç hareketi yapıp **Kahve Köşesine ☕** dinlenmeye gider.
  - **Özelleştirilebilir Karakterler ve Bölümler:** LEGO esintili dijital karakter stilleri (`Klasik`, `Matrix`, `Jedi`, `Trooper`), cinsiyet seçimi, ekip bölümleri, masa adları ve kalıcı müdür profilleri.
  - **Kamera Modları & Yüzen Bilgi Balonları:** 360° döndürme/yakınlaştırma, İzometrik, Kuşbakışı ve Aktif Ajanı Takip Et modları.
- **🤖 Çoklu AI Sağlayıcı Desteği & Otomatik Süreç Radarı:**
  - **Claude Code:** Bloklamayan yaşam döngüsü hook’ları (`~/.claude/settings.json`), canlı JSONL izleyici (`~/.claude/projects/`) ve gerçek 5 saatlik / 7 günlük limit, bağlam `%` ve oturum maliyeti (`$`) için şeffaf `statusLine` aktarıcısı.
  - **OpenAI Codex CLI:** `notify` hook kurulumu (`~/.codex/config.toml`) ve canlı rollout JSONL izleyicisi (`~/.codex/sessions/`).
  - **Hermes Agent:** Node’un yerleşik `node:sqlite` modülüyle salt okunur canlı SQLite izleyicisi (`state.db`), oturum dosyası izleyicisi (`~/.hermes/sessions/`) ve webhook desteği (`POST /api/events?provider=hermes`).
  - **Otomatik Terminal AI Radarı:** Bilgisayarda çalışan Claude, Codex, Hermes, Gemini CLI, Aider, OpenCode ve Ollama süreçlerini süreç ağacı analiziyle otomatik algılar.
- **📊 Eksiksiz Gözlem Sekmeleri:**
  - **Ajan Akış Grafı (DAG):** Ana ajan → alt ajanlar → araç çağrıları canlı akış ağı.
  - **Paralel Zaman Çizelgesi (Gantt):** Eşzamanlı ajan kulvarları, süreler ve hata işaretleri.
  - **Analizler & Canlı Kota Çubuğu:** Araç dağılımı, ortalama süre, başarı oranı, token/maliyet hesabı ve canlı 5 saatlik / 7 günlük / bağlam penceresi göstergeleri.
  - **Geçmiş & Gömülü Terminal:** Tamamlanan görev geçmişi ve `xterm.js` + `node-pty` tabanlı etkileşimli terminal sekmesi (istenirse `ENABLE_TERMINAL=false` ile tamamen kapatılabilir).
- **🌐 Çift Dil Desteği (`🇹🇷 TR | 🇬🇧 EN`) & 9 Ajanlı Simülasyon:**
  - Üst çubuktan tek tıkla Türkçe ve İngilizce arasında anında geçiş yapabilirsiniz.
  - Kurulum yapmadan denemek için **Ofis Simülasyonu** butonuyla 9 ajanın (Claude + Codex + Hermes) birlikte çalışmasını anında izleyebilirsiniz.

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

Detaylı mimari tasarım için [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) dosyasına göz atın.

---

## 🚀 Hızlı Kurulum

### Gereksinimler

- **Node.js `>= 20.0.0`** (Hermes `node:sqlite` desteği için Node.js `>= 22.5` önerilir)
- **npm** (Node.js ile birlikte gelir)

### 1. Klonla ve Bağımlılıkları Kur

```bash
git clone https://github.com/HuseyinPehlivanDev/claude-pulse.git
cd claude-pulse
npm install
```

### 2. Derle ve Başlat

```bash
npm run build
npm start
```

Tarayıcıda **http://localhost:1453** adresini açın.

- **Hemen dene:** Üst çubuktaki **Ofis Simülasyonu** butonuna tıklayarak 9 ajanın canlı çalışmasını izleyin.
- **Geliştirme modu (Hot Reload):** `npm run dev` çalıştırıp **http://localhost:5173** adresini açın.
- **Windows tek tıkla başlatıcılar:**
  - `start.bat` — Eksikse bağımlılık/derleme yapar, eski `1453` sürecini temizler, sunucuyu başlatır ve tarayıcıyı açar.
  - `AritkSanalOfis-Baslat.vbs` / `AritkSanalOfis-Durdur.vbs` — CMD penceresi açmadan arka planda başlatır/durdurur (`npm run start:bg` / `npm run stop:bg`).

### 3. Yerel AI Araçlarını Bağla

Arayüzdeki **Hook Kurulumu** penceresinden tek tıkla veya terminalden:

```bash
npm run hooks:install   # Claude Code hooklarını güvenle kurar (önce .bak yedeği alır)
npm run hooks:status    # Hook kurulum durumunu denetler
npm run hooks:uninstall # Yalnızca Arıtk Sanal Ofis hooklarını temiz şekilde kaldırır
```

Tüm işletim sistemleri, Codex CLI, Hermes Agent ve ortam değişkenleri için **[docs/INSTALLATION.md](docs/INSTALLATION.md)** rehberine bakın.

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
- **Dizin Geçişi ve Gövde Sınırı Koruması:** Statik dosyalarda `path.relative` kontrolü, 2 MB JSON üst sınırı ve standart güvenlik başlıkları (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) uygulanır.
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
