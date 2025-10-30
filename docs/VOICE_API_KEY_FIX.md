# Voice Integration - API Key Sorununu Çözme

## 🔴 Tespit Edilen Sorun

API sunucusu çalışıyor ancak Google AI API anahtarı ile bağlantı kurulamıyor:

```
[404 Not Found] models/gemini-pro is not found for API version v1
```

**ÇÖZÜLDÜ:** Model ismi güncellenmiş durumda. Şu modeller test edildi:
- ✅ gemini-2.0-flash (ÇALIŞIYOR - Önerilen)
- ⚠️ gemini-1.5-flash (Eski model)
- ⚠️ gemini-1.5-pro (Eski model)
- ⚠️ gemini-pro (Eski model)

## 🔍 Sorunun Nedenleri

1. **API Anahtarı Geçersiz veya Süresi Dolmuş**
2. **API Anahtarı Generative Language API için etkinleştirilmemiş**
3. **API Anahtarı yanlış Google servisi için oluşturulmuş** (örn. sadece Maps için)
4. **API kotası tükenmiş**
5. **Bölgesel kısıtlamalar**

## ✅ Çözüm Adımları

### Seçenek 1: Yeni API Anahtarı Al (Önerilen)

1. **Google AI Studio'ya Git**
   ```
   https://aistudio.google.com/app/apikey
   ```

2. **Google hesabınla giriş yap**

3. **"Create API key" butonuna tıkla**

4. **Yeni proje oluştur veya mevcut projeyi seç**

5. **API anahtarını kopyala**

6. **`api/.env` dosyasını güncelle:**
   ```env
   GOOGLE_AI_API_KEY=BURAYA_YENİ_ANAHTARI_YAPISTIR
   GOOGLE_AI_MODEL=gemini-2.0-flash
   ```

7. **API sunucusunu yeniden başlat:**
   ```bash
   # Mevcut sunucuyu durdur (Ctrl+C)
   cd api
   npm start
   ```

### Seçenek 2: Mevcut Anahtarı Etkinleştir

1. **Google Cloud Console'a git**
   ```
   https://console.cloud.google.com/
   ```

2. **Projenizi seçin**

3. **"APIs & Services" → "Library" bölümüne git**

4. **"Generative Language API" ara**

5. **"ENABLE" butonuna tıkla**

6. **Birkaç dakika bekle**

7. **API sunucusunu yeniden başlat**

### Seçenek 3: API Anahtarı Olmadan Çalıştır (Geçici)

Sesli özellikler devre dışı kalır ama diğer tüm özellikler çalışır:

1. **`api/.env` dosyasında yorum satırı yap:**
   ```env
   # GOOGLE_AI_API_KEY=AIzaSyDV3bkUxdVb7LCe7TE3cKRqwX9i1jwYk1U
   # GOOGLE_AI_MODEL=gemini-1.5-flash
   ```

2. **API sunucusunu yeniden başlat**

3. **Sesli özellikler şu hata mesajını döner:**
   ```
   "GOOGLE_AI_API_KEY is not configured on the API server."
   ```

## 🧪 API Anahtarını Test Et

Yeni anahtarı aldıktan sonra test et:

```bash
cd api
node test-voice-ai-only.js
```

Beklenen çıktı:
```
✅ Test 1: Voice Command Interpretation PASSED
✅ Test 2: Voice Transcript Analysis PASSED
✅ Test 3: Audio Format Support PASSED
```

## 📊 Sesli Özellikler Durumu

| Özellik | API Anahtarı Olmadan | API Anahtarı İle |
|---------|---------------------|------------------|
| Dashboard | ✅ Çalışır | ✅ Çalışır |
| Vardiya Planlama | ✅ Çalışır | ✅ Çalışır |
| Personel Yönetimi | ✅ Çalışır | ✅ Çalışır |
| Araç Takibi | ✅ Çalışır | ✅ Çalışır |
| **Voice Command Center** | ❌ Çalışmaz | ✅ Çalışır |
| **Mayor Briefing** | ❌ Çalışmaz | ✅ Çalışır |
| **Voice Inbox** | ❌ Çalışmaz | ✅ Çalışır |

## 🔐 Güvenlik Notları

### Yeni API Anahtarını Güvende Tut

1. **Asla Git'e commit etme**
   - `.env` dosyası `.gitignore`'da olmalı ✅

2. **Paylaşma**
   - API anahtarını başkalarıyla paylaşma
   - Ekran görüntülerinde gizle

3. **Rotasyon**
   - Düzenli olarak yenile (3-6 ayda bir)
   - Şüpheli aktivite varsa hemen değiştir

4. **Üretim İçin**
   - Secrets Manager kullan (AWS Secrets Manager, Azure Key Vault)
   - Environment variables ile enjekte et

## 💰 API Maliyet Kontrolü

### Ücretsiz Kota (Free Tier)
- **60 request / dakika**
- **1,500 request / gün**
- **Aylık limit yok** (süresiz ücretsiz)

### Kotayı Kontrol Et
```
https://aistudio.google.com/app/apikey
```
- "API key" sayfasından "Usage" tab'ına bak

### Kota Aşımını Önle

1. **Rate limiting ekle** (backend'de)
2. **Caching kullan** (aynı sorular için)
3. **Batch requests** (birden fazla talebi grupla)

## 🚀 API Anahtarı Çalıştığında

### Yapabilecekleriniz:

1. **Voice Command Center**
   - Mikrofon ile Türkçe komut ver
   - AI komutları analiz edip yönlendirir
   - "Aktif vardiya raporunu çıkar"
   - "Filo durumunu göster"

2. **Mayor Briefing** (Başkan/Admin)
   - Ses kaydı al
   - Otomatik transkribe edilir
   - AI özet ve öneri çıkarır
   - İlgili birime iletilir

3. **Voice Inbox** (Supervisor)
   - Gelen sesli talimatları gör
   - Ses kaydını dinle
   - Transkript ve AI analizini oku
   - Onayla ve işleme al

## 📞 Yardım Kaynakları

### Google AI Studio
- https://aistudio.google.com/
- API anahtarı oluşturma
- Model test etme
- Dokümantasyon

### Google Cloud Console
- https://console.cloud.google.com/
- API etkinleştirme
- Kota yönetimi
- Faturalama

### Proje Dokümantasyonu
- `docs/VOICE_INTEGRATION_GUIDE.md` - Tam rehber
- `docs/VOICE_INTEGRATION_QUICKSTART.md` - Hızlı başlangıç
- `docs/VOICE_SETUP_STATUS.md` - Kurulum durumu

## 🎯 Sonraki Adımlar

1. ✅ Yeni API anahtarı al
2. ✅ `api/.env` dosyasını güncelle
3. ✅ API sunucusunu yeniden başlat
4. ✅ `node test-voice-ai-only.js` ile test et
5. ✅ Web arayüzünde sesli özellikleri dene

---

**Not:** API anahtarı olmadan sistem tamamen çalışır, sadece sesli özellikler devre dışı kalır. Kritik değilse daha sonra da ekleyebilirsiniz.

