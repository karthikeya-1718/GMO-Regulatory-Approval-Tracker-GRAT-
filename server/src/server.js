import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import morgan from 'morgan';
import multer from 'multer';
import { nanoid } from 'nanoid';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import dotenv from 'dotenv';
import express from 'express';
import morgan from 'morgan';
import multer from 'multer';
import { nanoid } from 'nanoid';
import {
  approvals,
  auditLogs,
  companies,
  complianceRules,
  documents,
  notifications,
  products,
  users
} from './data/mockData.js';
import { evaluateCompliance, generateAuditReport } from './services/complianceEngine.js';
import {
  checkExpiringDocuments,
  createNotification,
  getNotificationsForUser,
  markAllRead,
  markNotificationRead,
  notifyCompanyMissingDocuments,
  notifyCompanyOnAction,
  notifyOfficersOnSubmission
} from './services/notificationService.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';
// In the monorepo: server/src/server.js -> ../../client/dist
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');


const app = express();
const upload = multer({ storage: multer.memoryStorage() });
const port = process.env.PORT || 8090;

app.use(
  cors({
    origin: isProd ? true : (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(morgan(isProd ? 'combined' : 'dev'));

// ── Static client in production ──
if (isProd) {
  app.use(express.static(CLIENT_DIST));
}

function hydrateProduct(product) {
  const company = companies.find((item) => item.id === product.companyId);
  const productDocuments = documents.filter((document) => document.productId === product.id);
  const productApprovals = approvals.filter((approval) => approval.productId === product.id);
  const compliance = evaluateCompliance(product);
  return {
    ...product,
    complianceScore: compliance.score,
    company,
    documents: productDocuments,
    approvals: productApprovals,
    compliance
  };
}

function checkMissingDocuments(product) {
  const compliance = evaluateCompliance(product);
  product.complianceScore = compliance.score;
  notifyCompanyMissingDocuments(product, compliance.missingDocuments);
  return compliance;
}

const expiryTimer = setInterval(checkExpiringDocuments, 24 * 60 * 60 * 1000);
if (expiryTimer.unref) expiryTimer.unref();

app.get('/health', (_request, response) => {
  response.json({ ok: true, service: 'biotrack-api' });
});

app.get('/api/bootstrap', (_request, response) => {
  checkExpiringDocuments();
  products.forEach(checkMissingDocuments);
  response.json({
    users,
    companies,
    products: products.map(hydrateProduct),
    documents,
    approvals,
    complianceRules,
    auditLogs,
    notifications
  });
});

app.get('/api/products', (request, response) => {
  const { role, companyId, authority } = request.query;
  let visibleProducts = [...products];

  if (role === 'company' && companyId) {
    visibleProducts = visibleProducts.filter((product) => product.companyId === companyId);
  }

  if (role === 'officer' && authority) {
    visibleProducts = visibleProducts.filter(
      (product) => product.currentStage === String(authority).toLowerCase()
    );
  }

  response.json(visibleProducts.map(hydrateProduct));
});

app.post('/api/products', (request, response) => {
  const product = {
    id: `prd_${nanoid(8)}`,
    companyId: request.body.companyId,
    productName: request.body.productName,
    cropType: request.body.cropType,
    gmoType: request.body.gmoType,
    description: request.body.description || '',
    intendedUse: request.body.intendedUse,
    currentStage: 'draft',
    overallStatus: 'pending',
    complianceScore: 0,
    updatedAt: new Date().toISOString()
  };

  products.unshift(product);
  checkMissingDocuments(product);
  approvals.push({
    id: `app_${nanoid(8)}`,
    productId: product.id,
    stage: 'draft',
    status: 'pending',
    officerId: null,
    remarks: 'Draft dossier created.',
    actionedAt: null
  });

  response.status(201).json(hydrateProduct(product));
});

app.post('/api/products/:productId/documents', upload.single('file'), (request, response) => {
  const product = products.find((item) => item.id === request.params.productId);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }

  const document = {
    id: `doc_${nanoid(8)}`,
    productId: product.id,
    documentType: request.body.documentType,
    fileUrl: `/storage/${product.id}/${request.file?.originalname || 'uploaded-document.pdf'}`,
    version: Number(request.body.version || 1),
    uploadedAt: new Date().toISOString(),
    uploadedBy: request.body.uploadedBy,
    ocrExtractedData: request.body.ocrExtractedData
      ? JSON.parse(request.body.ocrExtractedData)
      : buildMockOcrExtraction({
          productName: product.productName,
          authorityName: product.currentStage.toUpperCase(),
          fileName: request.file?.originalname
        })
  };

  documents.unshift(document);
  checkMissingDocuments(product);
  response.status(201).json(document);
});

app.post('/api/products/:productId/documents/metadata', (request, response) => {
  const product = products.find((item) => item.id === request.params.productId);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }

  const document = {
    id: request.body.id || `doc_${nanoid(8)}`,
    productId: product.id,
    documentType: request.body.documentType,
    fileUrl: request.body.fileUrl || '/storage/uploaded-document.pdf',
    fileName: request.body.fileName || 'uploaded-document.pdf',
    fileType: request.body.fileType || 'application/pdf',
    version: Number(request.body.version || 1),
    uploadedAt: request.body.uploadedAt || new Date().toISOString(),
    uploadedBy: request.body.uploadedBy,
    ocrExtractedData: request.body.ocrExtractedData || {}
  };

  documents.unshift(document);
  checkMissingDocuments(product);
  response.status(201).json(document);
});

app.post('/api/ocr/extract', upload.single('file'), (request, response) => {
  const product = products.find((item) => item.id === request.body.productId);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }

  response.json({
    provider: process.env.ANTHROPIC_API_KEY ? 'claude_vision_ready' : 'mock_ocr',
    fileName: request.file?.originalname || 'uploaded-document',
    extractedData: buildMockOcrExtraction({
      productName: product.productName,
      authorityName: product.currentStage.toUpperCase(),
      fileName: request.file?.originalname
    })
  });
});

app.post('/api/approvals/:productId/action', (request, response) => {
  const product = products.find((item) => item.id === request.params.productId);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }

  const { status, officerId, remarks } = request.body;
  const stageApproval = approvals.find(
    (approval) => approval.productId === product.id && approval.stage === product.currentStage
  );

  if (stageApproval) {
    stageApproval.status = status;
    stageApproval.officerId = officerId;
    stageApproval.remarks = remarks;
    stageApproval.actionedAt = new Date().toISOString();
  }

  product.overallStatus = status;
  product.updatedAt = new Date().toISOString();

  // Send notification to company
  notifyCompanyOnAction(product, status, remarks);

  // Stage transition logic
  if (status === 'approved') {
    let nextStage = 'approved';
    if (product.currentStage === 'rcgm') {
      nextStage = 'geac';
    } else if (product.currentStage === 'geac') {
      nextStage = 'fssai';
    } else if (product.currentStage === 'fssai') {
      nextStage = 'approved';
    }

    product.currentStage = nextStage;
    
    if (nextStage === 'approved') {
      product.overallStatus = 'approved';
      // Record final approval stage entry
      const hasFinalApproval = approvals.find(a => a.productId === product.id && a.stage === 'approved');
      if (!hasFinalApproval) {
        approvals.push({
          id: `app_${nanoid(8)}`,
          productId: product.id,
          stage: 'approved',
          status: 'approved',
          officerId: officerId,
          remarks: remarks || 'Final platform approval granted.',
          actionedAt: new Date().toISOString()
        });
      }
    } else {
      product.overallStatus = 'pending';
      // Create next pending stage approval entry
      const hasNextApproval = approvals.find(a => a.productId === product.id && a.stage === nextStage);
      if (hasNextApproval) {
        hasNextApproval.status = 'pending';
        hasNextApproval.officerId = null;
        hasNextApproval.remarks = 'Awaiting officer review.';
        hasNextApproval.actionedAt = null;
      } else {
        approvals.push({
          id: `app_${nanoid(8)}`,
          productId: product.id,
          stage: nextStage,
          status: 'pending',
          officerId: null,
          remarks: 'Awaiting officer review.',
          actionedAt: null
        });
      }
      // Send notification to officers of the next stage
      notifyOfficersOnSubmission(product, nextStage);
    }
  }

  auditLogs.unshift({
    id: `log_${nanoid(8)}`,
    productId: product.id,
    action: status.toUpperCase(),
    performedBy: officerId,
    timestamp: new Date().toISOString(),
    metadata: { stage: product.currentStage, remarks }
  });

  response.json(hydrateProduct(product));
});

app.post('/api/products/:productId/submit-review', (request, response) => {
  const product = products.find((item) => item.id === request.params.productId);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }

  const { remarks, userId } = request.body;

  if (product.currentStage === 'draft') {
    product.currentStage = 'rcgm';
    product.overallStatus = 'pending';
    
    let stageApproval = approvals.find(
      (approval) => approval.productId === product.id && approval.stage === 'rcgm'
    );
    if (stageApproval) {
      stageApproval.status = 'pending';
      stageApproval.remarks = remarks || 'Submitted for RCGM review.';
      stageApproval.actionedAt = null;
      stageApproval.officerId = null;
    } else {
      approvals.push({
        id: `app_${nanoid(8)}`,
        productId: product.id,
        stage: 'rcgm',
        status: 'pending',
        officerId: null,
        remarks: remarks || 'Submitted for RCGM review.',
        actionedAt: null
      });
    }
    notifyOfficersOnSubmission(product, 'rcgm');
  } else if (product.overallStatus === 'changes_requested' || product.overallStatus === 'rejected') {
    product.overallStatus = 'pending';
    
    let stageApproval = approvals.find(
      (approval) => approval.productId === product.id && approval.stage === product.currentStage
    );
    if (stageApproval) {
      stageApproval.status = 'pending';
      stageApproval.remarks = remarks || 'Dossier resubmitted for review.';
      stageApproval.actionedAt = null;
      stageApproval.officerId = null;
    }
    notifyOfficersOnSubmission(product, product.currentStage);
  }

  product.updatedAt = new Date().toISOString();

  auditLogs.unshift({
    id: `log_${nanoid(8)}`,
    productId: product.id,
    action: 'SUBMITTED_FOR_REVIEW',
    performedBy: userId || 'usr_company_1',
    timestamp: new Date().toISOString(),
    metadata: { stage: product.currentStage, remarks }
  });

  response.json(hydrateProduct(product));
});

app.post('/api/products/:productId/ai-analysis', async (request, response) => {
  const product = products.find((item) => item.id === request.params.productId);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }

  const productDocs = documents.filter((doc) => doc.productId === product.id);
  const docList = productDocs.map((doc) => `${doc.documentType} (v${doc.version})`).join(', ');

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const prompt = `You are an expert biosafety and GMO regulatory compliance auditor in India reviewing a product dossier.
Product Name: ${product.productName}
Crop Type: ${product.cropType}
GMO Type: ${product.gmoType}
Description: ${product.description}
Intended Use: ${product.intendedUse}
Current Stage: ${product.currentStage.toUpperCase()}
Overall Status: ${product.overallStatus}
Uploaded Documents: ${docList || 'No documents uploaded yet'}

Analyze this dossier against the regulatory expectations of the ${product.currentStage.toUpperCase()} committee in India.
Provide risk flags, suggestions, and reviewer expectations in a valid JSON format.
Your output MUST be a valid JSON object with the following structure:
{
  "riskFlags": [
    { "severity": "high" | "medium" | "low", "message": "specific risk detail..." }
  ],
  "suggestions": [
    "actionable suggestion 1",
    "actionable suggestion 2"
  ],
  "reviewExpectations": "Detailed paragraph describing what reviewers typically look for at this stage."
}
Return ONLY the raw JSON object. Do not include markdown formatting or backticks.`;

      const apiResponse = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          model: process.env.CLAUDE_MODEL || 'claude-3-5-sonnet-latest',
          max_tokens: 1000,
          messages: [{ role: 'user', content: prompt }]
        })
      });

      if (!apiResponse.ok) {
        throw new Error(`Claude API returned status ${apiResponse.status}`);
      }

      const responseData = await apiResponse.json();
      const contentText = responseData.content[0].text.trim();
      const cleanJsonText = contentText.replace(/^```json/, '').replace(/```$/, '').trim();
      const parsedAnalysis = JSON.parse(cleanJsonText);
      response.json(parsedAnalysis);
      return;
    } catch (error) {
      console.error('Claude API call failed, falling back to mock analysis:', error);
    }
  }

  // High-fidelity Mock Analysis fallback
  let mockAnalysis = {
    riskFlags: [],
    suggestions: [],
    reviewExpectations: ''
  };

  if (product.currentStage === 'rcgm') {
    mockAnalysis = {
      riskFlags: [
        { severity: 'medium', message: 'Verify if confined trial site coordinates match local state approvals.' },
        { severity: 'high', message: 'IBSC minutes must have signatures from the external DBT nominee.' }
      ],
      suggestions: [
        'Attach a high-resolution map of the BRL-I containment fences and isolation distances.',
        'Upload validation certificates for the allergenicity testing methodology used in the biosafety report.'
      ],
      reviewExpectations: 'At the RCGM stage, reviewers focus heavily on containment validation. They want to ensure there is zero pollen flow or seed dispersal outside the BRL-I trial area, and that genetic sequence details are fully documented.'
    };
  } else if (product.currentStage === 'geac') {
    mockAnalysis = {
      riskFlags: [
        { severity: 'high', message: 'Gene flow data must cover a minimum of two seasons across multiple agro-climatic zones.' },
        { severity: 'medium', message: 'Examine if the refuge crop design matches the standard 20% border layout requirement.' }
      ],
      suggestions: [
        'Provide raw data on non-target arthropod populations to support insect-resistance safety.',
        'Ensure the environmental risk assessment has been peer-reviewed or co-signed by an independent ecologist.'
      ],
      reviewExpectations: 'GEAC reviewers look for long-term ecological risks. They scrutinize gene flow, potential weediness, impact on beneficial insects, and the stability of the transgene in open-air fields over multiple crop cycles.'
    };
  } else if (product.currentStage === 'fssai') {
    mockAnalysis = {
      riskFlags: [
        { severity: 'high', message: 'Compositional equivalence testing must compare mock products with commercial non-GM isolates.' },
        { severity: 'medium', message: 'Toxicology report must utilize accredited GLP laboratories.' }
      ],
      suggestions: [
        'Submit a detailed analysis of anti-nutritional factors compared to conventional crop guidelines.',
        'Include a certified labeling template for retail consumer packaging indicating GM origin.'
      ],
      reviewExpectations: 'FSSAI reviewers are purely concerned with human and animal health. They focus on oral toxicity assays, allergenicity database matching (e.g., comparing gene sequences with known allergens), and ensuring nutritional equivalence is within safe, natural margins.'
    };
  } else {
    mockAnalysis = {
      riskFlags: [{ severity: 'low', message: 'No active safety concerns for the current workflow state.' }],
      suggestions: ['Ensure all history logs and officer signatures are exported before final archiving.'],
      reviewExpectations: 'The dossier has completed technical verification. Standard operational protocols dictate that all files are locked against further modification.'
    };
  }

  response.json(mockAnalysis);
});

app.get('/api/products/:productId/compliance', (request, response) => {
  const product = products.find((item) => item.id === request.params.productId);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }

  response.json(evaluateCompliance(product));
});

app.get('/api/products/:productId/audit-report', (request, response) => {
  const product = products.find((item) => item.id === request.params.productId);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }

  const company = companies.find((item) => item.id === product.companyId);
  response.json(generateAuditReport(product, company, approvals, documents.filter((doc) => doc.productId === product.id)));
});

app.get('/api/analytics', (_request, response) => {
  const byStage = products.reduce((accumulator, product) => {
    accumulator[product.currentStage] = (accumulator[product.currentStage] || 0) + 1;
    return accumulator;
  }, {});

  response.json({
    totalProducts: products.length,
    pendingReviews: products.filter((product) => product.overallStatus === 'pending').length,
    changesRequested: products.filter((product) => product.overallStatus === 'changes_requested').length,
    averageCompliance: Math.round(products.reduce((sum, product) => sum + product.complianceScore, 0) / products.length),
    byStage
  });
});

// ── Notification Endpoints ──

app.patch('/api/admin/users/:userId', (request, response) => {
  const user = users.find((item) => item.id === request.params.userId);
  if (!user) {
    response.status(404).json({ message: 'User not found' });
    return;
  }

  const { role, authority, companyId, isActive } = request.body;
  if (role) {
    user.role = role;
    if (role === 'company') user.authority = null;
    if (role === 'officer') user.companyId = null;
    if (role === 'admin') {
      user.companyId = null;
      user.authority = null;
    }
  }
  if (authority !== undefined) user.authority = authority || null;
  if (companyId !== undefined) user.companyId = companyId || null;
  if (isActive !== undefined) user.isActive = Boolean(isActive);

  response.json(user);
});

app.post('/api/admin/compliance-rules', (request, response) => {
  const rule = {
    id: `rule_${nanoid(8)}`,
    stage: request.body.stage,
    requiredDocumentType: request.body.requiredDocumentType,
    isMandatory: Boolean(request.body.isMandatory)
  };
  complianceRules.push(rule);
  products.forEach(checkMissingDocuments);
  response.status(201).json(rule);
});

app.patch('/api/admin/compliance-rules/:ruleId', (request, response) => {
  const rule = complianceRules.find((item) => item.id === request.params.ruleId);
  if (!rule) {
    response.status(404).json({ message: 'Rule not found' });
    return;
  }

  const { stage, requiredDocumentType, isMandatory } = request.body;
  if (stage) rule.stage = stage;
  if (requiredDocumentType) rule.requiredDocumentType = requiredDocumentType;
  if (isMandatory !== undefined) rule.isMandatory = Boolean(isMandatory);
  products.forEach(checkMissingDocuments);
  response.json(rule);
});

app.delete('/api/admin/compliance-rules/:ruleId', (request, response) => {
  const index = complianceRules.findIndex((item) => item.id === request.params.ruleId);
  if (index === -1) {
    response.status(404).json({ message: 'Rule not found' });
    return;
  }

  const [removed] = complianceRules.splice(index, 1);
  products.forEach(checkMissingDocuments);
  response.json(removed);
});

app.get('/api/notifications', (request, response) => {
  const { userId } = request.query;
  if (!userId) {
    response.json(notifications.slice(0, 50));
    return;
  }
  response.json(getNotificationsForUser(userId));
});

app.post('/api/notifications/:notificationId/read', (request, response) => {
  const result = markNotificationRead(request.params.notificationId);
  if (!result) {
    response.status(404).json({ message: 'Notification not found' });
    return;
  }
  response.json(result);
});

app.post('/api/notifications/read-all', (request, response) => {
  const { userId } = request.body;
  markAllRead(userId);
  response.json({ success: true });
});

app.get('/api/notifications/check-expiry', (_request, response) => {
  const created = checkExpiringDocuments();
  response.json({ checked: true, newNotifications: created.length });
});

// ── Officer-specific Endpoint ──

app.get('/api/officer/pending', (request, response) => {
  const { authority } = request.query;
  if (!authority) {
    response.status(400).json({ message: 'Authority parameter required' });
    return;
  }
  const pending = products
    .filter((p) => p.currentStage === authority.toLowerCase() && p.overallStatus === 'pending')
    .map(hydrateProduct);
  response.json(pending);
});

// ── AI Audit Report Generation Endpoint ──

app.post('/api/products/:productId/generate-report', async (request, response) => {
  const product = products.find((item) => item.id === request.params.productId);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }

  const company = companies.find((c) => c.id === product.companyId);
  const productDocs = documents.filter((d) => d.productId === product.id);
  const productApprovals = approvals.filter((a) => a.productId === product.id);
  const productLogs = auditLogs.filter((l) => l.productId === product.id);
  const compliance = evaluateCompliance(product);

  const reportData = {
    product: { ...product, company },
    documents: productDocs,
    approvals: productApprovals,
    auditLogs: productLogs,
    compliance
  };

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const prompt = `You are a regulatory compliance auditor. Generate a formal audit report for the following GMO product submission. Include:
1. Executive Summary
2. Product Details
3. Regulatory Pathway Progress
4. Documents Submitted (with OCR-verified details)
5. Compliance Assessment
6. Reviewer Remarks at Each Stage
7. Outstanding Issues / Missing Requirements
8. Recommendations

Data: ${JSON.stringify(reportData, null, 2)}

Format the output in clean sections with headers. Use markdown formatting.`;

      const apiResponse = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          model: process.env.CLAUDE_MODEL || 'claude-3-5-sonnet-latest',
          max_tokens: 4000,
          messages: [{ role: 'user', content: prompt }]
        })
      });

      if (!apiResponse.ok) throw new Error(`Claude API returned status ${apiResponse.status}`);
      const responseData = await apiResponse.json();
      const reportText = responseData.content[0].text.trim();

      response.json({
        reportId: `rpt_${product.id}_${Date.now()}`,
        generatedAt: new Date().toISOString(),
        product: { name: product.productName, company: company?.name },
        complianceScore: compliance.score,
        content: reportText,
        source: 'claude'
      });
      return;
    } catch (error) {
      console.error('Claude audit report failed, falling back to mock:', error);
    }
  }

  // Mock report fallback
  const stageNames = { draft: 'Draft', rcgm: 'RCGM', geac: 'GEAC', fssai: 'FSSAI', approved: 'Approved' };
  const docListStr = productDocs.length > 0
    ? productDocs.map((d) => `- **${d.documentType.replaceAll('_', ' ')}** (v${d.version}) — uploaded ${new Date(d.uploadedAt).toLocaleDateString()}`).join('\n')
    : '- No documents uploaded.';
  const approvalListStr = productApprovals.map((a) => `- **${stageNames[a.stage] || a.stage}**: ${a.status.toUpperCase()} ${a.remarks ? '— ' + a.remarks : ''} ${a.actionedAt ? '(' + new Date(a.actionedAt).toLocaleDateString() + ')' : ''}`).join('\n');
  const missingStr = compliance.missingDocuments.length > 0
    ? compliance.missingDocuments.map((d) => `- ${d.replaceAll('_', ' ')}`).join('\n')
    : '- All required documents submitted.';

  const mockReport = `# Audit Report — ${product.productName}

## 1. Executive Summary

This report presents a comprehensive regulatory compliance audit of **${product.productName}**, submitted by **${company?.name || 'Unknown Company'}**. The product is currently at the **${stageNames[product.currentStage] || product.currentStage}** stage with an overall status of **${product.overallStatus.toUpperCase()}**. The compliance score stands at **${compliance.score}%**.

## 2. Product Details

| Field | Value |
|---|---|
| Product Name | ${product.productName} |
| Company | ${company?.name || 'N/A'} |
| Crop Type | ${product.cropType} |
| GMO Type | ${product.gmoType} |
| Intended Use | ${product.intendedUse} |
| Description | ${product.description} |
| Current Stage | ${stageNames[product.currentStage]} |
| Overall Status | ${product.overallStatus} |

## 3. Regulatory Pathway Progress

The product follows the Indian GMO regulatory pathway: Draft → RCGM → GEAC → FSSAI → Approved.

${approvalListStr}

## 4. Documents Submitted

${docListStr}

## 5. Compliance Assessment

**Compliance Score: ${compliance.score}%**

${compliance.findings.map((f) => `- [${f.severity.toUpperCase()}] ${f.message}`).join('\n') || '- No compliance findings.'}

## 6. Reviewer Remarks at Each Stage

${productApprovals.filter((a) => a.remarks).map((a) => `### ${stageNames[a.stage] || a.stage}\n> ${a.remarks}`).join('\n\n') || 'No reviewer remarks recorded.'}

## 7. Outstanding Issues / Missing Requirements

${missingStr}

## 8. Recommendations

${compliance.score < 100 ? '- Upload all mandatory documents to achieve 100% compliance before proceeding.' : '- Compliance requirements are met. Proceed with the next review stage.'}
- Ensure all OCR-extracted data fields are verified and corrected by the submitting team.
- Maintain version control for all re-uploaded documents.
- Address reviewer remarks promptly to avoid delays in the approval pipeline.

---

*Report generated on ${new Date().toLocaleString()} by BioTrack Compliance Engine.*
*Report ID: rpt_${product.id}_${Date.now()}*`;

  response.json({
    reportId: `rpt_${product.id}_${Date.now()}`,
    generatedAt: new Date().toISOString(),
    product: { name: product.productName, company: company?.name },
    complianceScore: compliance.score,
    content: mockReport,
    source: 'mock'
  });
});

app.listen(port, () => {
  console.log(`BioTrack API listening on http://localhost:${port}`);
});

function buildMockOcrExtraction({ productName, authorityName, fileName }) {
  const normalizedAuthority = ['RCGM', 'GEAC', 'FSSAI'].includes(authorityName)
    ? authorityName
    : authorityName === 'DRAFT'
      ? 'RCGM'
      : 'GEAC';

  return {
    product_name: productName || null,
    approval_number: `APP-${normalizedAuthority}-2026-${String(Math.floor(Math.random() * 900) + 100)}`,
    authority_name: normalizedAuthority,
    issue_date: '05/06/2026',
    expiry_date: normalizedAuthority === 'FSSAI' ? '05/06/2029' : null,
    certificate_id: `${normalizedAuthority}-CERT-${Date.now().toString().slice(-6)}`,
    applicant_name: 'Navankur BioSystems',
    remarks: fileName
      ? `Demo extraction from ${fileName}. Replace with Claude Vision result when API keys are configured.`
      : 'Demo extraction. Replace with Claude Vision result when API keys are configured.'
  };
}
