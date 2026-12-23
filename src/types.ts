export type NavSection =
  | 'overview'
  | 'discover'
  | 'leads'
  | 'sent'
  | 'replies'
  | 'settings';

export type EmailQuality = 'high' | 'medium' | 'missing';

export type LeadStatus =
  | 'new'
  | 'queued'
  | 'sent'
  | 'replied'
  | 'not_interested';

export type ReplySentiment =
  | 'interested'
  | 'info_requested'
  | 'later'
  | 'not_interested'
  | 'unclassified';

export interface BoutiqueLead {
  id: string;
  businessName: string;
  instagramHandle: string;
  email: string;
  emailQuality: EmailQuality;
  emailSource: string;
  city: string;
  category: string;
  website: string;
  phone: string;
  sourceHashtag: string;
  notes: string;
  status: LeadStatus;
  createdAt: string;
  lastContactedAt?: string;
}

export interface DiscoveryCandidate {
  businessName: string;
  instagramHandle: string;
  email: string;
  emailQuality: EmailQuality;
  emailSource: string;
  city: string;
  category: string;
  website: string;
  phone: string;
  sourceHashtag: string;
  notes: string;
}

export interface DiscoverySource {
  title?: string;
  url: string;
}

export interface SentEmailLog {
  id: string;
  leadId: string;
  businessName: string;
  toEmail: string;
  subject: string;
  body: string;
  templateId?: string;
  templateName: string;
  sentAt: string;
  channel: 'smtp' | 'mailto' | 'manual';
  deliveryStatus: 'sent' | 'logged' | 'failed';
  errorMessage?: string;
  messageId?: string;
}

export interface CustomerReply {
  id: string;
  leadId?: string;
  businessName: string;
  fromEmail: string;
  subject: string;
  body: string;
  receivedAt: string;
  sentiment: ReplySentiment;
  isRead: boolean;
  source: 'imap' | 'manual';
  imapUid?: string;
  notes?: string;
}

export interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
  isDefault: boolean;
  updatedAt: string;
}

export interface SavedHashtag {
  id: string;
  tag: string;
  cityHint: string;
  active: boolean;
  lastSearchedAt?: string;
  foundCount: number;
}

export interface SenderPreferences {
  senderName: string;
  companyName: string;
  websiteUrl: string;
  replyToEmail: string;
  phone: string;
  signature: string;
  dailyLimit: number;
  sendDelaySeconds: number;
  autoStopOnReply: boolean;
}

export interface ConnectionStatus {
  smtpConfigured: boolean;
  smtpHost?: string;
  smtpUserMasked?: string;
  imapConfigured: boolean;
  imapHost?: string;
  imapUserMasked?: string;
  geminiConfigured: boolean;
}

export interface AppDatabase {
  leads: BoutiqueLead[];
  sentLogs: SentEmailLog[];
  replies: CustomerReply[];
  templates: EmailTemplate[];
  hashtags: SavedHashtag[];
  preferences: SenderPreferences;
}

export interface BootstrapResponse extends AppDatabase {
  connectionStatus: ConnectionStatus;
}
