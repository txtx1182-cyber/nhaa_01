import PDFDocument from 'pdfkit';
import fs from 'fs';
import { env } from '../config/env.js';

const CANDIDATE_UNICODE_FONTS = [
  env.pdfUnicodeFontPath,
  'C:\\Windows\\Fonts\\Nirmala.ttc',
  'C:\\Windows\\Fonts\\mangal.ttf',
  '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf',
  '/usr/share/fonts/opentype/noto/NotoSansDevanagari-Regular.otf',
].filter(Boolean);

function resolveUnicodeFont(doc) {
  for (const fontPath of CANDIDATE_UNICODE_FONTS) {
    if (!fs.existsSync(fontPath)) continue;
    try {
      if (fontPath.toLowerCase().endsWith('.ttc')) {
        doc.registerFont('NHAAUnicode', fontPath, 'NirmalaUI');
      } else {
        doc.registerFont('NHAAUnicode', fontPath);
      }
      return 'NHAAUnicode';
    } catch {
      // Try next font candidate
    }
  }
  return 'Helvetica';
}

function formatDate(val) {
  if (!val) return 'N/A';
  try {
    return new Date(val).toISOString().replace('T', ' ').replace('Z', ' UTC');
  } catch {
    return String(val);
  }
}

function getLanguageLabel(code) {
  const map = {
    'mr-IN': 'Marathi (mr-IN)',
    'hi-IN': 'Hindi (hi-IN)',
    'en-IN': 'English (en-IN)',
  };
  return map[code] || code;
}

/**
 * Generates a structured NHAA Incident Documentation PDF Buffer containing all 9 mandatory sections.
 */
export async function generateCaseReportPdf({
  caseRecord,
  sessions = [],
  segments = [],
  corrections = [],
  notes = [],
  summaries = [],
  approval = null,
}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `NHAA Incident Report - ${caseRecord.case_number}`,
        Author: 'NHAA (National Helpline Against Atrocities)',
        Subject: 'Authorized Victim Support & Incident Documentation Record',
      },
    });

    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const bodyFont = resolveUnicodeFont(doc);
    const primaryNavy = '#164B8C';
    const secondaryBlue = '#60A5FA';
    const surfaceBg = '#EFF6FF';
    const textSlate = '#1E293B';
    const mutedSlate = '#475569';

    const drawSectionHeader = (title) => {
      if (doc.y > 720) doc.addPage();
      doc.moveDown(0.7);
      const y = doc.y;
      doc.rect(48, y, 499, 22).fill(surfaceBg);
      doc.rect(48, y, 4, 22).fill(primaryNavy);
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .fillColor(primaryNavy)
        .text(title, 58, y + 6, { width: 480 });
      doc.y = y + 28;
      doc.font(bodyFont).fontSize(9.5).fillColor(textSlate);
    };

    // Header Banner
    doc.rect(0, 0, 595.28, 86).fill(primaryNavy);
    doc
      .font('Helvetica-Bold')
      .fontSize(17)
      .fillColor('#FFFFFF')
      .text('NHAA — National Helpline Against Atrocities', 48, 22);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#DBEAFE')
      .text('Multilingual Victim Support & Incident Documentation Record', 48, 45);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(secondaryBlue)
      .text(`Generated: ${formatDate(new Date())} | Strictly Confidential`, 48, 61);

    doc.y = 104;

    // Mandatory Legal / Medical Disclaimer Box
    doc.rect(48, doc.y, 499, 44).lineWidth(1).strokeColor('#93C5FD').fillAndStroke('#F8FAFC', '#93C5FD');
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(primaryNavy)
      .text('IMPORTANT NOTICE & SCOPE LIMITATION', 56, doc.y + 6);
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(textSlate)
      .text(
        'This document is an authorized support intake record. It does NOT constitute a verified police statement, medical diagnosis, or legal finding. Original victim statements are preserved unmodified alongside clearly labeled AI-assisted translations and summaries.',
        56,
        doc.y + 18,
        { width: 483 }
      );
    doc.y += 52;

    // 1. Case Identification Number
    drawSectionHeader('1. Case Identification & Consent Status');
    doc.font(bodyFont).fontSize(9.5).fillColor(textSlate);
    doc.text(`Case Identification Number: ${caseRecord.case_number}`);
    doc.text(`Case Status: ${String(caseRecord.status || '').toUpperCase()} | Escalation Level: ${String(caseRecord.escalation_level || 'none').toUpperCase()}`);
    if (caseRecord.escalation_reason) {
      doc.text(`Escalation Note: ${caseRecord.escalation_reason}`);
    }
    doc.text(`Victim Recording Consent: ${caseRecord.victim_consent_record ? 'Granted' : 'Not Granted'} (${formatDate(caseRecord.consent_timestamp)})`);
    doc.text(`Victim External Sharing Consent: ${caseRecord.victim_consent_share ? 'Explicitly Granted' : 'Not Granted (Sharing Prohibited)'}`);
    doc.text(`Record Created: ${formatDate(caseRecord.created_at)}`);

    // 2. Session Information
    drawSectionHeader('2. Session Information');
    if (sessions.length === 0) {
      doc.text('No sessions recorded for this case.');
    } else {
      sessions.forEach((s, idx) => {
        doc.text(
          `Session ${idx + 1}: ${s.session_code} | ID: ${s.id} | Status: ${s.status} | Started: ${formatDate(s.started_at)} | Ended: ${formatDate(s.ended_at)}`
        );
      });
    }

    // 3. Victim's Preferred Language
    drawSectionHeader("3. Victim's Preferred Language & AI Processing Pipeline");
    doc.text(`Preferred Language: ${getLanguageLabel(caseRecord.preferred_language)}`);
    doc.text('Speech-to-Text Engine: Sarvam AI Saaras v4 | Translation Engine: Sarvam Translate');

    // 4. Original Transcript (Immutable)
    drawSectionHeader('4. Original Transcript (Preserved Verbatim with Timestamps)');
    const correctionsBySeg = new Map();
    for (const c of corrections) {
      if (!correctionsBySeg.has(c.segment_id)) correctionsBySeg.set(c.segment_id, []);
      correctionsBySeg.get(c.segment_id).push(c);
    }

    if (segments.length === 0) {
      doc.text('No transcript segments recorded.');
    } else {
      segments.forEach((seg) => {
        if (doc.y > 730) doc.addPage();
        const ts = formatDate(seg.spoken_at || seg.created_at);
        const speakerLabel =
          seg.speaker === 'victim'
            ? 'Victim'
            : seg.speaker === 'therapist'
            ? 'Therapist'
            : 'Guided Intake System';
        const flagLabel = seg.needs_verification ? ' [UNCERTAIN — NEEDS HUMAN VERIFICATION]' : '';

        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(mutedSlate)
          .text(`[#${seg.sequence_number}] ${ts} | ${speakerLabel} (${seg.original_language}, mode: ${seg.input_mode})${flagLabel}`);

        doc
          .font(bodyFont)
          .fontSize(9.5)
          .fillColor(textSlate)
          .text(seg.original_text || '(empty)', { indent: 10 });

        const segCorrections = correctionsBySeg.get(seg.id) || [];
        if (segCorrections.length > 0) {
          const latest = segCorrections[segCorrections.length - 1];
          doc
            .font(bodyFont)
            .fontSize(8.5)
            .fillColor(primaryNavy)
            .text(
              `[Audited Therapist Correction by ${latest.corrector_name || 'Therapist'} at ${formatDate(latest.created_at)}]: ${latest.corrected_text} (Reason: ${latest.correction_reason})`,
              { indent: 14 }
            );
        }
        doc.moveDown(0.35);
      });
    }

    // 5. Translated Transcript
    drawSectionHeader('5. English Translation (AI-Translated via Sarvam Translate)');
    doc
      .font('Helvetica-Oblique')
      .fontSize(8.5)
      .fillColor(mutedSlate)
      .text('Note: All non-English entries below are AI-generated English translations kept separate from the original statements above.');
    doc.moveDown(0.3);

    const translatedSegments = segments.filter((s) => s.speaker === 'victim' && s.input_mode !== 'skipped');
    if (translatedSegments.length === 0) {
      doc.font(bodyFont).fontSize(9.5).fillColor(textSlate).text('No victim statements available for translation.');
    } else {
      translatedSegments.forEach((seg) => {
        if (doc.y > 730) doc.addPage();
        const ts = formatDate(seg.spoken_at || seg.created_at);
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(mutedSlate)
          .text(`[#${seg.sequence_number}] ${ts} | Model: ${seg.translation_model || 'sarvam-translate:v1'}`);
        doc
          .font(bodyFont)
          .fontSize(9.5)
          .fillColor(textSlate)
          .text(seg.english_translation || seg.original_text || '(no translation)', { indent: 10 });
        doc.moveDown(0.3);
      });
    }

    // 6. Chronological Incident Summary (AI-Generated)
    drawSectionHeader('6. Chronological Incident Summary (AI-Assisted — Clearly Labeled)');
    if (summaries.length === 0) {
      doc.text('No chronological summary generated yet.');
    } else {
      const latestSummary = summaries[0];
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor('#9A3412')
        .text(latestSummary.disclaimer_text || 'AI-ASSISTED SUMMARY — REQUIRES HUMAN VERIFICATION');
      doc.moveDown(0.3);
      doc
        .font(bodyFont)
        .fontSize(9.5)
        .fillColor(textSlate)
        .text(latestSummary.summary_text);
    }

    // 7. Therapist Observations
    drawSectionHeader('7. Authorized Therapist Observations & Notes');
    if (notes.length === 0) {
      doc.text('No therapist observations recorded.');
    } else {
      notes.forEach((n) => {
        if (doc.y > 730) doc.addPage();
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(primaryNavy)
          .text(`${String(n.note_type).toUpperCase()} — ${n.author_name || 'Authorized Therapist'} (${formatDate(n.created_at)})`);
        doc.font(bodyFont).fontSize(9.5).fillColor(textSlate).text(n.content, { indent: 10 });
        doc.moveDown(0.3);
      });
    }

    // 8. Uncertain or Unverified Information
    drawSectionHeader('8. Uncertain or Unverified Information Flagged for Human Review');
    const uncertainSegments = segments.filter((s) => s.needs_verification);
    if (uncertainSegments.length === 0) {
      doc.text('No segments currently flagged as uncertain.');
    } else {
      uncertainSegments.forEach((seg) => {
        if (doc.y > 730) doc.addPage();
        doc
          .font(bodyFont)
          .fontSize(9)
          .fillColor(textSlate)
          .text(
            `• Segment #${seg.sequence_number} (${formatDate(seg.spoken_at)}): ${seg.uncertainty_reason || 'Flagged for audio/transcript verification'}`
          );
      });
    }

    // 9. Review and Authorization Status
    drawSectionHeader('9. Review & Authorization Status');
    if (approval) {
      doc.text(`Authorization Status: ${String(approval.status).toUpperCase()}`);
      doc.text(`Authorized By: ${approval.approver_name || 'Authorized Therapist'} (${approval.approver_license || 'Licensed Personnel'})`);
      doc.text(`Authorization Timestamp: ${formatDate(approval.approved_at)}`);
      doc.text(`Authorization Notes: ${approval.authorization_notes}`);
    } else {
      doc.text('Authorization Status: PENDING THERAPIST APPROVAL (Not yet authorized for external sharing).');
    }

    doc.end();
  });
}
