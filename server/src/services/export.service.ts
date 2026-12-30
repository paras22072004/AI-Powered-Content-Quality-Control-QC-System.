import PDFDocument from 'pdfkit';
import type { QcReport } from '../schemas/report.schema.js';

function escapeCsvCell(val: unknown): string {
  let s = String(val ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateReportCsv(report: QcReport): string {
  const headers = [
    'ID',
    'Guideline ID',
    'Category',
    'Severity',
    'Verification Status',
    'Confidence Level',
    'Confidence Score (Heuristic)',
    'Start (s)',
    'End (s)',
    'Timestamp',
    'Evidence Type',
    'Detection Method',
    'Title',
    'Description',
    'Evidence Description',
    'Evidence Excerpt',
    'Recommended Correction',
    'Uncertainty Note',
  ];

  const rows = report.violations.map((v) =>
    [
      v.id,
      v.guidelineId,
      v.category,
      v.severity,
      v.verificationStatus,
      v.confidenceLevel,
      v.confidenceScore,
      v.startTimeSec,
      v.endTimeSec,
      v.timestampLabel,
      v.evidenceType,
      v.detectionMethod,
      v.title,
      v.description,
      v.evidenceDescription,
      v.evidenceExcerpt ?? '',
      v.recommendedCorrection,
      v.uncertaintyNote ?? '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

export function generateReportPdfBuffer(report: QcReport): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc.fontSize(20).fillColor('#111827').text('Video Content Quality Control Report');
    doc.fontSize(10).fillColor('#6B7280').text(`Socialvert FrameGuard AI  •  Report ID: ${report.reportId}`);
    doc.moveDown(0.5);

    if (report.isMockReport) {
      const bannerY = doc.y;
      doc.rect(48, bannerY, 500, 26).fillAndStroke('#FEF3C7', '#F59E0B');
      doc
        .fillColor('#92400E')
        .fontSize(9)
        .text('MOCK DEMO REPORT — AI stages used placeholder outputs. Configure GEMINI_API_KEY for real analysis.', 56, bannerY + 8, { width: 484 });
      doc.x = 48;
      doc.y = bannerY + 36;
    }

    // Key metrics
    doc.fillColor('#111827').fontSize(12).text(`Video: ${report.video.originalFilename}`);
    doc.fontSize(10).fillColor('#374151').text(
      `Client: ${report.rubric.clientName}  |  Rubric: ${report.rubric.name}  |  Duration: ${report.video.durationSec}s  |  Resolution: ${report.video.width}x${report.video.height}`
    );
    doc.moveDown(0.4);
    doc.fontSize(13).fillColor('#111827').text(
      `Compliance Score: ${report.complianceScore}/100   •   Recommendation: ${report.finalRecommendation.replace('_', ' ').toUpperCase()}`
    );
    doc.fontSize(9).fillColor('#6B7280').text(
      `Violations: ${report.totalViolations} (Critical: ${report.violationsBySeverity.critical}, High: ${report.violationsBySeverity.high}, Medium: ${report.violationsBySeverity.medium}, Low: ${report.violationsBySeverity.low})  |  Provider: ${report.apiUsage.model}`
    );
    doc.moveDown(0.8);

    // Executive Summary
    doc.fontSize(12).fillColor('#111827').text('Executive Summary', { underline: true });
    doc.moveDown(0.2);
    doc.fontSize(9.5).fillColor('#1F2937').text(report.executiveSummary);
    doc.moveDown(0.6);

    // Formula
    doc.fontSize(8.5).fillColor('#6B7280').text(`Scoring Formula: ${report.scoringBreakdown.formulaDescription}`);
    doc.moveDown(0.8);

    // Violations
    doc.fontSize(12).fillColor('#111827').text(`Detected Issues (${report.violations.length})`, { underline: true });
    doc.moveDown(0.4);

    if (report.violations.length === 0) {
      doc.fontSize(10).fillColor('#059669').text('No rubric violations detected within analyzed checks.');
    } else {
      for (const v of report.violations) {
        if (doc.y > 700) doc.addPage();
        doc.fontSize(10).fillColor('#111827').text(
          `[${v.severity.toUpperCase()}] ${v.timestampLabel}  —  ${v.title}`
        );
        doc.fontSize(8.5).fillColor('#4B5563').text(
          `Rule: ${v.guidelineId}  |  Category: ${v.category}  |  Status: ${v.verificationStatus}  |  Method: ${v.detectionMethod}  |  Confidence (heuristic): ${v.confidenceLevel} (${v.confidenceScore})`
        );
        doc.fontSize(9).fillColor('#1F2937').text(v.description);
        doc.fontSize(8.5).fillColor('#374151').text(`Evidence: ${v.evidenceDescription}`);
        if (v.evidenceExcerpt) {
          doc.fontSize(8.5).fillColor('#6B7280').text(`Excerpt: "${v.evidenceExcerpt}"`);
        }
        doc.fontSize(8.5).fillColor('#1D4ED8').text(`Correction: ${v.recommendedCorrection}`);
        doc.moveDown(0.6);
      }
    }

    // Unverified checks & limitations
    if (doc.y > 680) doc.addPage();
    doc.moveDown(0.4);
    doc.fontSize(11).fillColor('#111827').text('Unverified Checks & Limitations', { underline: true });
    doc.moveDown(0.2);
    for (const u of report.unverifiedChecks) {
      doc.fontSize(8.5).fillColor('#92400E').text(`• [Unverified] ${u}`);
    }
    for (const l of report.limitations) {
      doc.fontSize(8.5).fillColor('#4B5563').text(`• ${l}`);
    }

    doc.end();
  });
}
