import { nanoid } from 'nanoid';
import { documents, notifications, products, users } from '../data/mockData.js';

export function createNotification({ userId, type, message, productId }) {
  const notification = {
    id: `notif_${nanoid(8)}`,
    userId,
    type,
    message,
    productId,
    isRead: false,
    createdAt: new Date().toISOString()
  };
  notifications.unshift(notification);
  return notification;
}

export function getNotificationsForUser(userId) {
  return notifications.filter((n) => n.userId === userId);
}

export function markNotificationRead(notificationId) {
  const notification = notifications.find((n) => n.id === notificationId);
  if (notification) notification.isRead = true;
  return notification;
}

export function markAllRead(userId) {
  notifications.forEach((n) => {
    if (n.userId === userId) n.isRead = true;
  });
}

export function notifyCompanyOnAction(product, status, remarks) {
  const companyUsers = users.filter((u) => u.role === 'company' && u.companyId === product.companyId);
  const typeMap = { approved: 'stage_approved', rejected: 'stage_rejected', changes_requested: 'changes_requested' };
  const messageMap = {
    approved: `${product.productName}: ${product.currentStage.toUpperCase()} stage approved.`,
    rejected: `${product.productName}: Rejected at ${product.currentStage.toUpperCase()} stage. Reason: ${remarks || 'See remarks.'}`,
    changes_requested: `${product.productName}: Changes requested at ${product.currentStage.toUpperCase()} stage. ${remarks || ''}`
  };
  companyUsers.forEach((user) => {
    createNotification({
      userId: user.id,
      type: typeMap[status] || 'stage_approved',
      message: messageMap[status] || `${product.productName}: Stage action - ${status}`,
      productId: product.id
    });
  });
}

export function notifyOfficersOnSubmission(product, stage) {
  const officers = users.filter((u) => u.role === 'officer' && u.authority?.toLowerCase() === stage);
  officers.forEach((officer) => {
    createNotification({
      userId: officer.id,
      type: 'application_submitted',
      message: `${product.productName} has been submitted for ${stage.toUpperCase()} review.`,
      productId: product.id
    });
  });
}

export function notifyCompanyMissingDocuments(product, missingDocuments = []) {
  if (!product || missingDocuments.length === 0) return [];

  const alreadyNotified = notifications.some(
    (n) => n.type === 'missing_documents' && n.productId === product.id
  );
  if (alreadyNotified) return [];

  const companyUsers = users.filter((u) => u.role === 'company' && u.companyId === product.companyId);
  return companyUsers.map((user) =>
    createNotification({
      userId: user.id,
      type: 'missing_documents',
      message: `${product.productName}: Missing required document(s): ${missingDocuments.map((d) => d.replaceAll('_', ' ')).join(', ')}.`,
      productId: product.id
    })
  );
}

function parseOcrDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const raw = String(value).trim();
  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) return parsed;

  const match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  const normalized = new Date(Number(year), Number(month) - 1, Number(day));
  return isNaN(normalized.getTime()) ? null : normalized;
}

export function checkExpiringDocuments() {
  const now = new Date();
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const created = [];

  documents.forEach((doc) => {
    const expiryDate = doc.ocrExtractedData?.expiry_date;
    if (!expiryDate) return;
    const parsed = parseOcrDate(expiryDate);
    if (!parsed) return;
    if (parsed <= thirtyDaysFromNow && parsed >= now) {
      const alreadyNotified = notifications.some(
        (n) => n.type === 'certificate_expiring' && n.productId === doc.productId
      );
      if (!alreadyNotified) {
        const product = products.find((item) => item.id === doc.productId);
        const companyUsers = users.filter((u) => u.role === 'company' && (!product || u.companyId === product.companyId));
        companyUsers.forEach((user) => {
          const n = createNotification({
            userId: user.id,
            type: 'certificate_expiring',
            message: `${product?.productName || 'Product'}: ${doc.documentType.replaceAll('_', ' ')} expires within 30 days.`,
            productId: doc.productId
          });
          created.push(n);
        });
      }
    }
  });

  return created;
}
