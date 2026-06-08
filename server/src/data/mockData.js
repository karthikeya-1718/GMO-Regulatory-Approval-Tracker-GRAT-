export const stages = ['draft', 'rcgm', 'geac', 'fssai', 'approved'];

export const users = [
  {
    id: 'usr_company_1',
    email: 'ops@navankur.bio',
    role: 'company',
    companyId: 'cmp_1',
    authority: null,
    isActive: true
  },
  {
    id: 'usr_rcgm_1',
    email: 'reviewer.rcgm@gov.example',
    role: 'officer',
    companyId: null,
    authority: 'RCGM',
    isActive: true
  },
  {
    id: 'usr_geac_1',
    email: 'reviewer.geac@gov.example',
    role: 'officer',
    companyId: null,
    authority: 'GEAC',
    isActive: true
  },
  {
    id: 'usr_admin_1',
    email: 'admin@biotrack.local',
    role: 'admin',
    companyId: null,
    authority: null,
    isActive: true
  }
];

export const companies = [
  {
    id: 'cmp_1',
    name: 'Navankur BioSystems',
    registrationNumber: 'NBT-GMO-2048',
    contactEmail: 'regulatory@navankur.bio',
    address: 'Genome Valley, Hyderabad, Telangana'
  },
  {
    id: 'cmp_2',
    name: 'KrishiNova Labs',
    registrationNumber: 'KNL-AGRI-1182',
    contactEmail: 'compliance@krishinova.in',
    address: 'Electronic City, Bengaluru, Karnataka'
  }
];

export const complianceRules = [
  { id: 'rule_1', stage: 'rcgm', requiredDocumentType: 'trial_report', isMandatory: true },
  { id: 'rule_2', stage: 'rcgm', requiredDocumentType: 'biosafety_report', isMandatory: true },
  { id: 'rule_3', stage: 'geac', requiredDocumentType: 'trial_report', isMandatory: true },
  { id: 'rule_4', stage: 'geac', requiredDocumentType: 'risk_assessment', isMandatory: true },
  { id: 'rule_5', stage: 'geac', requiredDocumentType: 'environmental_assessment', isMandatory: true },
  { id: 'rule_6', stage: 'geac', requiredDocumentType: 'biosafety_report', isMandatory: true },
  { id: 'rule_7', stage: 'fssai', requiredDocumentType: 'approval_certificate', isMandatory: true },
  { id: 'rule_8', stage: 'fssai', requiredDocumentType: 'toxicology_report', isMandatory: true },
  { id: 'rule_9', stage: 'fssai', requiredDocumentType: 'risk_assessment', isMandatory: true }
];

export const products = [
  {
    id: 'prd_1',
    companyId: 'cmp_1',
    productName: 'Bt Cotton NX-42',
    cropType: 'Cotton',
    gmoType: 'Insect resistant transgenic event',
    description: 'Stacked Bt trait cotton hybrid under confined field evaluation.',
    intendedUse: 'Commercial cultivation',
    currentStage: 'geac',
    overallStatus: 'pending',
    complianceScore: 82,
    updatedAt: '2026-05-28T10:30:00.000Z'
  },
  {
    id: 'prd_2',
    companyId: 'cmp_1',
    productName: 'Golden Rice IND-7',
    cropType: 'Rice',
    gmoType: 'Biofortified provitamin A event',
    description: 'Nutrition-enhanced rice line for food safety assessment.',
    intendedUse: 'Food and processing',
    currentStage: 'fssai',
    overallStatus: 'changes_requested',
    complianceScore: 68,
    updatedAt: '2026-05-30T15:10:00.000Z'
  },
  {
    id: 'prd_3',
    companyId: 'cmp_2',
    productName: 'DroughtGuard Maize DG-9',
    cropType: 'Maize',
    gmoType: 'Abiotic stress tolerance',
    description: 'Drought tolerance event awaiting biosafety dossier completion.',
    intendedUse: 'Seed production',
    currentStage: 'rcgm',
    overallStatus: 'pending',
    complianceScore: 54,
    updatedAt: '2026-06-01T08:45:00.000Z'
  }
];

export const documents = [
  {
    id: 'doc_1',
    productId: 'prd_1',
    documentType: 'trial_report',
    fileUrl: '/storage/prd_1/trial-report-v2.pdf',
    version: 2,
    uploadedAt: '2026-05-17T09:00:00.000Z',
    uploadedBy: 'usr_company_1',
    ocrExtractedData: {
      trial_site: 'Dharwad confined field plot',
      season: 'Kharif 2025',
      event_id: 'NX42-BT-19',
      containment: 'Compliant',
      detected_gap: null
    }
  },
  {
    id: 'doc_2',
    productId: 'prd_1',
    documentType: 'biosafety_report',
    fileUrl: '/storage/prd_1/biosafety-v1.pdf',
    version: 1,
    uploadedAt: '2026-05-21T11:20:00.000Z',
    uploadedBy: 'usr_company_1',
    ocrExtractedData: {
      allergenicity: 'No sequence homology alerts',
      toxicity: 'Within acceptable limits',
      gene_flow_assessment: 'Submitted'
    }
  },
  {
    id: 'doc_3',
    productId: 'prd_1',
    documentType: 'risk_assessment',
    fileUrl: '/storage/prd_1/risk-assessment-v1.pdf',
    version: 1,
    uploadedAt: '2026-05-25T12:00:00.000Z',
    uploadedBy: 'usr_company_1',
    ocrExtractedData: {
      environmental_risk: 'Moderate',
      mitigation_plan: 'Buffer zones and refuge monitoring',
      open_query: 'Long-term non-target insect study requested'
    }
  },
  {
    id: 'doc_4',
    productId: 'prd_2',
    documentType: 'risk_assessment',
    fileUrl: '/storage/prd_2/risk-assessment-v1.pdf',
    version: 1,
    uploadedAt: '2026-05-18T13:30:00.000Z',
    uploadedBy: 'usr_company_1',
    ocrExtractedData: {
      compositional_equivalence: 'Partial',
      nutrition_claim: 'Requires validation',
      detected_gap: 'Missing independent lab certificate'
    }
  }
];

export const approvals = [
  { id: 'app_1', productId: 'prd_1', stage: 'draft', status: 'approved', officerId: null, remarks: 'Dossier created', actionedAt: '2026-05-15T08:00:00.000Z' },
  { id: 'app_2', productId: 'prd_1', stage: 'rcgm', status: 'approved', officerId: 'usr_rcgm_1', remarks: 'Contained trial records accepted.', actionedAt: '2026-05-23T14:00:00.000Z' },
  { id: 'app_3', productId: 'prd_1', stage: 'geac', status: 'pending', officerId: 'usr_geac_1', remarks: 'Non-target impact clarification pending.', actionedAt: null },
  { id: 'app_4', productId: 'prd_2', stage: 'fssai', status: 'changes_requested', officerId: null, remarks: 'Independent lab certificate required.', actionedAt: '2026-05-31T09:35:00.000Z' },
  { id: 'app_5', productId: 'prd_3', stage: 'rcgm', status: 'pending', officerId: 'usr_rcgm_1', remarks: 'Awaiting biosafety report.', actionedAt: null }
];

export const auditLogs = [
  { id: 'log_1', productId: 'prd_1', action: 'DOCUMENT_UPLOADED', performedBy: 'usr_company_1', timestamp: '2026-05-25T12:00:00.000Z', metadata: { documentType: 'risk_assessment' } },
  { id: 'log_2', productId: 'prd_1', action: 'STAGE_APPROVED', performedBy: 'usr_rcgm_1', timestamp: '2026-05-23T14:00:00.000Z', metadata: { stage: 'rcgm' } },
  { id: 'log_3', productId: 'prd_2', action: 'CHANGES_REQUESTED', performedBy: 'usr_geac_1', timestamp: '2026-05-31T09:35:00.000Z', metadata: { stage: 'fssai' } }
];

export const notifications = [
  {
    id: 'notif_1',
    userId: 'usr_geac_1',
    type: 'application_submitted',
    message: 'Bt Cotton NX-42 has been submitted for GEAC review.',
    productId: 'prd_1',
    isRead: false,
    createdAt: '2026-05-28T10:30:00.000Z'
  },
  {
    id: 'notif_2',
    userId: 'usr_company_1',
    type: 'changes_requested',
    message: 'Golden Rice IND-7: Changes requested at FSSAI stage. Independent lab certificate required.',
    productId: 'prd_2',
    isRead: false,
    createdAt: '2026-05-31T09:35:00.000Z'
  },
  {
    id: 'notif_3',
    userId: 'usr_company_1',
    type: 'stage_approved',
    message: 'Bt Cotton NX-42: RCGM stage has been approved. Advancing to GEAC.',
    productId: 'prd_1',
    isRead: true,
    createdAt: '2026-05-23T14:00:00.000Z'
  },
  {
    id: 'notif_4',
    userId: 'usr_rcgm_1',
    type: 'application_submitted',
    message: 'DroughtGuard Maize DG-9 has been submitted for RCGM review.',
    productId: 'prd_3',
    isRead: false,
    createdAt: '2026-06-01T08:45:00.000Z'
  },
  {
    id: 'notif_5',
    userId: 'usr_company_1',
    type: 'certificate_expiring',
    message: 'Bt Cotton NX-42: Trial report certificate expires within 30 days.',
    productId: 'prd_1',
    isRead: false,
    createdAt: '2026-06-05T00:00:00.000Z'
  }
];

