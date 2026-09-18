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

/**
 * The role each persona key names (F09-usulan §3).
 *
 * The keys stay what they have always been because renaming them buys a
 * `user_preferences` migration and eight touched files for a word no user ever
 * sees — the role lives in the UI and in the prompt, not in the schema
 * (F09-usulan §6). This map is the one place the gap between key and label is
 * allowed to exist.
 */
export const PERSONA_ROLES: Record<Persona, string> = {
  ringkas: 'Ajudan',
  ramah: 'Teman Dekat',
  tegas: 'Teman Nongkrong',
};

export const ONBOARDING_NEEDS = [
  'reminders',
  'tasks',
  'notes',
  'files',
] as const;
export type OnboardingNeed = (typeof ONBOARDING_NEEDS)[number];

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
 * The persona default is `ramah` (Teman Dekat), matching 03-model-data.md.
 * used to say `ringkas`; that was the doc being wrong, not the schema — the
 * first message goes to somebody who has never met satsy, and a stranger
 * reporting in reads as cold.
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

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  needs: OnboardingNeed[];

  /** Legacy onboarding survey; nullable because both questions are skippable. */
  @Column({ type: 'text', nullable: true })
  useCase: UseCase | null;

  @Column({ type: 'text', nullable: true })
  role: UserRole | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
