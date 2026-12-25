# ⚡ Arıtk Sanal Ofis — 3D Canlı Ajan Ofisi

**Claude Code ve Çoklu-Ajan Çalışmaları İçin Gerçek Zamanlı 3D Ofis ve Gözlem Paneli**

[🇬🇧 English README](README.en.md) · [Mimari](#mimari) · [Hızlı Kurulum](#hızlı-kurulum) · [Komutlar](#komutlar) · [Katkı](CONTRIBUTING.md)

[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-cyan.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20.0.0-emerald.svg)](https://nodejs.org)
[![Three.js 3D](https://img.shields.io/badge/3D-Three.js%20WebGL-indigo.svg)](https://threejs.org)
[![%100 Yerel](https://img.shields.io/badge/Gizlilik-%25100%20Yerel-teal.svg)](#gizlilik-ve-güvenlik)

---

**Arıtk Sanal Ofis**, bilgisayarınızda yerel olarak çalışan **Claude Code** ve paralel **alt ajanlarının (subagents)** yaptığı işleri sanki gerçek bir yazılım ofisindeki geliştiriciler çalışıyormuş gibi **canlı 3D ofis ortamında** görselleştirir.

Masalar, parlayan bilgisayar monitörleri, klavyede kod yazan hareketli 3D karakterler, sunucu rafı, mimari yazı tahtası ve kahve köşesi ile ajanların anlık çalışmalarını izleyin — üstelik yanında tam kapsamlı **Ajan Akış Grafı (DAG)**, **Paralel Zaman Çizelgesi (Gantt)** ve **Analiz Grafikleri** ile birlikte!

%100 yerel (`127.0.0.1`) çalışır; hiçbir veri bilgisayarınızdan dışarı çıkmaz.

## ✨ Öne Çıkan Özellikler

- **🏢 İnteraktif 3D Ajan Ofisi (Three.js WebGL):**
  - **Gerçekçi PBR 3D Ofis & Aydınlık/Karanlık Tema:** Meşe parke zemin, dokuma halılar, panoramik şehir manzaralı cam pencere, canlı analog duvar saati, kitaplık, buharı tüten kahve köşesi, kanepe, sunucu rafı ve `RoomEnvironment` gerçekçi ışık yansımaları. **Aydınlık (Gündüz)** ve **Karanlık (Gece)** tema geçişiyle hem arayüz hem 3D ofis atmosferi anında değişir.
  - **Özelleştirilebilir Ofis, Patron ve Duvar Bayrakları:** Üst çubuktaki **Ofis Ayarları** panelinden ofis duvar tabelasını (varsayılan **PehlivanCore**), ana ajan adını (varsayılan **Patron Hüseyin**), hafif dalgalanan **ülke bayrağını** (varsayılan **Türkiye**) ve **2 renkli duvar bayrağını** (varsayılan **Sarı `#FDB912` – Kırmızı `#A90432`**) renk seçici veya HEX renk koduyla anlık değiştirebilirsiniz.
  - **Gerçekçi İnsan Hareketleri:** Yeni bir alt ajan başladığında Patron masasından kendi çalışma masasına **yürüyerek** gider, sandalyesine oturur ve **klavyede canlı şekilde kod yazar**.
  - **Canlı Bilgisayar Ekranları:** Her masadaki monitör, o an çalışan araca göre renk değiştirir ve ekranda akan kod/terminal animasyonu gösterir (`Read/Grep` camgöbeği, `Edit/Write` mor, `Bash` kehribar, hata durumunda kırmızı alarm!).
  - **Görev Aktarım Efektleri:** Ana ajan bir alt ajana görev verdiğinde parlayan veri paketleri havada masaya doğru uçar; `Bash` komutları çalıştığında ofisteki **Sunucu Rafı LED’leri** hızlanır.
  - **Kahve Molası ☕:** Görevini başarıyla bitiren ajanlar masasında sevinç hareketi yapar, ardından kalkıp **Kahve Köşesine** yürüyerek dinlenir.
  - **3D Yüzen Türkçe Balonlar & Kamera Modları:** Her karakterin başının üstünde anlık ne yaptığını gösteren Türkçe bilgi balonu, fare ile 360° döndürme/yakınlaştırma, **İzometrik**, **Kuşbakışı** ve **Aktif Ajanı Takip Et** kamera modları.
- **🔀 Canlı Ajan Akış Grafı (DAG):** Ana ajan → alt ajanlar → araç çağrıları arasındaki canlı akış ağı.
- **📊 Paralel Zaman Çizelgesi (Gantt) & Analiz Grafikleri:** Eşzamanlı çalışan ajan kulvarları, araç dağılımı, ortalama süreler, başarı oranı ve tahmini token/maliyet.
- **📡 Otomatik CMD / Terminal AI Algılama (Sıfır Kurulum):** Bilgisayarında CMD, PowerShell veya herhangi bir terminalde çalışan **Claude Code**, **OpenAI Codex CLI**, **Hermes Agent**, **Gemini CLI**, **Aider**, **OpenCode** ve **Ollama** süreçlerini 3.5 saniyede bir otomatik algılayıp canlı 3D ofisteki masalara yerleştirir!
- **🔌 Çoklu AI Sağlayıcı Desteği (Claude Code · OpenAI Codex CLI · Hermes Agent):**
  - **Claude Code:** `~/.claude/settings.json` hook kurulumu + `~/.claude/projects/**/*.jsonl` izleyici.
  - **OpenAI Codex CLI:** `~/.codex/config.toml` `notify` hook kurulumu + `~/.codex/sessions/**/*.jsonl` canlı rollout izleyici.
  - **Hermes Agent:** `~/.hermes/sessions/*.jsonl` / `*.json` otomatik izleyici + `POST /api/events?provider=hermes` webhook desteği.
- **📐 Çalışan Ajan Sayısına Göre Dinamik Genişleyen 3D Ofis:** Ajan sayısı arttıkça ofis zemini, duvarı, tavan LED ışıkları ve yeni 3’lü ergonomik masa sıraları gerçek zamanlı olarak otomatik genişler.
- **🎬 Dahili 9 Ajanlı Çoklu-AI Simülasyonu:** Tek tıkla Claude, Codex ve Hermes ajanlarının genişleyen 3D ofiste birlikte çalışmasını canlı izleyebilirsiniz.
  - **Canlı Limitler & Kota Monitörü:** 3D ofisin sağ alt köşesinde anlık güncellenen **Saatlik Kota**, **Haftalık Kota**, **İş Operasyon Bağlamı (200K / 500K / 1M)** ve **Tahmini \$ Karşılığı** barları (Ofis Ayarlarından limitler özelleştirilebilir).
  - **🌐 🇹🇷 TR | 🇬🇧 EN Dil Modu:** Varsayılan Türkçe açılır; üst çubuktaki bayrak sembollü geçişle tüm arayüz ve 3D ofis tabelası anında İngilizceye geçebilir.

---

## 🏗️ Mimari

```mermaid
flowchart LR
    CC["Claude Code CLI"] -->|"Yaşam Döngüsü Hookları"| Relay["~/.claude-pulse/hook-relay.mjs"]
    CC -->|"Oturum Kayıtları"| JSONL["~/.claude/projects/*.jsonl"]
    Relay -->|"HTTP POST /api/events"| Server["Arıtk Sanal Ofis Yerel Sunucu (127.0.0.1:1453)"]
    JSONL -->|"Canlı Dosya İzleyici"| Server
    Server -->|"WebSocket /ws"| UI["React + Three.js 3D Dashboard"]
    UI --> Office["3D Ajan Ofisi (WebGL)"]
    UI --> Graph["Ajan Akış Grafı & Gantt"]
    UI --> Charts["Analiz Grafikleri"]
```

---

## 🚀 Hızlı Kurulum

### 1. Klonla ve Bağımlılıkları Kur

```bash
git clone https://github.com/HuseyinPehlivanDev/claude-pulse.git
cd claude-pulse
npm install
```

### 2. Bilgisayarında Başlat

**Windows’ta CMD penceresi olmadan (arka planda gizli) başlatma:**
- Klasördeki **`AritkSanalOfis-Baslat.vbs`** dosyasına çift tıklayın (veya `npm run start:bg` çalıştırın) — hiçbir CMD penceresi açılmadan sunucu arka planda başlar ve tarayıcı otomatik açılır!
- Durdurmak için **`AritkSanalOfis-Durdur.vbs`** dosyasına çift tıklayın (veya `npm run stop:bg`).

**Tek sunucu (terminalde):**
```bash
npm run build
npm start
```
Tarayıcıda **http://localhost:1453** adresini açın.

**Geliştirme modu (hot reload):**
```bash
npm run dev
```
Tarayıcıda **http://localhost:5173** adresini açın.

### 3. Yerel Claude Code’u Bağla

- **Arayüzden:** Üst çubuktaki **Hook Kurulumu** butonuna tıklayıp **Hookları Otomatik Kur** seçin.
- **Terminalden:**
```bash
npm run hooks:install
```

Artık herhangi bir projede `claude` çalıştırdığınızda ajanlar 3D ofisteki masalarına gelip çalışmaya başlayacaktır!

> 💡 **Hemen denemek için:** Arayüzdeki **Ofis Simülasyonu** butonuna tıklayın ve 5 ajanın canlı olarak masalarına yürüyüp kod yazmasını izleyin.

---

## 🛠️ Komutlar

| Komut | Açıklama |
| :--- | :--- |
| `npm run dev` | Yerel sunucuyu (`:1453`) ve geliştirme arayüzünü (`:5173`) birlikte başlatır |
| `npm run build` | 3D arayüzü ve TypeScript sunucusunu derler |
| `npm start` | Derlenmiş uygulamayı `http://localhost:1453` üzerinde başlatır |
| `npm run hooks:install` | Claude Code hooklarını otomatik kurar (mevcut ayarları yedekler) |
| `npm run hooks:status` | Hook kurulum durumunu kontrol eder |
| `npm run hooks:uninstall` | Sadece Arıtk Sanal Ofis hooklarını temiz şekilde kaldırır |
| `npm test` | Birim testlerini çalıştırır |

---

## 🔒 Gizlilik ve Güvenlik

- **%100 Localhost:** Sunucu yalnızca `127.0.0.1` üzerinde dinler; dışarıya hiçbir telemetri gönderilmez.
- **Bloklamayan Hook Yapısı:** Panel kapalıyken hook aktarıcısı sessizce `0` koduyla kapanır, Claude Code’u asla bekletmez.
- **Güvenli Ayar Yedeği:** Hook kurulumu öncesi `~/.claude/settings.json.claude-pulse.bak` yedeği otomatik oluşturulur.

---

## 📄 Lisans

MIT © 2026 [HuseyinPehlivanDev](https://github.com/HuseyinPehlivanDev)