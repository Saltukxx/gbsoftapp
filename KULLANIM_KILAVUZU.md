# 🗺️ Harita ve Rota Takip Sistemi - Kullanım Kılavuzu

## ✅ Sorun Çözüldü!

Harita artık düzgün çalışıyor ve rotalar görüntüleniyor!

---

## 🚀 Hızlı Başlangıç (5 Dakika)

### 1. Uygulamayı Başlatın

```bash
# Terminal 1 - Backend'i başlat
cd api
npm start

# Terminal 2 - Frontend'i başlat  
cd web
npm start
```

### 2. Filo Sayfasına Gidin

1. Tarayıcıda http://localhost:3000 adresini açın
2. Giriş yapın
3. **"Filo"** menüsüne tıklayın

### 3. Rota Oluşturun

1. Sayfa açıldığında **boş bir harita** göreceksiniz
2. Mesaj: "Henüz rota oluşturulmamış"
3. Üstteki rota ayarlarını yapın:
   - **Araç Sayısı**: 3
   - **Maksimum Durak**: 10
   - **Maksimum Mesafe**: 20 km
   - **Strateji**: dengeli

4. **"Rotaları Optimize Et"** butonuna tıklayın
5. 5-10 saniye bekleyin (ilk seferde mesafe matrisi oluşturuluyor)

### 4. Rotaları Görün! 🎉

Haritada şunları göreceksiniz:
- ✅ **Mavi/yeşil çizgiler**: Gerçek yolları takip eden rotalar
- ✅ **Numaralı işaretler**: Durak sıra numaraları
- ✅ **Mesafe bilgisi**: Gerçek yol mesafesi (kuş uçuşu değil!)

### 5. GPS Simülasyonu Başlatın

1. **"GPS Simülasyonu Başlat"** butonuna tıklayın
2. Araç işaretleri haritada belirecek
3. Araçlar rotaları boyunca hareket edecek
4. Yeşil yanıp sönen efekt: Temizlik yapıyor
5. **"GPS Simülasyonu Durdur"** ile durdurun

---

## 🎯 Ne Değişti?

### Sorun Neydi?
- Harita görünmüyordu
- Container yüksekliği tanımlı değildi
- Harita yüklenirken geri bildirim yoktu

### Çözüm
- ✅ Harita container'ına **600px yükseklik** eklendi
- ✅ Yükleme spinner'ı eklendi
- ✅ Rota yokken bilgilendirme mesajı eklendi
- ✅ Temiz ve modern görünüm

---

## 🗺️ Harita Özellikleri

### Rota Görüntüleme
- **Aktif Rota**: Parlak yeşil çizgi (#00FF8F)
- **Diğer Rotalar**: Koyu yeşil, şeffaf (#0d9488)
- **Araç Atanmış**: Parlak yeşil gösterim
- **Rotalar**: Gerçek yolları takip eder (düz çizgi değil!)

### Durak İşaretleri
- **Yeşil daireler**: Normal duraklar
- **Sarı daireler**: Ertelenmiş duraklar (mesafe limiti aşıldığında)
- **Numaralar**: Ziyaret sırası

### Araç Takibi
- **Araç İkonları**: Haritada hareket eden işaretler
- **Dönme Animasyonu**: Araç hangi yöne gidiyorsa o tarafa döner
- **Yeşil Pulse**: Temizlik yapan araçlarda yanıp söner
- **Araç Plakası**: İkonun altında görünür

### Bağlantı Durumu
- **Sol Alt**: "Canlı Takip Aktif" göstergesi
  - Yeşil nokta: Bağlı
  - Kırmızı nokta: Bağlantı kesildi
- **Sağ Alt**: Takip edilen araç sayısı

---

## 📋 Adım Adım Kullanım

### Senaryo 1: İlk Rota Oluşturma

```
1. Filo sayfasını aç
   ↓
2. Haritada "Henüz rota oluşturulmamış" mesajını gör
   ↓
3. Ayarları yap (araç sayısı: 3, max durak: 10)
   ↓
4. "Rotaları Optimize Et" tıkla
   ↓
5. 5-10 saniye bekle (önemli: ilk sefer biraz uzun!)
   ↓
6. Haritada GERÇEK YOLLARI takip eden rotalar gör! 🎉
```

### Senaryo 2: GPS Simülasyonu

```
1. Önce rota oluştur (Senaryo 1)
   ↓
2. "GPS Simülasyonu Başlat" butonu aktif olur
   ↓
3. Butona tıkla
   ↓
4. Araç işaretleri belirmeye başlar
   ↓
5. Araçlar rotaları takip eder
   ↓
6. Yeşil pulse efekti = temizlik yapıyor
   ↓
7. "GPS Simülasyonu Durdur" ile durdur
```

### Senaryo 3: Farklı Stratejiler Dene

```
Dengeli (balanced):
- Her şeyin dengesi
- Öncelik + Mesafe optimizasyonu

Öncelik İlk (priority-first):
- Yüksek öncelikli duraklar önce
- Kritik noktalar ilk sırada

En Kısa İlk (shortest-first):
- En kısa rotalar önce
- Hızlı tamamlanabilir rotalar
```

---

## 🎨 Görsel Rehber

### Harita Durumları

**1. Başlangıç (Rota Yok)**
```
┌─────────────────────────────────┐
│                                 │
│     📍 Harita İkonu             │
│                                 │
│  Henüz rota oluşturulmamış      │
│                                 │
│  Yukarıdaki kontrolleri         │
│  kullanarak rota               │
│  optimizasyonu yapın            │
│                                 │
└─────────────────────────────────┘
```

**2. Yükleniyor**
```
┌─────────────────────────────────┐
│                                 │
│     ⟳ Spinner                   │
│                                 │
│    Harita yükleniyor...         │
│                                 │
└─────────────────────────────────┘
```

**3. Rotalar Görünüyor**
```
┌─────────────────────────────────┐
│  🌍 [Zoom] [Tam Ekran]          │
│                                 │
│     🛣️  ━━━━━  1 ━━━━━  2      │
│        /                \       │
│       /                  \      │
│     Depo                  3     │
│                                 │
│ 🟢 Canlı Takip    3 araç 📊    │
└─────────────────────────────────┘
```

**4. Araçlar Aktif**
```
┌─────────────────────────────────┐
│  🌍 [Zoom] [Tam Ekran]          │
│                                 │
│     🛣️  ━━━━━  1 ━━━━━  2      │
│        /         🚗      \       │
│       /         (34ABC)   \     │
│     Depo        💚         3    │
│                                 │
│ 🟢 Canlı Takip    3 araç 📊    │
└─────────────────────────────────┘
```

---

## 🔍 Sorun Giderme

### Harita Görünmüyorsa

**Semptom**: Sadece gri alan veya hiçbir şey yok

**Çözüm**:
1. Tarayıcı konsolunu aç (F12)
2. Hata mesajlarını kontrol et
3. Google Maps API anahtarını kontrol et:
   ```bash
   echo $GOOGLE_MAPS_API_KEY
   ```
4. Backend'in çalıştığından emin ol (port 3001)

### "Henüz rota oluşturulmamış" Mesajı

**Semptom**: Harita var ama rotalar yok

**Çözüm**: Bu normaldir!
- "Rotaları Optimize Et" butonuna tıklayın
- İlk optimizasyon 5-10 saniye sürer

### Rotalar Düz Çizgiler

**Semptom**: Rotalar yolları takip etmiyor, düz çizgiler

**Çözüm**:
```bash
# Google API anahtarını ayarla
export GOOGLE_MAPS_API_KEY=your_key_here

# Backend'i yeniden başlat
cd api
npm start
```

### GPS Simülasyonu Çalışmıyor

**Semptom**: Butona tıklıyorum ama araçlar görünmüyor

**Çözüm**:
1. Önce rota oluşturun!
2. Konsola bakın (F12)
3. WebSocket bağlantısını kontrol edin
4. Backend'in çalıştığından emin olun

### Araçlar Hareket Etmiyor

**Semptom**: Araçlar var ama donmuş gibi

**Çözüm**:
1. Konsolu kontrol et
2. WebSocket bağlantısı var mı?
3. Backend loglarına bak
4. Simülasyonu durdur ve yeniden başlat

---

## 💡 İpuçları

### Performans
- ✅ **İlk optimizasyon yavaş**: Normal! Mesafe matrisi oluşturuluyor
- ✅ **İkinci optimizasyon hızlı**: Önbellekten alıyor
- ✅ **Çok durak varsa**: Biraz bekleyin, Google API çağrıları yapılıyor

### GPS Simülasyonu
- ✅ Her araç 2-5 saniyede bir hareket eder
- ✅ Araçlar rotalarını tamamlayınca başa döner
- ✅ Simülasyonu durdurmayı unutmayın (kaynak tüketir)

### Harita Kullanımı
- ✅ **Yakınlaştır/Uzaklaştır**: Scroll veya +/- butonları
- ✅ **Sürükle**: Fare ile haritayı kaydır
- ✅ **Tam Ekran**: Sağ üstteki buton
- ✅ **Araca Tıkla**: Araç detaylarını görüntüle

---

## 🎓 Teknik Detaylar

### Harita Nasıl Çalışıyor?

```javascript
// 1. Harita Container'ı
<div className="h-[600px]">  // ← Yükseklik burada!
  <UnifiedMapView />
</div>

// 2. Google Maps Yükleniyor
useJsApiLoader({
  googleMapsApiKey: API_KEY,
  libraries: ['geometry']
})

// 3. Rotalar Render Ediliyor
{processedRoutes.map(route => (
  <Polyline path={route.path} />  // ← Gerçek yol noktaları
))}

// 4. Araçlar Gösteriliyor
{vehiclePositions.map(pos => (
  <VehicleMarker position={pos} />  // ← Canlı pozisyon
))}
```

### Rota Optimizasyonu

```javascript
// 1. Google Directions API'den mesafe matrisi
const matrix = await buildDistanceMatrix(stops, depot);

// 2. Gerçek mesafelerle rota hesapla
const route = nearestNeighbourRoute(stops, depot, matrix);

// 3. Tam rota geometrisini al
const geometry = await getFullRouteDirections(depot, waypoints, depot);

// 4. Haritada göster
return { path: geometry.path, distance: geometry.distanceKm };
```

### GPS Takibi

```javascript
// 1. GPS verisi backend'e
POST /ingest {
  vehicleId, gps, cleaning, routeId
}

// 2. Backend hesaplar
heading = calculateBearing(prev, current)
database.update({ lat, lng })

// 3. WebSocket ile yayınla
broadcast({ vehicleId, lat, lng, heading })

// 4. Frontend alır ve gösterir
<VehicleMarker position={pos} heading={heading} />
```

---

## 📊 Başarı Kontrol Listesi

Sisteminiz çalışıyorsa şunları görmelisiniz:

- [ ] Harita yükleniyor ve görünüyor
- [ ] "Rotaları Optimize Et" butonu var
- [ ] Butona tıklayınca rotalar oluşuyor
- [ ] Rotalar YOLLARI takip ediyor (düz değil!)
- [ ] Mesafe değerleri gerçekçi
- [ ] "GPS Simülasyonu Başlat" butonu aktif oluyor
- [ ] Araç işaretleri beliriyor
- [ ] Araçlar hareket ediyor
- [ ] Araçlar doğru yöne dönüyor
- [ ] Yeşil pulse efekti çalışıyor
- [ ] "Canlı Takip Aktif" göstergesi yeşil
- [ ] Araç sayısı gösteriliyor

---

## 🆘 Yardım

### Konsol Mesajları

**Başarılı**:
```
[routeOptimization] Building distance matrix...
[routeOptimization] Distance matrix built successfully
[GPS Simulator] Started for vehicle 1
[useVehicleTracking] WebSocket connected
✓ Harita yüklendi
✓ Rotalar oluşturuldu
```

**Hata**:
```
✗ Failed to load Google Maps
✗ WebSocket connection failed
✗ Route optimization failed
```

### Daha Fazla Bilgi

- **Teknik Dokümantasyon**: `IMPLEMENTATION_SUMMARY.md`
- **İngilizce Rehber**: `QUICK_START.md`
- **Entegrasyon**: `INTEGRATION_COMPLETE.md`

---

## 🎉 Başarı!

Eğer bu adımları tamamladıysanız:

✅ **Haritanız çalışıyor** ve rotalar görünüyor  
✅ **AI-destekli rotalar** gerçek yolları takip ediyor  
✅ **Canlı araç takibi** sorunsuz çalışıyor  
✅ **Animasyonlar** akıcı ve profesyonel  

**Tebrikler! Sistem kullanıma hazır!** 🚀

---

**Son Güncelleme**: Harita container yüksekliği eklendi ve görüntüleme sorunları çözüldü.

**İletişim**: Sorun yaşarsanız konsol loglarını ve hata mesajlarını kontrol edin.

