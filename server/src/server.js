import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import morgan from 'morgan';
import multer from 'multer';
import { nanoid } from 'nanoid';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const isProd = process.env.NODE_ENV === 'production';
// In the monorepo: server/src/server.js -> ../../client/dist
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');


const app = express();
const upload = multer({ storage: multer.memoryStorage() });
const port = process.env.PORT || 8090;

const OCR_EXTRACTION_PROMPT = `You are a regulatory document parser for Indian GMO compliance submissions.
Extract the following fields from this document image:
- Product Name
- Approval Number
- Authority Name (look for: RCGM, GEAC, FSSAI, or full names)
- Issue Date (any format, normalize to DD/MM/YYYY)
- Expiry Date (any format, normalize to DD/MM/YYYY)
- Certificate ID
- Applicant / Company Name
- Any conditions or special remarks mentioned

Return ONLY a valid JSON object with these exact keys:
{
  "product_name": "",
  "approval_number": "",
  "authority_name": "",
  "issue_date": "",
  "expiry_date": "",
  "certificate_id": "",
  "applicant_name": "",
  "remarks": ""
}

If a field cannot be found in the document, set its value to null.
Do not include any explanation or text outside the JSON object.`;

const COMPLIANCE_ANALYSIS_PROMPT = `You are a biosafety compliance expert familiar with Indian GMO regulations
under the EPA 1986, Rules for the Manufacture, Use, Import, Export and
Storage of Hazardous Microorganisms/Genetically Engineered Organisms or Cells (1989).

Analyze the following GMO product submission and provide:
1. Key compliance risks at the current stage
2. What regulatory reviewers at this stage specifically look for
3. Recommendations to improve the compliance score
4. Any red flags based on the document types submitted vs missing

Product Data: {{product_json}}
Current Stage: {{stage}}
Documents Uploaded: {{documents_list}}
Missing Documents: {{missing_list}}
Compliance Score: {{score}}%

Keep your response concise, practical, and actionable. Use bullet points.`;

const AUDIT_REPORT_PROMPT = `You are a senior regulatory compliance auditor generating an official audit
report for a GMO product regulatory submission in India.

Generate a formal audit report with the following sections:
1. EXECUTIVE SUMMARY (2-3 sentences)
2. PRODUCT INFORMATION (use the data provided)
3. REGULATORY PATHWAY STATUS (summarize each stage with dates and outcomes)
4. DOCUMENTS INVENTORY (list all uploaded documents with OCR-verified details)
5. COMPLIANCE ASSESSMENT (score, what's complete, what's missing)
6. REVIEWER REMARKS (consolidate all officer remarks from each stage)
7. OUTSTANDING ISSUES (unresolved items, expiring certificates)
8. RECOMMENDATIONS (specific next steps)

Use formal language. Use UPPERCASE for all section headers.
Do not add any preamble. Start directly with the first section.

Data provided:
{{full_product_data_json}}`;

app.use(
  cors({
    origin: isProd
      ? true
      : (origin, callback) => {
          const allowedOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
          const isLocalDevOrigin = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin || '');
          callback(null, !origin || origin === allowedOrigin || isLocalDevOrigin);
        }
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

function findUserByDemoRole(role = 'company') {
  if (role === 'admin') return users.find((user) => user.role === 'admin');
  if (role === 'officer') return users.find((user) => user.role === 'officer');
  return users.find((user) => user.role === 'company');
}

function resolveCurrentUser(request) {
  const userId = request.headers['x-user-id'] || request.query.userId;
  const role = request.headers['x-role'] || request.query.role;
  return users.find((user) => user.id === userId)
    || users.find((user) => user.role === role)
    || users[0];
}

function productHistory(productId) {
  return [
    ...approvals
      .filter((approval) => approval.productId === productId)
      .map((approval) => ({
        id: approval.id,
        type: 'approval',
        stage: approval.stage,
        status: approval.status,
        remarks: approval.remarks,
        performedBy: approval.officerId,
        timestamp: approval.actionedAt
      })),
    ...auditLogs
      .filter((log) => log.productId === productId)
      .map((log) => ({
        id: log.id,
        type: 'audit',
        action: log.action,
        performedBy: log.performedBy,
        timestamp: log.timestamp,
        metadata: log.metadata
      }))
  ].sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
}

function actionApproval(product, { status, officerId, remarks }) {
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
  notifyCompanyOnAction(product, status, remarks);

  if (status === 'approved') {
    let nextStage = 'approved';
    if (product.currentStage === 'rcgm') nextStage = 'geac';
    else if (product.currentStage === 'geac') nextStage = 'fssai';
    else if (product.currentStage === 'fssai') nextStage = 'approved';

    product.currentStage = nextStage;

    if (nextStage === 'approved') {
      product.overallStatus = 'approved';
      const hasFinalApproval = approvals.find((a) => a.productId === product.id && a.stage === 'approved');
      if (!hasFinalApproval) {
        approvals.push({
          id: `app_${nanoid(8)}`,
          productId: product.id,
          stage: 'approved',
          status: 'approved',
          officerId,
          remarks: remarks || 'Final platform approval granted.',
          actionedAt: new Date().toISOString()
        });
      }
    } else {
      product.overallStatus = 'pending';
      const hasNextApproval = approvals.find((a) => a.productId === product.id && a.stage === nextStage);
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

  return hydrateProduct(product);
}

function submitProductForReview(product, { remarks, userId }) {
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

    const stageApproval = approvals.find(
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

  return hydrateProduct(product);
}

function buildFullReportData(product) {
  const company = companies.find((c) => c.id === product.companyId);
  const productDocs = documents.filter((d) => d.productId === product.id);
  const productApprovals = approvals.filter((a) => a.productId === product.id);
  const productLogs = auditLogs.filter((l) => l.productId === product.id);
  const compliance = evaluateCompliance(product);

  return {
    product: { ...product, company },
    documents: productDocs,
    approvals: productApprovals,
    auditLogs: productLogs,
    compliance
  };
}

app.post('/api/auth/register', (request, response) => {
  const role = request.body.role || 'company';
  const companyId = request.body.companyId || (role === 'company' ? 'cmp_1' : null);
  const user = {
    id: `usr_${nanoid(8)}`,
    email: request.body.email,
    role,
    companyId,
    authority: request.body.authority || null,
    isActive: true
  };
  users.push(user);
  response.status(201).json({ user, token: `demo-token-${user.id}` });
});

app.post('/api/auth/login', (request, response) => {
  const user = users.find((item) => item.email === request.body.email) || findUserByDemoRole(request.body.role);
  if (!user || !user.isActive) {
    response.status(401).json({ message: 'Invalid demo credentials or inactive user.' });
    return;
  }
  response.json({ user, token: `demo-token-${user.id}` });
});

app.post('/api/auth/logout', (_request, response) => {
  response.json({ success: true });
});

app.get('/api/auth/me', (request, response) => {
  response.json({ user: resolveCurrentUser(request) });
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

app.get('/api/products/:id', (request, response) => {
  const product = products.find((item) => item.id === request.params.id);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }
  response.json(hydrateProduct(product));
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

app.put('/api/products/:id', (request, response) => {
  const product = products.find((item) => item.id === request.params.id);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }

  const allowedFields = ['productName', 'cropType', 'gmoType', 'description', 'intendedUse', 'overallStatus'];
  allowedFields.forEach((field) => {
    if (request.body[field] !== undefined) product[field] = request.body[field];
  });
  product.updatedAt = new Date().toISOString();

  auditLogs.unshift({
    id: `log_${nanoid(8)}`,
    productId: product.id,
    action: 'PRODUCT_UPDATED',
    performedBy: request.body.userId || 'usr_company_1',
    timestamp: product.updatedAt,
    metadata: { fields: allowedFields.filter((field) => request.body[field] !== undefined) }
  });

  response.json(hydrateProduct(product));
});

app.post('/api/products/:id/submit', (request, response) => {
  const product = products.find((item) => item.id === request.params.id);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }
  response.json(submitProductForReview(product, request.body));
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

app.get('/api/products/:id/documents', (request, response) => {
  const product = products.find((item) => item.id === request.params.id);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }
  response.json(documents.filter((document) => document.productId === product.id));
});

app.get('/api/documents/:docId', (request, response) => {
  const document = documents.find((item) => item.id === request.params.docId);
  if (!document) {
    response.status(404).json({ message: 'Document not found' });
    return;
  }
  response.json(document);
});

app.delete('/api/documents/:docId', (request, response) => {
  const index = documents.findIndex((item) => item.id === request.params.docId);
  if (index === -1) {
    response.status(404).json({ message: 'Document not found' });
    return;
  }
  const [removed] = documents.splice(index, 1);
  const product = products.find((item) => item.id === removed.productId);
  if (product) checkMissingDocuments(product);
  response.json(removed);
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

app.post('/api/ocr/extract', upload.single('file'), async (request, response) => {
  const product = products.find((item) => item.id === request.body.productId);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }

  if (!request.file) {
    response.status(400).json({ message: 'Upload a PDF or image file before extracting OCR data.' });
    return;
  }

  try {
    const ocrResult = await extractTextWithOcrSpace(request.file);
    const extractedData = buildOcrExtractionFromText({
      text: ocrResult.text
    });

    response.json({
      provider: ocrResult.provider,
      fileName: request.file.originalname,
      rawText: ocrResult.text,
      extractedData
    });
  } catch (error) {
    if (process.env.MOCK_OCR_FALLBACK === '1') {
      response.json({
        provider: 'mock_ocr',
        fileName: request.file.originalname,
        warning: error.message,
        extractedData: buildMockOcrExtraction({
          productName: product.productName,
          authorityName: product.currentStage.toUpperCase(),
          fileName: request.file.originalname
        })
      });
      return;
    }

    response.status(502).json({
      message: error.message || 'OCR extraction failed. Check OCR_SPACE_API_KEY and the uploaded file format.'
    });
  }
});

app.post('/api/approvals/:productId', (request, response) => {
  const product = products.find((item) => item.id === request.params.productId);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }
  response.json(actionApproval(product, {
    status: request.body.status || request.body.decision,
    officerId: request.body.officerId,
    remarks: request.body.remarks
  }));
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

app.get('/api/products/:id/history', (request, response) => {
  const product = products.find((item) => item.id === request.params.id);
  if (!product) {
    response.status(404).json({ message: 'Product not found' });
    return;
  }
  response.json(productHistory(product.id));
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
      const compliance = evaluateCompliance(product);
      const prompt = COMPLIANCE_ANALYSIS_PROMPT
        .replace('{{product_json}}', JSON.stringify(product, null, 2))
        .replace('{{stage}}', product.currentStage.toUpperCase())
        .replace('{{documents_list}}', docList || 'No documents uploaded yet')
        .replace('{{missing_list}}', compliance.missingDocuments.join(', ') || 'None')
        .replace('{{score}}', String(compliance.score));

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
      try {
        const cleanJsonText = contentText.replace(/^```json/, '').replace(/```$/, '').trim();
        response.json(JSON.parse(cleanJsonText));
      } catch {
        response.json({
          reviewExpectations: contentText,
          riskFlags: [],
          suggestions: contentText
            .split('\n')
            .map((line) => line.replace(/^[-*\d.()\s]+/, '').trim())
            .filter(Boolean)
            .slice(0, 6),
          source: 'claude'
        });
      }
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

app.get('/api/analytics/overview', (_request, response) => {
  const byStatus = products.reduce((accumulator, product) => {
    accumulator[product.overallStatus] = (accumulator[product.overallStatus] || 0) + 1;
    return accumulator;
  }, {});

  response.json({
    totalProducts: products.length,
    byStatus,
    pendingReviews: products.filter((product) => product.overallStatus === 'pending').length,
    approved: products.filter((product) => product.overallStatus === 'approved').length,
    rejected: products.filter((product) => product.overallStatus === 'rejected').length,
    changesRequested: products.filter((product) => product.overallStatus === 'changes_requested').length
  });
});

app.get('/api/analytics/timeline', (_request, response) => {
  const byDate = products.reduce((accumulator, product) => {
    const date = new Date(product.updatedAt).toISOString().slice(0, 10);
    accumulator[date] = (accumulator[date] || 0) + 1;
    return accumulator;
  }, {});

  response.json(Object.entries(byDate).map(([date, submissions]) => ({ date, submissions })));
});

app.get('/api/analytics/compliance', (_request, response) => {
  const buckets = [
    { range: '0-20', min: 0, max: 20 },
    { range: '21-40', min: 21, max: 40 },
    { range: '41-60', min: 41, max: 60 },
    { range: '61-80', min: 61, max: 80 },
    { range: '81-100', min: 81, max: 100 }
  ];

  response.json(buckets.map((bucket) => ({
    range: bucket.range,
    count: products.filter((product) => product.complianceScore >= bucket.min && product.complianceScore <= bucket.max).length
  })));
});

app.get('/api/analytics/authority-load', (_request, response) => {
  response.json(['RCGM', 'GEAC', 'FSSAI'].map((authority) => ({
    authority,
    pending: products.filter(
      (product) => product.currentStage === authority.toLowerCase() && product.overallStatus === 'pending'
    ).length
  })));
});

app.get('/api/admin/users', (_request, response) => {
  response.json(users);
});

app.put('/api/admin/users/:id', (request, response) => {
  const user = users.find((item) => item.id === request.params.id);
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

app.get('/api/admin/rules', (_request, response) => {
  response.json(complianceRules);
});

app.post('/api/admin/rules', (request, response) => {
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

app.put('/api/admin/rules/:id', (request, response) => {
  const rule = complianceRules.find((item) => item.id === request.params.id);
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

app.delete('/api/admin/rules/:id', (request, response) => {
  const index = complianceRules.findIndex((item) => item.id === request.params.id);
  if (index === -1) {
    response.status(404).json({ message: 'Rule not found' });
    return;
  }

  const [removed] = complianceRules.splice(index, 1);
  products.forEach(checkMissingDocuments);
  response.json(removed);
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

app.put('/api/notifications/read-all', (request, response) => {
  const userId = request.body.userId || request.query.userId || resolveCurrentUser(request)?.id;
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

app.post('/api/reports/:productId', generateReportHandler);

app.post('/api/products/:productId/generate-report', generateReportHandler);

async function generateReportHandler(request, response) {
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
      const prompt = AUDIT_REPORT_PROMPT.replace('{{full_product_data_json}}', JSON.stringify(reportData, null, 2));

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
}

app.listen(port, () => {
  console.log(`BioTrack API listening on http://localhost:${port}`);
});

async function extractTextWithOcrSpace(file) {
  const apiKey = process.env.OCR_SPACE_API_KEY;
  if (!apiKey) {
    throw new Error('Real OCR is not configured. Add OCR_SPACE_API_KEY to .env, or set MOCK_OCR_FALLBACK=1 for demo-only mock extraction.');
  }

  const formData = new FormData();
  formData.append('file', new Blob([file.buffer], { type: file.mimetype || 'application/octet-stream' }), file.originalname);
  formData.append('apikey', apiKey);
  formData.append('language', process.env.OCR_SPACE_LANGUAGE || 'eng');
  formData.append('OCREngine', process.env.OCR_SPACE_ENGINE || '2');
  formData.append('isOverlayRequired', 'false');
  formData.append('detectOrientation', 'true');
  formData.append('scale', 'true');
  formData.append('isTable', 'true');

  const apiResponse = await fetch('https://api.ocr.space/parse/image', {
    method: 'POST',
    headers: { apikey: apiKey },
    body: formData
  });

  if (!apiResponse.ok) {
    const errorBody = await apiResponse.text();
    throw new Error(`OCR.space returned HTTP ${apiResponse.status}${errorBody ? `: ${errorBody.slice(0, 240)}` : ''}`);
  }

  const payload = await apiResponse.json();
  if (payload.IsErroredOnProcessing) {
    throw new Error(normalizeOcrSpaceError(payload.ErrorMessage || payload.ErrorDetails));
  }

  const parsedText = (payload.ParsedResults || [])
    .map((result) => result.ParsedText || '')
    .join('\n')
    .trim();

  if (!parsedText) {
    throw new Error('OCR completed, but no readable text was found. Try a clearer scan/photo or a text-heavy PDF/image.');
  }

  return {
    provider: 'ocr_space',
    text: parsedText
  };
}

function normalizeOcrSpaceError(errorValue) {
  if (Array.isArray(errorValue)) return errorValue.filter(Boolean).join(' ');
  return errorValue || 'OCR.space could not process this file.';
}

function buildOcrExtractionFromText({ text }) {
  const normalizedText = normalizeOcrText(text);
  const dates = findDates(normalizedText);

  return {
    product_name: findFieldValue(normalizedText, [
      'product name',
      'product',
      'crop',
      'event name',
      'gmo product'
    ]),
    approval_number: findFieldValue(normalizedText, [
      'approval number',
      'approval no',
      'approval id',
      'permit number',
      'permit no',
      'application number',
      'application no'
    ], { rejectLabelValues: true }) || findPattern(normalizedText, /\b(?:APP|APR|RCGM|GEAC|FSSAI|PERMIT)[-/: ]?[A-Z0-9/-]{4,}\b/i),
    authority_name: findAuthorityName(normalizedText),
    issue_date: normalizeDate(findDateFieldValue(normalizedText, [
      'issue date',
      'issued date',
      'date of issue',
      'approval date',
      'certificate date'
    ]) || dates[0]),
    expiry_date: normalizeDate(findDateFieldValue(normalizedText, [
      'expiry date',
      'date of expiry',
      'expiration date',
      'valid until',
      'valid upto',
      'valid up to'
    ]) || dates[1]),
    certificate_id: findFieldValue(normalizedText, [
      'certificate id',
      'certificate no',
      'certificate number',
      'certificate no.',
      'certificate number.',
      'cert id',
      'cert no'
    ], { rejectLabelValues: true }) || findPattern(normalizedText, /\b(?:CERT|CERTIFICATE)[-/: ][A-Z0-9/-]{3,}\b/i),
    applicant_name: findFieldValue(normalizedText, [
      'applicant/company name',
      'applicant name',
      'company name',
      'applicant',
      'company',
      'submitted by',
      'organization',
      'organisation'
    ]),
    remarks: findRemarks(normalizedText),
    raw_text: normalizedText
  };
}

function normalizeOcrText(text) {
  return String(text || '')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeAuthority(authorityName) {
  if (['RCGM', 'GEAC', 'FSSAI'].includes(authorityName)) return authorityName;
  return authorityName === 'DRAFT' ? 'RCGM' : authorityName || null;
}

function findAuthorityName(text) {
  const authorityPatterns = [
    /\bRCGM\b|Review Committee on Genetic Manipulation/i,
    /\bGEAC\b|Genetic Engineering Appraisal Committee/i,
    /\bFSSAI\b|Food Safety and Standards Authority of India/i
  ];
  const match = authorityPatterns.find((pattern) => pattern.test(text));
  if (!match) return null;
  if (/RCGM|Review Committee/i.test(match.source) && /RCGM|Review Committee on Genetic Manipulation/i.test(text)) return 'RCGM';
  if (/GEAC|Genetic Engineering/i.test(match.source) && /GEAC|Genetic Engineering Appraisal Committee/i.test(text)) return 'GEAC';
  if (/FSSAI|Food Safety/i.test(match.source) && /FSSAI|Food Safety and Standards Authority of India/i.test(text)) return 'FSSAI';
  return null;
}

function findFieldValue(text, labels, options = {}) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    for (const label of labels) {
      const labelPattern = buildLabelPattern(label);
      const inlineMatch = line.match(new RegExp(`^${labelPattern}\\s*(?:[:\\-–—.]\\s*)?(.+)$`, 'i'));
      if (inlineMatch?.[1]) {
        const value = cleanFieldValue(inlineMatch[1]);
        if (value && (!options.rejectLabelValues || !looksLikeKnownLabel(value))) return value;
      }
      if (new RegExp(`^${labelPattern}\\s*[:\\-–—.]?$`, 'i').test(line) && lines[index + 1]) {
        const value = cleanFieldValue(lines[index + 1]);
        if (value && (!options.rejectLabelValues || !looksLikeKnownLabel(value))) return value;
      }
    }
  }
  return null;
}

function findDateFieldValue(text, labels) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    for (const label of labels) {
      const labelPattern = buildLabelPattern(label);
      const inlineMatch = line.match(new RegExp(`^${labelPattern}\\s*(?:[:\\-–—.]\\s*)?(.+)$`, 'i'));
      const inlineDate = inlineMatch?.[1] ? findDateInText(inlineMatch[1]) : null;
      if (inlineDate) return inlineDate;

      if (new RegExp(`^${labelPattern}\\s*[:\\-–—.]?$`, 'i').test(line)) {
        for (let offset = 1; offset <= 3 && lines[index + offset]; offset += 1) {
          if (looksLikeKnownLabel(lines[index + offset])) break;
          const nearbyDate = findDateInText(lines[index + offset]);
          if (nearbyDate) return nearbyDate;
        }
      }
    }
  }
  return null;
}

function findPattern(text, pattern) {
  const match = text.match(pattern);
  return match ? cleanFieldValue(match[0]) : null;
}

function findDates(text) {
  return Array.from(text.matchAll(/\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}[-\s](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*[-\s,]+\d{2,4}|\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*,?\s+\d{2,4})\b/gi))
    .map((match) => match[0]);
}

function normalizeDate(value) {
  if (!value) return null;
  const trimmed = cleanFieldValue(value);
  const numeric = trimmed.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (numeric) {
    const [, day, month, year] = numeric;
    const fullYear = year.length === 2 ? `20${year}` : year;
    return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${fullYear}`;
  }
  const textDate = trimmed.match(/\b(\d{1,2})(?:st|nd|rd|th)?[-\s]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*[-\s,]+(\d{2,4})\b/i);
  if (textDate) {
    const [, day, monthName, year] = textDate;
    const month = monthNumber(monthName);
    const fullYear = year.length === 2 ? `20${year}` : year;
    if (month) return `${day.padStart(2, '0')}/${month}/${fullYear}`;
  }
  return trimmed;
}

function findRemarks(text) {
  const labelled = findFieldValue(text, ['remarks', 'conditions', 'special remarks', 'terms and conditions']);
  if (labelled) return labelled;

  const conditionLine = text
    .split('\n')
    .map((line) => line.trim())
    .find((line) => /condition|containment|approved subject to|compliant|non-compliant/i.test(line));

  return conditionLine || null;
}

function cleanFieldValue(value) {
  const cleaned = String(value || '')
    .replace(/^[\s:.-]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || null;
}

function findDateInText(value) {
  return findDates(String(value || ''))[0] || null;
}

function buildLabelPattern(label) {
  return escapeRegex(label)
    .replace(/\\ /g, '\\s+')
    .replace(/\//g, '\\s*\\/\\s*');
}

function looksLikeKnownLabel(value) {
  return [
    'product name',
    'approval number',
    'authority name',
    'issue date',
    'date of issue',
    'expiry date',
    'date of expiry',
    'certificate id',
    'certificate no',
    'applicant/company name',
    'applicant name',
    'conditions or remarks',
    'remarks'
  ].some((label) => new RegExp(`^${buildLabelPattern(label)}\\s*[:\\-–—.]?$`, 'i').test(String(value || '').trim()));
}

function monthNumber(monthName) {
  const key = String(monthName || '').slice(0, 3).toLowerCase();
  return {
    jan: '01',
    feb: '02',
    mar: '03',
    apr: '04',
    may: '05',
    jun: '06',
    jul: '07',
    aug: '08',
    sep: '09',
    oct: '10',
    nov: '11',
    dec: '12'
  }[key] || null;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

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
