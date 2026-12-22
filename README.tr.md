# ⚡ Claude Pulse

**Claude Code ve Çoklu-Ajan Çalışmaları İçin Gerçek Zamanlı Görselleştirme Paneli**

[🇬🇧 English README](README.md) · [Mimari](#mimari) · [Hızlı Kurulum](#hızlı-kurulum) · [Komutlar](#komutlar)

---

**Claude Pulse**, bilgisayarınızda yerel olarak çalışan **Claude Code** oturumlarını ve paralel **alt ajanlarını (subagents)** anlık olarak grafikleştirir ve izlemenizi sağlar.

%100 yerel (`127.0.0.1`) çalışır; hiçbir veri bilgisayarınızdan dışarı çıkmaz.

## ✨ Özellikler

- **Canlı Ajan Akış Grafı (DAG):** Ana Claude Ajanı, paralel çalışan Alt Ajanlar (`Explore`, `Plan`, `general-purpose` vb.) ve çağrılan tüm araçlar (`Read`, `Grep`, `Glob`, `Edit`, `Write`, `Bash`) animasyonlu bağlantılarla canlı ağaç/graf olarak çizilir.
- **Paralel Zaman Çizelgesi (Gantt / Swimlane):** Hangi ajanın hangi saniyede eşzamanlı olarak hangi aracı çalıştırdığını ve darboğazları anında görün.
- **Analiz & İstatistik Grafikleri:** Araç kullanım dağılımı, ortalama süreler, ajan iş yükü karşılaştırması, anlık aktivite grafiği, başarı/hata oranı ve tahmini token/maliyet.
- **Canlı Olay Akışı & Müfettiş:** Her ajan veya araç düğümüne tıklayarak girdi (input), çıktı (output), hata mesajı ve süresini inceleyin.
- **Çift Veri Kaynağı (Hibrit):**
  1. **Tek Tıkla Claude Code Hook Kurulumu:** `~/.claude/settings.json` yedeğini alarak güvenli ve Claude Code’u asla bloklamayan yerel bir aktarıcı kurar.
  2. **Otomatik JSONL Transcript İzleyici:** `~/.claude/projects/` altındaki mevcut oturumları da otomatik tarayıp görselleştirebilir.
- **Dahili Simülasyon Modu:** Claude Code açık değilken bile **Simülasyon Başlat** butonuyla 5 ajanlı paralel bir senaryoyu canlı izleyebilirsiniz.
- **Türkçe / İngilizce Arayüz (`TR / EN`):** Üst çubuktan tek tıkla dil değiştirin.

---

## 🏗️ Mimari

```mermaid
flowchart LR
    CC["Claude Code CLI"] -->|"Yaşam Döngüsü Hookları"| Relay["~/.claude-pulse/hook-relay.mjs"]
    CC -->|"Oturum Kayıtları"| JSONL["~/.claude/projects/*.jsonl"]
    Relay -->|"HTTP POST /api/events"| Server["Claude Pulse Yerel Sunucu (127.0.0.1:4318)"]
    JSONL -->|"Canlı Dosya İzleyici"| Server
    Server -->|"WebSocket /ws"| UI["React + Vite Arayüzü"]
```

---

## 🚀 Hızlı Kurulum

```bash
git clone https://github.com/HuseyinPehlivanDev/claude-pulse.git
cd claude-pulse
npm install
```

### Çalıştırma

**Geliştirme modu:**
```bash
npm run dev
```
Tarayıcıda **http://localhost:5173** adresini açın.

**Tek sunucu (Production) modu:**
```bash
npm run build
npm start
```
Tarayıcıda **http://localhost:4318** adresini açın.

### Claude Code Bağlantısı

Arayüzdeki **Hook Kurulumu** butonuna tıklayıp **Hookları Otomatik Kur** diyebilir veya terminalden çalıştırabilirsiniz:

```bash
npm run hooks:install
```

Artık herhangi bir projede `claude` çalıştırdığınızda ajanlar ve araçlar anlık olarak grafiklerde belirecektir.

---

## 🛠️ Komutlar

| Komut | Açıklama |
| :--- | :--- |
| `npm run dev` | Yerel sunucuyu (`:4318`) ve arayüzü (`:5173`) birlikte başlatır |
| `npm run build` | Frontend ve backend derlemesini yapar |
| `npm start` | Derlenmiş uygulamayı `http://localhost:4318` üzerinde başlatır |
| `npm run hooks:install` | Claude Code hooklarını otomatik kurar (mevcut ayarları yedekler) |
| `npm run hooks:status` | Hook kurulum durumunu gösterir |
| `npm run hooks:uninstall` | Sadece Claude Pulse hooklarını temiz şekilde kaldırır |
| `npm test` | Birim testlerini çalıştırır |

---

## 📄 Lisans

MIT © 2026 [HuseyinPehlivanDev](https://github.com/HuseyinPehlivanDev)
