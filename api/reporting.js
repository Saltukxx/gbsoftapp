const fs = require('fs');
const path = require('path');
const { once } = require('events');
const PDFDocument = require('pdfkit');
const cron = require('node-cron');
const nodemailer = require('nodemailer');

function parseList(value) {
  if (!value) {
    return [];
  }
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function toISODate(date) {
  return date.toISOString().slice(0, 10);
}

function round(value, digits = 1) {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

async function writeCsv(report, targetPath) {
  const lines = [];
  const quote = (value) => {
    if (value == null) {
      return '';
    }
    const text = String(value).replace(/"/g, '""');
    return `"${text}"`;
  };

  lines.push('"Operations Analytics Report"');
  lines.push(`"Period Start",${quote(report.period.start)}`);
  lines.push(`"Period End",${quote(report.period.end)}`);
  lines.push(`"Generated At",${quote(report.generatedAt)}`);
  lines.push('');

  lines.push('"Staffing Summary"');
  lines.push('Metric,Value');
  lines.push(`"Total Workers",${quote(report.summary.staffing.totalWorkers)}`);
  lines.push(`"Workers Assigned",${quote(report.summary.staffing.assignedWorkers)}`);
  lines.push(`"Total Assigned Hours",${quote(report.summary.staffing.totalAssignedHours)}`);
  lines.push(`"Average Assigned Hours",${quote(report.summary.staffing.averageAssignedHours)}`);
  lines.push(`"Utilization %",${quote(report.summary.staffing.utilizationRate)}`);
  lines.push('');

  lines.push('"Overtime Summary"');
  lines.push('Metric,Value');
  lines.push(`"Declared Overtime Hours",${quote(report.summary.overtime.totalDeclaredOvertime)}`);
  lines.push(`"Workers Over Capacity",${quote(report.summary.overtime.overCapacityCount)}`);
  lines.push('');

  lines.push('"Route Completion"');
  lines.push('Metric,Value');
  lines.push(`"Shifts in Period",${quote(report.summary.routes.totalShifts)}`);
  lines.push(`"Completed Shifts",${quote(report.summary.routes.completedShifts)}`);
  lines.push(`"Shift Completion %",${quote(report.summary.routes.shiftCompletionRate)}`);
  lines.push(`"Vehicle Assignments",${quote(report.summary.routes.totalVehicleAssignments)}`);
  lines.push(`"Completed Vehicle Assignments",${quote(report.summary.routes.completedVehicleAssignments)}`);
  lines.push(`"Vehicle Completion %",${quote(report.summary.routes.vehicleCompletionRate)}`);
  lines.push('');

  lines.push('"Worker Utilization"');
  lines.push('Worker ID,Name,Assigned Hours,Max Hours,Utilization %,Shifts Assigned,Declared Overtime,Over Allocation Hours');
  report.details.workerUtilization.forEach((worker) => {
    lines.push([
      quote(worker.workerId),
      quote(worker.name),
      quote(worker.assignedHours),
      quote(worker.maxHours ?? ''),
      quote(worker.utilizationPercent ?? ''),
      quote(worker.shiftCount),
      quote(worker.declaredOvertime ?? 0),
      quote(worker.overAllocation || 0)
    ].join(','));
  });
  lines.push('');

  lines.push('"Route Completion Details"');
  lines.push('Shift Date,Shift,Status,Vehicles Assigned,Vehicles Completed,Completion %');
  report.details.routeCompletion.forEach((route) => {
    lines.push([
      quote(route.shiftDate),
      quote(route.shiftName),
      quote(route.status),
      quote(route.vehicleCount),
      quote(route.completedVehicleCount),
      quote(route.completionRate)
    ].join(','));
  });

  await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.promises.writeFile(targetPath, lines.join('\n'), 'utf8');
}

async function writePdf(report, targetPath) {
  await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
  const doc = new PDFDocument({ margin: 50 });
  const stream = fs.createWriteStream(targetPath);
  doc.pipe(stream);

  doc.fontSize(20).text('Operations Analytics Report');
  doc.moveDown(0.5);
  doc.fontSize(11).text(`Period: ${report.period.start} – ${report.period.end}`);
  doc.text(`Generated at: ${report.generatedAt}`);
  doc.moveDown(1.2);

  const addSectionHeader = (title) => {
    doc.fontSize(14).fillColor('#1f2937').text(title);
    doc.moveDown(0.4);
    doc.fillColor('black');
  };

  const addKeyValueTable = (rows) => {
    doc.fontSize(11);
    rows.forEach(([label, value]) => {
      doc.text(`${label}: ${value}`);
    });
    doc.moveDown(0.8);
  };

  addSectionHeader('Staffing Summary');
  addKeyValueTable([
    ['Total workers', report.summary.staffing.totalWorkers],
    ['Workers assigned', report.summary.staffing.assignedWorkers],
    ['Total assigned hours', report.summary.staffing.totalAssignedHours],
    ['Average assigned hours', report.summary.staffing.averageAssignedHours],
    ['Utilization %', report.summary.staffing.utilizationRate]
  ]);

  addSectionHeader('Overtime Overview');
  addKeyValueTable([
    ['Declared overtime hours', report.summary.overtime.totalDeclaredOvertime],
    ['Workers over capacity', report.summary.overtime.overCapacityCount]
  ]);

  addSectionHeader('Route Completion');
  addKeyValueTable([
    ['Shifts in period', report.summary.routes.totalShifts],
    ['Completed shifts', report.summary.routes.completedShifts],
    ['Shift completion %', report.summary.routes.shiftCompletionRate],
    ['Vehicle assignments', report.summary.routes.totalVehicleAssignments],
    ['Completed vehicle assignments', report.summary.routes.completedVehicleAssignments],
    ['Vehicle completion %', report.summary.routes.vehicleCompletionRate]
  ]);

  addSectionHeader('Workers Exceeding Capacity');
  if (!report.details.overCapacity.length) {
    doc.text('No workers exceeded their configured max hours in this period.');
  } else {
    report.details.overCapacity.slice(0, 10).forEach((worker) => {
      doc.text(
        `${worker.name} (${worker.workerId}) — Assigned ${worker.assignedHours}h / Max ${worker.maxHours}h (${worker.utilizationPercent}% util.)`
      );
    });
  }
  doc.moveDown(0.8);

  addSectionHeader('Top Routes by Completion');
  if (!report.details.routeCompletion.length) {
    doc.text('No shift instances recorded for the selected period.');
  } else {
    report.details.routeCompletion.slice(0, 10).forEach((route) => {
      doc.text(
        `${route.shiftDate} — ${route.shiftName}: ${route.completedVehicleCount}/${route.vehicleCount} vehicles (${route.completionRate}%)`
      );
    });
  }

  doc.end();
  await once(stream, 'finish');
}

function buildDefaultDates(rangeDays) {
  const now = new Date();
  const end = new Date(now);
  end.setDate(end.getDate() - 1);
  const start = new Date(end);
  const window = Number.isFinite(rangeDays) ? Math.max(rangeDays, 1) : 7;
  start.setDate(start.getDate() - (window - 1));
  return { start: toISODate(start), end: toISODate(end) };
}

function createTransporterFromEnv() {
  const host = process.env.REPORT_SMTP_HOST;
  if (!host) {
    return null;
  }
  const port = Number(process.env.REPORT_SMTP_PORT || 587);
  const secure = String(process.env.REPORT_SMTP_SECURE || '').toLowerCase() === 'true';
  const user = process.env.REPORT_SMTP_USER;
  const pass = process.env.REPORT_SMTP_PASS;

  const config = {
    host,
    port,
    secure
  };

  if (user && pass) {
    config.auth = { user, pass };
  }

  return nodemailer.createTransport(config);
}

function createReportService({ dal, logger = console }) {
  if (!dal) {
    throw new Error('createReportService requires a data access layer (dal).');
  }

  const outputDir = process.env.REPORT_OUTPUT_DIR || path.join(__dirname, '../reports');
  const rangeDays = Number(process.env.REPORT_DEFAULT_DAYS || 7);
  const scheduleSpec = process.env.REPORT_SCHEDULE_CRON || '0 6 * * *';
  const timezone = process.env.REPORT_TIMEZONE || 'Europe/Istanbul';
  const transporter = createTransporterFromEnv();
  let scheduledJob = null;
  let runningJob = null;

  const buildReportData = async ({ startDate, endDate }) => {
    const workers = await dal.listWorkers();
    const workerAssignments = await dal.getWorkerAssignmentsSummary({ startDate, endDate });
    const routeAssignments = await dal.getVehicleAssignmentsSummary({ startDate, endDate });

    const workerById = new Map();
    workers.forEach((worker) => {
      workerById.set(worker.id, worker);
    });

    const assignedWorkerIds = new Set(workerAssignments.map((entry) => entry.workerId));
    const totalAssignedHours = workerAssignments.reduce((sum, entry) => sum + entry.totalHours, 0);

    const utilizationDetails = workerAssignments.map((entry) => {
      const worker = workerById.get(entry.workerId);
      const maxHours = worker?.preferences?.maxHoursPerWeek != null
        ? Number(worker.preferences.maxHoursPerWeek)
        : null;
      const overtime = worker?.overtimeHours != null ? Number(worker.overtimeHours) : 0;
      const declaredOvertime = Number.isFinite(overtime) ? overtime : 0;
      const utilization = maxHours ? round((entry.totalHours / maxHours) * 100, 1) : null;
      const overAllocation = maxHours ? Math.max(0, round(entry.totalHours - maxHours, 1)) : 0;

      return {
        workerId: entry.workerId,
        name: worker?.name || 'Bilinmeyen',
        position: worker?.position || null,
        assignedHours: round(entry.totalHours, 1),
        shiftCount: entry.shiftCount,
        maxHours,
        utilizationPercent: utilization,
        declaredOvertime,
        overAllocation
      };
    });

    const totalMaxHours = utilizationDetails.reduce((sum, worker) => {
      if (worker.maxHours) {
        return sum + worker.maxHours;
      }
      return sum;
    }, 0);

    const totalDeclaredOvertime = workers.reduce((sum, worker) => {
      const overtime = Number(worker.overtimeHours);
      return sum + (Number.isFinite(overtime) ? overtime : 0);
    }, 0);

    const overCapacity = utilizationDetails
      .filter((worker) => worker.maxHours && worker.assignedHours > worker.maxHours)
      .sort((a, b) => (b.assignedHours - (b.maxHours || 0)) - (a.assignedHours - (a.maxHours || 0)));

    const routeDetails = routeAssignments.map((entry) => {
      const completionRate = entry.vehicleCount
        ? round((entry.completedVehicleCount / entry.vehicleCount) * 100, 1)
        : 0;
      return {
        shiftInstanceId: entry.shiftInstanceId,
        shiftDate: entry.shiftDate,
        shiftName: entry.shiftName,
        status: entry.status,
        vehicleCount: entry.vehicleCount,
        completedVehicleCount: entry.completedVehicleCount,
        completionRate
      };
    });

    const totalVehicleAssignments = routeDetails.reduce((sum, entry) => sum + entry.vehicleCount, 0);
    const completedVehicleAssignments = routeDetails.reduce((sum, entry) => sum + entry.completedVehicleCount, 0);
    const completedShifts = routeDetails.filter((entry) => (entry.status || '').toLowerCase() === 'completed').length;
    const totalShifts = routeDetails.length;

    const summary = {
      staffing: {
        totalWorkers: workers.length,
        assignedWorkers: assignedWorkerIds.size,
        totalAssignedHours: round(totalAssignedHours, 1),
        averageAssignedHours: assignedWorkerIds.size
          ? round(totalAssignedHours / assignedWorkerIds.size, 1)
          : 0,
        utilizationRate: totalMaxHours ? round((totalAssignedHours / totalMaxHours) * 100, 1) : 0
      },
      overtime: {
        totalDeclaredOvertime: round(totalDeclaredOvertime, 1),
        overCapacityCount: overCapacity.length
      },
      routes: {
        totalShifts,
        completedShifts,
        shiftCompletionRate: totalShifts ? round((completedShifts / totalShifts) * 100, 1) : 0,
        totalVehicleAssignments,
        completedVehicleAssignments,
        vehicleCompletionRate: totalVehicleAssignments
          ? round((completedVehicleAssignments / totalVehicleAssignments) * 100, 1)
          : 0
      }
    };

    return {
      period: { start: startDate, end: endDate },
      generatedAt: new Date().toISOString(),
      summary,
      details: {
        workerUtilization: utilizationDetails.sort((a, b) => b.assignedHours - a.assignedHours),
        overCapacity,
        routeCompletion: routeDetails
      }
    };
  };

  const sendReportEmail = async ({ report, csvPath, pdfPath, recipients }) => {
    if (!transporter) {
      return { delivered: false, reason: 'email_disabled' };
    }

    const to = parseList(recipients).filter(Boolean);
    if (!to.length) {
      return { delivered: false, reason: 'no_recipients' };
    }

    const from = process.env.REPORT_EMAIL_FROM || process.env.REPORT_SMTP_USER;
    if (!from) {
      return { delivered: false, reason: 'missing_from' };
    }

    const subject = `Temizlik Operasyon Raporu (${report.period.start} – ${report.period.end})`;
    const textBody = [
      'Merhaba,',
      '',
      'Talep edilen operasyon raporu ekte yer almaktadır.',
      `Dönem: ${report.period.start} – ${report.period.end}`,
      `Personel kullanımı: ${report.summary.staffing.utilizationRate}%`,
      `Araç tamamlanma oranı: ${report.summary.routes.vehicleCompletionRate}%`,
      '',
      'İyi çalışmalar.'
    ].join('\n');

    await transporter.sendMail({
      from,
      to,
      subject,
      text: textBody,
      attachments: [
        { filename: path.basename(csvPath), path: csvPath },
        { filename: path.basename(pdfPath), path: pdfPath }
      ]
    });

    return { delivered: true };
  };

  const run = async ({ startDate, endDate, recipients, triggeredBy } = {}) => {
    const window = buildDefaultDates(rangeDays);
    const periodStart = startDate || window.start;
    const periodEnd = endDate || window.end;

    const report = await buildReportData({ startDate: periodStart, endDate: periodEnd });

    const timestamp = report.generatedAt.replace(/[:T]/g, '-').split('.')[0];
    const slug = `operations-report_${periodStart}_to_${periodEnd}_${timestamp}`;
    const csvPath = path.join(outputDir, `${slug}.csv`);
    const pdfPath = path.join(outputDir, `${slug}.pdf`);

    const runId = await dal.createReportRun({
      generatedAt: report.generatedAt,
      periodStart,
      periodEnd,
      csvPath,
      pdfPath,
      status: 'generating',
      recipients,
      summary: report.summary
    });

    try {
      await writeCsv(report, csvPath);
      await writePdf(report, pdfPath);

      const emailResult = await sendReportEmail({ report, csvPath, pdfPath, recipients });
      const status = emailResult.delivered ? 'delivered' : 'ready';
      await dal.updateReportRun(runId, {
        status,
        csvPath,
        pdfPath,
        summary: report.summary,
        error: emailResult.delivered ? null : emailResult.reason || null
      });

      logger.info?.('[reports] Report generated', {
        runId,
        periodStart,
        periodEnd,
        status,
        triggeredBy: triggeredBy?.username || null
      });

      return {
        runId,
        status,
        csvPath,
        pdfPath,
        emailStatus: emailResult,
        report
      };
    } catch (error) {
      await dal.updateReportRun(runId, {
        status: 'failed',
        error: error.message
      });
      logger.error?.('[reports] Generation failed', error);
      throw error;
    }
  };

  const schedule = () => {
    if (String(process.env.REPORT_SCHEDULE_DISABLED || '').toLowerCase() === 'true') {
      return null;
    }
    if (scheduledJob) {
      return scheduledJob;
    }

    scheduledJob = cron.schedule(scheduleSpec, () => {
      if (runningJob) {
        logger.warn?.('[reports] Previous report job still running, skipping this tick');
        return;
      }
      runningJob = run({ recipients: parseList(process.env.REPORT_RECIPIENTS) })
        .catch((error) => {
          logger.error?.('[reports] Scheduled run failed', error);
        })
        .finally(() => {
          runningJob = null;
        });
    }, {
      timezone,
      scheduled: true
    });

    logger.info?.('[reports] Scheduled job registered', { scheduleSpec, timezone });
    return scheduledJob;
  };

  return {
    run,
    schedule,
    getLatest: dal.getLatestReportRun,
    getById: dal.getReportRunById,
    list: dal.listReportRuns
  };
}

module.exports = {
  createReportService
};
