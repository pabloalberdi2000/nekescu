import { pgTable, uuid, text, timestamp, numeric, boolean, jsonb, pgEnum, primaryKey, integer, date } from 'drizzle-orm/pg-core';

// ============ ENUMS ============
export const invoiceTypeEnum = pgEnum('invoice_type', ['issued', 'received']);
export const invoiceStatusEnum = pgEnum('invoice_status', ['draft', 'pending', 'sent', 'paid', 'overdue', 'cancelled']);
export const ticketbaiStatusEnum = pgEnum('ticketbai_status', ['pending', 'signed', 'sent', 'validated', 'error']);
export const transactionTypeEnum = pgEnum('transaction_type', ['debit', 'credit']);

// ============ COMPANIES ============
export const companies = pgTable('companies', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  nif: text('nif').notNull().unique(),
  address: text('address'),
  postalCode: text('postal_code'),
  city: text('city'),
  province: text('province'),
  email: text('email'),
  phone: text('phone'),

  // TicketBAI Config
  ticketbaiEnabled: boolean('ticketbai_enabled').default(false),
  ticketbaiNifEmisor: text('ticketbai_nif_emisor'),
  ticketbaiSerialNumber: text('ticketbai_serial_number'),
  ticketbaiLastHash: text('ticketbai_last_hash'),
  ticketbaiCertificatePath: text('ticketbai_certificate_path'),

  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ============ PROPERTIES / ASSETS ============
export const properties = pgTable('properties', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').references(() => companies.id).notNull(),
  name: text('name').notNull(),
  address: text('address').notNull(),
  cadastralReference: text('cadastral_reference'),
  purchaseDate: timestamp('purchase_date'),
  purchasePrice: numeric('purchase_price', { precision: 12, scale: 2 }),
  currentValue: numeric('current_value', { precision: 12, scale: 2 }),
  monthlyRent: numeric('monthly_rent', { precision: 10, scale: 2 }),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ============ CONTACTS (Inquilinos, Proveedores, Clientes) ============
export const contacts = pgTable('contacts', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').references(() => companies.id).notNull(),
  type: text('type').notNull(), // 'tenant', 'supplier', 'customer'
  name: text('name').notNull(),
  nif: text('nif'),
  email: text('email'),
  phone: text('phone'),
  address: text('address'),
  postalCode: text('postal_code'),
  city: text('city'),
  iban: text('iban'),
  notes: text('notes'),
  b2brouterContactId: integer('b2brouter_contact_id'),
  propertyId: uuid('property_id').references(() => properties.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ============ INVOICES (Emitidas y Recibidas) ============
export const invoices = pgTable('invoices', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').references(() => companies.id).notNull(),
  type: invoiceTypeEnum('type').notNull(),
  status: invoiceStatusEnum('status').default('draft'),

  // Referencia
  invoiceNumber: text('invoice_number'),
  series: text('series'),
  issueDate: timestamp('issue_date').notNull(),
  dueDate: timestamp('due_date'),

  // Emisor/Receptor
  contactId: uuid('contact_id').references(() => contacts.id),
  propertyId: uuid('property_id').references(() => properties.id),

  // Importes
  subtotal: numeric('subtotal', { precision: 10, scale: 2 }).notNull(),
  taxBase: numeric('tax_base', { precision: 10, scale: 2 }).notNull(),
  vatRate: numeric('vat_rate', { precision: 5, scale: 2 }).default('21.00'),
  vatAmount: numeric('vat_amount', { precision: 10, scale: 2 }).notNull(),
  irpfRate: numeric('irpf_rate', { precision: 5, scale: 2 }).default('0.00'),
  irpfAmount: numeric('irpf_amount', { precision: 10, scale: 2 }).default('0.00'),
  total: numeric('total', { precision: 10, scale: 2 }).notNull(),

  // Metadatos
  description: text('description'),
  concept: text('concept'),
  pdfPath: text('pdf_path'),

  // TicketBAI (solo para emitidas)
  ticketbaiId: uuid('ticketbai_id'),
  b2brouterInvoiceId: integer('b2brouter_invoice_id'),
  b2brouterState: text('b2brouter_state'),

  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ============ TICKETBAI RECORDS ============
export const ticketbaiRecords = pgTable('ticketbai_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  invoiceId: uuid('invoice_id').references(() => invoices.id).notNull().unique(),

  // Datos fiscales obligatorios Hacienda Foral
  series: text('series').notNull(),
  invoiceNumber: text('invoice_number').notNull(),
  issueDate: timestamp('issue_date').notNull(),

  // Encadenamiento
  previousHash: text('previous_hash'),
  currentHash: text('current_hash').notNull(),

  // Firma digital
  signatureValue: text('signature_value').notNull(),
  certificateSerial: text('certificate_serial').notNull(),

  // QR Code
  qrCodeData: text('qr_code_data').notNull(),
  qrCodeImagePath: text('qr_code_image_path'),

  // Estado validación
  status: ticketbaiStatusEnum('status').default('pending'),
  haciendaResponse: jsonb('hacienda_response'),
  sentAt: timestamp('sent_at'),
  validatedAt: timestamp('validated_at'),
  errorMessage: text('error_message'),

  // TBAI XML
  xmlPath: text('xml_path'),

  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ============ BANK ACCOUNTS ============
export const bankAccounts = pgTable('bank_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').references(() => companies.id).notNull(),
  name: text('name').notNull(),
  iban: text('iban').notNull().unique(),
  bankName: text('bank_name'),

  // Enable Banking session ID (una sesión puede tener varias cuentas)
  sessionId: text('session_id'),
  accountUid: text('account_uid').unique(),
  currency: text('currency').notNull().default('EUR'),
  consentExpiresAt: timestamp('consent_expires_at', { withTimezone: true }),

  lastSyncAt: timestamp('last_sync_at'),
  initialBalance: numeric('initial_balance', { precision: 12, scale: 2 }),
  balance: numeric('balance', { precision: 12, scale: 2 }),

  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ============ BANK TRANSACTIONS ============
export const bankTransactions = pgTable('bank_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  accountId: uuid('account_id').references(() => bankAccounts.id).notNull(),

  // Datos del banco
  externalId: text('external_id').unique(),
  transactionDate: timestamp('transaction_date').notNull(),
  valueDate: timestamp('value_date'),

  type: transactionTypeEnum('type').notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  balanceAfter: numeric('balance_after', { precision: 12, scale: 2 }),
  notes: text('notes'),
  invoiceNotRequired: boolean('invoice_not_required').notNull().default(false),
  counterAccountCode: text('counter_account_code'),
  counterAccountName: text('counter_account_name'),
  currency: text('currency').default('EUR'),

  description: text('description'),
  counterpartyName: text('counterparty_name'),
  counterpartyIban: text('counterparty_iban'),
  reference: text('reference'),

  // Conciliación
  reconciled: boolean('reconciled').default(false),
  reconciledAt: timestamp('reconciled_at'),

  // Raw data del banco
  rawData: jsonb('raw_data'),

  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ============ RECONCILIATIONS (Conciliación bancaria) ============
export const reconciliations = pgTable('reconciliations', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id').references(() => bankTransactions.id).notNull(),
  invoiceId: uuid('invoice_id').references(() => invoices.id),

  // Matching automático o manual
  matchType: text('match_type').notNull(), // 'auto', 'manual', 'suggested'
  matchConfidence: numeric('match_confidence', { precision: 3, scale: 2 }),

  notes: text('notes'),
  createdBy: uuid('created_by'),

  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ============ DOCUMENTOS (justificantes vinculables a movimientos) ============
export const documents = pgTable('documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').references(() => companies.id).notNull(),
  title: text('title').notNull(),
  type: text('type').notNull().default('otro'),
  description: text('description'),
  documentDate: timestamp('document_date', { mode: 'date' }),
  pdfPath: text('pdf_path'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const movementDocuments = pgTable(
  'movement_documents',
  {
    transactionId: uuid('transaction_id').references(() => bankTransactions.id, { onDelete: 'cascade' }).notNull(),
    documentId: uuid('document_id').references(() => documents.id, { onDelete: 'cascade' }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => ({ pk: primaryKey({ columns: [table.transactionId, table.documentId] }) })
);

// ============ EMAILS PROCESADOS (facturas recibidas por correo) ============
export const processedEmails = pgTable('processed_emails', {
  id: uuid('id').defaultRandom().primaryKey(),
  messageId: text('message_id').notNull().unique(),
  status: text('status').notNull(),
  invoiceId: uuid('invoice_id').references(() => invoices.id, { onDelete: 'set null' }),
  note: text('note'),
  processedAt: timestamp('processed_at').defaultNow(),
});

// ============ DOCUMENTOS CONTABLES (balance y PyG por ejercicio) ============
export const accountingDocuments = pgTable('accounting_documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').references(() => companies.id).notNull(),
  fiscalYear: integer('fiscal_year').notNull(),
  kind: text('kind').notNull(),
  fileName: text('file_name').notNull(),
  storagePath: text('storage_path').notNull(),
  contentType: text('content_type'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ============ HIPOTECAS ============
export const mortgages = pgTable('mortgages', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').references(() => companies.id).notNull(),
  name: text('name').notNull(),
  loanNumber: text('loan_number'),
  propertyId: uuid('property_id').references(() => properties.id, { onDelete: 'set null' }),
  accountCode: text('account_code').notNull(),
  accountName: text('account_name').notNull(),
  fileName: text('file_name'),
  storagePath: text('storage_path'),
  contentType: text('content_type'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const mortgageInstallments = pgTable('mortgage_installments', {
  id: uuid('id').defaultRandom().primaryKey(),
  mortgageId: uuid('mortgage_id').references(() => mortgages.id, { onDelete: 'cascade' }).notNull(),
  installmentDate: date('installment_date', { mode: 'string' }).notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  principal: numeric('principal', { precision: 14, scale: 2 }).notNull(),
  interest: numeric('interest', { precision: 14, scale: 2 }).notNull(),
  pendingPrincipal: numeric('pending_principal', { precision: 14, scale: 2 }).notNull(),
  paid: boolean('paid').notNull().default(false),
});

// ============ PRÉSTAMOS PERSONALES (financiaciones) ============
export const loans = pgTable('loans', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').references(() => companies.id).notNull(),
  name: text('name').notNull(),
  lender: text('lender'),
  contractNumber: text('contract_number'),
  principal: numeric('principal', { precision: 14, scale: 2 }).notNull(),
  annualRate: numeric('annual_rate', { precision: 8, scale: 4 }).notNull(),
  rateType: text('rate_type').notNull().default('unknown'),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  termMonths: integer('term_months').notNull(),
  paymentDay: integer('payment_day'),
  installmentAmount: numeric('installment_amount', { precision: 14, scale: 2 }),
  contractSchedule: jsonb('contract_schedule'),
  fileName: text('file_name'),
  storagePath: text('storage_path'),
  contentType: text('content_type'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const loanPrepayments = pgTable('loan_prepayments', {
  id: uuid('id').defaultRandom().primaryKey(),
  loanId: uuid('loan_id').references(() => loans.id, { onDelete: 'cascade' }).notNull(),
  prepaymentDate: date('prepayment_date', { mode: 'string' }).notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  mode: text('mode').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const loanInstallments = pgTable('loan_installments', {
  id: uuid('id').defaultRandom().primaryKey(),
  loanId: uuid('loan_id').references(() => loans.id, { onDelete: 'cascade' }).notNull(),
  installmentDate: date('installment_date', { mode: 'string' }).notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  principal: numeric('principal', { precision: 14, scale: 2 }).notNull(),
  interest: numeric('interest', { precision: 14, scale: 2 }).notNull(),
  pendingPrincipal: numeric('pending_principal', { precision: 14, scale: 2 }).notNull(),
  source: text('source').notNull().default('calculated'),
});

// Movimientos bancarios de intereses asignados a un préstamo.
export const loanInterestPayments = pgTable('loan_interest_payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  loanId: uuid('loan_id').references(() => loans.id, { onDelete: 'cascade' }).notNull(),
  bankTransactionId: uuid('bank_transaction_id').references(() => bankTransactions.id, { onDelete: 'cascade' }).notNull(),
  paymentDate: date('payment_date', { mode: 'string' }).notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  interestYear: integer('interest_year'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ============ REGLAS CONTABLES ============
export const accountingRules = pgTable('accounting_rules', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').references(() => companies.id).notNull(),
  name: text('name').notNull(),
  pattern: text('pattern').notNull(),
  direction: text('direction').notNull(),
  amountMin: numeric('amount_min', { precision: 14, scale: 2 }),
  amountMax: numeric('amount_max', { precision: 14, scale: 2 }),
  accountCode: text('account_code').notNull(),
  accountName: text('account_name').notNull(),
  priority: integer('priority').notNull().default(100),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

// ============ LIBRO DIARIO ============
export const journalEntries = pgTable('journal_entries', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').references(() => companies.id).notNull(),
  entryDate: date('entry_date', { mode: 'string' }).notNull(),
  description: text('description').notNull(),
  source: text('source').notNull(),
  sourceId: uuid('source_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const journalLines = pgTable('journal_lines', {
  id: uuid('id').defaultRandom().primaryKey(),
  entryId: uuid('entry_id').references(() => journalEntries.id, { onDelete: 'cascade' }).notNull(),
  accountCode: text('account_code').notNull(),
  accountName: text('account_name').notNull(),
  debit: numeric('debit', { precision: 14, scale: 2 }).notNull().default('0'),
  credit: numeric('credit', { precision: 14, scale: 2 }).notNull().default('0'),
});

// ============ APP SETTINGS (tokens de integraciones) ============
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ============ TYPES ============
export type Company = typeof companies.$inferSelect;
export type NewCompany = typeof companies.$inferInsert;

export type Property = typeof properties.$inferSelect;
export type NewProperty = typeof properties.$inferInsert;

export type Contact = typeof contacts.$inferSelect;
export type NewContact = typeof contacts.$inferInsert;

export type Invoice = typeof invoices.$inferSelect;
export type NewInvoice = typeof invoices.$inferInsert;

export type TicketbaiRecord = typeof ticketbaiRecords.$inferSelect;
export type NewTicketbaiRecord = typeof ticketbaiRecords.$inferInsert;

export type BankAccount = typeof bankAccounts.$inferSelect;
export type NewBankAccount = typeof bankAccounts.$inferInsert;

export type BankTransaction = typeof bankTransactions.$inferSelect;
export type NewBankTransaction = typeof bankTransactions.$inferInsert;

export type Reconciliation = typeof reconciliations.$inferSelect;
export type NewReconciliation = typeof reconciliations.$inferInsert;
