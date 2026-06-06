import { complianceRules, documents } from '../data/mockData.js';

export function evaluateCompliance(product) {
  const rules = complianceRules.filter((rule) => rule.stage === product.currentStage);
  const productDocs = documents.filter((document) => document.productId === product.id);
  const uploadedTypes = new Set(productDocs.map((document) => document.documentType));
  const required = rules.filter((rule) => rule.isMandatory);
  const missing = required
    .filter((rule) => !uploadedTypes.has(rule.requiredDocumentType))
    .map((rule) => rule.requiredDocumentType);

  const gapCount = productDocs.filter((document) =>
    JSON.stringify(document.ocrExtractedData).toLowerCase().includes('missing')
  ).length;

  const documentScore = required.length === 0
    ? 100
    : Math.round(((required.length - missing.length) / required.length) * 100);
  const ocrPenalty = gapCount * 8;
  const score = Math.max(0, Math.min(100, documentScore - ocrPenalty));

  return {
    productId: product.id,
    score,
    missingDocuments: missing,
    findings: [
      ...missing.map((documentType) => ({
        severity: 'high',
        message: `${documentType.replaceAll('_', ' ')} is mandatory at ${product.currentStage.toUpperCase()} stage.`
      })),
      ...(gapCount > 0
        ? [{ severity: 'medium', message: 'OCR review found unresolved data gaps in uploaded evidence.' }]
        : [])
    ],
    recommendation:
      missing.length > 0
        ? 'Upload all mandatory stage documents before forwarding the submission.'
        : 'Submission is ready for officer review, subject to scientific remarks.'
  };
}

export function generateAuditReport(product, company, approvals, productDocuments) {
  return {
    reportId: `audit-${product.id}`,
    generatedAt: new Date().toISOString(),
    company: company.name,
    product: product.productName,
    stage: product.currentStage,
    status: product.overallStatus,
    compliance: evaluateCompliance(product),
    approvals: approvals.filter((approval) => approval.productId === product.id),
    documents: productDocuments.map((document) => ({
      type: document.documentType,
      version: document.version,
      uploadedAt: document.uploadedAt,
      extractedData: document.ocrExtractedData
    }))
  };
}
