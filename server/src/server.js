import cors from 'cors';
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
  products,
  users
} from './data/mockData.js';
import { evaluateCompliance, generateAuditReport } from './services/complianceEngine.js';

dotenv.config();

const app = express();
const upload = multer({ storage: multer.memoryStorage() });
const port = process.env.PORT || 8090;

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '2mb' }));
app.use(morgan('dev'));

function hydrateProduct(product) {
  const company = companies.find((item) => item.id === product.companyId);
  const productDocuments = documents.filter((document) => document.productId === product.id);
  const productApprovals = approvals.filter((approval) => approval.productId === product.id);
  return {
    ...product,
    company,
    documents: productDocuments,
    approvals: productApprovals,
    compliance: evaluateCompliance(product)
  };
}

app.get('/health', (_request, response) => {
  response.json({ ok: true, service: 'biotrack-api' });
});

app.get('/api/bootstrap', (_request, response) => {
  response.json({
    users,
    companies,
    products: products.map(hydrateProduct),
    documents,
    approvals,
    complianceRules,
    auditLogs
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
