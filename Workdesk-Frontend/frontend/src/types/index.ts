export type ExpiryStatus = 'valid' | 'expiring' | 'expired' | 'none';

/**
 * Access roles. admin = full access (the only superuser), approver = approval only,
 * uploader = document work only, viewer = read-only. Roles map to permission sets on the backend;
 * the frontend gates UI from the resolved permission list (see lib/access.ts).
 */
export type Role = 'admin' | 'approver' | 'uploader' | 'viewer';

/** Document review state set by an approver. */
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

/** Map a backend role string ("Admin" | "Approver" | "Uploader" | "Viewer") to the frontend Role. */
export function normalizeRole(role?: string | null): Role {
  switch ((role ?? '').toLowerCase()) {
    case 'admin': return 'admin';
    case 'approver': return 'approver';
    case 'uploader': return 'uploader';
    default: return 'viewer';
  }
}

export function normalizeApproval(status?: string | null): ApprovalStatus {
  switch ((status ?? '').toLowerCase()) {
    case 'approved': return 'approved';
    case 'rejected': return 'rejected';
    default: return 'pending';
  }
}

/** One branch/cluster — the same shape on a company and on a party. */
export interface Branch {
  id: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  gst?: string | null;
  email?: string | null;
  phone?: string | null;
  sortOrder: number;
}

export interface BankAccount {
  id: string;
  bank: string;
  branchName?: string | null;
  accType?: string | null;
  accNumber: string;
  ifsc: string;
  sortOrder: number;
}

/** A bank account on its way to the API. Held for WorkDesk to pull; Workdesk only stores it. */
export interface BankAccountDraft {
  id?: string;
  bank?: string;
  branchName?: string;
  accType?: string;
  accNumber?: string;
  ifsc?: string;
}

/** A branch on its way to the API. No id = a new row; an existing id left out of the list is deleted. */
export interface BranchDraft {
  id?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  gst?: string;
  email?: string;
  phone?: string;
  /** Editor-only: this branch has no GSTIN, so the field is hidden and not required. Stripped before sending. */
  noGst?: boolean;
}

export type DocumentVisibility = 'Everyone' | 'Only' | 'Except' | 'OnlyMe';

export interface DocumentItem {
  id: string;
  name: string;
  documentNumber?: string | null;  // the number printed on the document itself (invoice/certificate no.)
  sortOrder?: number;      // hand-set position within its folder; 0 until that folder is reordered
  type: string;            // display label, e.g. "GST"
  category?: string;       // backend enum name, e.g. "Gst" (drives upload + organize)
  authority: string;       // free-typed firm/individual name ("Firm / Individual name" on upload)
  financialYear: string;   // e.g. "FY 2024-25"
  tags: string[];
  status: ExpiryStatus;
  approval: ApprovalStatus;
  approvedBy?: string | null;
  rejectionReason?: string | null;
  // The period the document covers. `issueDate` is the from-date and is set on every document
  // that has one; `periodEndDate` is only set when it spans a range.
  issueDate?: string | null;
  periodEndDate?: string | null;
  expiryDate?: string | null;
  notes?: string;
  contentType?: string;
  uploadedAt: string;      // ISO
  uploader: string;        // display name
  uploadedById?: string | null;   // who may edit it — see canModifyDocument in lib/access
  sizeKb: number;
  folderId: string | null;
  source?: string;         // storage provider: "Local" | "GoogleDrive"
  // Sharing. `isLocked` just means "restricted somehow" (the padlock); `visibility` is the rule
  // and `visibilityUserIds` the people it names. `canOpen` is false when this user is shut out —
  // every other field is then the server's redacted stub, not the real document.
  isLocked?: boolean;
  visibility?: DocumentVisibility;
  visibilityUserIds?: string[] | null;
  canOpen?: boolean;

  // The company-branch ↔ party-branch pair this document governs ("HE Hyderabad" ↔ "XYZ Jaipur").
  // Each branch id implies its parent, so the tile and the Party|Company filter read all six here
  // rather than scanning every party per card.
  companyId?: string | null;
  companyName?: string | null;
  companyBranchId?: string | null;
  companyBranchCity?: string | null;
  partyId?: string | null;
  partyName?: string | null;
  partyBranchId?: string | null;
  partyBranchCity?: string | null;

  // Set only for documents that arrived over WhatsApp. `uploader` already says who sent it; this is
  // the number it came from (or went to).
  whatsAppPeerPhone?: string | null;
  whatsAppIsOutbound?: boolean;
}

/** Requirement categories shown across upload, filters and organize. */
export const DOCUMENT_CATEGORIES: { value: string; label: string }[] = [
  { value: 'Gst', label: 'GST' },
  { value: 'Pan', label: 'PAN' },
  { value: 'Itr', label: 'IT Returns' },
  { value: 'Msme', label: 'MSME' },
  { value: 'Iso', label: 'ISO' },
  { value: 'ExperienceCertificate', label: 'Experience Certificates' },
  { value: 'BankStatement', label: 'Bank Statements' },
  { value: 'FinancialDocument', label: 'Financial Documents' },
  { value: 'TechnicalDocument', label: 'Technical Documents' },
  { value: 'Other', label: 'Others' },
];

/** The same categories grouped for the upload dropdown — Financial / Technical / Others. */
export const DOCUMENT_CATEGORY_GROUPS: { label: string; options: { value: string; label: string }[] }[] = [
  {
    label: 'Financial',
    options: [
      { value: 'Gst', label: 'GST' },
      { value: 'Pan', label: 'PAN' },
      { value: 'Itr', label: 'IT Returns' },
      { value: 'Msme', label: 'MSME' },
      { value: 'Iso', label: 'ISO' },
      { value: 'BankStatement', label: 'Bank Statements' },
      { value: 'FinancialDocument', label: 'Financial Documents' },
    ],
  },
  {
    label: 'Technical',
    options: [
      { value: 'TechnicalDocument', label: 'Technical Documents' },
      { value: 'ExperienceCertificate', label: 'Experience Certificates' },
    ],
  },
  {
    label: 'Others',
    options: [{ value: 'Other', label: 'Others' }],
  },
];

/** Lifecycle status of a project, set on the backend (lowercase wire value). */
export type ProjectStatus = 'ongoing' | 'completed' | 'withdrawn';

export interface ProjectItem {
  id: string;
  name: string;
  description: string;
  documentIds: string[];
  createdAt: string;       // ISO
  updatedAt?: string | null;   // ISO; null until the party has been edited
  status: ProjectStatus;
  sizeKb: number;          // total size of the project's documents, in KB
  companyId?: string | null;   // Company Master: the company this party sits under
  companyName?: string | null;
  branches?: Branch[];         // the party's clusters, e.g. XYZ -> Jaipur / Hyderabad / Vizag
  bankAccounts?: BankAccount[];  // captured here for WorkDesk to pull; Workdesk only stores them

  // Contact details captured on party creation. Numbers render as one-click wa.me links.
  ownerName?: string | null;
  contact1?: string | null;
  contact1IsWhatsapp?: boolean;
  contact2?: string | null;
  contact2IsWhatsapp?: boolean;
  email?: string | null;
}

export interface FolderNode {
  id: string;
  name: string;
  parentId: string | null;
}

export interface RequirementRow {
  id: string;
  name: string;
  documentIds: string[];   // linked documents
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  kind: 'expiry' | 'project' | 'system' | 'upload';
  read: boolean;
  createdAt: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: 'Owner' | 'Admin' | 'Editor' | 'Viewer';
  initials: string;
  status: 'active' | 'invited';
}

export interface CurrentUser {
  id: string;
  name: string;
  initials: string;
  email: string;
  role: Role;
}
