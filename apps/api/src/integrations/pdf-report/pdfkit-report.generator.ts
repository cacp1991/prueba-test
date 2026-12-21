import { Injectable } from '@nestjs/common';
import type { AttemptReviewDto } from '@app/shared';
import PDFDocument from 'pdfkit';
import type { PdfReportGeneratorPort } from './pdf-report.port.js';

@Injectable()
export class PdfKitReportGenerator implements PdfReportGeneratorPort {
  generateAttemptReport(review: AttemptReviewDto, studentName: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 48,
        info: {
          Title: `Saber Pro - ${review.moduleName}`,
          Author: 'Saber Pro Practice Simulator',
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header Banner
      doc.rect(48, 40, doc.page.width - 96, 68).fill('#4f46e5');
      doc
        .fillColor('#ffffff')
        .fontSize(20)
        .font('Helvetica-Bold')
        .text('Reporte de Resultados — Saber Pro', 64, 54);
      doc
        .fontSize(11)
        .font('Helvetica')
        .text(`Módulo: ${review.moduleName}`, 64, 82);

      doc.moveDown(3);
      doc.y = 128;

      // Summary Metadata
      doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Resumen del Intento');
      doc.moveDown(0.3);
      doc.font('Helvetica').fontSize(10).fillColor('#334155');
      doc.text(`Estudiante: ${studentName}`);
      doc.text(
        `Fecha de finalización: ${review.completedAt ? new Date(review.completedAt).toLocaleString('es-CO') : 'N/A'}`,
      );
      doc.text(`Modalidad: ${review.mode}`);
      doc.text(
        `Resultado: ${review.scorePercentage.toFixed(1)} % (${review.correctCount} / ${review.totalQuestions} correctas)`,
      );
      doc.text(`Duración: ${Math.floor(review.durationSeconds / 60)}m ${review.durationSeconds % 60}s`);

      if (review.comparison) {
        doc.moveDown(0.3);
        const sign = review.comparison.delta >= 0 ? '+' : '';
        doc
          .fillColor(review.comparison.delta >= 0 ? '#047857' : '#be123c')
          .font('Helvetica-Bold')
          .text(
            `Comparativa frente al intento anterior: ${review.comparison.parentScore.toFixed(1)} % → ${review.comparison.currentScore.toFixed(1)} % (${sign}${review.comparison.delta.toFixed(1)} pts)`,
          );
      }

      // Competency Breakdown
      if (review.competencyBreakdown.length > 0) {
        doc.moveDown(1);
        doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Desglose por Competencia');
        doc.moveDown(0.3);
        doc.font('Helvetica').fontSize(10).fillColor('#334155');
        for (const comp of review.competencyBreakdown) {
          doc.text(
            `• ${comp.competencyName}: ${comp.correct}/${comp.total} (${comp.percentage.toFixed(0)} %)`,
          );
        }
      }

      // Questions & Explanations
      doc.moveDown(1.2);
      doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text('Revisión Detallada de Preguntas');
      doc.moveDown(0.5);

      for (const [index, question] of review.questions.entries()) {
        if (doc.y > 680) {
          doc.addPage();
        }

        const statusLabel =
          question.questionType === 'essay'
            ? `ENSAYO (${question.essayEvaluation?.overallScore ?? 0}/100)`
            : question.isCorrect
              ? 'CORRECTA'
              : 'INCORRECTA';
        const statusColor =
          question.questionType === 'essay'
            ? '#4f46e5'
            : question.isCorrect
              ? '#047857'
              : '#be123c';

        doc
          .fillColor(statusColor)
          .font('Helvetica-Bold')
          .fontSize(10)
          .text(`Pregunta ${index + 1} [${statusLabel}] — ${question.competencyName}`);

        if (question.stimulus) {
          doc
            .moveDown(0.2)
            .fillColor('#475569')
            .font('Helvetica-Oblique')
            .fontSize(9)
            .text(`Contexto (${question.stimulus.title}): ${question.stimulus.bodyMarkdown}`);
        }

        doc
          .moveDown(0.2)
          .fillColor('#0f172a')
          .font('Helvetica-Bold')
          .fontSize(10)
          .text(question.promptMarkdown);

        if (question.questionType === 'essay') {
          doc
            .moveDown(0.3)
            .fillColor('#334155')
            .font('Helvetica')
            .fontSize(9)
            .text(`Texto redactado: ${question.essayResponse || '(Sin respuesta)'}`);

          if (question.essayEvaluation) {
            doc.moveDown(0.3);
            for (const dim of question.essayEvaluation.dimensions) {
              doc.text(`• ${dim.label}: ${dim.score}/100 — ${dim.feedback}`);
            }
          }
        } else {
          doc.moveDown(0.2);
          for (const option of question.options) {
            const isSelected = option.id === question.selectedOptionId;
            const markers: string[] = [];
            if (option.isCorrect) markers.push('CORRECTA');
            if (isSelected) markers.push('TU RESPUESTA');
            const suffix = markers.length > 0 ? ` [${markers.join(' · ')}]` : '';

            doc
              .fillColor(option.isCorrect ? '#047857' : isSelected ? '#be123c' : '#334155')
              .font(option.isCorrect || isSelected ? 'Helvetica-Bold' : 'Helvetica')
              .fontSize(9)
              .text(`  ${option.label}. ${option.contentMarkdown}${suffix}`);

            doc
              .fillColor('#64748b')
              .font('Helvetica-Oblique')
              .fontSize(8.5)
              .text(`     ↳ ${option.explanation}`);
          }
        }

        doc
          .moveDown(0.25)
          .fillColor('#1e293b')
          .font('Helvetica')
          .fontSize(9)
          .text(`Explicación general: ${question.generalExplanation}`);

        if (question.studyTip) {
          doc.fillColor('#4f46e5').fontSize(8.5).text(`Consejo de estudio: ${question.studyTip}`);
        }

        doc
          .moveDown(0.4)
          .strokeColor('#cbd5e1')
          .lineWidth(0.5)
          .moveTo(48, doc.y)
          .lineTo(doc.page.width - 48, doc.y)
          .stroke();
        doc.moveDown(0.6);
      }

      // Study Resources
      if (review.studyResources.length > 0) {
        if (doc.y > 680) {
          doc.addPage();
        }
        doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text('Material de Estudio Recomendado');
        doc.moveDown(0.3);
        doc.font('Helvetica').fontSize(9).fillColor('#334155');
        for (const res of review.studyResources) {
          doc.text(`• [${res.resourceType.toUpperCase()}] ${res.title} (${res.authorOrSource}, ${res.license})`);
          doc.fillColor('#2563eb').text(`  ${res.url}`);
          doc.fillColor('#334155');
        }
      }

      doc.end();
    });
  }
}
