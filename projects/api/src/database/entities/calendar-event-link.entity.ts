import {
  Column,
  Check,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { CalendarConnection } from './calendar-connection.entity.js';
import { Item } from './item.entity.js';
import { User } from './user.entity.js';

@Entity('calendar_event_links')
@Check('ck_calendar_event_links_origin', "origin IN ('google', 'satsy')")
@Index(
  'uq_calendar_event_links_external',
  ['connectionId', 'externalEventId'],
  {
    unique: true,
  },
)
@Index('uq_calendar_event_links_item', ['itemId'], { unique: true })
export class CalendarEventLink {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_calendar_event_links_user',
  })
  user?: User;

  @Column('uuid')
  connectionId: string;

  @ManyToOne(() => CalendarConnection, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'connection_id',
    foreignKeyConstraintName: 'fk_calendar_event_links_connection',
  })
  connection?: CalendarConnection;

  @Column('uuid')
  itemId: string;

  @ManyToOne(() => Item, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'item_id',
    foreignKeyConstraintName: 'fk_calendar_event_links_item',
  })
  item?: Item;

  @Column({ type: 'text' })
  externalEventId: string;

  @Column({ type: 'text', nullable: true })
  externalEtag: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  externalUpdatedAt: Date | null;

  @Column({ type: 'text', default: 'google' })
  origin: 'google' | 'satsy';

  @Column({ type: 'boolean', default: false })
  needsPush: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
