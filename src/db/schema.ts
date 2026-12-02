import { pgTable, text, timestamp, integer } from 'drizzle-orm/pg-core';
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
