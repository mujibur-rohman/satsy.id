import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from './user.entity.js';

export const PERSONAS = ['ringkas', 'ramah', 'tegas'] as const;
export type Persona = (typeof PERSONAS)[number];

export const USE_CASES = ['kerja', 'pribadi', 'keduanya'] as const;
export type UseCase = (typeof USE_CASES)[number];

export const USER_ROLES = [
  'karyawan',
  'freelance',
  'usaha',
  'mahasiswa',
  'lainnya',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

/**
 * 03-model-data.md §user_preferences, plus the two onboarding survey columns
 * from F01 §6.
 *
 *
 * NOTE: the docs disagree on the persona default. 03-model-data.md says
 * `ramah`, F09 §4 marks `ringkas` as the default. The schema doc wins here
 * until the product side settles it.
 */
@Entity('user_preferences')
export class UserPreference {
  @PrimaryColumn('uuid')
  userId: string;

  @OneToOne(() => User, (user) => user.preference, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_user_preferences_user',
  })
  user?: User;

  @Column({ type: 'text', default: 'ramah' })
  persona: Persona;

  /** Onboarding survey; nullable because both questions are skippable. */
  @Column({ type: 'text', nullable: true })
  useCase: UseCase | null;

  @Column({ type: 'text', nullable: true })
  role: UserRole | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
