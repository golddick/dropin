import { pgTable, text, timestamp, integer, boolean, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { dropid } from 'dropid';

export const sessions = pgTable('sessions', {
  id: text('id').primaryKey().$defaultFn(() => dropid('session')),
  code: text('code').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  expiresAt: timestamp('expires_at').notNull(),
});

export const devices = pgTable('devices', {
  id: text('id').primaryKey().$defaultFn(() => dropid('device')),
  sessionId: text('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  token: text('token').notNull(),
  joinedAt: timestamp('joined_at').notNull().defaultNow(),
});

export const items = pgTable('items', {
  id: text('id').primaryKey().$defaultFn(() => dropid('item')),
  sessionId: text('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
  fromDeviceId: text('from_device_id').notNull(),
  kind: text('kind').notNull(), // 'text' | 'file'
  text: text('text'),
  fileName: text('file_name'),
  fileType: text('file_type'),
  fileSize: integer('file_size'),
  fileUrl: text('file_url'),
  fileRemoteId: text('file_remote_id'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  expiresAt: timestamp('expires_at').notNull(),
});

export const inboxes = pgTable('inboxes', {
  id: text('id').primaryKey().$defaultFn(() => dropid('inbox')),
  name: text('name').notNull(),
  ownerTokenHash: text('owner_token_hash').notNull().unique(),
  recoveryKeyHash: text('recovery_key_hash').notNull(),
  paused: boolean('paused').notNull().default(false),
  deleting: boolean('deleting').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (table) => [uniqueIndex('inboxes_name_unique').on(table.name)]);

export const inboxItems = pgTable('inbox_items', {
  id: text('id').primaryKey().$defaultFn(() => dropid('inbox_item')),
  inboxId: text('inbox_id').notNull().references(() => inboxes.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  senderName: text('sender_name'),
  text: text('text'),
  fileName: text('file_name'),
  fileType: text('file_type'),
  fileSize: integer('file_size'),
  fileUrl: text('file_url'),
  fileRemoteId: text('file_remote_id'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  readAt: timestamp('read_at'),
}, (table) => [index('inbox_items_inbox_created_idx').on(table.inboxId, table.createdAt)]);
