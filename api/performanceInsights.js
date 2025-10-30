function toNumber(value, fallback = null) {
  if (value === undefined || value === null) {
    return fallback;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function describeLoad(loadPercent) {
  if (loadPercent === null || loadPercent === undefined) {
    return 'bilinmiyor';
  }
  if (loadPercent > 120) {
    return 'planlanan sınırların çok üzerinde';
  }
  if (loadPercent > 105) {
    return 'planlı kapasitenin üzerinde';
  }
  if (loadPercent > 95) {
    return 'kapasite sınırında';
  }
  if (loadPercent < 70) {
    return 'düşük yoğunlukta';
  }
  return 'kontrollü düzeyde';
}

function generatePerformanceInsights(worker) {
  if (!worker || !worker.performance) {
    return null;
  }

  const efficiency = toNumber(worker.performance.efficiency);
  const reliability = toNumber(worker.performance.reliability);
  const rating = toNumber(worker.performance.rating);

  if ([efficiency, reliability, rating].some((value) => value === null)) {
    return null;
  }

  const ratingScore = clamp((rating / 5) * 100, 0, 100);
  const overallScore = Math.round(
    efficiency * 0.4 +
    reliability * 0.35 +
    ratingScore * 0.25
  );

  const hoursWorked = toNumber(worker.hoursWorkedThisWeek, 0);
  const overtimeHours = toNumber(worker.overtimeHours, 0);
  const maxHours = toNumber(worker.preferences?.maxHoursPerWeek, 40);
  const loadPercent = maxHours > 0
    ? clamp(Math.round((hoursWorked / maxHours) * 100), 0, 200)
    : null;

  const consistencyScore = Math.round((efficiency + reliability) / 2);
  const fatigueRisk = loadPercent !== null && loadPercent > 110;
  const overtimeRisk = overtimeHours >= 6;
  const reliabilityRisk = reliability < 88;

  let riskLevel = 'low';
  if (reliability < 82 || (fatigueRisk && consistencyScore < 90)) {
    riskLevel = 'high';
  } else if (reliabilityRisk || fatigueRisk || overtimeRisk) {
    riskLevel = 'medium';
  }

  const name = worker.name?.split(' ')[0] || 'Personel';
  const riskTextMap = {
    low: 'düşük risk profili',
    medium: 'orta düzeyde risk profili',
    high: 'yüksek risk seviyesi'
  };

  const summaryParts = [];
  summaryParts.push(
    `${name} için AI değerlendirmesi: genel skor ${overallScore}/100 ve ${riskTextMap[riskLevel]}.`
  );
  summaryParts.push(
    `Verimlilik ${Math.round(efficiency)}% ve güvenilirlik ${Math.round(reliability)}%.`
  );

  if (loadPercent !== null) {
    const loadDescription = describeLoad(loadPercent);
    const overtimeNote = overtimeHours > 0
      ? `, ${overtimeHours} saat fazla mesai ile`
      : '';
    summaryParts.push(
      `Haftalık iş yükü ${loadDescription} (${hoursWorked} saat${overtimeNote}).`
    );
  }

  const recommendations = [];
  if (riskLevel === 'high') {
    recommendations.push('Görev dönüşümü ve kısa süreli mola planı oluşturun.');
  }
  if (fatigueRisk) {
    recommendations.push('Haftalık saatleri yeniden dengeleyin veya vardiya paylaşımı ayarlayın.');
  }
  if (overtimeHours >= 4) {
    recommendations.push('Fazla mesaiyi azaltmak için sonraki vardiyada destek personel planlayın.');
  }
  if (reliability < 90) {
    recommendations.push('Operasyonel kontrol listelerini gözden geçirip kısa hatırlatma eğitimi sağlayın.');
  }
  if (efficiency >= 94 && reliability >= 96) {
    recommendations.push('Kritik vardiyalar için mentorluk veya liderlik görevi teklif edin.');
  }
  if (!recommendations.length) {
    recommendations.push('Mevcut görev planını sürdürün; düzenli takip yeterli.');
  }

  const metricsPresent = [
    efficiency,
    reliability,
    ratingScore,
    hoursWorked,
    maxHours
  ].filter((value) => value !== null && Number.isFinite(value)).length;
  const confidence = clamp(Math.round((metricsPresent / 5) * 100), 40, 100);

  return {
    overallScore,
    scoreBreakdown: {
      efficiency: Math.round(efficiency),
      reliability: Math.round(reliability),
      quality: Math.round(ratingScore)
    },
    riskLevel,
    confidence,
    summary: summaryParts.join(' '),
    signals: {
      loadPercent,
      overtimeHours,
      hoursWorked,
      maxHours,
      consistency: consistencyScore
    },
    recommendations
  };
}

module.exports = {
  generatePerformanceInsights
};
