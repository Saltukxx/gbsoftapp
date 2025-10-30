# Vardiya Sistemi - Detaylı Analiz

**Erzurum Belediyesi Akıllı Temizlik Yönetim Sistemi**

---

## 📋 İçindekiler

1. [Genel Bakış](#genel-bakış)
2. [Vardiya Tipleri](#vardiya-tipleri)
3. [Sistem Mimarisi](#sistem-mimarisi)
4. [Veritabanı Yapısı](#veritabanı-yapısı)
5. [AI Vardiya Planlayıcı](#ai-vardiya-planlayıcı)
6. [İş Akışı](#iş-akışı)
7. [API Endpoint'leri](#api-endpointleri)
8. [Önden Yüz Bileşenleri](#ön-yüz-bileşenleri)
9. [Kısıtlamalar ve Politikalar](#kısıtlamalar-ve-politikalar)

---

## Genel Bakış

### Vardiya Sistemi Nedir?

Erzurum Belediyesi'nin 4 bölgesinde (Merkez, Yakutiye, Aziziye, Palandöken) günlük temizlik operasyonlarını yönetmek için geliştirilmiş yapay zeka destekli vardiya planlama ve yönetim sistemi.

### Temel Özellikler

- **3 Vardiya Tipi**: Gündüz, Ara, Gece vardiyaları
- **4 Bölge**: Her bölge için özel kadro gereksinimleri
- **AI Tabanlı Planlama**: Personel tercihleri, yetkinlikler, performans ve yorgunluk analizi
- **Otomatik Rotasyon**: Bölgeler arası adil personel dağılımı
- **Gerçek Zamanlı İzleme**: Aktif vardiya takibi ve personel/araç atamaları
- **Rol Bazlı Atamalar**: Amir, sürücü, operatör, bakım personeli

---

## Vardiya Tipleri

### 1. Gündüz Vardiyası (08:00 - 16:00)

```json
{
  "id": 1,
  "name": "Gündüz Vardiyası",
  "start_time": "08:00",
  "end_time": "16:00",
  "description": "Dört bölgenin tamamını kapsayan tam kadro temizlik"
}
```

**Özellikler:**
- ✅ **4 Bölge Aktif**: Tüm bölgeler aynı anda operasyonda
- ✅ **Tam Kadro**: Her bölge için 8-10 personel
- ✅ **Yüksek Öncelik**: Gün içi yoğun temizlik
- ✅ **Zorunlu Amir**: Her bölge için 1 supervisor

**Bölge Gereksinimleri:**

| Bölge | Personel | Amir | Sürücü | Operatör | Öncelik |
|-------|----------|------|--------|----------|---------|
| Merkez | 10 | 1 | 3 | 2 | 5 |
| Yakutiye | 10 | 1 | 3 | 2 | 5 |
| Aziziye | 9 | 1 | 2 | 1 | 5 |
| Palandöken | 8 | 1 | 2 | 1 | 5 |

**Toplam: ~37 personel + araçlar**

### 2. Ara Vardiyası (16:00 - 00:00)

```json
{
  "id": 2,
  "name": "Ara Vardiyası",
  "start_time": "16:00",
  "end_time": "00:00",
  "description": "Tek bölge odaklı yoğunluk sonrası temizlik"
}
```

**Özellikler:**
- ✅ **1 Bölge Aktif**: Her gün farklı bölge (rotasyonlu)
- ✅ **Orta Kadro**: 5 personel
- ✅ **Yoğunluk Sonrası**: Gündüz temizliğinin devamı
- ✅ **Rotasyon Takibi**: `shift_region_history` tablosunda kayıt

**Rotasyon Örneği:**
```
Pazartesi   → Merkez
Salı        → Yakutiye
Çarşamba    → Aziziye
Perşembe    → Palandöken
Cuma        → Merkez (yeniden başlar)
```

### 3. Gece Vardiyası (00:00 - 08:00)

```json
{
  "id": 3,
  "name": "Gece Vardiyası",
  "start_time": "00:00",
  "end_time": "08:00",
  "description": "Tek bölge derin temizlik ve hazırlık"
}
```

**Özellikler:**
- ✅ **1 Bölge Aktif**: Ara vardiyadan farklı rotasyon
- ✅ **Az Kadro**: 4 personel
- ✅ **Derin Temizlik**: Trafik olmayan saatlerde yoğun operasyon
- ✅ **Yorgunluk Takibi**: Ardışık gece vardiyası sınırı

---

## Sistem Mimarisi

### Katmanlı Mimari

```
┌─────────────────────────────────────────┐
│         Frontend (React + Vite)         │
│  • SmartShiftPlanner.jsx                │
│  • ShiftTimeline.jsx                    │
│  • ShiftGrid.jsx                        │
│  • ShiftAssignmentModal.jsx             │
└─────────────────┬───────────────────────┘
                  │ REST API
┌─────────────────▼───────────────────────┐
│         Backend API (Express)           │
│  • /shifts - Şablon yönetimi            │
│  • /shift-instances - Günlük vardiyalar │
│  • /ai/shift-plan - AI planlayıcı       │
└─────────────────┬───────────────────────┘
                  │ SQLite Queries
┌─────────────────▼───────────────────────┐
│       Database (SQLite/PostgreSQL)      │
│  • shifts (şablonlar)                   │
│  • shift_instances (günlük)             │
│  • shift_worker_assignments             │
│  • shift_vehicle_assignments            │
│  • ai_shift_plans                       │
│  • region_shifts                        │
│  • shift_requirements                   │
└─────────────────────────────────────────┘
```

---

## Veritabanı Yapısı

### Şablon Tabloları (Templates)

#### 1. `shifts` - Vardiya Şablonları
```sql
CREATE TABLE shifts (
    id INTEGER PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    start_time TIME NOT NULL,      -- '08:00', '16:00', '00:00'
    end_time TIME NOT NULL,         -- '16:00', '00:00', '08:00'
    description TEXT
);
```
**Amaç:** Tekrar eden vardiya tanımları

#### 2. `regions` - Bölgeler
```sql
CREATE TABLE regions (
    id INTEGER PRIMARY KEY,
    organization_id TEXT NOT NULL DEFAULT 'default-tenant',
    name VARCHAR(80) NOT NULL,      -- Merkez, Yakutiye, Aziziye, Palandöken
    description TEXT
);
```

#### 3. `region_shifts` - Bölge-Vardiya Gereksinimleri
```sql
CREATE TABLE region_shifts (
    id INTEGER PRIMARY KEY,
    organization_id TEXT NOT NULL DEFAULT 'default-tenant',
    region_id INTEGER NOT NULL,
    shift_id INTEGER NOT NULL,
    required_team_size INTEGER NOT NULL DEFAULT 4,  -- Kaç kişi gerekli
    priority INTEGER NOT NULL DEFAULT 1,            -- Öncelik sırası
    FOREIGN KEY (region_id) REFERENCES regions(id),
    FOREIGN KEY (shift_id) REFERENCES shifts(id),
    UNIQUE (region_id, shift_id)
);
```
**Amaç:** Her vardiya için bölge bazında kadro gereksinimlerini tanımlar

#### 4. `shift_requirements` - Rol Gereksinimleri
```sql
CREATE TABLE shift_requirements (
    id INTEGER PRIMARY KEY,
    region_shift_id INTEGER NOT NULL,
    role VARCHAR(40) NOT NULL,              -- 'supervisor', 'driver', 'equipment_operator'
    required_count INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    FOREIGN KEY (region_shift_id) REFERENCES region_shifts(id)
);
```
**Amaç:** Bölge-vardiya kombinasyonu için rol bazlı personel ihtiyaçları

### Operasyonel Tablolar (Runtime)

#### 5. `shift_instances` - Günlük Vardiyalar
```sql
CREATE TABLE shift_instances (
    id INTEGER PRIMARY KEY,
    organization_id TEXT NOT NULL DEFAULT 'default-tenant',
    shift_id INTEGER NOT NULL,              -- Hangi şablon
    shift_date DATE NOT NULL,               -- '2025-10-10'
    status VARCHAR(20) NOT NULL DEFAULT 'planned',  -- planned, in_progress, completed
    is_active BOOLEAN NOT NULL DEFAULT 0,   -- Şu anda aktif mi?
    notes TEXT,
    UNIQUE (shift_id, shift_date),
    FOREIGN KEY (shift_id) REFERENCES shifts(id)
);
```
**Amaç:** Şablonların günlük instansleri

#### 6. `shift_worker_assignments` - Personel Atamaları
```sql
CREATE TABLE shift_worker_assignments (
    id INTEGER PRIMARY KEY,
    shift_instance_id INTEGER NOT NULL,
    worker_id INTEGER NOT NULL,
    role VARCHAR(50),                       -- Atanan rol
    assigned_hours INTEGER DEFAULT 4,      -- Kaç saat çalışacak
    FOREIGN KEY (shift_instance_id) REFERENCES shift_instances(id),
    FOREIGN KEY (worker_id) REFERENCES workers(id),
    UNIQUE (shift_instance_id, worker_id)  -- Aynı kişi aynı vardiyada 1 kez
);
```

#### 7. `shift_vehicle_assignments` - Araç Atamaları
```sql
CREATE TABLE shift_vehicle_assignments (
    id INTEGER PRIMARY KEY,
    shift_instance_id INTEGER NOT NULL,
    vehicle_id INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'scheduled',  -- scheduled, active, completed
    FOREIGN KEY (shift_instance_id) REFERENCES shift_instances(id),
    FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
    UNIQUE (shift_instance_id, vehicle_id)
);
```

### AI Planlayıcı Tabloları

#### 8. `ai_shift_plans` - AI Plan Başlığı
```sql
CREATE TABLE ai_shift_plans (
    id INTEGER PRIMARY KEY,
    organization_id TEXT NOT NULL DEFAULT 'default-tenant',
    plan_date DATE NOT NULL UNIQUE,         -- Hangi gün için
    generated_at DATETIME NOT NULL,         -- Ne zaman oluşturuldu
    options_json TEXT,                      -- Seçenekler (teamSize, strategy vs)
    summary_json TEXT                       -- Özet istatistikler
);
```

#### 9. `ai_shift_plan_entries` - Plan Detayları
```sql
CREATE TABLE ai_shift_plan_entries (
    id INTEGER PRIMARY KEY,
    plan_id INTEGER NOT NULL,
    shift_id INTEGER NOT NULL,              -- Hangi vardiya
    region_id INTEGER,                      -- Hangi bölge (varsa)
    region_shift_id INTEGER,
    coverage_status VARCHAR(20),            -- 'full', 'partial', 'critical'
    confidence INTEGER,                     -- 0-100 güven skoru
    notes TEXT,
    summary_text TEXT,
    policy_meta TEXT,                       -- Politika meta verisi
    requirements_json TEXT,                 -- Gereksinimler
    alternates_json TEXT,                   -- Alternatif personeller
    FOREIGN KEY (plan_id) REFERENCES ai_shift_plans(id),
    FOREIGN KEY (shift_id) REFERENCES shifts(id),
    FOREIGN KEY (region_id) REFERENCES regions(id),
    FOREIGN KEY (region_shift_id) REFERENCES region_shifts(id)
);
```

#### 10. `ai_shift_plan_assignments` - AI Önerilen Atamalar
```sql
CREATE TABLE ai_shift_plan_assignments (
    id INTEGER PRIMARY KEY,
    plan_entry_id INTEGER NOT NULL,
    worker_id INTEGER NOT NULL,
    role VARCHAR(50),                       -- Önerilen rol
    score INTEGER,                          -- Uygunluk skoru
    confidence INTEGER,                     -- 0-100 güven
    flags_json TEXT,                        -- Uyarılar ['hours-limit', 'fatigue']
    reasons_json TEXT,                      -- Seçim sebepleri
    remaining_hours INTEGER,                -- Kalan çalışma saati
    max_hours INTEGER,                      -- Maksimum saat limiti
    FOREIGN KEY (plan_entry_id) REFERENCES ai_shift_plan_entries(id),
    FOREIGN KEY (worker_id) REFERENCES workers(id)
);
```

### Tarihsel Tablolar

#### 11. `shift_region_history` - Rotasyon Geçmişi
```sql
CREATE TABLE shift_region_history (
    id INTEGER PRIMARY KEY,
    shift_id INTEGER NOT NULL,
    region_id INTEGER NOT NULL,
    assignment_date DATE NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (shift_id, assignment_date),
    FOREIGN KEY (shift_id) REFERENCES shifts(id),
    FOREIGN KEY (region_id) REFERENCES regions(id)
);
```
**Amaç:** Ara ve gece vardiyalarının hangi bölgede çalıştığını takip eder

---

## AI Vardiya Planlayıcı

### Algoritma Akışı

```
1. Girdileri Al
   ├─ Tarih (plan_date)
   ├─ Personel listesi (workers)
   ├─ Vardiya şablonları (shifts)
   ├─ Bölge gereksinimleri (region_shifts)
   └─ Seçenekler (teamSize, strategy, allowAssigned, vb.)

2. Her Vardiya İçin Bölge Belirle
   ├─ Gündüz Vardiyası → 4 bölge (hepsi)
   ├─ Ara Vardiyası → 1 bölge (rotasyon)
   └─ Gece Vardiyası → 1 bölge (farklı rotasyon)

3. Her Bölge-Vardiya Kombinasyonu İçin
   ├─ Rol gereksinimlerini al
   ├─ Personel havuzunu filtrele
   │  ├─ Müsaitlik kontrolü
   │  ├─ Sabit atama kontrolü
   │  ├─ Yorgunluk analizi
   │  └─ Saat limiti kontrolü
   ├─ Her personeli skorla
   │  ├─ Yetkinlik skoru
   │  ├─ Tercih skoru
   │  ├─ Performans skoru
   │  ├─ Bölge deneyimi
   │  ├─ Kullanım dengelemesi
   │  └─ Yorgunluk cezası
   ├─ Personelleri önceliklendir
   │  ├─ Önce sabit atamalar
   │  ├─ Sonra rol gereksinimleri
   │  └─ Son olarak en iyi skorlular
   └─ Atama yap ve kaydet

4. Plan Özeti Oluştur
   ├─ Toplam vardiya sayısı
   ├─ Toplam atama sayısı
   ├─ Kapsama oranı (coverage rate)
   ├─ Eksik kadrolar
   └─ Uyarı sayıları

5. Veritabanına Kaydet
   ├─ ai_shift_plans (başlık)
   ├─ ai_shift_plan_entries (vardiya-bölge)
   └─ ai_shift_plan_assignments (atamalar)
```

### Puanlama Sistemi (Worker Scoring)

#### Temel Skor Bileşenleri

**1. Yetkinlik Skoru (Skills)**
```javascript
// Personelin rolü yapıp yapamayacağını değerlendirir
if (worker.skills.includes(requiredRole)) {
  score += 30;  // Rol eşleşmesi
} else {
  score -= 20;  // Rol uyumsuzluğu
}
```

**2. Tercih Skoru (Preferences)**
```javascript
// Personelin vardiya ve bölge tercihlerini değerlendirir
if (worker.shift_preference === shiftId) {
  score += 15 * preferenceBias;  // Tercih edilen vardiya
}

if (worker.home_region_id === regionId) {
  score += 10;  // Ev bölgesi
}

// Bölge tercihleri
const regionPreference = getRegionPreference(worker.id, regionId);
score += regionPreference.level * 5;  // 1-5 arası tercih seviyesi
```

**3. Performans Skoru (Performance)**
```javascript
// Personelin geçmiş performansını değerlendirir
const performance = worker.performance || {};
score += (performance.efficiency || 80) / 10;      // 0-10 puan
score += (performance.reliability || 80) / 10;     // 0-10 puan
score += (performance.rating || 4) * 2;            // 0-10 puan
```

**4. Kullanım Dengeleme (Usage Balancing)**
```javascript
// Personelin son günlerdeki kullanım sıklığını dengelemek
const recentUsageCount = workerUsageMap.get(worker.id) || 0;
score -= recentUsageCount * 5;  // Çok kullanılanlar cezalandırılır
```

**5. Yorgunluk Analizi (Fatigue Analysis)**
```javascript
// Ardışık çalışmaları ve dinlenme eksikliğini değerlendirir
const lastWorkDate = worker.last_work_date;
const daysSinceWork = calculateDays(lastWorkDate, planDate);

if (daysSinceWork < minRestDays) {
  score -= 25;  // Yeterli dinlenmedi
  flags.push('fatigue');
}

// Ardışık gece vardiyaları
if (shiftTag === 'night' && worker.consecutive_night_duties >= 3) {
  score -= 30;
  flags.push('fatigue');
}
```

**6. Saat Limiti Kontrolü (Hours Limit)**
```javascript
// Haftalık ve günlük saat limitlerini kontrol eder
const hoursThisWeek = worker.hours_worked_this_week || 0;
const maxWeeklyHours = worker.max_hours_per_week || 40;

if (hoursThisWeek + shiftDuration > maxWeeklyHours) {
  score -= 40;
  flags.push('hours-limit');
}

if (hoursThisWeek > 35) {
  score -= 15;  // Haftalık limite yaklaşıyor
}
```

**7. Bölge Deneyimi (Region Experience)**
```javascript
// Personelin bölgedeki deneyimini değerlendirir
const regionExperience = worker.region_experience || {};
if (regionExperience[regionId]) {
  score += 8;  // Bu bölgede daha önce çalıştı
}
```

**8. Sabit Atamalar (Fixed Assignments)**
```javascript
// Belirli bölge/vardiyaya sabitlenmiş personeller
if (worker.fixed_region && worker.home_region_id === regionId) {
  score += 50;  // Yüksek öncelik
}

if (worker.fixed_shift_id === shiftId) {
  score += 40;
}
```

#### Final Skor Hesaplama

```javascript
function evaluateWorker(worker, usageCount, config, shift, shiftTags) {
  let score = 0;
  let flags = [];
  let reasons = [];
  
  // Tüm kriterler değerlendirilir...
  
  // Normalize edilmiş skor (0-100)
  const normalized = Math.max(0, Math.min(100, score + 50));
  
  return {
    score,           // Ham skor (-∞ to +∞)
    normalized,      // 0-100 arası normalize skor
    confidence,      // Güven seviyesi (0-100)
    flags,           // Uyarılar ['hours-limit', 'fatigue', ...]
    reasons,         // Seçilme sebepleri
    roleMatches      // Eşleşen roller
  };
}
```

### Atama Stratejisi

**1. Sabit Atamalar (Fixed Assignments)**
```javascript
// Önce sabit bölge/vardiyası olan personeller atanır
const fixedWorkers = workers.filter(w => 
  w.fixed_region && 
  w.home_region_id === regionId &&
  (w.fixed_shift_id === shiftId || !w.fixed_shift_id)
);

fixedWorkers.forEach(worker => assignWorker(worker));
```

**2. Rol Gereksinimleri (Role Requirements)**
```javascript
// Rol gereksinimlerine göre sıralı atama
// Öncelik: supervisor > driver > equipment_operator > maintenance
const roleFillOrder = ['supervisor', 'driver', 'equipment_operator', 'maintenance'];

for (const role of roleFillOrder) {
  const candidate = findBestCandidateForRole(role);
  if (candidate) {
    assignWorker(candidate, role);
  }
}
```

**3. En İyi Skorlular (Best Scores)**
```javascript
// Kalan kadro için en yüksek skorlular seçilir
while (assigned.length < required_team_size) {
  const bestCandidate = candidates
    .filter(c => !isAssigned(c))
    .sort((a, b) => b.normalized - a.normalized)[0];
    
  if (!bestCandidate || bestCandidate.score < -120) {
    break;  // Uygun personel kalmadı
  }
  
  assignWorker(bestCandidate);
}
```

### Planlayıcı Seçenekleri

```typescript
interface PlanOptions {
  teamSize: number;           // Hedef takım büyüklüğü (varsayılan: 3)
  strategy: 'balanced' | 'performance' | 'preference';
  allowAssigned: boolean;     // Çakışan atamalara izin ver
  includeFatigue: boolean;    // Yorgunluk analizi yap
  preferenceBias: number;     // Tercih ağırlığı (0-2)
  minRestDays: number;        // Minimum dinlenme günü
  maxWeeklyHours: number;     // Maksimum haftalık saat
  regionRotationMode: 'auto' | 'manual';
}
```

**Strateji Tipleri:**

- **`balanced`**: Tüm kriterleri dengeli değerlendir
- **`performance`**: Performans kriterlerine öncelik ver
- **`preference`**: Personel tercihlerine öncelik ver

---

## İş Akışı

### 1. Günlük Vardiya Oluşturma

```
Yönetici Dashboard'da
  ↓
"Aktif Vardiyayı Başlat" butonu
  ↓
Frontend: POST /shift-instances/:id/activate
  ↓
Backend: 
  • Shift instance oluştur (eğer yoksa)
  • is_active = 1 yap
  • Diğer vardiyaları is_active = 0 yap
  • shift_date için kaydet
  ↓
Dashboard'da "Aktif Vardiya" gösterilir
```

### 2. AI Vardiya Planı Oluşturma

```
Yönetici SmartShiftPlanner sayfasında
  ↓
Tarih ve seçenekleri ayarlar
  ↓
"Planı Oluştur" butonu
  ↓
Frontend: POST /ai/shift-plan
  Body: {
    date: '2025-10-11',
    options: {
      teamSize: 3,
      strategy: 'balanced',
      allowAssigned: false,
      includeFatigue: true,
      preferenceBias: 1,
      minRestDays: 1
    }
  }
  ↓
Backend AI Planlayıcı:
  1. Vardiyaları al (3 vardiya)
  2. Her vardiya için bölge belirle
     • Gündüz: 4 bölge
     • Ara: 1 bölge (rotasyon)
     • Gece: 1 bölge (rotasyon)
  3. Her bölge-vardiya için:
     • Personel havuzunu filtrele
     • Her personeli skorla
     • En iyileri seç ve ata
  4. Plan özeti oluştur
  5. Veritabanına kaydet
  ↓
Frontend: Plan gösterilir
  • Vardiya başına atamalar
  • Her personelin skoru, rolü, uyarıları
  • Coverage status
  • Alternatif öneriler
```

### 3. Planı Uygulama

```
Yönetici planı onaylar
  ↓
Frontend: POST /ai/shift-plan/apply
  Body: { planId: 123 }
  ↓
Backend:
  1. Plan verilerini al
  2. Her vardiya için shift_instance oluştur
  3. Her atama için shift_worker_assignment oluştur
  4. Personel bilgilerini güncelle:
     • last_assigned_shift_id
     • last_assigned_region_id
     • hours_worked_this_week
     • last_work_date
  ↓
Dashboard'da atamalar görünür
```

### 4. Manuel Atama Yapma

```
Yönetici Dashboard'da vardiya seçer
  ↓
"Personel Ataması" butonu
  ↓
ShiftAssignmentModal açılır
  • Tüm personeller listelenir
  • Mevcut atananlar işaretli
  ↓
Yönetici personel seçer/çıkarır
  ↓
"Kaydet" butonu
  ↓
Frontend: POST /shift-instances/:id/workers
  Body: {
    assignments: [
      { workerId: 5, role: 'supervisor', assignedHours: 8 },
      { workerId: 12, role: 'driver', assignedHours: 8 }
    ]
  }
  ↓
Backend:
  1. Eski atamaları sil
  2. Yeni atamaları ekle
  3. Worker bilgilerini güncelle
  ↓
Dashboard güncellenir
```

### 5. Vardiya İzleme

```
Dashboard ShiftTimeline bileşeni
  ↓
GET /shifts?date=2025-10-10
  ↓
Backend:
  • Shift templates al
  • İlgili shift_instances al
  • Atanmış personel ve araçları al
  • currentInstance olarak birleştir
  ↓
Timeline'da vardiyalar gösterilir
  • Aktif vardiya vurgulanır
  • Her vardiya için:
    - Atanan personel sayısı
    - Atanan araç sayısı
    - Durum (planned/active/completed)
    - Başlangıç-bitiş saatleri
```

---

## API Endpoint'leri

### Vardiya Şablonları

#### `GET /shifts`
Vardiya şablonlarını listeler, isteğe bağlı olarak belirli bir tarihin instance verilerini dahil eder.

**Query Parameters:**
- `date` (optional): `YYYY-MM-DD` formatında tarih

**Response:**
```json
[
  {
    "id": 1,
    "name": "Gündüz Vardiyası",
    "startTime": "08:00",
    "endTime": "16:00",
    "description": "Dört bölgenin tamamını kapsayan tam kadro temizlik",
    "currentInstance": {
      "id": 45,
      "shiftDate": "2025-10-10",
      "status": "active",
      "isActive": true,
      "workers": [
        {
          "workerId": 5,
          "workerName": "Ahmet Yılmaz",
          "role": "supervisor",
          "assignedHours": 8
        }
      ],
      "vehicles": [
        {
          "vehicleId": 2,
          "plate": "25 ABC 123",
          "status": "active"
        }
      ]
    }
  }
]
```

#### `POST /shifts`
Yeni vardiya şablonu oluşturur.

**Body:**
```json
{
  "name": "Özel Vardiya",
  "startTime": "10:00",
  "endTime": "18:00",
  "description": "Özel operasyon vardiyası"
}
```

#### `PUT /shifts/:id`
Vardiya şablonunu günceller.

#### `DELETE /shifts/:id`
Vardiya şablonunu siler (cascade: ilişkili instances de silinir).

### Vardiya Instance'ları

#### `GET /shift-instances`
Günlük vardiya instance'larını listeler.

**Query Parameters:**
- `date` (optional): Belirli tarihe filtrele

**Response:**
```json
[
  {
    "id": 45,
    "shiftId": 1,
    "shiftDate": "2025-10-10",
    "status": "active",
    "isActive": true,
    "notes": "Normal operasyon",
    "shift": {
      "name": "Gündüz Vardiyası",
      "startTime": "08:00",
      "endTime": "16:00"
    },
    "workers": [...],
    "vehicles": [...]
  }
]
```

#### `POST /shift-instances`
Yeni vardiya instance'ı oluşturur.

**Body:**
```json
{
  "shiftId": 1,
  "shiftDate": "2025-10-11",
  "status": "planned",
  "isActive": false,
  "notes": "Planlı vardiya"
}
```

#### `PATCH /shift-instances/:id`
Instance'ı günceller (tarih, durum, notlar).

#### `POST /shift-instances/:id/activate`
Vardiyayı aktif yapar, aynı gündeki diğer vardiyaları deaktive eder.

**Response:**
```json
{
  "id": 45,
  "isActive": true,
  "shiftDate": "2025-10-10"
}
```

#### `POST /shift-instances/:id/workers`
Personel atamalarını günceller.

**Body:**
```json
{
  "assignments": [
    {
      "workerId": 5,
      "role": "supervisor",
      "assignedHours": 8
    },
    {
      "workerId": 12,
      "role": "driver",
      "assignedHours": 8
    }
  ]
}
```

**İşlem:**
1. Eski atamaları sil
2. Yeni atamaları ekle
3. Worker'ların `last_assigned_shift_id` ve `hours_worked_this_week` güncelle

#### `POST /shift-instances/:id/vehicles`
Araç atamalarını günceller.

**Body:**
```json
{
  "assignments": [
    {
      "vehicleId": 2,
      "status": "active"
    },
    {
      "vehicleId": 5,
      "status": "scheduled"
    }
  ]
}
```

### AI Vardiya Planlayıcı

#### `POST /ai/shift-plan`
Belirli bir tarih için AI vardiya planı oluşturur.

**Body:**
```json
{
  "date": "2025-10-11",
  "options": {
    "teamSize": 3,
    "strategy": "balanced",
    "allowAssigned": false,
    "includeFatigue": true,
    "preferenceBias": 1,
    "minRestDays": 1
  }
}
```

**Response:**
```json
{
  "plan": {
    "id": 123,
    "planDate": "2025-10-11",
    "generatedAt": "2025-10-10T14:30:00Z",
    "entries": [
      {
        "id": 456,
        "shiftId": 1,
        "shiftName": "Gündüz Vardiyası",
        "regionId": 1,
        "regionName": "Merkez",
        "coverageStatus": "full",
        "confidence": 95,
        "assignments": [
          {
            "workerId": 5,
            "workerName": "Ahmet Yılmaz",
            "role": "supervisor",
            "score": 87,
            "confidence": 95,
            "flags": [],
            "reasons": [
              "Yüksek performans",
              "Bölge deneyimi var",
              "Tercih edilen vardiya"
            ]
          }
        ],
        "alternates": [...]
      }
    ],
    "summary": {
      "totalShifts": 6,
      "totalAssignments": 45,
      "coverageRate": 95,
      "warnings": 3
    }
  }
}
```

#### `GET /ai/shift-plan?date=YYYY-MM-DD`
Kaydedilmiş planı getirir.

#### `POST /ai/shift-plan/apply`
Planı uygular ve gerçek shift_instances + assignments oluşturur.

**Body:**
```json
{
  "planId": 123
}
```

#### `GET /ai/shift-plan/report?date=YYYY-MM-DD`
Plan raporunu metin formatında döndürür (human-readable).

---

## Ön Yüz Bileşenleri

### 1. `SmartShiftPlanner.jsx`
AI vardiya planlayıcı arayüzü.

**Özellikler:**
- Tarih seçimi
- Planlama seçenekleri (team size, strategy, preferences)
- Plan oluşturma butonu
- Vardiya başına detaylı atamalar
- Her personel için:
  - Skor göstergesi
  - Uyarı badge'leri (flags)
  - Seçilme sebepleri
  - Alternatif personeller
- Plan uygulama butonu
- Coverage durumu göstergesi

### 2. `ShiftTimeline.jsx`
Vardiyaların zaman çizelgesi.

**Özellikler:**
- Yatay timeline görünümü
- 3 vardiya gösterimi
- Aktif vardiya vurgusu
- Tıklanabilir vardiya kartları
- Başlangıç-bitiş saatleri
- Personel/araç sayıları

### 3. `ShiftGrid.jsx`
Vardiya grid görünümü (detaylı).

**Özellikler:**
- Grid layout
- Her vardiya için:
  - Başlık ve açıklama
  - Durum badge'i
  - Atanan personel listesi
  - Atanan araç listesi
  - "Personel Ata" butonu
  - "Aktifleştir" butonu
- Boş vardiya uyarıları

### 4. `ShiftAssignmentModal.jsx`
Manuel personel atama modal'ı.

**Özellikler:**
- Tüm personel listesi
- Checkbox seçim
- Arama/filtreleme
- Mevcut atananlar işaretli
- Rol seçimi dropdown
- Saat girişi
- Kaydet/İptal butonları

### 5. `DashboardContent` (App.jsx içinde)
Ana dashboard vardiya bölümü.

**Özellikler:**
- Aktif vardiya özeti
- Personel/araç sayaçları
- Açık arıza sayısı
- "Vardiyayı Aktifleştir" butonu
- "Personel Ataması" butonu
- "Planlayıcıyı Aç" butonu

---

## Kısıtlamalar ve Politikalar

### Vardiya Politikaları (SHIFT_POLICIES)

```typescript
const SHIFT_POLICIES = {
  1: {  // Gündüz
    key: 'day',
    label: 'Gündüz Vardiyası',
    minRegions: 4,        // En az 4 bölge zorunlu
    maxRegions: 4,        // En fazla 4 bölge
    requireSupervisorPerRegion: 1  // Her bölge için 1 amir
  },
  2: {  // Ara
    key: 'swing',
    label: 'Ara Vardiyası',
    maxRegions: 1,        // Sadece 1 bölge
    requireSupervisorPerRegion: 1
  },
  3: {  // Gece
    key: 'night',
    label: 'Gece Vardiyası',
    maxRegions: 1,        // Sadece 1 bölge
    requireSupervisorPerRegion: 1
  }
};
```

### Personel Kısıtlamaları

#### 1. Saat Limitleri
```javascript
// Haftalık limit
maxWeeklyHours = 40  // Standart çalışma haftası
overtimeThreshold = 35  // Mesai uyarı eşiği

// Günlük limit
maxDailyHours = 12  // Yasal limit
```

#### 2. Dinlenme Gereksinimleri
```javascript
minRestDays = 1  // Vardiyalar arası minimum dinlenme
maxConsecutiveNights = 3  // Ardışık gece vardiyası limiti
```

#### 3. Yorgunluk Skorları
```javascript
if (daysSinceLastWork < minRestDays) {
  fatigueScore += 25;  // Yetersiz dinlenme
}

if (consecutiveNightDuties >= 3) {
  fatigueScore += 30;  // Çok fazla gece vardiyası
}

if (hoursThisWeek > 35) {
  fatigueScore += 15;  // Haftalık limite yaklaşıyor
}
```

### Rol Gereksinimleri

#### Zorunlu Roller
- **Supervisor**: Her bölge-vardiya için 1 amir zorunlu
- **Driver**: Araç kullanma ehliyeti gerekli
- **Equipment Operator**: Özel ekipman sertifikası
- **Maintenance**: Bakım eğitimi

#### Rol Önceliği
```javascript
const rolePriority = (role) => {
  const priorities = {
    supervisor: 100,
    driver: 80,
    equipment_operator: 60,
    maintenance: 40,
    default: 20
  };
  return priorities[role] || priorities.default;
};
```

### Bölge Rotasyonu

#### Ara Vardiyası Rotasyonu
```sql
-- Son 3 günün rotasyonunu kontrol et
SELECT region_id, assignment_date 
FROM shift_region_history 
WHERE shift_id = 2 
ORDER BY assignment_date DESC 
LIMIT 3;

-- Sonraki bölgeyi seç (round-robin)
```

#### Gece Vardiyası Rotasyonu
```sql
-- Ara vardiyadan farklı olarak tersine rotasyon
-- Çakışmayı önlemek için
```

### Performans Eşikleri

```javascript
const performanceThresholds = {
  efficiency: {
    excellent: 90,
    good: 80,
    acceptable: 70,
    poor: 60
  },
  reliability: {
    excellent: 95,
    good: 85,
    acceptable: 75,
    poor: 65
  },
  rating: {
    excellent: 4.5,
    good: 4.0,
    acceptable: 3.5,
    poor: 3.0
  }
};
```

### Uyarı Bayrakları (Flags)

| Flag | Açıklama | Skor Cezası |
|------|----------|-------------|
| `hours-limit` | Haftalık saat limitine ulaştı | -40 |
| `fatigue` | Yetersiz dinlenme | -25 |
| `skill-gap` | Gerekli yetkinlik eksik | -20 |
| `currently-assigned` | Başka vardiyada görevli | -50 |
| `performance-risk` | Düşük performans | -15 |
| `multi-assignment` | Çakışan atama riski | -35 |
| `fixed-mismatch` | Sabit atama uyuşmazlığı | -60 |
| `region-unavailable` | Bölge uygunsuz | -30 |
| `preference-mismatch` | Tercih uyarısı | -10 |
| `rotation-risk` | Rotasyon kuralı ihlali | -20 |

---

## Özet ve Öneriler

### Sistemin Güçlü Yönleri

✅ **Kapsamlı AI Planlama**: Çok kriterli optimizasyon  
✅ **Esneklik**: Manuel müdahale imkanı  
✅ **Tarihsel Takip**: Rotasyon ve performans geçmişi  
✅ **Rol Tabanlı**: Yetkinlik bazlı atamalar  
✅ **Yorgunluk Yönetimi**: Personel sağlığı gözetimi  
✅ **Otomatik Rotasyon**: Adil bölge dağılımı  

### İyileştirme Önerileri

1. **Gerçek Zamanlı Güncellemeler**
   - WebSocket ile aktif vardiya değişiklikleri
   - Anlık personel/araç durumu güncellemesi

2. **Tahminsel Analitik**
   - Gelecek ay personel ihtiyaç tahmini
   - Sezonsal yoğunluk analizi
   - Optimum kadro önerileri

3. **Mobil Uygulama**
   - Personel için vardiya bildirim sistemi
   - Mesai saatlerini görüntüleme
   - Vardiya değişim talepleri

4. **Gelişmiş Raporlama**
   - Vardiya bazlı performans raporları
   - Personel verimlilik analizi
   - Maliyet optimizasyon önerileri

5. **Makine Öğrenmesi**
   - Geçmiş verilerden öğrenen model
   - Personel-bölge uyum skorları
   - Optimal vardiya süreleri

6. **Bildirim Sistemi**
   - Vardiya başlamadan 1 saat önce SMS/email
   - Değişiklik bildirimleri
   - Acil durum çağrıları

---

**Hazırlayan:** AI Assistant  
**Tarih:** 10 Ekim 2025  
**Versiyon:** 1.0  

